// Probes 1–4: everything that crosses the iframe boundary or goes through
// the relay. Popups must be opened synchronously inside a click handler, so
// each probe that needs one is split into a sync "open" and an async "run".
import { requestParams, type ProbeResult } from '@vcrm-sync/shared';
import { StepLog } from './runner';

export const AUTH_MESSAGE_TYPE = 'vcrm-sync:auth';
type FetchFn = typeof fetch;
const f = (fetchFn?: FetchFn): FetchFn => fetchFn ?? ((...a: Parameters<typeof fetch>) => fetch(...a));
const trimSlash = (u: string) => u.replace(/\/$/, '');

/* ---------- 1 · iframe ---------- */

/** Sync part, call from the click handler: can this frame open a popup at all? */
export function tryOpenBlankPopup(): boolean {
  try {
    const w = window.open('about:blank', 'vcrm-probe-popup', 'width=200,height=120');
    if (!w) return false;
    w.close();
    return true;
  } catch {
    return false;
  }
}

function storageWorks(kind: 'localStorage' | 'sessionStorage'): string {
  try {
    const s = window[kind];
    s.setItem('vcrm-probe', '1');
    s.removeItem('vcrm-probe');
    return 'available';
  } catch (err) {
    return `throws (${(err as Error).name})`;
  }
}

export async function runIframeProbe(input: { relayUrl: string; popupOpened: boolean; fetchFn?: FetchFn }): Promise<ProbeResult> {
  const log = new StepLog();
  const inFrame = window.self !== window.top;
  log.record('runs inside an iframe', inFrame, inFrame ? 'yes' : 'no (standalone dev mode)');
  log.record('window.origin', window.origin !== 'null', `"${window.origin}"${window.origin === 'null' ? ' — opaque origin: sandbox lacks allow-same-origin' : ''}`);
  log.record('localStorage', storageWorks('localStorage') === 'available', storageWorks('localStorage'));
  log.record('sessionStorage', storageWorks('sessionStorage') === 'available', storageWorks('sessionStorage'));
  log.record('document.referrer', Boolean(document.referrer), document.referrer ? new URL(document.referrer).origin : '(empty)');
  log.record('can open a popup from a click', input.popupOpened, input.popupOpened ? 'window.open returned a window' : 'blocked: sandbox may lack allow-popups');
  log.record('crypto.subtle (secure context)', Boolean(globalThis.crypto?.subtle), window.isSecureContext ? 'secure context' : 'not a secure context');
  await log.step(
    'relay sees Origin header',
    async () => {
      const res = await f(input.fetchFn)(`${trimSlash(input.relayUrl)}/probe/echo`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return (await res.json()) as { origin: string | null; allowedAsOpener: boolean; secFetchSite: string | null };
    },
    (b) => `Origin: ${JSON.stringify(b.origin)} · sec-fetch-site: ${b.secFetchSite} · allowed by relay: ${b.allowedAsOpener}`,
  );
  // Only popups and the relay call are blockers; storage loss is a design input, not a blocker.
  return log.result('iframe', `origin ${JSON.stringify(window.origin)}, popup ${input.popupOpened ? 'allowed' : 'blocked'}`, [
    'can open a popup from a click',
    'relay sees Origin header',
  ]);
}

/* ---------- 2 · sign-in ---------- */

export interface AuthMessage {
  type: string;
  ok: boolean;
  requestId?: string;
  handleCode?: string;
  error?: string;
}

/** Accept only our message, from our popup, from the relay's origin, for this request. */
export function isAuthMessageFor(event: MessageEvent, relayOrigin: string, popup: Window | null, requestId: string): event is MessageEvent<AuthMessage> {
  if (event.origin !== relayOrigin) return false;
  if (popup && event.source !== popup) return false;
  const d = event.data as AuthMessage | null;
  return Boolean(d && typeof d === 'object' && d.type === AUTH_MESSAGE_TYPE && d.requestId === requestId);
}

export function openSignInPopup(relayUrl: string): { popup: Window | null; requestId: string } {
  const requestId = crypto.getRandomValues(new Uint32Array(4)).join('-');
  const url = `${trimSlash(relayUrl)}/auth/login?opener=${encodeURIComponent(window.origin)}&rid=${encodeURIComponent(requestId)}`;
  const popup = window.open(url, 'vcrm-signin', 'width=520,height=680');
  return { popup, requestId };
}

export function waitForAuthMessage(relayUrl: string, popup: Window | null, requestId: string, timeoutMs = 180_000): Promise<AuthMessage> {
  const relayOrigin = new URL(relayUrl).origin;
  return new Promise((resolve, reject) => {
    const done = (fn: () => void) => {
      window.removeEventListener('message', onMessage);
      clearInterval(poll);
      clearTimeout(timer);
      fn();
    };
    const onMessage = (event: MessageEvent) => {
      if (isAuthMessageFor(event, relayOrigin, popup, requestId)) done(() => resolve(event.data));
    };
    window.addEventListener('message', onMessage);
    const poll = setInterval(() => {
      if (popup?.closed) done(() => reject(new Error('Sign-in window was closed before it finished')));
    }, 500);
    const timer = setTimeout(() => done(() => reject(new Error('Sign-in timed out after 3 minutes'))), timeoutMs);
  });
}

export async function runSignInProbe(input: {
  relayUrl: string;
  popup: Window | null;
  requestId: string;
  fetchFn?: FetchFn;
}): Promise<{ result: ProbeResult; sessionToken?: string }> {
  const log = new StepLog();
  const relay = trimSlash(input.relayUrl);
  log.record('popup opened', Boolean(input.popup), input.popup ? 'yes' : 'window.open returned null (popup blocked)');
  let sessionToken: string | undefined;
  if (input.popup) {
    const msg = await log.step('handle code received by postMessage', () => waitForAuthMessage(relay, input.popup, input.requestId), (m) =>
      m.ok ? 'ok, one-time handle code received' : `relay reported: ${m.error}`,
    );
    if (msg?.ok && msg.handleCode) {
      const ex = await log.step('handle code exchanged for a bearer token', async () => {
        const res = await f(input.fetchFn)(`${relay}/auth/exchange`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ handleCode: msg.handleCode }),
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return (await res.json()) as { sessionToken: string };
      });
      sessionToken = ex?.sessionToken;
      if (sessionToken) {
        await log.step(
          'bearer token works (/auth/me)',
          async () => {
            const res = await f(input.fetchFn)(`${relay}/auth/me`, { headers: { Authorization: `Bearer ${sessionToken}` } });
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            return (await res.json()) as { displayName?: string };
          },
          (me) => `signed in as ${me.displayName ?? '(no name)'}`,
        );
      }
    } else if (msg && !msg.ok) {
      log.record('sign-in succeeded', false, msg.error ?? 'unknown error');
    }
  }
  return {
    result: log.result('signin', sessionToken ? 'popup sign-in works from this frame' : 'popup sign-in did not complete', ['popup opened']),
    sessionToken,
  };
}

