// Updating TFS from the comparison (DEC-084, DEC-085). The only write path to
// ADO in the product: one JSON Patch per work item, which first tests that the
// revision is still the one that was compared, then writes the chosen fields
// and a history note. A work item changed since the comparison is refused by
// ADO and reported, never overwritten. Items are written one at a time, so the
// progress is exact and a failure affects only its own item.
import { AdoHttpError, adoErrorCode, type AdoRest } from '../probe/adoRest';
import type { FieldWrite } from '../workspace/model';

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
  | { kind: 'failed'; reason: string };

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

function failureText(err: unknown): string {
  if (!(err instanceof AdoHttpError)) return err instanceof TypeError ? 'Azure DevOps could not be reached.' : (err as Error).message;
  const code = `(${adoErrorCode(err)})`;
  if (err.status === 401) return `Azure DevOps did not accept your sign-in. ${code}`;
  if (err.status === 403) return `You do not have permission to edit this work item. ${code}`;
  if (err.status === 404) return `The work item no longer exists or you cannot see it. ${code}`;
  if (err.status === 400) return `Azure DevOps refused a value, for example one its rules do not allow. Nothing was written. ${code}`;
  return `Azure DevOps could not update it. ${code}`;
}

export async function updateOne(ado: AdoRest, item: UpdateItem, note: string): Promise<UpdateOutcome> {
  try {
    const out = await ado.send<{ rev?: number }>('PATCH', `_apis/wit/workitems/${item.workItem}?api-version=${WIT_API}`, patchFor(item, note), 'application/json-patch+json');
    return { kind: 'updated', from: item.rev, to: out?.rev ?? item.rev + 1 };
  } catch (err) {
    if (err instanceof AdoHttpError && isRevConflict(err)) {
      const now = await ado
        .get<{ rev?: number }>(`_apis/wit/workitems/${item.workItem}?fields=System.Rev&api-version=${WIT_API}`)
        .then((w) => w.rev)
        .catch(() => undefined);
      return { kind: 'changed', compared: item.rev, now };
    }
    return { kind: 'failed', reason: failureText(err) };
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
