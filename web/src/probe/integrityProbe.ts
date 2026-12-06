// Probe check 12: run integrity on the real server. It answers what the
// production terminal checks could not (the workstation policy blocks scripts
// that call internal hosts): is the result cap honoured (DEC-052), how a
// batch read reports an unreadable or deleted item (V-016, DEC-051), and how
// long reading a whole query takes (V-018). It reads through the product's own
// retrieval code. The report holds counts, timings and TF/VS codes only, never
// field values or message text (DEC-063).
import type { ProbeResult, WiqlResult } from '@vcrm-sync/shared';
import { retrieveQuery, WIQL_CAP, type BatchTiming } from '../compare/retrieve';
import { adoErrorCode, API, type AdoRest } from './adoRest';
import { queryRefToPath } from './queryProbe';
import { StepLog } from './runner';

export { adoErrorCode };

export interface IntegrityProbeInput {
  ado: AdoRest;
  /** The saved query from check 9. */
  queryRef: string;
  /** A work item that is deleted or that the user can't read. */
  hiddenItemId?: number;
  cap?: number;
}

const rowsOf = (r: WiqlResult) => r.workItems?.length ?? r.workItemRelations?.length ?? 0;

export async function runIntegrityProbe(input: IntegrityProbeInput): Promise<ProbeResult> {
  const { ado } = input;
  const cap = input.cap ?? WIQL_CAP;
  const log = new StepLog();

  const def = await log.step(
    'query definition',
    () => ado.get<{ id: string; isFolder?: boolean }>(`{project}/_apis/wit/queries/${queryRefToPath(input.queryRef)}?api-version=${API}`),
    (q) => (q.isFolder ? 'a folder, not a query' : 'found'),
  );
  if (!def || def.isFolder) return log.result('integrity', 'query not readable', ['query definition'], 'blocked');

  const small = await log.step(
    'result cap: $top=5 honoured',
    () => ado.get<WiqlResult>(`{project}/_apis/wit/wiql/${def.id}?$top=5&api-version=${API}`),
    (r) => `${rowsOf(r)} row(s) · keys: ${Object.keys(r).sort().join(', ')}`,
  );
  if (small && rowsOf(small) > 5) log.record('result cap: $top=5 respected', false, `${rowsOf(small)} rows came back`);

  const timings: BatchTiming[] = [];
  const started = performance.now();
  const read = await log.step(
    'read through the product retrieval',
    () => retrieveQuery({ ado, queryRef: input.queryRef, cap, onBatch: (t) => timings.push(t) }),
    () => 'done',
  );
  const totalMs = Math.round(performance.now() - started);
  if (read) {
    const { requestedIds, returnedIds, truncated } = read.retrieval;
    log.record(`query with $top=${cap}`, !truncated, `${requestedIds.length} distinct item(s)${truncated ? ' · truncated: the result filled the cap' : ''}`);
    const codes = [...new Set(read.unread.map((u) => u.code))].join(', ');
    log.record('every item read', read.unread.length === 0, `${returnedIds.length} of ${requestedIds.length}${read.unread.length ? ` · unread: ${read.unread.length} (${codes})` : ''}`);
    const ms = timings.map((t) => t.ms).sort((a, b) => a - b);
    const failed = timings.filter((t) => !t.ok).length;
    log.record(
      'batch timing',
      failed === 0,
      ms.length
        ? `${ms.length} batch(es) · min ${ms[0]} ms · median ${ms[Math.floor(ms.length / 2)]} ms · max ${ms[ms.length - 1]} ms · total ${totalMs} ms${failed ? ` · ${failed} failed twice` : ''}`
        : 'no items to read',
    );
  }

  if (input.hiddenItemId !== undefined) {
    const hidden = input.hiddenItemId;
    const readable = (read?.retrieval.returnedIds ?? []).filter((id) => id !== hidden).slice(0, 2);
    const ids = [readable[0], hidden, readable[1]].filter((id): id is number => id !== undefined);
    const at = ids.indexOf(hidden);
    const batch = (errorPolicy: 'Omit' | 'Fail') =>
      ado.send<{ value: ({ id?: number } | null)[] }>('POST', `_apis/wit/workitemsbatch?api-version=${API}`, { ids, fields: ['System.Id'], errorPolicy });

    try {
      const r = await batch('Omit');
      const entry = r.value.length === ids.length ? r.value[at] : r.value.find((v) => v?.id === hidden);
      const what = entry === null ? `null at position ${at + 1}` : entry === undefined ? 'missing' : `an object at position ${r.value.indexOf(entry) + 1}`;
      log.record('hidden item: batch with errorPolicy Omit', true, `${ids.length} requested · value length ${r.value.length} · entry for the hidden item: ${what}`);
    } catch (err) {
      log.record('hidden item: batch with errorPolicy Omit', false, `rejected: ${adoErrorCode(err)}`);
    }
    try {
      const r = await batch('Fail');
      log.record('hidden item: batch with errorPolicy Fail', true, `accepted: value length ${r.value.length}`);
    } catch (err) {
      log.record('hidden item: batch with errorPolicy Fail', true, `rejected: ${adoErrorCode(err)}`);
    }
    try {
      await ado.get(`_apis/wit/workitems/${hidden}?fields=System.Id&api-version=${API}`);
      log.record('hidden item: read alone', true, 'readable: this item is not hidden from you');
    } catch (err) {
      log.record('hidden item: read alone', true, `rejected: ${adoErrorCode(err)}`);
    }
  }

  const summary = read
    ? `${read.retrieval.returnedIds.length} of ${read.retrieval.requestedIds.length} item(s) read in ${totalMs} ms${read.retrieval.truncated ? ' · truncated' : ''}`
    : 'retrieval failed';
  return log.result('integrity', summary, ['query definition', 'result cap: $top=5 honoured', 'read through the product retrieval']);
}

