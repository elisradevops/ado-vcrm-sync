// Popup sign-in, ported from docgen-api-gate AuthController (bearer
// transport only: the ADO iframe can't rely on third-party cookies).
// Flow: iframe opens /auth/login in a popup → Entra → /auth/callback posts a
// one-time handle code to the opener → iframe POSTs it to /auth/exchange and
// keeps the returned bearer token in memory.
import express, { type NextFunction, type Request, type Response, type Router } from 'express';
import type { RelayConfig } from '../config.js';
import { logger } from '../logger.js';
import { buildCallbackPage, AUTH_MESSAGE_TYPE } from '../auth/callbackPage.js';
import type { GraphAuthClient } from '../auth/graphAuth.js';
import { randomToken, sha256, timingSafeEqualStr, type AuthStores, type Session } from '../auth/store.js';

const PRE_AUTH_COOKIE = 'vcrm_preauth';

export function isAllowedOpener(opener: string, config: RelayConfig): boolean {
  if (opener === 'null') return config.RELAY_ALLOW_NULL_OPENER;
  return config.RELAY_ALLOWED_OPENERS.includes(opener);
}

function readCookie(header: string | undefined, name: string): string | undefined {
  for (const part of (header ?? '').split(';')) {
    const [k, ...rest] = part.trim().split('=');
    if (k === name) return decodeURIComponent(rest.join('='));
  }
  return undefined;
}

export interface AuthedRequest extends Request {
  session?: Session;
  sessionKey?: string;
  /** A Graph Explorer token pasted by the user (SharePoint routes only); never stored. */
  graphToken?: string;
}

export function requireSession(stores: AuthStores) {
  return (req: AuthedRequest, res: Response, next: NextFunction): void => {
    const header = req.headers.authorization ?? '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : '';
    const key = token ? sha256(token) : '';
    const session = key ? stores.sessions.get(key) : undefined;
    if (!session) {
      res.status(401).json({ error: 'not_signed_in' });
      return;
    }
    req.session = session;
    req.sessionKey = key;
    next();
  };
}

export function createAuthRouter(deps: { config: RelayConfig; graph: GraphAuthClient | null; stores: AuthStores }): Router {
  const { config, graph, stores } = deps;
  const router = express.Router();
  const secureCookie = config.RELAY_PUBLIC_URL.startsWith('https://');

  router.use((_req, res, next) => {
    if (!graph) {
      res.status(503).json({ error: 'sign_in_not_configured' });
      return;
    }
    next();
  });

  router.get('/login', async (req, res) => {
    const opener = typeof req.query.opener === 'string' ? req.query.opener : '';
    const requestId = typeof req.query.rid === 'string' ? req.query.rid.slice(0, 64) : '';
    if (!opener || !isAllowedOpener(opener, config)) {
      res.status(400).json({ error: 'invalid_opener_origin', opener });
      return;
    }
    if (!requestId) {
      res.status(400).json({ error: 'missing_request_id' });
      return;
    }
    try {
      const state = randomToken();
      const nonce = randomToken();
      const codeVerifier = randomToken(48);
      stores.transactions.set(state, { codeVerifier, nonce, openerOrigin: opener, requestId });
      // Login-CSRF defence: only the browser that started this flow holds the cookie.
      res.cookie(PRE_AUTH_COOKIE, state, { httpOnly: true, sameSite: 'lax', secure: secureCookie, maxAge: 10 * 60_000, path: '/auth' });
      res.redirect(await graph!.authUrl({ state, nonce, codeChallenge: sha256(codeVerifier) }));
    } catch (err) {
      logger.error({ err: (err as Error).message }, 'auth/login failed');
      res.status(500).json({ error: 'auth_login_failed' });
    }
  });

  router.get('/callback', async (req, res) => {
    const state = typeof req.query.state === 'string' ? req.query.state : '';
    const cookieState = readCookie(req.headers.cookie, PRE_AUTH_COOKIE);
    if (!state || !cookieState || !timingSafeEqualStr(state, cookieState)) {
      res.status(400).json({ error: 'state_mismatch' });
      return;
    }
    const tx = stores.transactions.take(state);
    if (!tx) {
      res.status(400).json({ error: 'invalid_or_expired_state' });
      return;
    }
    res.clearCookie(PRE_AUTH_COOKIE, { path: '/auth' });

    const send = (payload: Omit<Parameters<typeof buildCallbackPage>[1], 'type' | 'requestId'>) => {
      const page = buildCallbackPage(tx.openerOrigin, { type: AUTH_MESSAGE_TYPE, requestId: tx.requestId, ...payload });
      res.set(page.headers).status(200).send(page.html);
    };

    const oauthError = typeof req.query.error === 'string' ? req.query.error : '';
    if (oauthError) return send({ ok: false, error: oauthError });
    const code = typeof req.query.code === 'string' ? req.query.code : '';
    if (!code) return send({ ok: false, error: 'missing_code' });

    try {
      const account = await graph!.redeem({ code, codeVerifier: tx.codeVerifier });
      if (account.nonce !== tx.nonce) throw new Error('id token nonce mismatch');
      const sessionToken = randomToken();
      stores.sessions.set(sha256(sessionToken), {
        homeAccountId: account.homeAccountId,
        displayName: account.displayName,
        userPrincipalName: account.userPrincipalName,
      });
      const handleCode = randomToken();
      stores.handleCodes.set(handleCode, sessionToken);
      send({ ok: true, handleCode });
    } catch (err) {
      logger.error({ err: (err as Error).message }, 'auth/callback failed after valid state');
      send({ ok: false, error: 'sign_in_failed' });
    }
  });

  router.post('/exchange', express.json({ limit: '2kb' }), (req, res) => {
    const handleCode = typeof req.body?.handleCode === 'string' ? req.body.handleCode : '';
    const sessionToken = handleCode ? stores.handleCodes.take(handleCode) : undefined;
    if (!sessionToken) {
      res.status(400).json({ error: 'invalid_or_expired_handle_code' });
      return;
    }
    res.json({ sessionToken });
  });

  router.get('/me', requireSession(stores), (req: AuthedRequest, res) => {
    res.json({ displayName: req.session?.displayName, userPrincipalName: req.session?.userPrincipalName });
  });

  router.post('/logout', requireSession(stores), (req: AuthedRequest, res) => {
    if (req.sessionKey) stores.sessions.delete(req.sessionKey);
    res.json({ ok: true });
  });

  return router;
}
