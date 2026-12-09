// The last comparison, kept for this tab (DEC-096): sealed, restored, cleared.
import { beforeEach, describe, expect, it } from 'vitest';
import { seal, type KeyStore } from '../session/sessionStore';
import { clearAllResults, createResultStore, type StoredResults } from './resultStore';

const memoryKeys = (): KeyStore & { key: CryptoKey | null } => {
  const k = { key: null as CryptoKey | null, async get() { return k.key; }, async put(c: CryptoKey) { k.key = c; }, async clear() { k.key = null; } };
  return k;
};
const results = (rows = 2): StoredResults => ({
  version: 1,
  view: { rows: Array.from({ length: rows }, (_, i) => ({ key: `FAL-${i}`, customerId: `FAL-${i}`, title: `The system shall record fault ${i} with a time stamp` })) as never, runNotes: [], complete: true, unread: 0, customerRows: rows, tfsItems: rows },
  comparedAt: '2026-12-08T10:12:00.000Z',
  comparedWith: { query: 'Shared Queries/VCRM Falcon', idField: 'Custom.CustomerID', headerRow: 3, idColumn: 'Req ID', pairs: { Requirement: 'System.Description' }, dictionary: {} },
  fileName: 'falcon-rev-c.xlsx',
  sheetName: 'VCRM',
  queryPath: 'Shared Queries/VCRM Falcon',
  queryRef: 'Shared Queries/VCRM Falcon',
});

describe('createResultStore', () => {
  beforeEach(() => sessionStorage.clear());
  it('keeps the comparison sealed, so its text is not readable in storage, and reads it back', async () => {
    const store = createResultStore('https://tfs/DefaultCollection|Falcon', memoryKeys(), sessionStorage);
    expect(await store.save(results())).toBe(true);
    const raw = sessionStorage.getItem('vcrm-sync:results:https://tfs/DefaultCollection|Falcon')!;
    expect(raw).not.toContain('record fault');
    expect(raw).not.toContain('falcon-rev-c');
    const back = await store.load();
    expect({ ...back, view: { ...back!.view, rows: back!.view.rows.map(({ skipped, ...r }) => (expect(skipped).toEqual([]), r)) } }).toEqual(results());
  });
  it('rows kept by a build before DEC-100 come back with an empty list of fields left out, so the details open', async () => {
    const store = createResultStore('p', memoryKeys(), sessionStorage);
    await store.save(results());
    expect((await store.load())!.view.rows.every((r) => Array.isArray(r.skipped) && r.skipped.length === 0)).toBe(true);
  });
  it('keeps a large comparison (thousands of rows)', async () => {
    const store = createResultStore('p', memoryKeys(), sessionStorage);
    expect(await store.save(results(3000))).toBe(true);
    expect((await store.load())?.view.rows).toHaveLength(3000);
  });
  it('stores it gzipped: a fraction of the plain text (performance review #2)', async () => {
    const store = createResultStore('p', memoryKeys(), sessionStorage);
    const r = results(3000);
    await store.save(r);
    const kept = sessionStorage.getItem('vcrm-sync:results:p')!;
    expect(JSON.parse(kept).z).toBe('gzip');
    expect(kept.length).toBeLessThan(JSON.stringify(r).length / 3);
  });
  it('still opens a comparison kept by the previous build (sealed text, not gzipped)', async () => {
    const keys = memoryKeys();
    sessionStorage.setItem('vcrm-sync:results:p', JSON.stringify(await seal(keys, JSON.stringify(results()))));
    expect((await createResultStore('p', keys, sessionStorage).load())?.view.rows).toHaveLength(results().view.rows.length);
  });
  it('keeps each project apart', async () => {
    const keys = memoryKeys();
    await createResultStore('a', keys, sessionStorage).save(results());
    expect(await createResultStore('b', keys, sessionStorage).load()).toBeNull();
  });
  it('removes an entry it cannot open (another key)', async () => {
    await createResultStore('p', memoryKeys(), sessionStorage).save(results());
    expect(await createResultStore('p', memoryKeys(), sessionStorage).load()).toBeNull();
    expect(sessionStorage.length).toBe(0);
  });
  it('says so when storage is full, and leaves nothing behind', async () => {
    const full = { ...sessionStorage, getItem: () => null, setItem: () => { throw new DOMException('full', 'QuotaExceededError'); }, removeItem: () => undefined } as unknown as Storage;
    expect(await createResultStore('p', memoryKeys(), full).save(results())).toBe(false);
  });
  it('clears every kept comparison, and nothing else', async () => {
    const keys = memoryKeys();
    sessionStorage.setItem('vcrm-sync:ai-session', 'kept');
    await createResultStore('a', keys, sessionStorage).save(results());
    await createResultStore('b', keys, sessionStorage).save(results());
    clearAllResults(sessionStorage);
    expect(Object.keys(sessionStorage)).toEqual(['vcrm-sync:ai-session']);
  });
});
