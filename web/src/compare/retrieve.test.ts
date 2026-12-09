// Retrieval of the TFS side (ADO-1/1a/2) with run integrity (PF-04, DEC-051,
// DEC-052): every requested ID is either returned or listed as unread.
import { describe, expect, it } from 'vitest';
import { AdoHttpError } from '../probe/adoRest';
import { fakeAdo, type FakeHandler } from '../test/fakeAdo';
import { fieldText, retrieveQuery, toTfsItems } from './retrieve';

type Handler = FakeHandler;

const columns = [
  { referenceName: 'System.Id', name: 'ID' },
  { referenceName: 'System.Title', name: 'Title' },
];
const definition: [RegExp, Handler] = [/^GET \{project\}\/_apis\/wit\/queries\//, () => ({ id: 'q-1', name: 'VCRM', path: 'Shared Queries/VCRM', queryType: 'flat', columns })];
const flat = (ids: number[]): [RegExp, Handler] => [/^GET \{project\}\/_apis\/wit\/wiql\/q-1/, () => ({ queryType: 'flat', workItems: ids.map((id) => ({ id })) })];
const record = (id: number) => ({ id, fields: { 'System.Id': id, 'System.Title': `Requirement ${id}`, 'Custom.CustomerId': `SYS-${id}` } });
const batchOf = (exists: (id: number) => boolean): [RegExp, Handler] => [
  /^POST _apis\/wit\/workitemsbatch/,
  (b) => ({ value: (b as { ids: number[] }).ids.map((id) => (exists(id) ? record(id) : null)) }),
];
describe('retrieveQuery', () => {
  it('reads the definition, runs the query with the cap, and reads items in batches with the columns and extra fields', async () => {
    const ado = fakeAdo([definition, flat([1, 2, 3, 4, 5]), batchOf(() => true)]);
    const out = await retrieveQuery({ ado, queryRef: 'Shared Queries/VCRM', extraFields: ['Custom.CustomerId'], batchSize: 2, cap: 100 });
    expect(out.columns.map((c) => c.referenceName)).toEqual(['System.Id', 'System.Title']);
    expect(ado.calls.find((c) => c.includes('wiql/q-1'))).toContain('$top=100');
    const batches = ado.calls.filter((c) => c.startsWith('POST'));
    expect(batches).toHaveLength(3);
    expect(out.items.map((i) => i.id)).toEqual([1, 2, 3, 4, 5]);
    expect(out.retrieval).toEqual({ requestedIds: [1, 2, 3, 4, 5], returnedIds: [1, 2, 3, 4, 5], truncated: false });
    expect(out.unread).toEqual([]);
  });

  it('reports progress: the total once known, then the count read after each batch', async () => {
    const ado = fakeAdo([definition, flat([1, 2, 3, 4, 5]), batchOf((id) => id !== 4)]);
    const seen: [number, number][] = [];
    await retrieveQuery({ ado, queryRef: 'q', batchSize: 2, onProgress: (read, total) => seen.push([read, total]) });
    // Batches run a few at a time, so they may finish out of order: the count only grows, once per batch, to the total.
    expect(seen[0]).toEqual([0, 5]);
    expect(seen.at(-1)).toEqual([5, 5]);
    expect(seen).toHaveLength(4);
    expect(seen.every(([n, t], i) => t === 5 && (i === 0 || n > seen[i - 1][0]))).toBe(true);
  });

  it('reads batches a few at a time and keeps the query\'s order (performance review #3)', async () => {
    let inFlightNow = 0;
    let most = 0;
    const ids = Array.from({ length: 20 }, (_, i) => i + 1);
    const slowBatch: [RegExp, (b: unknown) => Promise<unknown>] = [/^POST _apis\/wit\/workitemsbatch/, async (b) => {
      inFlightNow++;
      most = Math.max(most, inFlightNow);
      const asked = (b as { ids: number[] }).ids;
      await new Promise((r) => setTimeout(r, asked[0] % 3 === 0 ? 1 : 15)); // some batches finish early
      inFlightNow--;
      return { value: asked.map((id) => record(id)) };
    }];
    const r = await retrieveQuery({ ado: fakeAdo([definition, flat(ids), slowBatch as never]), queryRef: 'q', batchSize: 2 });
    expect(r.items.map((i) => i.id)).toEqual(ids);
    expect(most).toBeGreaterThan(1);
    expect(most).toBeLessThanOrEqual(4);
  });

  it('asks for System.Id, the query columns and the extra fields, once each', async () => {
    let asked: string[] = [];
    const ado = fakeAdo([definition, flat([1]), [/^POST _apis\/wit\/workitemsbatch/, (b) => ((asked = (b as { fields: string[] }).fields), { value: [record(1)] })]]);
    await retrieveQuery({ ado, queryRef: 'q', extraFields: ['Custom.CustomerId', 'System.Title'] });
    expect(asked).toEqual(['System.Id', 'System.Title', 'Custom.CustomerId']);
  });

  it('a tree query is reduced to distinct items', async () => {
    const tree: [RegExp, Handler] = [
      /^GET \{project\}\/_apis\/wit\/wiql\/q-1/,
      () => ({ queryType: 'tree', workItemRelations: [{ rel: null, source: null, target: { id: 1 } }, { rel: 'x', source: { id: 1 }, target: { id: 2 } }, { rel: 'x', source: { id: 3 }, target: { id: 2 } }] }),
    ];
    const out = await retrieveQuery({ ado: fakeAdo([definition, tree, batchOf(() => true)]), queryRef: 'q' });
    expect(out.retrieval.requestedIds).toEqual([1, 2, 3]);
  });

  it('DEC-051 an item omitted from a batch is fetched alone; if that fails it is listed unread with the reason', async () => {
    const ado = fakeAdo([
      definition,
      flat([1, 2, 3]),
      batchOf((id) => id !== 2),
      [/^GET _apis\/wit\/workitems\/2\?/, () => { throw new AdoHttpError(404, 'x', 'TF401232: Work item 2 does not exist'); }],
    ]);
    const out = await retrieveQuery({ ado, queryRef: 'q' });
    expect(out.retrieval).toEqual({ requestedIds: [1, 2, 3], returnedIds: [1, 3], truncated: false });
    expect(out.unread).toEqual([{ id: 2, code: '404 TF401232', reason: expect.stringContaining('404') }]);
  });

  it('DEC-051 a failed batch is retried once', async () => {
    let n = 0;
    const ado = fakeAdo([
      definition,
      flat([1, 2]),
      [/^POST _apis\/wit\/workitemsbatch/, (b) => {
        if (n++ === 0) throw new AdoHttpError(503, 'x', 'busy');
        return { value: (b as { ids: number[] }).ids.map(record) };
      }],
    ]);
    const out = await retrieveQuery({ ado, queryRef: 'q' });
    expect(ado.calls.filter((c) => c.startsWith('POST'))).toHaveLength(2);
    expect(out.retrieval.returnedIds).toEqual([1, 2]);
    expect(out.unread).toEqual([]);
  });

  it('DEC-051 a batch that fails twice is read one item at a time; only the items that still fail are unread', async () => {
    const ado = fakeAdo([
      definition,
      flat([1, 2, 3]),
      [/^POST _apis\/wit\/workitemsbatch/, () => { throw new AdoHttpError(500, 'x', 'boom'); }],
      [/^GET _apis\/wit\/workitems\/3\?/, () => { throw new AdoHttpError(403, 'x', 'TF401289: no permission'); }],
      [/^GET _apis\/wit\/workitems\/(\d+)\?/, () => record(0)],
    ]);
    const out = await retrieveQuery({ ado, queryRef: 'q' });
    expect(ado.calls.filter((c) => c.startsWith('POST'))).toHaveLength(2);
    expect(ado.calls.filter((c) => c.startsWith('GET _apis/wit/workitems/'))).toHaveLength(3);
    expect(out.retrieval.returnedIds).toEqual([1, 2]);
    expect(out.unread).toEqual([{ id: 3, code: '403 TF401289', reason: expect.stringContaining('403') }]);
    // The single-item reads keep the requested ID even if the record is odd.
    expect(out.items.map((i) => i.id)).toEqual([1, 2]);
  });

  it('DEC-052 a query that returns as many rows as the cap is marked truncated', async () => {
    const out = await retrieveQuery({ ado: fakeAdo([definition, flat([1, 2, 3]), batchOf(() => true)]), queryRef: 'q', cap: 3 });
    expect(out.retrieval.truncated).toBe(true);
  });

  it('DEC-001 only reads: GET, and POST to the read endpoints only', async () => {
    const ado = fakeAdo([definition, flat([1, 2]), batchOf((id) => id === 1), [/^GET _apis\/wit\/workitems\//, () => { throw new AdoHttpError(404, 'x', 'gone'); }]]);
    await retrieveQuery({ ado, queryRef: 'q' });
    expect(ado.calls.every((c) => c.startsWith('GET ') || c.startsWith('POST _apis/wit/workitemsbatch'))).toBe(true);
  });

  it('a folder is refused with its path', async () => {
    const ado = fakeAdo([[/queries/, () => ({ id: 'f', name: 'VCRM', path: 'Shared Queries/VCRM', isFolder: true })]]);
    await expect(retrieveQuery({ ado, queryRef: 'Shared Queries/VCRM' })).rejects.toThrow('Shared Queries/VCRM');
  });
});

describe('fieldText and toTfsItems', () => {
  it('turns ADO field values into the text the comparison sees', () => {
    expect(fieldText('a')).toBe('a');
    expect(fieldText(5)).toBe('5');
    expect(fieldText(true)).toBe('true');
    expect(fieldText(null)).toBe('');
    expect(fieldText(undefined)).toBe('');
    expect(fieldText({ displayName: 'Dana Levi', uniqueName: 'x' })).toBe('Dana Levi');
  });
  it('keeps fields ADO left out as absent, and reads the Customer ID field', () => {
    const items = toTfsItems([{ id: 7, fields: { 'System.Title': 'T', 'Custom.CustomerId': 'SYS-7', 'Custom.Count': 3 } }], 'Custom.CustomerId');
    expect(items).toEqual([{ id: 7, customerId: 'SYS-7', values: { 'System.Title': 'T', 'Custom.CustomerId': 'SYS-7', 'Custom.Count': '3' } }]);
    expect(toTfsItems([{ id: 8, fields: {} }], 'Custom.CustomerId')[0].customerId).toBeNull();
  });
});

describe('retrieveQuery: a field the project does not define (F-1)', () => {
  const tf51535 = (field: string) => new AdoHttpError(400, 'x', `{"message":"TF51535: Cannot find field ${field}.","typeKey":"FieldDefinitionNotExistException"}`);
  it('drops the unknown field once, keeps reading in batches, and reports it', async () => {
    const seen: string[][] = [];
    const ado = fakeAdo([
      definition,
      flat([1, 2, 3]),
      [/^POST _apis\/wit\/workitemsbatch/, (b) => {
        const { ids, fields } = b as { ids: number[]; fields: string[] };
        seen.push([...fields]);
        if (fields.includes('Custom.Gone')) throw tf51535('Custom.Gone');
        return { value: ids.map(record) };
      }],
    ]);
    const out = await retrieveQuery({ ado, queryRef: 'q', extraFields: ['Custom.Gone'], batchSize: 2 });
    expect(out.unknownFields).toEqual(['Custom.Gone']);
    expect(out.retrieval.returnedIds).toEqual([1, 2, 3]);
    expect(out.unread).toEqual([]);
    expect(ado.calls.filter((c) => c.startsWith('GET _apis/wit/workitems/'))).toEqual([]);
    expect(seen.filter((f) => f.includes('Custom.Gone'))).toHaveLength(1);
  });
  it('when the unknown field cannot be named, single reads go without a field filter', async () => {
    const ado = fakeAdo([
      definition,
      flat([1, 2]),
      [/^POST _apis\/wit\/workitemsbatch/, () => { throw new AdoHttpError(400, 'x', 'TF51535: something else'); }],
      [/^GET _apis\/wit\/workitems\/\d+\?/, (_b, path) => record(Number(/workitems\/(\d+)/.exec(path!)![1]))],
    ]);
    const out = await retrieveQuery({ ado, queryRef: 'q', extraFields: ['Custom.Gone'] });
    expect(out.retrieval.returnedIds).toEqual([1, 2]);
    expect(ado.calls.filter((c) => c.startsWith('GET _apis/wit/workitems/')).every((c) => !c.includes('fields='))).toBe(true);
    // Only the requested fields are kept, as in a batch read.
    expect(out.items[0].fields).toEqual({ 'System.Id': 1, 'System.Title': 'Requirement 1' });
  });
  it('a required field that does not exist stops the run with its name', async () => {
    const ado = fakeAdo([definition, flat([1]), [/^POST _apis\/wit\/workitemsbatch/, () => { throw tf51535('Custom.CustomerID'); }]]);
    await expect(retrieveQuery({ ado, queryRef: 'q', extraFields: ['Custom.CustomerID'], requiredFields: ['Custom.CustomerID'] })).rejects.toThrow('Custom.CustomerID');
  });
});
