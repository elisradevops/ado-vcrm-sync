// Updating TFS (DEC-084): one JSON Patch per item that tests the compared
// revision first; a changed item is refused and reported, never overwritten.
import { describe, expect, it } from 'vitest';
import { AdoHttpError, type AdoRest } from '../probe/adoRest';
import { historyNote, patchFor, updateAll, updateOne, type UpdateItem } from './updateTfs';

/** Work items with revisions; PATCH honors "test /rev" as ADO does (409 on a mismatch). */
function fakeAdo(items: Record<number, { rev: number; fields: Record<string, unknown> }>, deny: number[] = []): AdoRest & { patches: { id: number; body: unknown[]; type?: string }[] } {
  const patches: { id: number; body: unknown[]; type?: string }[] = [];
  return {
    collectionUri: 'https://tfs/', project: 'Falcon', patches,
    async get<T>(path: string) {
      const id = Number(/workitems\/(\d+)/.exec(path)![1]);
      return { id, rev: items[id].rev } as T;
    },
    async send<T>(_m: 'POST' | 'PATCH', path: string, body: unknown, type?: string) {
      const id = Number(/workitems\/(\d+)/.exec(path)![1]);
      patches.push({ id, body: body as unknown[], type });
      if (deny.includes(id)) throw new AdoHttpError(403, path, '{"message":"TF237111: no permission"}');
      const ops = body as { op: string; path: string; value: unknown }[];
      const test = ops.find((o) => o.op === 'test');
      if (test && test.value !== items[id].rev) throw new AdoHttpError(409, path, '{"message":"VS403351: The revision has changed"}');
      for (const o of ops) if (o.op === 'add') items[id].fields[o.path.replace('/fields/', '')] = o.value;
      items[id].rev++;
      return { id, rev: items[id].rev } as T;
    },
  };
}

const item = (key: string, workItem: number, rev: number): UpdateItem => ({ key, workItem, rev, writes: [{ field: 'Custom.TestPhase', label: 'Test Phase', now: 'Qualification', value: 'Qualification;Acceptance', shown: 'Qualification; Acceptance' }] });

describe('patchFor', () => {
  it('tests the revision first, then writes the fields and the history note', () => {
    expect(patchFor(item('A', 1, 7), 'note')).toEqual([
      { op: 'test', path: '/rev', value: 7 },
      { op: 'add', path: '/fields/Custom.TestPhase', value: 'Qualification;Acceptance' },
      { op: 'add', path: '/fields/System.History', value: 'note' },
    ]);
  });
  it('the history note names the file and the fields, as text', () => {
    expect(historyNote('a<b>.xlsx', '2026-12-07 10:15', ['Title', 'Test Phase'])).toBe('Updated by VCRM Sync from the customer file a&lt;b&gt;.xlsx (compared 2026-12-07 10:15). Fields: Title, Test Phase.');
  });
});

describe('updateOne / updateAll', () => {
  it('writes as JSON Patch and reports the new revision', async () => {
    const ado = fakeAdo({ 51016: { rev: 2, fields: {} } });
    expect(await updateOne(ado, item('FAL-2.3', 51016, 2), 'n')).toEqual({ kind: 'updated', from: 2, to: 3 });
    expect(ado.patches[0].type).toBe('application/json-patch+json');
  });
  it('an item changed after the comparison is refused, reported with its current revision, and not written', async () => {
    const items = { 51017: { rev: 4, fields: { 'Custom.TestPhase': 'theirs' } as Record<string, unknown> } };
    const out = await updateOne(fakeAdo(items), item('FAL-2.4', 51017, 3), 'n');
    expect(out).toEqual({ kind: 'changed', compared: 3, now: 4 });
    expect(items[51017].fields['Custom.TestPhase']).toBe('theirs');
  });
  it('one failure affects only its own item; every outcome is reported in order', async () => {
    const ado = fakeAdo({ 1: { rev: 1, fields: {} }, 2: { rev: 1, fields: {} }, 3: { rev: 1, fields: {} } }, [2]);
    const seen: string[] = [];
    await updateAll(ado, [item('a', 1, 1), item('b', 2, 1), item('c', 3, 1)], () => 'n', (k, o, done) => seen.push(`${done}:${k}:${o.kind}`));
    expect(seen).toEqual(['1:a:updated', '2:b:failed', '3:c:updated']);
  });
  it('cancelling stops before the next item', async () => {
    const ado = fakeAdo({ 1: { rev: 1, fields: {} }, 2: { rev: 1, fields: {} } });
    const ctl = new AbortController();
    const seen: string[] = [];
    await updateAll(ado, [item('a', 1, 1), item('b', 2, 1)], () => 'n', (k) => { seen.push(k); ctl.abort(); }, ctl.signal);
    expect(seen).toEqual(['a']);
  });
});