/* ---------- 3 · Graph ---------- */

async function sha256Hex(buf: ArrayBuffer): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', buf);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

export async function runGraphProbe(input: { relayUrl: string; sessionToken: string; link: string; fetchFn?: FetchFn }): Promise<ProbeResult> {
  const log = new StepLog();
  const relay = trimSlash(input.relayUrl);
  const auth = { Authorization: `Bearer ${input.sessionToken}` };
  const item = await log.step(
    'sharing link resolves (/shares → driveItem)',
    async () => {
      const res = await f(input.fetchFn)(`${relay}/sp/resolve`, {
        method: 'POST',
        headers: { ...auth, 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: input.link }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(`HTTP ${res.status}: ${body.error}${body.upstreamStatus ? ` (Graph ${body.upstreamStatus})` : ''}`);
      return body as { id: string; driveId: string; name: string; size: number; createdDateTime?: string; lastModifiedDateTime?: string };
    },
    (i) => `${i.name} · ${i.size} bytes · created ${i.createdDateTime} · modified ${i.lastModifiedDateTime}`,
  );
  if (item) {
    const q = `driveId=${encodeURIComponent(item.driveId)}&itemId=${encodeURIComponent(item.id)}`;
    await log.step(
      'version history readable',
      async () => {
        const res = await f(input.fetchFn)(`${relay}/sp/versions?${q}`, { headers: auth });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return ((await res.json()) as { versions: { id: string; lastModifiedDateTime: string }[] }).versions;
      },
      (v) => `${v.length} version(s): ${v.slice(0, 5).map((x) => `${x.id} @ ${x.lastModifiedDateTime}`).join(', ')}`,
    );
    await log.step(
      'file downloads through the relay',
      async () => {
        const res = await f(input.fetchFn)(`${relay}/sp/download?${q}`, { headers: auth });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const buf = await res.arrayBuffer();
        return { bytes: buf.byteLength, sha: await sha256Hex(buf) };
      },
      (d) => `${d.bytes} bytes · sha256 ${d.sha.slice(0, 16)}…`,
    );
  }
  return log.result('graph', item ? `resolved ${item.name}` : 'sharing link did not resolve', ['sharing link resolves (/shares → driveItem)']);
}

/** Check 3 with a pasted Graph Explorer token, straight to Microsoft Graph from this page (DEC-097): no relay, no sign-in. */
export async function runGraphDirectProbe(input: { token: string; link: string; fetchFn?: FetchFn }): Promise<ProbeResult> {
  const log = new StepLog();
  const { resolveLink, downloadFile } = await import('../source/sharepoint');
  const auth = { kind: 'token' as const, token: input.token };
  const me = await log.step(
    `Graph answers this page (${location.origin}) with the pasted token`,
    async () => {
      let res: Response;
      try {
        res = await f(input.fetchFn)('https://graph.microsoft.com/v1.0/me?$select=userPrincipalName', { headers: { Authorization: `Bearer ${input.token}` } });
      } catch (err) {
        throw directFailure('graph.microsoft.com', err);
      }
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return ((await res.json()) as { userPrincipalName?: string }).userPrincipalName ?? '';
    },
    (u) => `signed in as ${u}`,
  );
  let file: Awaited<ReturnType<typeof resolveLink>> | undefined;
  if (me !== undefined) {
    file = await log.step('sharing link resolves (/shares → driveItem), directly', () => resolveLink(undefined, auth, input.link, input.fetchFn), (i) => `${i.name} · ${i.size} bytes · modified ${i.lastModified}`);
    if (file) {
      const it = file;
      await log.step('file downloads from SharePoint, directly', async () => {
        const buf = await downloadFile(undefined, auth, it, input.fetchFn);
        return { bytes: buf.byteLength, sha: await sha256Hex(buf) };
      }, (d) => `${d.bytes} bytes · sha256 ${d.sha.slice(0, 16)}…`);
    }
  }
  return log.result('graph', file ? `resolved ${file.name} (direct)` : me === undefined ? 'Graph not reachable from this page, or the token was rejected' : 'sharing link did not resolve', [`Graph answers this page (${location.origin}) with the pasted token`]);
}

/* ---------- 4 · Open WebUI ---------- */

const PROBE_SCHEMA = {
  name: 'probe_answer',
  strict: true,
  schema: {
    type: 'object',
    properties: { answer: { type: 'string' } },
    required: ['answer'],
    additionalProperties: false,
  },
};

/** What a failed direct call most likely means, for the run report (DEC-097). */
const directFailure = (target: string, err: unknown) =>
  new Error(`${(err as Error).message}: the browser could not reach ${target} from ${location.origin}. Likely CORS (allow ${location.origin}), a certificate this browser does not trust, or http called from an https page.`);

/**
 * Check 4. Direct (DEC-097, `directUrl` set): this page calls Open WebUI itself, which proves its CORS allows the hub's
 * origin. Otherwise through the relay's /llm routes, as before.
 */
export async function runOpenWebUiProbe(input: { relayUrl: string; directUrl?: string; userKey: string; models: string[]; fetchFn?: FetchFn }): Promise<ProbeResult> {
  const log = new StepLog();
  const direct = input.directUrl ? trimSlash(input.directUrl) : '';
  const relay = trimSlash(input.relayUrl);
  const headers: Record<string, string> = direct ? { Authorization: `Bearer ${input.userKey}`, 'Content-Type': 'application/json' } : { 'X-OpenWebUI-Key': input.userKey, 'Content-Type': 'application/json' };
  const at = (path: 'models' | 'chat') => (direct ? `${direct}/${path === 'models' ? 'api/models' : 'api/chat/completions'}` : `${relay}/llm/${path}`);
  const send = async (url: string, init: RequestInit) => {
    try {
      return await f(input.fetchFn)(url, init);
    } catch (err) {
      throw direct ? directFailure(direct, err) : err;
    }
  };
  const listed = await log.step(
    direct ? `models listed with the user key, directly from ${location.origin}` : 'models listed with the user key',
    async () => {
      const res = await send(at('models'), { headers });
      if (!res.ok) throw new Error(`HTTP ${res.status}: ${(await res.text()).slice(0, 200)}`);
      return ((await res.json()) as { data?: { id: string }[] }).data?.map((m) => m.id) ?? [];
    },
    (ids) => `${ids.length} model(s): ${ids.slice(0, 12).join(', ')}`,
  );
  const targets = input.models.length ? input.models : (listed ?? []).slice(0, 3);
  for (const model of targets) {
    const started = performance.now();
    await log.step(
      `json_schema accepted · ${model}`,
      async () => {
        const res = await send(at('chat'), {
          method: 'POST',
          headers,
          body: JSON.stringify({
            model,
            messages: [{ role: 'user', content: 'Return JSON with answer set to the word ok.' }],
            response_format: { type: 'json_schema', json_schema: PROBE_SCHEMA },
            // Token parameter and temperature per model family, as req2ado proved them in production (F-2).
            ...requestParams(model, 200),
          }),
        });
        const text = await res.text();
        // Open WebUI's own refusals come back as 400 with only {detail}.
        if (!res.ok) throw new Error(`HTTP ${res.status}: ${text.slice(0, 300)}`);
        const content = (JSON.parse(text) as { choices?: { message?: { content?: string } }[] }).choices?.[0]?.message?.content ?? '';
        const parsed = JSON.parse(content) as { answer?: unknown };
        if (typeof parsed.answer !== 'string') throw new Error(`schema not honoured: ${content.slice(0, 200)}`);
        return parsed.answer;
      },
      (a) => `answer="${a}" in ${Math.round(performance.now() - started)} ms`,
    );
  }
  const listStep = direct ? `models listed with the user key, directly from ${location.origin}` : 'models listed with the user key';
  return log.result('openwebui', listed ? `${targets.length} model(s) tried${direct ? ' (direct)' : ''}` : direct ? 'Open WebUI not reachable from this page, or the key was rejected' : 'key or relay rejected', [listStep]);
}
