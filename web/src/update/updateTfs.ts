// Updating TFS from the comparison (DEC-084, DEC-085). The only write path to
// ADO in the product: one JSON Patch per work item, which first tests that the
// revision is still the one that was compared, then writes the chosen fields
// and a history note. A work item changed since the comparison is refused by
// ADO and reported, never overwritten. Items are written one at a time, so the
// progress is exact and a failure affects only its own item.
import { AdoHttpError, AdoNetworkError, adoErrorCode, type AdoRest } from '../probe/adoRest';
import type { FieldWrite } from '../workspace/model';
import { inFlight } from '../compare/retrieve';

export interface UpdateItem {
  key: string;
  workItem: number;
  /** The revision the comparison read. */
  rev: number;
  writes: FieldWrite[];
}

export type UpdateOutcome =
  | { kind: 'updated'; from: number; to: number }
  | { kind: 'changed'; compared: number; now?: number }
  /** Sent, but ADO's answer never came (no response, or a gateway 502/503/504); never retried by itself. */
  | { kind: 'unconfirmed'; reason: string }
  /** rule: TFS's rules refused a value (the ALM team's); checked: refused by the dry run, so never sent (DEC-100). */
  | { kind: 'failed'; reason: string; rule?: boolean; checked?: boolean };

const WIT_API = '7.0';

/** The history note each updated work item gets. */
export function historyNote(fileName: string, comparedAt: string, fields: string[]): string {
  const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  return `Updated by VCRM Sync from the customer file ${esc(fileName)} (compared ${esc(comparedAt)}). Fields: ${esc(fields.join(', '))}.`;
}

export function patchFor(item: UpdateItem, note: string): unknown[] {
  return [
    { op: 'test', path: '/rev', value: item.rev },
    ...item.writes.map((w) => ({ op: 'add', path: `/fields/${w.field}`, value: w.value })),
    { op: 'add', path: '/fields/System.History', value: note },
  ];
}

// ADO answers a failed "test /rev" with a conflict or a precondition failure; older servers with 400 and a TF code.
const isRevConflict = (err: AdoHttpError) => err.status === 409 || err.status === 412 || (err.status === 400 && /TF26071|VS403351|\btest\b.*\brev\b|\brev\b.*\bfail/i.test(err.body));

/**
 * Azure DevOps could not be reached: the request got no answer (AdoNetworkError; a bug in our own code is not this), or a gateway in between (the relay, a proxy) said
 * ADO did not answer (502, 503, 504). Not an answer from ADO about the work item.
 */
export const isUnreachable = (err: unknown) => err instanceof AdoNetworkError || (err instanceof AdoHttpError && [502, 503, 504].includes(err.status));

function failureText(err: unknown, fields: string[] = []): string {
  if (isUnreachable(err)) return `Azure DevOps could not be reached.${err instanceof AdoHttpError ? ` (${adoErrorCode(err)})` : ''}`;
  if (!(err instanceof AdoHttpError)) return (err as Error).message;
  const code = `(${adoErrorCode(err)})`;
  if (err.status === 401) return `Azure DevOps did not accept your sign-in. ${code}`;
  if (err.status === 403) return `You do not have permission to edit this work item. ${code}`;
  if (err.status === 404) return `The work item no longer exists or you cannot see it. ${code}`;
  if (err.status === 400 && fields.length) return `TFS's rules refuse the value of ${fields.join(', ')}. Nothing was written. ${code}`;
  if (err.status === 400) return `Azure DevOps refused a value, for example one its rules do not allow. Nothing was written. ${code}`;
  return `Azure DevOps could not update it. ${code}`;
}

export type CheckOutcome =
  | { kind: 'ok' }
  | { kind: 'changed'; compared: number; now?: number }
  /** rule: TFS's process rules or lists refused a value, something the ALM team owns; otherwise access. */
  | { kind: 'refused'; reason: string; rule: boolean; fields: string[] }
  /** TFS could not be reached, so the item was not checked at all (not a refusal); checking again may pass. */
  | { kind: 'unreachable'; reason: string };

/**
 * The fields ADO's rule check refused (RuleValidationErrors), by the name people know: the field name from ADO's own
 * message ("Rule Error for field Verification Level"), else the reference name. Empty when it names none.
 */
