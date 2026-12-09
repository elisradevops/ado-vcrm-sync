// Standalone variant only (requirement DEP-2): forwards ADO REST calls for
// a browser that is not inside Azure DevOps, the way DocGen's api-gate does
// (X-Ado-Org-Url + X-Ado-PAT). Inside the extension the browser calls ADO
// itself and never uses this route.
//
// Guard rails: the collection URL must be on ADO_ALLOWED_ORG_URLS (no open
// proxy), the target must stay under that collection, only GET/POST/PATCH,
// the PAT is never logged or stored, and cookies are never forwarded.
import { gzip } from 'node:zlib';
import { promisify } from 'node:util';
import express, { type Request, type Response, type Router } from 'express';
import type { RelayConfig } from '../config.js';
import { logger } from '../logger.js';

const gzipAsync = promisify(gzip);

type FetchFn = typeof fetch;
const METHODS = new Set(['GET', 'POST', 'PATCH']);

/** Lower-case origin + path without trailing slash: the comparison key for collection URLs. */
export function normalizeCollectionUrl(raw: string): string | null {
  try {
    const u = new URL(raw.trim());
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
    if (u.username || u.password || u.search || u.hash) return null;
    return `${u.origin.toLowerCase()}${u.pathname.replace(/\/+$/, '')}`;
  } catch {
    return null;
  }
}

/** Builds the upstream URL, or null when `rest` would escape the collection. */
export function targetUrl(collection: string, rest: string, query: string): string | null {
  let decoded: string;
  try {
    decoded = decodeURIComponent(rest);
  } catch {
    return null;
  }
  for (const r of [rest, decoded]) {
    if (!r || r.startsWith('/') || r.includes('\\') || /(^|\/)\.\.?(\/|$)/.test(r) || /^[a-z][a-z0-9+.-]*:/i.test(r)) return null;
  }
  const base = `${collection}/`;
  let u: URL;
  try {
    u = new URL(rest + (query ? `?${query}` : ''), base);
  } catch {
    return null;
  }
  const b = new URL(base);
  if (u.origin !== b.origin || !u.pathname.startsWith(b.pathname)) return null;
  return u.toString();
}

export function createAdoRouter(deps: { config: RelayConfig; fetchFn?: FetchFn }): Router {
  const { config } = deps;
  const fetchFn = deps.fetchFn ?? fetch;
  const allowed = new Set(config.ADO_ALLOWED_ORG_URLS.map(normalizeCollectionUrl).filter((u): u is string => Boolean(u)));
  const router = express.Router();

  router.all('/*', express.raw({ type: () => true, limit: '5mb' }), async (req: Request, res: Response) => {
    if (allowed.size === 0) {
      res.status(503).json({ error: 'standalone_not_configured' });
      return;
    }
    if (!METHODS.has(req.method)) {
      res.status(405).json({ error: 'method_not_allowed' });
      return;
    }
    const collection = normalizeCollectionUrl(req.header('x-ado-org-url') ?? '');
    const pat = req.header('x-ado-pat') ?? '';
    if (!collection || !allowed.has(collection)) {
      res.status(403).json({ error: 'ado_url_not_allowed' });
      return;
    }
    if (!pat) {
      res.status(401).json({ error: 'missing_pat' });
      return;
    }
    // req.url is relative to the /ado mount and still percent-encoded: forward it as is.
    const raw = req.url.replace(/^\//, '');
    const q = raw.indexOf('?');
    const target = targetUrl(collection, q >= 0 ? raw.slice(0, q) : raw, q >= 0 ? raw.slice(q + 1) : '');
    if (!target) {
      res.status(400).json({ error: 'invalid_ado_path' });
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), config.ADO_REQUEST_TIMEOUT_MS);
    try {
      const hasBody = req.method !== 'GET' && Buffer.isBuffer(req.body) && req.body.length > 0;
      const upstream = await fetchFn(target, {
        method: req.method,
        headers: {
          Authorization: `Basic ${Buffer.from(`:${pat}`).toString('base64')}`,
          Accept: 'application/json',
          ...(hasBody ? { 'Content-Type': req.header('content-type') ?? 'application/json' } : {}),
        },
        body: hasBody ? req.body : undefined,
        redirect: 'manual', // ADO answers a bad PAT with a redirect to its sign-in page
        signal: controller.signal,
      });
      const type = upstream.headers.get('content-type') ?? '';
      // A rejected PAT comes back as 203/30x with an HTML sign-in page, not a 401.
      if ((upstream.status === 203 || (upstream.status >= 300 && upstream.status < 400)) && !type.includes('json')) {
        res.status(401).json({ error: 'ado_auth_failed', upstreamStatus: upstream.status });
        return;
      }
      const body = Buffer.from(await upstream.arrayBuffer());
      res.status(upstream.status);
      if (type) res.setHeader('Content-Type', type);
      res.setHeader('Vary', 'Accept-Encoding');
      // ADO's JSON compresses several times over; the browser gets it gzipped when it asks (performance review #6).
      if (body.length > 1024 && /json|text/.test(type) && /\bgzip\b/.test(req.header('accept-encoding') ?? '')) {
        res.setHeader('Content-Encoding', 'gzip');
        res.send(await gzipAsync(body));
        return;
      }
      res.send(body);
    } catch (err) {
      const e = err as Error & { cause?: { code?: string } };
      const aborted = e.name === 'AbortError';
      // Surface TLS/DNS causes (e.g. SELF_SIGNED_CERT_IN_CHAIN): on-prem TFS often needs NODE_EXTRA_CA_CERTS.
      const cause = e.cause?.code ?? null;
      logger.warn({ method: req.method, cause, aborted }, 'ado forward failed');
      if (!res.headersSent) res.status(aborted ? 504 : 502).json({ error: aborted ? 'ado_timeout' : 'ado_unreachable', cause });
    } finally {
      clearTimeout(timer);
    }
  });

  return router;
}
