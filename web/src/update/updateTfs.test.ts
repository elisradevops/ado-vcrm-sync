// Updating TFS (DEC-084): one JSON Patch per item that tests the compared
// revision first; a changed item is refused and reported, never overwritten.
import { describe, expect, it } from 'vitest';
import { AdoHttpError, AdoNetworkError, type AdoRest } from '../probe/adoRest';
import { checkAll, checkOne, historyNote, patchFor, ruleFields, updateAll, updateOne, type UpdateItem } from './updateTfs';

/** Work items with revisions; PATCH honors "test /rev" as ADO does (409 on a mismatch). */
// A rule refusal as ADO returns it (RuleValidationException), for the dry run's tests.
const RULE_BODY = JSON.stringify({ message: 'TF401320: Rule Error for field Verification Level. Error code: Required, InvalidEmpty.', customProperties: { RuleValidationErrors: [{ fieldReferenceName: 'Custom.Level', fieldStatusFlags: 'required, invalidEmpty', errorMessage: 'TF401320: Rule Error for field Verification Level. Error code: Required, InvalidEmpty.' }] } });

function fakeAdo(items: Record<number, { rev: number; fields: Record<string, unknown> }>, deny: number[] = [], ruled: number[] = []): AdoRest & { patches: { id: number; body: unknown[]; type?: string; path: string }[] } {
  const patches: { id: number; body: unknown[]; type?: string; path: string }[] = [];
  return {
    collectionUri: 'https://tfs/', project: 'Falcon', patches,
    async get<T>(path: string) {
      const id = Number(/workitems\/(\d+)/.exec(path)![1]);
      return { id, rev: items[id].rev } as T;
    },
    async send<T>(_m: 'POST' | 'PATCH', path: string, body: unknown, type?: string) {
      const id = Number(/workitems\/(\d+)/.exec(path)![1]);
      patches.push({ id, body: body as unknown[], type, path });
      if (deny.includes(id)) throw new AdoHttpError(403, path, '{"message":"TF237111: no permission"}');
      const ops = body as { op: string; path: string; value: unknown }[];
      const test = ops.find((o) => o.op === 'test');
      if (test && test.value !== items[id].rev) throw new AdoHttpError(409, path, '{"message":"VS403351: The revision has changed"}');
      if (ruled.includes(id)) throw new AdoHttpError(400, path, RULE_BODY);
      if (path.includes('validateOnly=true')) return { id, rev: items[id].rev } as T;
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

describe('checkOne / checkAll: ADO\'s dry run (DEC-100)', () => {
  it('sends the same patch with validateOnly=true and changes nothing', async () => {
    const items = { 7: { rev: 3, fields: { 'Custom.TestPhase': 'Qualification' } as Record<string, unknown> } };
    const ado = fakeAdo(items);
    expect(await checkOne(ado, item('a', 7, 3), 'n')).toEqual({ kind: 'ok' });
    expect(ado.patches[0].path).toContain('validateOnly=true');
    expect(ado.patches[0].body).toEqual(patchFor(item('a', 7, 3), 'n'));
    expect(items[7]).toEqual({ rev: 3, fields: { 'Custom.TestPhase': 'Qualification' } });
  });
  it('an item changed since the comparison is reported as changed', async () => {
    expect(await checkOne(fakeAdo({ 7: { rev: 5, fields: {} } }), item('a', 7, 3), 'n')).toEqual({ kind: 'changed', compared: 3, now: 5 });
  });
  it('a rule refusal names the fields and is marked as a rule (the ALM team\'s)', async () => {
    const out = await checkOne(fakeAdo({ 7: { rev: 1, fields: {} } }, [], [7]), item('a', 7, 1), 'n');
    expect(out).toEqual({ kind: 'refused', rule: true, fields: ['Verification Level'], reason: "TFS's rules refuse the value of Verification Level. Nothing was written. (400 TF401320)" });
  });
  it('no permission is a refusal, but not a rule', async () => {
    const out = await checkOne(fakeAdo({ 7: { rev: 1, fields: {} } }, [7]), item('a', 7, 1), 'n');
    expect(out).toMatchObject({ kind: 'refused', rule: false, fields: [] });
  });
  it('checks every item, counting as they land, and reports nothing after a cancel', async () => {
    const ado = fakeAdo({ 1: { rev: 1, fields: {} }, 2: { rev: 1, fields: {} }, 3: { rev: 1, fields: {} } }, [], [2]);
    const seen: string[] = [];
    await checkAll(ado, [item('a', 1, 1), item('b', 2, 1), item('c', 3, 1)], () => 'n', (k, o, done) => seen.push(`${done}:${k}:${o.kind}`));
    expect(seen.map((s) => s.slice(2)).sort()).toEqual(['a:ok', 'b:refused', 'c:ok']);
    expect(seen.map((s) => s.split(':')[0])).toEqual(['1', '2', '3']);
    const ctl = new AbortController();
    const once: string[] = [];
    await checkAll(ado, [item('a', 1, 1), item('b', 2, 1)], () => 'n', (k) => { once.push(k); ctl.abort(); }, ctl.signal);
    expect(once).toEqual(['a']);
  });
  it('checks a few items at a time, never more than four (performance review #5)', async () => {
    const ado = fakeAdo(Object.fromEntries(Array.from({ length: 10 }, (_, i) => [i + 1, { rev: 1, fields: {} }])), [], []);
    let now = 0;
    let most = 0;
    const send = ado.send.bind(ado);
    ado.send = async (...args: Parameters<typeof send>) => {
      most = Math.max(most, ++now);
      await new Promise((r) => setTimeout(r, 5));
      now--;
      return send(...args);
    };
    const seen: string[] = [];
    await checkAll(ado, Array.from({ length: 10 }, (_, i) => item(String(i), i + 1, 1)), () => 'n', (k) => seen.push(k));
    expect(seen).toHaveLength(10);
    expect(most).toBeGreaterThan(1);
    expect(most).toBeLessThanOrEqual(4);
  });
});

describe('TFS unreachable (UX review VCRM-01)', () => {
  it('a network failure or a gateway error is "not checked", never a refusal', async () => {
    for (const err of [new AdoNetworkError('https://tfs/x', new TypeError('Failed to fetch')), new AdoHttpError(502, 'x', 'Bad Gateway'), new AdoHttpError(504, 'x', '')]) {
      const ado = fakeAdo({ 7: { rev: 1, fields: {} } });
      ado.send = async () => { throw err; };
      expect(await checkOne(ado, item('a', 7, 1), 'n')).toEqual({ kind: 'unreachable', reason: expect.stringMatching(/^Azure DevOps could not be reached\./) });
    }
  });
  it('a bug in our own code (a plain TypeError) is not reported as an outage', async () => {
    const ado = fakeAdo({ 7: { rev: 1, fields: {} } });
    ado.send = async () => { throw new TypeError("Cannot read properties of undefined (reading 'x')"); };
    expect(await checkOne(ado, item('a', 7, 1), 'n')).toMatchObject({ kind: 'refused', rule: false });
  });
  it('at write time a gateway error is unconfirmed, not "not updated": ADO may have saved it (VCRM-E01)', async () => {
    for (const status of [502, 503, 504]) {
      const ado = fakeAdo({ 7: { rev: 1, fields: {} } });
      let sent = 0;
      ado.send = async () => { sent++; throw new AdoHttpError(status, 'x', 'Gateway'); };
      expect(await updateOne(ado, item('a', 7, 1), 'n')).toEqual({ kind: 'unconfirmed', reason: `TFS did not confirm the update, so it may or may not have saved it. (${status})` });
      expect(sent).toBe(1); // never sent again by itself
    }
  });
  it('at write time no answer at all is unconfirmed too: the request may have reached TFS', async () => {
    const ado = fakeAdo({ 7: { rev: 1, fields: {} } });
    ado.send = async () => { throw new AdoNetworkError('https://tfs/x', new TypeError('Failed to fetch')); };
    expect(await updateOne(ado, item('a', 7, 1), 'n')).toEqual({ kind: 'unconfirmed', reason: 'TFS did not confirm the update, so it may or may not have saved it.' });
  });
});

describe('a 400 that is not a rule refusal (DEC-100)', () => {
  it('is refused, but not marked as the ALM team\'s', async () => {
    const ado = fakeAdo({ 7: { rev: 1, fields: {} } });
    ado.send = async () => { throw new AdoHttpError(400, 'x', '{"message":"TF51535: Cannot find field Custom.Gone."}'); };
    expect(await checkOne(ado, item('a', 7, 1), 'n')).toMatchObject({ kind: 'refused', rule: false, fields: [] });
    expect(await updateOne(ado, item('a', 7, 1), 'n')).toEqual({ kind: 'failed', reason: expect.stringContaining('(400 TF51535)') });
  });
});

describe('ruleFields', () => {
  it('reads the refused fields\' names from ADO\'s rule error, and nothing from other bodies', () => {
    expect(ruleFields(RULE_BODY)).toEqual(['Verification Level']);
    // Without ADO's message, the reference name.
    expect(ruleFields(JSON.stringify({ customProperties: { RuleValidationErrors: [{ fieldReferenceName: 'Custom.Level' }] } }))).toEqual(['Custom.Level']);
    expect(ruleFields('{"message":"TF237111"}')).toEqual([]);
    expect(ruleFields('<html>')).toEqual([]);
  });
});

describe('updateOne: a rule refusal at write time names the fields', () => {
  it('reports the refused fields', async () => {
    const out = await updateOne(fakeAdo({ 7: { rev: 1, fields: {} } }, [], [7]), item('a', 7, 1), 'n');
    expect(out).toEqual({ kind: 'failed', rule: true, reason: "TFS's rules refuse the value of Verification Level. Nothing was written. (400 TF401320)" });
  });
});