export function ruleFields(body: string): string[] {
  try {
    const errs = (JSON.parse(body) as { customProperties?: { RuleValidationErrors?: { fieldReferenceName?: string; errorMessage?: string }[] } }).customProperties?.RuleValidationErrors ?? [];
    const names = errs.map((e) => /for field (.+?)\.(?: Error code|$)/.exec(e.errorMessage ?? '')?.[1]?.trim() || e.fieldReferenceName).filter((f): f is string => !!f);
    return [...new Set(names)];
  } catch {
    return [];
  }
}

/** A 400 is a refusal by TFS's rules only when ADO says so (RuleValidationException, TF401320); other 400s are not the ALM team's. */
const isRuleError = (err: unknown): err is AdoHttpError => err instanceof AdoHttpError && err.status === 400 && (ruleFields(err.body).length > 0 || /RuleValidationException|TF401320/.test(err.body));

const currentRev = (ado: AdoRest, id: number) =>
  ado.get<{ rev?: number }>(`_apis/wit/workitems/${id}?fields=System.Rev&api-version=${WIT_API}`).then((w) => w.rev).catch(() => undefined);

/**
 * ADO's dry run (DEC-100): the same JSON Patch with validateOnly=true. ADO applies every rule of the process (required
 * by state, lists, read-only) and the "test /rev", and saves nothing. Read-only: no history note, no revision.
 */
export async function checkOne(ado: AdoRest, item: UpdateItem, note: string): Promise<CheckOutcome> {
  try {
    await ado.send('PATCH', `_apis/wit/workitems/${item.workItem}?validateOnly=true&api-version=${WIT_API}`, patchFor(item, note), 'application/json-patch+json');
    return { kind: 'ok' };
  } catch (err) {
    if (err instanceof AdoHttpError && isRevConflict(err)) return { kind: 'changed', compared: item.rev, now: await currentRev(ado, item.workItem) };
    if (isUnreachable(err)) return { kind: 'unreachable', reason: failureText(err) };
    const rule = isRuleError(err);
    const fields = rule ? ruleFields(err.body) : [];
    return { kind: 'refused', reason: failureText(err, fields), rule, fields };
  }
}

/**
 * Checks the items with ADO's dry run, a few at a time (it saves nothing, so order does not matter; performance review
 * #5), reporting each outcome as it lands. Cancelling starts no further check.
 */
export async function checkAll(ado: AdoRest, items: UpdateItem[], note: (item: UpdateItem) => string, onOutcome: (key: string, o: CheckOutcome, done: number) => void, signal?: AbortSignal): Promise<void> {
  let done = 0;
  await inFlight(items.map((item) => async () => {
    if (signal?.aborted) return;
    const o = await checkOne(ado, item, note(item));
    if (!signal?.aborted) onOutcome(item.key, o, ++done); // an answer after the cancel is not reported
  }));
}

export async function updateOne(ado: AdoRest, item: UpdateItem, note: string): Promise<UpdateOutcome> {
  try {
    const out = await ado.send<{ rev?: number }>('PATCH', `_apis/wit/workitems/${item.workItem}?api-version=${WIT_API}`, patchFor(item, note), 'application/json-patch+json');
    return { kind: 'updated', from: item.rev, to: out?.rev ?? item.rev + 1 };
  } catch (err) {
    if (err instanceof AdoHttpError && isRevConflict(err)) {
      return { kind: 'changed', compared: item.rev, now: await currentRev(ado, item.workItem) };
    }
    // The request may have been saved before its answer was lost.
    if (isUnreachable(err)) return { kind: 'unconfirmed', reason: `TFS did not confirm the update, so it may or may not have saved it.${err instanceof AdoHttpError ? ` (${adoErrorCode(err)})` : ''}` };
    const rule = isRuleError(err);
    return { kind: 'failed', reason: failureText(err, rule ? ruleFields(err.body) : []), ...(rule ? { rule } : {}) };
  }
}

/** Updates the items one by one, reporting each outcome as it lands. Stops early only when cancelled. */
export async function updateAll(ado: AdoRest, items: UpdateItem[], note: (item: UpdateItem) => string, onOutcome: (key: string, o: UpdateOutcome, done: number) => void, signal?: AbortSignal): Promise<void> {
  let done = 0;
  for (const item of items) {
    if (signal?.aborted) return;
    const o = await updateOne(ado, item, note(item));
    onOutcome(item.key, o, ++done);
  }
}
