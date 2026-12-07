// Open WebUI relay. Phase 0 scope: a thin pass-through so the probe can see
// exactly what the prod proxy accepts per model (json_schema, parameters).
// P2 replaces the body handling with the req2ado client port
// (model-capabilities, upstream-negotiation, portable-schema).
//
// Auth: the user's own Open WebUI key (X-OpenWebUI-Key) is the credential;
// Open WebUI itself validates it. It is forwarded, never stored or logged.
// No relay session is required, so AI still works if SharePoint sign-in is
// dropped after Phase 0.
import express, { type Request, type Response, type Router } from 'express';
import type { RelayConfig } from '../config.js';
import { logger } from '../logger.js';

type FetchFn = typeof fetch;

export function createLlmRouter(deps: { config: RelayConfig; fetchFn?: FetchFn }): Router {
  const { config } = deps;
  const fetchFn = deps.fetchFn ?? fetch;
  const router = express.Router();
  const base = config.OPENWEBUI_BASE_URL?.replace(/\/$/, '');
  const allowed = config.LLM_ALLOWED_MODELS;

  function userKey(req: Request, res: Response): string | null {
    if (!base) {
      res.status(503).json({ error: 'llm_not_configured' });
      return null;
    }
    const key = req.header('x-openwebui-key') ?? '';
    if (!key) {
      res.status(401).json({ error: 'missing_openwebui_key' });
      return null;
    }
    return key;
  }

  async function forward(res: Response, upstream: globalThis.Response): Promise<void> {
    const text = await upstream.text();
    res.status(upstream.status);
    res.setHeader('Content-Type', upstream.headers.get('content-type') ?? 'application/json');
    res.send(text);
  }

  // Whether AI is set up here, without a key, so the web app can say so instead of asking for one.
  // It reveals only that an address is configured, never the address.
  router.get('/status', (_req, res) => {
    // The public address is not a secret: the page links to it so the user can create their key (DEC-090).
    const url = (config.OPENWEBUI_PUBLIC_URL ?? config.OPENWEBUI_BASE_URL)?.replace(/\/+$/, '');
    res.json(base ? { configured: true, ...(url && /^https?:\/\//.test(url) ? { url } : {}) } : { configured: false });
  });

  router.get('/models', async (req, res) => {
    const key = userKey(req, res);
    if (!key) return;
    try {
      const upstream = await fetchFn(`${base}/api/models`, { headers: { Authorization: `Bearer ${key}` } });
      if (!upstream.ok || allowed.length === 0) return forward(res, upstream);
      const body = (await upstream.json()) as { data?: { id: string }[] };
      res.json({ ...body, data: (body.data ?? []).filter((m) => allowed.includes(m.id)) });
    } catch (err) {
      logger.warn({ err: (err as Error).message }, 'llm/models unreachable');
      res.status(502).json({ error: 'openwebui_unreachable' });
    }
  });

  router.post('/chat', express.json({ limit: '2mb' }), async (req, res) => {
    const key = userKey(req, res);
    if (!key) return;
    const model = typeof req.body?.model === 'string' ? req.body.model : '';
    if (!model || (allowed.length > 0 && !allowed.includes(model))) {
      res.status(400).json({ error: 'model_not_allowed', model });
      return;
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), config.LLM_REQUEST_TIMEOUT_MS);
    // Cancel upstream work when the user cancels in the UI.
    res.on('close', () => {
      if (!res.writableEnded) controller.abort();
    });
    try {
      const upstream = await fetchFn(`${base}/api/chat/completions`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...req.body, stream: false }),
        signal: controller.signal,
      });
      await forward(res, upstream);
    } catch (err) {
      const aborted = (err as Error).name === 'AbortError';
      logger.warn({ model, aborted }, 'llm/chat failed');
      if (!res.headersSent) res.status(aborted ? 504 : 502).json({ error: aborted ? 'openwebui_timeout' : 'openwebui_unreachable' });
    } finally {
      clearTimeout(timer);
    }
  });

  return router;
}
