import express, { type Express, type NextFunction, type Request, type Response } from 'express';
import helmet from 'helmet';
import type { RelayConfig } from './config.js';
import type { GraphAuthClient } from './auth/graphAuth.js';
import type { AuthStores } from './auth/store.js';
import { createAuthRouter, isAllowedOpener } from './routes/auth.js';
import { createSharePointRouter } from './routes/sharepoint.js';
import { createLlmRouter } from './routes/llm.js';
import { createAdoRouter } from './routes/ado.js';
import { logger } from './logger.js';

export interface AppDeps {
  config: RelayConfig;
  graph: GraphAuthClient | null;
  stores: AuthStores;
  fetchFn?: typeof fetch;
}

// CORS without credentials: the relay never uses cookies for API calls
// (bearer + user key only), so an opaque "null" origin can be answered with
// "*" when RELAY_ALLOW_NULL_OPENER is on. Security rests on the bearer
// token / Open WebUI key, not on CORS.
function cors(config: RelayConfig) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const origin = req.headers.origin;
    if (origin && isAllowedOpener(origin, config)) {
      res.setHeader('Access-Control-Allow-Origin', origin === 'null' ? '*' : origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type, X-OpenWebUI-Key, X-Ado-Org-Url, X-Ado-PAT, X-Graph-Token');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, OPTIONS');
      res.setHeader('Access-Control-Expose-Headers', 'X-File-Name');
      res.setHeader('Access-Control-Max-Age', '600');
    }
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  };
}

export function createApp(deps: AppDeps): Express {
  const { config } = deps;
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use(helmet({ contentSecurityPolicy: false, crossOriginResourcePolicy: { policy: 'cross-origin' } }));
  app.use(cors(config));

  app.get('/health', (_req, res) => {
    res.json({ ok: true, signIn: config.entraEnabled, llm: Boolean(config.OPENWEBUI_BASE_URL), standaloneAdo: config.ADO_ALLOWED_ORG_URLS.length > 0 });
  });

  // Phase 0 item 1: what Origin does the ADO iframe actually send?
  app.get('/probe/echo', (req, res) => {
    res.json({
      origin: req.headers.origin ?? null,
      refererPresent: Boolean(req.headers.referer),
      secFetchSite: req.headers['sec-fetch-site'] ?? null,
      secFetchDest: req.headers['sec-fetch-dest'] ?? null,
      allowedAsOpener: req.headers.origin ? isAllowedOpener(String(req.headers.origin), config) : false,
    });
  });

  app.use('/auth', createAuthRouter(deps));
  app.use('/sp', createSharePointRouter(deps));
  app.use('/llm', createLlmRouter(deps));
  app.use('/ado', createAdoRouter(deps));

  app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
    logger.error({ err: err.message }, 'unhandled');
    if (!res.headersSent) res.status(500).json({ error: 'internal_error' });
  });
  return app;
}
