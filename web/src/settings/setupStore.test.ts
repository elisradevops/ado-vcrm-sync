// The saved setup per ADO project (DEC-081, DEC-082): stored through the
// extension data REST API, versioned by __etag, never silently overwritten.
import { describe, expect, it } from 'vitest';
import { AdoHttpError, type AdoRest } from '../probe/adoRest';
import { matchLayout, MAX_LAYOUTS, mergeSetup, restSetupStore, SetupConflictError, withValuePairs, type SavedSetup } from './setupStore';

/** ADO's document semantics: POST creates (conflict if it exists), PATCH needs the current __etag. */
function fakeAdo(): AdoRest & { docs: Map<string, Record<string, unknown>>; paths: string[] } {
  const docs = new Map<string, Record<string, unknown>>();
  const paths: string[] = [];
  const fail = (status: number, msg: string) => new AdoHttpError(status, 'x', msg);
  return {
    collectionUri: 'https://tfs/', project: 'Falcon', docs, paths,
    async get<T>(path: string) {
      paths.push(`GET ${path}`);
      if (path.startsWith('_apis/projects/Falcon')) return { id: '0f8fad5b-d9cb-469f-a165-70867728950e' } as T;
      const d = docs.get(path.split('/Documents/')[1].split('?')[0]);
      if (!d) throw fail(404, 'DocumentDoesNotExistException');
      return d as T;
    },
    async send<T>(method: 'POST' | 'PATCH', path: string, body: unknown) {
      paths.push(`${method} ${path}`);
      const doc = body as Record<string, unknown> & { id: string };
      const cur = docs.get(doc.id);
      if (method === 'POST' && cur) throw fail(409, 'DocumentExistsException');
      if (method === 'PATCH' && (!cur || String(cur.__etag) !== String(doc.__etag))) throw fail(409, 'InvalidDocumentVersionException');
      const saved = { ...doc, __etag: Number(cur?.__etag ?? 0) + 1 };
      docs.set(doc.id, saved);
      return saved as T;
    },
  };
}

const setup = (over: Partial<SavedSetup> = {}): SavedSetup => ({
  version: 1, queryRef: 'Shared Queries/VCRM Falcon', idField: 'Custom.CustomerID',
  valuePairs: { 'Custom.TestPhase': { QT: 'Qualification' } }, columnPairs: { Requirement: 'System.Description' },
  layouts: [{ headers: ['Req ID', 'Title'], headerRow: 3, idColumn: 'Req ID' }], savedAt: '2026-12-07T10:00:00.000Z', ...over,
});

describe('restSetupStore', () => {
  it('nothing saved yet loads as null', async () => {
    expect(await restSetupStore(fakeAdo()).load()).toBeNull();
  });
  it('saves one document per project, keyed by the project ID, and loads it back', async () => {
    const ado = fakeAdo();
    const store = restSetupStore(ado);
    const etag = await store.save(setup(), null);
    expect([...ado.docs.keys()]).toEqual(['setup-0f8fad5b-d9cb-469f-a165-70867728950e']);
    expect(ado.paths.at(-1)).toMatch(/^POST _apis\/ExtensionManagement\/InstalledExtensions\/elisradevops\/ado-vcrm-sync\/Data\/Scopes\/Default\/Current\/Collections\/setups\/Documents\?api-version=/);
    expect(await store.load()).toEqual({ setup: setup(), etag });
  });
  it('saving over a newer save is refused, not overwritten', async () => {
    const ado = fakeAdo();
    const mine = restSetupStore(ado);
    const theirs = restSetupStore(ado);
    const first = await mine.save(setup(), null);
    await theirs.save(setup({ idField: 'Custom.Other' }), first);
    await expect(mine.save(setup({ queryRef: 'mine' }), first)).rejects.toBeInstanceOf(SetupConflictError);
    expect((await mine.load())!.setup.idField).toBe('Custom.Other');
  });
  it('creating when someone else created first is a conflict too', async () => {
    const ado = fakeAdo();
    await restSetupStore(ado).save(setup(), null);
    await expect(restSetupStore(ado).save(setup(), null)).rejects.toBeInstanceOf(SetupConflictError);
  });
});

