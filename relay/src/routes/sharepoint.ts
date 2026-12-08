// SharePoint Online access for VCRM files. Read-only; every Graph call uses
// the user's own delegated token, so users only see files they can already
// open. The token comes from the relay sign-in (Entra app, /auth) or, until
// that is registered, from Graph Explorer: the user pastes it, the page sends
// it per request in X-Graph-Token, and it is never stored or logged.
import express, { type Response, type Router } from 'express';
import { Readable } from 'node:stream';
import { logger } from '../logger.js';
import type { GraphAuthClient } from '../auth/graphAuth.js';
import type { AuthStores } from '../auth/store.js';
import { requireSession, type AuthedRequest } from './auth.js';
// The address checks are shared with the web app, which calls Graph directly (DEC-097); one copy, in shared/.
import { assertDownloadUrl, assertSharePointLink, encodeSharingUrl, GRAPH_ID_PATTERN as ID_PATTERN, MAX_SHAREPOINT_FILE_BYTES as MAX_FILE_BYTES } from '@vcrm-sync/shared/graph';

const GRAPH = 'https://graph.microsoft.com/v1.0';
/** An access token's shape (a JWT or an opaque token): printable, no spaces, bounded. */
const TOKEN_PATTERN = /^[A-Za-z0-9\-_.~+/=]{20,16384}$/;

type FetchFn = typeof fetch;

export function createSharePointRouter(deps: { graph: GraphAuthClient | null; stores: AuthStores; fetchFn?: FetchFn }): Router {
  const { graph, stores } = deps;
  const fetchFn = deps.fetchFn ?? fetch;
  const router = express.Router();

  const session = requireSession(stores);
  router.use((req: AuthedRequest, res, next) => {
    const pasted = req.headers['x-graph-token'];
    if (typeof pasted === 'string') {
      if (!TOKEN_PATTERN.test(pasted.trim())) {
        res.status(400).json({ error: 'invalid_graph_token' });
        return;
      }
      req.graphToken = pasted.trim();
      next();
      return;
    }
    if (!graph) {
      res.status(503).json({ error: 'sign_in_not_configured' });
      return;
    }
    session(req, res, next);
  });

  async function graphGet(req: AuthedRequest, path: string): Promise<globalThis.Response> {
    const token = req.graphToken ?? (await graph!.accessToken(req.session!.homeAccountId));
    return fetchFn(`${GRAPH}${path}`, { headers: { Authorization: `Bearer ${token}` } });
  }

  async function relayGraphError(res: Response, upstream: globalThis.Response): Promise<void> {
    let code = 'graph_error';
    try {
      const body = (await upstream.json()) as { error?: { code?: string } };
      code = body?.error?.code ?? code;
    } catch {
      /* non-JSON body */
    }
    res.status(upstream.status === 401 ? 401 : upstream.status === 403 ? 403 : upstream.status === 404 ? 404 : 502).json({
      error: code,
      upstreamStatus: upstream.status,
    });
  }

  const ITEM_SELECT = 'id,name,size,createdDateTime,lastModifiedDateTime,webUrl,parentReference,file,lastModifiedBy';

  router.post('/resolve', express.json({ limit: '8kb' }), async (req: AuthedRequest, res) => {
    const url = typeof req.body?.url === 'string' ? req.body.url.trim() : '';
    try {
      assertSharePointLink(url);
    } catch (err) {
      res.status(400).json({ error: 'invalid_link', message: (err as Error).message });
      return;
    }
    try {
      const upstream = await graphGet(req, `/shares/${encodeSharingUrl(url)}/driveItem?$select=${ITEM_SELECT}`);
      if (!upstream.ok) return relayGraphError(res, upstream);
      const item = (await upstream.json()) as Record<string, unknown> & { parentReference?: { driveId?: string } };
      res.json({ ...item, driveId: item.parentReference?.driveId });
    } catch (err) {
      logger.warn({ err: (err as Error).message }, 'sp/resolve failed');
      res.status(502).json({ error: 'graph_unreachable' });
    }
  });

  function ids(req: AuthedRequest, res: Response): { driveId: string; itemId: string } | null {
    const driveId = String(req.query.driveId ?? '');
    const itemId = String(req.query.itemId ?? '');
    if (!ID_PATTERN.test(driveId) || !ID_PATTERN.test(itemId)) {
      res.status(400).json({ error: 'invalid_ids' });
      return null;
    }
    return { driveId, itemId };
  }

  // Each saved version is a candidate "as of" date (previous delivery, etc.).
  router.get('/versions', async (req: AuthedRequest, res) => {
    const id = ids(req, res);
    if (!id) return;
    try {
      const upstream = await graphGet(req, `/drives/${id.driveId}/items/${id.itemId}/versions`);
      if (!upstream.ok) return relayGraphError(res, upstream);
      const body = (await upstream.json()) as { value?: unknown[] };
      res.json({ versions: body.value ?? [] });
    } catch (err) {
      logger.warn({ err: (err as Error).message }, 'sp/versions failed');
      res.status(502).json({ error: 'graph_unreachable' });
    }
  });

  // Streams the file bytes; the iframe parses the workbook itself.
  router.get('/download', async (req: AuthedRequest, res) => {
    const id = ids(req, res);
    if (!id) return;
    try {
      const meta = await graphGet(req, `/drives/${id.driveId}/items/${id.itemId}?$select=id,name,size,@microsoft.graph.downloadUrl`);
      if (!meta.ok) return relayGraphError(res, meta);
      const item = (await meta.json()) as { name?: string; size?: number; '@microsoft.graph.downloadUrl'?: string };
      const downloadUrl = item['@microsoft.graph.downloadUrl'] ?? '';
      assertDownloadUrl(downloadUrl);
      if ((item.size ?? 0) > MAX_FILE_BYTES) {
        res.status(413).json({ error: 'file_too_large', size: item.size });
        return;
      }
      const file = await fetchFn(downloadUrl);
      if (!file.ok || !file.body) {
        res.status(502).json({ error: 'download_failed', upstreamStatus: file.status });
        return;
      }
      res.setHeader('Content-Type', 'application/octet-stream');
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('X-File-Name', encodeURIComponent(item.name ?? 'file'));
      Readable.fromWeb(file.body as import('node:stream/web').ReadableStream).pipe(res);
    } catch (err) {
      logger.warn({ err: (err as Error).message }, 'sp/download failed');
      if (!res.headersSent) res.status(502).json({ error: 'download_failed' });
    }
  });

  return router;
}
