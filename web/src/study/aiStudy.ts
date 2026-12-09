// AI structure detection from the browser (task 5, DEC-083). Two ways to Open WebUI, with the user's own key, which
// is kept encrypted in this browser and never logged:
// - direct (DEC-097, inside ADO and wherever OPENWEBUI_URL is set): the browser calls Open WebUI over HTTPS; its
//   CORS allows this page's origin. The allowed models, the timeout and the cancel are applied here;
// - through the relay's /llm routes (the standalone variant with only a relay set), as before.
import { cellStudyMessages, checkCellAnswer, checkStudy, parseCellAnswer, parseStudyAnswer, requestParams, studyMessages, type CellDraft, type CellStudyField, type CheckedStudy, type SheetGrid, type StudyField } from '@vcrm-sync/shared';

export type AiRoute = { kind: 'direct'; url: string; allowed: string[] } | { kind: 'relay'; relayUrl: string };

export interface LlmSession {
  route: AiRoute;
  key: string;
}

/** Where a route's settings are kept: one entry per Open WebUI (direct) or per relay. */
export const routeScope = (r: AiRoute) => (r.kind === 'direct' ? r.url : r.relayUrl);
/** The longest a model may take to answer, as the relay allows (LLM_REQUEST_TIMEOUT_MS). */
export const DIRECT_TIMEOUT_MS = 120_000;

const trim = (u: string) => u.replace(/\/+$/, '');
const DIRECT_PATH: Record<string, string> = { models: 'api/models', chat: 'api/chat/completions' };

/** The cause and the fix, in plain words, for a failed call to Open WebUI (direct or through the relay). */
export function explainLlmError(status: number, body: string, route: AiRoute['kind'] = 'relay'): string {
  const code = /"error"\s*:\s*"([a-z_]+)"/.exec(body)?.[1];
  if (code === 'llm_not_configured') return 'AI is not set up on the relay. Ask your administrator to set the Open WebUI address.';
  if (status === 401 || code === 'missing_openwebui_key') return 'Open WebUI did not accept the key. Check the key in Open WebUI under Settings, Account, API keys.';
  if (code === 'model_not_allowed') return 'This model is not allowed here. Choose another model.';
  if (code === 'openwebui_timeout' || status === 504) return 'The model took too long to answer. Try again, or choose a faster model.';
  if (code === 'openwebui_unreachable' || status === 502) return route === 'direct' ? 'Open WebUI could not reach the model. Try again later.' : 'Open WebUI could not be reached from the relay. Try again later.';
  if (status === 429) return 'Open WebUI is limiting requests right now. Wait a minute, then try again.';
  if (status === 400) return 'Open WebUI refused the request for this model. Choose another model, or try again.';
  return `The AI request failed (${status}). Try again; if it keeps failing, give your administrator this code.`;
}

/** A failed network call to Open WebUI itself: unreachable, or refused by the browser (CORS, a certificate, http from https). */
export const DIRECT_UNREACHABLE = 'Open WebUI could not be reached from this page. Check the network connection. If it keeps failing, your administrator should check that Open WebUI allows this page (its CORS setting) and uses HTTPS.';

async function call<T>(s: LlmSession, path: 'models' | 'chat', init: RequestInit = {}): Promise<T> {
  const { route } = s;
  let res: Response;
  if (route.kind === 'direct') {
    // One controller for the user's cancel and the time limit (AbortSignal.any is newer than the browsers targeted).
    const stop = new AbortController();
    let timedOut = false;
    const timer = setTimeout(() => { timedOut = true; stop.abort(); }, DIRECT_TIMEOUT_MS);
    const onCancel = () => stop.abort();
    init.signal?.addEventListener('abort', onCancel);
    try {
      res = await fetch(`${route.url}/${DIRECT_PATH[path]}`, { ...init, signal: stop.signal, headers: { Authorization: `Bearer ${s.key}`, 'Content-Type': 'application/json', ...(init.headers ?? {}) } });
    } catch (err) {
      if (init.signal?.aborted) throw err; // the user's cancel
      if (timedOut) throw new Error(explainLlmError(504, '', 'direct'));
      throw new Error(DIRECT_UNREACHABLE);
    } finally {
      clearTimeout(timer);
      init.signal?.removeEventListener('abort', onCancel);
    }
  } else {
    try {
      res = await fetch(`${trim(route.relayUrl)}/llm/${path}`, { ...init, headers: { 'X-OpenWebUI-Key': s.key, 'Content-Type': 'application/json', ...(init.headers ?? {}) } });
    } catch (err) {
      if ((err as Error).name === 'AbortError') throw err;
      throw new Error('The relay could not be reached. Check the network connection, then try again.');
    }
  }
  const text = await res.text();
  if (!res.ok) throw new Error(explainLlmError(res.status, text, route.kind));
  return JSON.parse(text) as T;
}

