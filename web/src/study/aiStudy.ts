// AI structure detection from the browser (task 5, DEC-083): the relay's
// /llm routes forward to Open WebUI with the user's own key, which lives only
// in this session's memory and is never saved or logged.
import { checkStudy, parseStudyAnswer, requestParams, studyMessages, type CheckedStudy, type SheetGrid, type StudyField } from '@vcrm-sync/shared';

export interface LlmSession {
  relayUrl: string;
  key: string;
}

const url = (s: LlmSession, path: string) => `${s.relayUrl.replace(/\/+$/, '')}/llm/${path}`;

/** The cause and the fix, in plain words, for a failed call to the relay or Open WebUI. */
export function explainLlmError(status: number, body: string): string {
  const code = /"error"\s*:\s*"([a-z_]+)"/.exec(body)?.[1];
  if (code === 'llm_not_configured') return 'AI is not set up on the relay. Ask your administrator to set the Open WebUI address.';
  if (status === 401 || code === 'missing_openwebui_key') return 'Open WebUI did not accept the key. Check the key in Open WebUI under Settings, Account, API keys.';
  if (code === 'model_not_allowed') return 'This model is not allowed here. Choose another model.';
  if (code === 'openwebui_timeout' || status === 504) return 'The model took too long to answer. Try again, or choose a faster model.';
  if (code === 'openwebui_unreachable' || status === 502) return 'Open WebUI could not be reached from the relay. Try again later.';
  if (status === 429) return 'Open WebUI is limiting requests right now. Wait a minute, then try again.';
  if (status === 400) return 'Open WebUI refused the request for this model. Choose another model, or try again.';
  return `The AI request failed (${status}). Try again; if it keeps failing, give your administrator this code.`;
}

async function call<T>(s: LlmSession, path: string, init: RequestInit = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url(s, path), { ...init, headers: { 'X-OpenWebUI-Key': s.key, 'Content-Type': 'application/json', ...(init.headers ?? {}) } });
  } catch (err) {
    if ((err as Error).name === 'AbortError') throw err;
    throw new Error('The relay could not be reached. Check the network connection, then try again.');
  }
  const text = await res.text();
  if (!res.ok) throw new Error(explainLlmError(res.status, text));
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
    const res = await fetch(url({ relayUrl, key: '' }, 'status'));
    if (!res.ok) return { configured: 'unknown' };
    const body = (await res.json()) as { configured?: unknown; url?: unknown };
    const configured = typeof body.configured === 'boolean' ? body.configured : 'unknown';
    return typeof body.url === 'string' && /^https?:\/\//i.test(body.url) ? { configured, url: body.url } : { configured };
  } catch {
    return { configured: 'unknown' };
  }
}

export async function listModels(s: LlmSession): Promise<string[]> {
  const r = await call<{ data?: { id: string }[] }>(s, 'models');
  return (r.data ?? []).map((m) => m.id).sort();
}

export interface StudyResult extends CheckedStudy {
  model: string;
  seconds: number;
}

/** Asks the model to read the sheet's layout, then keeps only what holds against the whole sheet. */
export async function runStudy(s: LlmSession, model: string, grid: SheetGrid, fields: StudyField[], idField: string, signal?: AbortSignal): Promise<StudyResult> {
  const started = Date.now();
  const idName = fields.find((f) => f.referenceName === idField)?.name ?? idField;
  const r = await call<{ choices?: { message?: { content?: string } }[] }>(s, 'chat', {
    method: 'POST',
    signal,
    body: JSON.stringify({ model, messages: studyMessages(grid, fields, idName), ...requestParams(model, 4000) }),
  });
  const text = r.choices?.[0]?.message?.content ?? '';
  const checked = checkStudy(parseStudyAnswer(text), grid, fields, idField);
  return { ...checked, model, seconds: Math.round((Date.now() - started) / 1000) };
}