describe('mergeSetup', () => {
  const run = { queryRef: 'q2', idField: 'Custom.CustomerID', valuePairs: { 'Custom.VerificationMethod': { T: 'Test' } }, columnPairs: { Title: 'System.Title' }, layout: { headers: ['ID', 'Name'], headerRow: 1, idColumn: 'ID' } };
  it('this run wins; pairs for columns and fields not in this run are kept', () => {
    const m = mergeSetup(setup(), run, new Date('2026-12-07T12:00:00Z'));
    expect(m.queryRef).toBe('q2');
    expect(m.valuePairs).toEqual({ 'Custom.TestPhase': { QT: 'Qualification' }, 'Custom.VerificationMethod': { T: 'Test' } });
    expect(m.columnPairs).toEqual({ Requirement: 'System.Description', Title: 'System.Title' });
    expect(m.layouts.map((l) => l.idColumn)).toEqual(['ID', 'Req ID']);
  });
  it('remembers the SharePoint link of the last run that used one (DEC-089); an upload keeps it', () => {
    const withLink = mergeSetup(setup(), { ...run, sourceLink: 'https://contoso.sharepoint.com/:x:/s/P/Ea1' }, new Date());
    expect(withLink.sourceLink).toBe('https://contoso.sharepoint.com/:x:/s/P/Ea1');
    expect(mergeSetup(withLink, run, new Date()).sourceLink).toBe('https://contoso.sharepoint.com/:x:/s/P/Ea1');
  });
  it('keeps at most MAX_LAYOUTS layouts, newest first, without duplicates', () => {
    let s: SavedSetup | null = null;
    for (let i = 0; i < MAX_LAYOUTS + 3; i++) s = mergeSetup(s, { ...run, layout: { headers: [`H${i}`], headerRow: 1, idColumn: `H${i}` } }, new Date());
    s = mergeSetup(s, { ...run, layout: { headers: [`H${MAX_LAYOUTS + 2}`], headerRow: 1, idColumn: `H${MAX_LAYOUTS + 2}` } }, new Date());
    expect(s!.layouts).toHaveLength(MAX_LAYOUTS);
    expect(s!.layouts[0].idColumn).toBe(`H${MAX_LAYOUTS + 2}`);
    expect(new Set(s!.layouts.map((l) => l.idColumn)).size).toBe(MAX_LAYOUTS);
  });
});

describe('matchLayout', () => {
  const layouts = [{ headers: ['Req ID', 'Title', 'Method', 'Phase', 'Level'], headerRow: 3, idColumn: 'Req ID' }];
  it('recognizes the same layout, even with one column added or renamed', () => {
    expect(matchLayout(layouts, (r) => (r === 3 ? ['Req ID', 'Title', 'Method', 'Phase', 'Level (new)', 'Notes'] : []))?.headerRow).toBe(3);
  });
  it('does not match when the ID column is missing or the headers moved', () => {
    expect(matchLayout(layouts, () => ['ID', 'Title', 'Method', 'Phase', 'Level'])).toBeNull();
    expect(matchLayout(layouts, (r) => (r === 1 ? ['Req ID', 'Title', 'Method', 'Phase', 'Level'] : []))).toBeNull();
  });
});

describe('withValuePairs', () => {
  it('replaces the value pairs as a whole (the dictionary screen saves every pair) and keeps the rest', () => {
    const prev: SavedSetup = { version: 1, queryRef: 'Shared Queries/VCRM', idField: 'Custom.CustomerId', valuePairs: { R: { F: 'Functional', I: 'Interface' } }, columnPairs: { Type: 'R' }, layouts: [], savedAt: '2026-12-01T00:00:00.000Z' };
    const next = withValuePairs(prev, { R: { F: 'Feature' }, T: {} }, new Date('2026-12-07T10:00:00Z'));
    expect(next).toEqual({ ...prev, valuePairs: { R: { F: 'Feature' }, T: {} }, savedAt: '2026-12-07T10:00:00.000Z' });
  });
});