/**
 * Whether the relay has AI set up, from its keyless status route. An older
 * relay without the route, or no answer, is unknown, and the panel is offered.
 */
export async function relayHasAi(relayUrl: string): Promise<boolean | 'unknown'> {
  return (await relayAi(relayUrl)).configured;
}

/** Whether the relay has AI, and the address people open Open WebUI at (to create their key; DEC-090). Only http(s) addresses are kept. */
export async function relayAi(relayUrl: string): Promise<{ configured: boolean | 'unknown'; url?: string }> {
  try {
    const res = await fetch(`${trim(relayUrl)}/llm/status`);
    if (!res.ok) return { configured: 'unknown' };
    const body = (await res.json()) as { configured?: unknown; url?: unknown };
    const configured = typeof body.configured === 'boolean' ? body.configured : 'unknown';
    return typeof body.url === 'string' && /^https?:\/\//i.test(body.url) ? { configured, url: body.url } : { configured };
  } catch {
    return { configured: 'unknown' };
  }
}

/** Direct when an Open WebUI address is set (DEC-097), else through the relay if there is one, else none. */
export function aiRouteFor(config: { openWebUiUrl: string; allowedModels: string[] }, relayUrl?: string): AiRoute | null {
  if (config.openWebUiUrl) return { kind: 'direct', url: config.openWebUiUrl, allowed: config.allowedModels };
  return relayUrl ? { kind: 'relay', relayUrl } : null;
}

export async function listModels(s: LlmSession): Promise<string[]> {
  const r = await call<{ data?: { id: string }[] }>(s, 'models');
  const ids = (r.data ?? []).map((m) => m.id);
  // Direct: the allowed models are applied here, as the relay does (LLM_ALLOWED_MODELS).
  const allowed = s.route.kind === 'direct' ? s.route.allowed : [];
  return (allowed.length ? ids.filter((m) => allowed.includes(m)) : ids).sort();
}

export interface StudyResult extends CheckedStudy {
  model: string;
  seconds: number;
}

/** Asks the model to read the sheet's layout, then keeps only what holds against the whole sheet. */
export async function runStudy(s: LlmSession, model: string, grid: SheetGrid, fields: StudyField[], idField: string, signal?: AbortSignal): Promise<StudyResult> {
  const started = Date.now();
  const idName = fields.find((f) => f.referenceName === idField)?.name ?? idField;
  if (s.route.kind === 'direct' && s.route.allowed.length && !s.route.allowed.includes(model)) throw new Error(explainLlmError(400, '{"error":"model_not_allowed"}', 'direct'));
  const r = await call<{ choices?: { message?: { content?: string } }[] }>(s, 'chat', {
    method: 'POST',
    signal,
    body: JSON.stringify({ model, messages: studyMessages(grid, fields, idName), ...requestParams(model, 4000), stream: false }),
  });
  const text = r.choices?.[0]?.message?.content ?? '';
  const checked = checkStudy(parseStudyAnswer(text), grid, fields, idField);
  return { ...checked, model, seconds: Math.round((Date.now() - started) / 1000) };
}

/**
 * AI drafts readings for one field's unsettled cells (DEC-103): only the field's name, its TFS values, its dictionary
 * codes and the distinct cell texts are sent. Every draft is checked against the field's list and waits for review.
 */
export async function runCellStudy(s: LlmSession, model: string, field: CellStudyField, cells: string[], signal?: AbortSignal): Promise<CellDraft[]> {
  if (s.route.kind === 'direct' && s.route.allowed.length && !s.route.allowed.includes(model)) throw new Error(explainLlmError(400, '{"error":"model_not_allowed"}', 'direct'));
  const r = await call<{ choices?: { message?: { content?: string } }[] }>(s, 'chat', {
    method: 'POST',
    signal,
    body: JSON.stringify({ model, messages: cellStudyMessages(field, cells), ...requestParams(model, 4000), stream: false }),
  });
  return checkCellAnswer(parseCellAnswer(r.choices?.[0]?.message?.content ?? ''), field, cells);
}
