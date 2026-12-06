// Probe check 12: run integrity on a real server (DEC-051, DEC-052, V-016,
// V-018). The report holds counts, timings and TF/VS codes only (DEC-063).
import { describe, expect, it } from 'vitest';
import { AdoHttpError } from './adoRest';
import { fakeAdo, type FakeHandler } from '../test/fakeAdo';
import { adoErrorCode, runIntegrityProbe } from './integrityProbe';

const definition: [RegExp, FakeHandler] = [/^GET \{project\}\/_apis\/wit\/queries\//, () => ({ id: 'q-1', name: 'VCRM', path: 'Shared Queries/VCRM', columns: [{ referenceName: 'System.Title', name: 'Title' }] })];
const wiql = (ids: number[]): [RegExp, FakeHandler] => [
  /^GET \{project\}\/_apis\/wit\/wiql\/q-1/,
  (_b, path) => {
    const top = Number(/\$top=(\d+)/.exec(path!)?.[1] ?? 20000);
    return { queryType: 'flat', asOf: '2026-12-06T00:00:00Z', workItems: ids.slice(0, top).map((id) => ({ id })) };
  },
];
const record = (id: number) => ({ id, fields: { 'System.Id': id, 'System.Title': `secret title ${id}` } });
const batch = (hidden: number): [RegExp, FakeHandler] => [
  /^POST _apis\/wit\/workitemsbatch/,
  (b) => {
    const { ids, errorPolicy } = b as { ids: number[]; errorPolicy: string };
    if (errorPolicy === 'Fail' && ids.includes(hidden)) throw new AdoHttpError(404, 'x', `{"message":"TF401232: Work item ${hidden} does not exist, or you do not have permissions to read it."}`);
    return { value: ids.map((id) => (id === hidden ? null : record(id))) };
  },
];
const hiddenGet: [RegExp, FakeHandler] = [/^GET _apis\/wit\/workitems\/99\?/, () => { throw new AdoHttpError(404, 'x', '{"message":"TF401232: Work item 99 does not exist"}'); }];
const step = (r: { steps: { name: string; ok: boolean; detail: string }[] }, name: string) => r.steps.find((s) => s.name === name);

describe('adoErrorCode', () => {
  it('extracts the TF/VS code and nothing else', () => {
    expect(adoErrorCode(new AdoHttpError(404, 'x', 'TF401232: Work item 5 does not exist'))).toBe('404 TF401232');
    expect(adoErrorCode(new AdoHttpError(400, 'x', '{"message":"VS402337: The number of work items returned exceeds the size limit of 20000."}'))).toBe('400 VS402337');
    expect(adoErrorCode(new AdoHttpError(500, 'x', 'boom'))).toBe('500');
    expect(adoErrorCode(new Error('network down'))).toBe('network error');
  });
});

describe('runIntegrityProbe', () => {
  it('checks that $top is honoured, reads every item with batch timing, and reports a full read', async () => {
    const ids = Array.from({ length: 450 }, (_, i) => i + 1);
    const out = await runIntegrityProbe({ ado: fakeAdo([definition, wiql(ids), batch(-1)]), queryRef: 'q' });
    expect(step(out, 'result cap: $top=5 honoured')).toMatchObject({ ok: true, detail: expect.stringContaining('5 row(s)') });
    expect(step(out, 'result cap: $top=5 honoured')!.detail).toContain('asOf, queryType, workItems');
    expect(step(out, 'query with $top=20000')).toMatchObject({ ok: true, detail: expect.stringContaining('450 distinct') });
    expect(step(out, 'every item read')).toMatchObject({ ok: true, detail: expect.stringContaining('450 of 450') });
    expect(step(out, 'batch timing')!.detail).toMatch(/3 batch\(es\) · min \d+ ms · median \d+ ms · max \d+ ms · total \d+ ms/);
    expect(out.verdict).toBe('works');
  });

  it('V-016 with a hidden item: Omit gives a null placeholder, Fail and a single read give the TF code', async () => {
    const out = await runIntegrityProbe({ ado: fakeAdo([definition, wiql([1, 2]), batch(99), hiddenGet]), queryRef: 'q', hiddenItemId: 99 });
    expect(step(out, 'hidden item: batch with errorPolicy Omit')).toMatchObject({ ok: true, detail: '3 requested · value length 3 · entry for the hidden item: null at position 2' });
    expect(step(out, 'hidden item: batch with errorPolicy Fail')!.detail).toBe('rejected: 404 TF401232');
    expect(step(out, 'hidden item: read alone')!.detail).toBe('rejected: 404 TF401232');
  });

  it('a hidden item the batch silently drops is reported as missing', async () => {
    const dropping: [RegExp, FakeHandler] = [/^POST _apis\/wit\/workitemsbatch/, (b) => ({ value: (b as { ids: number[] }).ids.filter((id) => id !== 99).map(record) })];
    const out = await runIntegrityProbe({ ado: fakeAdo([definition, wiql([1, 2]), dropping, hiddenGet]), queryRef: 'q', hiddenItemId: 99 });
    expect(step(out, 'hidden item: batch with errorPolicy Omit')!.detail).toContain('entry for the hidden item: missing');
  });

  it('a capped query and unread items are flagged, not passed', async () => {
    const ids = [1, 2, 3, 4, 5, 6];
    const out = await runIntegrityProbe({ ado: fakeAdo([definition, wiql(ids), batch(4), [/^GET _apis\/wit\/workitems\/4\?/, () => { throw new AdoHttpError(403, 'x', 'TF401289: denied'); }]]), queryRef: 'q', cap: 6 });
    expect(step(out, 'query with $top=6')).toMatchObject({ ok: false, detail: expect.stringContaining('truncated') });
    expect(step(out, 'every item read')).toMatchObject({ ok: false, detail: expect.stringContaining('5 of 6 · unread: 1 (403 TF401289)') });
  });

  it('DEC-063 the report holds no field values and no error message text', async () => {
    const out = await runIntegrityProbe({ ado: fakeAdo([definition, wiql([1, 2]), batch(99), hiddenGet]), queryRef: 'q', hiddenItemId: 99 });
    const text = JSON.stringify(out);
    expect(text).not.toContain('secret title');
    expect(text).not.toContain('does not exist');
  });

  it('only reads: GET, and POST to the read endpoints only', async () => {
    const ado = fakeAdo([definition, wiql([1, 2]), batch(99), hiddenGet]);
    await runIntegrityProbe({ ado, queryRef: 'q', hiddenItemId: 99 });
    expect(ado.calls.every((c) => c.startsWith('GET ') || c.startsWith('POST _apis/wit/workitemsbatch'))).toBe(true);
  });
});
