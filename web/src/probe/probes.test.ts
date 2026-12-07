import { describe, expect, it, vi } from 'vitest';
import { createAdoRest, AdoHttpError, type AdoRest } from './adoRest';
import { isAuthMessageFor, AUTH_MESSAGE_TYPE } from './relayProbes';
import { appendAsOf, runRevisionsProbe } from './revisionsProbe';
import { runProcessProbe } from './processProbe';
import { runCustomerIdProbe } from './customerIdProbe';
import { runExtDataProbe, type DataManagerLike } from './extDataProbe';
import { queryRefToPath, runColumnTypesProbe, runQueryProbe } from './queryProbe';
import { downloadResult } from './downloadProbe';

/** Fake ADO: routes by "METHOD path-without-query-prefix" regex. */
function fakeAdo(routes: [RegExp, (body?: unknown) => unknown][]): AdoRest & { calls: string[] } {
  const calls: string[] = [];
  const handle = (method: string, path: string, body?: unknown) => {
    const key = `${method} ${path}`;
    calls.push(key);
    const hit = routes.find(([re]) => re.test(key));
    if (!hit) return Promise.reject(new AdoHttpError(404, key, 'not mocked'));
    try {
      return Promise.resolve(hit[1](body));
    } catch (e) {
      return Promise.reject(e);
    }
  };
  return {
    collectionUri: 'https://tfs.example.com/Coll/',
    project: 'Falcon',
    calls,
    get: <T,>(p: string) => handle('GET', p) as Promise<T>,
    send: <T,>(m: 'POST' | 'PATCH', p: string, b: unknown) => handle(m, p, b) as Promise<T>,
  };
}

describe('createAdoRest', () => {
  it('builds collection/project URLs and surfaces HTTP errors with status', async () => {
    const fetchFn = vi.fn(async () => new Response('{"message":"nope"}', { status: 403 }));
    const ado = createAdoRest({ baseUrl: 'https://tfs/Coll', project: 'My Proj', headers: async () => ({ Authorization: 'Bearer t' }), fetchFn });
    await expect(ado.get('{project}/_apis/wit/x?api-version=7.0')).rejects.toMatchObject({ status: 403 });
    const [url, init] = fetchFn.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://tfs/Coll/My%20Proj/_apis/wit/x?api-version=7.0');
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer t');
  });

  it('standalone: sends to the relay with the ADO URL and PAT headers', async () => {
    const fetchFn = vi.fn(async () => new Response('{"id":"p1"}', { status: 200 }));
    const ado = createAdoRest({
      baseUrl: 'https://relay/ado',
      collectionUri: 'https://tfs/Coll',
      project: 'P',
      headers: async () => ({ 'X-Ado-Org-Url': 'https://tfs/Coll', 'X-Ado-PAT': 'pat' }),
      fetchFn,
    });
    await ado.get('_apis/projects/P?api-version=7.0');
    const [url, init] = fetchFn.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://relay/ado/_apis/projects/P?api-version=7.0');
    expect(init.headers).toMatchObject({ 'X-Ado-Org-Url': 'https://tfs/Coll', 'X-Ado-PAT': 'pat' });
    expect(ado.collectionUri).toBe('https://tfs/Coll/');
  });
});

describe('isAuthMessageFor', () => {
  const popup = {} as Window;
  const msg = (origin: string, source: unknown, data: unknown) => ({ origin, source, data }) as MessageEvent;
  const good = { type: AUTH_MESSAGE_TYPE, ok: true, requestId: 'r1', handleCode: 'h' };
  it('accepts only the relay origin, our popup and our request id', () => {
    expect(isAuthMessageFor(msg('https://relay', popup, good), 'https://relay', popup, 'r1')).toBe(true);
    expect(isAuthMessageFor(msg('https://evil', popup, good), 'https://relay', popup, 'r1')).toBe(false);
    expect(isAuthMessageFor(msg('https://relay', {}, good), 'https://relay', popup, 'r1')).toBe(false);
    expect(isAuthMessageFor(msg('https://relay', popup, { ...good, requestId: 'r2' }), 'https://relay', popup, 'r1')).toBe(false);
    expect(isAuthMessageFor(msg('https://relay', popup, { ...good, type: 'other' }), 'https://relay', popup, 'r1')).toBe(false);
  });
});

describe('appendAsOf', () => {
  it('replaces an existing ASOF clause', () => {
    expect(appendAsOf("SELECT x FROM WorkItems ASOF '2020-01-01'", '2026-01-01T00:00:00Z')).toBe("SELECT x FROM WorkItems ASOF '2026-01-01T00:00:00Z'");
  });
});

describe('runProcessProbe', () => {
  const layout = {
    pages: [{ sections: [{ groups: [{ controls: [
      { id: 'c', isContribution: true, contribution: { contributionId: 'pub.ext.multivalue-form-control', inputs: { FieldName: 'Custom.Phase', Values: '' } } },
    ] }] }] }],
  };
  const manifest = { cascades: { 'Custom.Method': { Test: { 'Custom.Phase': ['QT'] } } } };
  const routes: [RegExp, (b?: unknown) => unknown][] = [
    [/states/, () => ({ value: [{ name: 'Active', category: 'InProgress' }, { name: 'Removed', category: 'Removed' }] })],
    [/fields\?\$expand=allowedValues/, () => ({ value: [
      { referenceName: 'System.Title', name: 'Title' },
      { referenceName: 'Custom.Phase', name: 'Phase', allowedValues: ['QT', 'ATP', 'QT;ATP'] },
      { referenceName: 'Custom.Method', name: 'Method', allowedValues: ['Test', 'Analysis'] },
    ] })],
    [/GET \{project\}\/_apis\/wit\/workitemtypes\/Requirement\?/, () => ({ transitions: { Active: [{ to: 'Removed' }], '': [{ to: 'Active' }] } })],
    [/GET _apis\/projects\/Falcon\?/, () => ({ id: 'pid' })],
    [/properties\?api-version=7\.0-preview\.1&keys=/, () => ({ value: [{ name: 'Elisra.CascadeManifest', value: JSON.stringify(manifest) }] })],
    [/properties\?api-version=7\.0-preview\.1$/, () => ({ value: [{ name: 'System.ProcessTemplateType', value: 'proc-1' }] })],
    [/processes\/proc-1\/workitemtypes\?/, () => ({ value: [{ name: 'Requirement', referenceName: 'Inh.Requirement' }] })],
    [/processes\/proc-1\/workItemTypes\/Inh\.Requirement\/layout/, () => layout],
    [/processes\/proc-1\?/, () => ({ name: 'Inherited CMMI', customizationType: 'inherited' })],
    [/fields\/Custom\.Phase\?/, () => ({ referenceName: 'Custom.Phase', name: 'Phase', type: 'string', isPicklist: true, isPicklistSuggested: true, picklistId: 'pl1' })],
    [/fields\/Custom\.Method\?/, () => ({ referenceName: 'Custom.Method', name: 'Method', type: 'string', isPicklist: true, isPicklistSuggested: false, picklistId: 'pl2' })],
    [/lists\/pl1/, () => ({ items: ['QT', 'ATP', 'QT;ATP'] })],
    [/lists\/pl2/, () => ({ items: ['Test', 'Analysis'] })],
    [/PATCH _apis\/wit\/workitems\/42\?validateOnly=true/, () => ({ id: 42 })],
  ];

  it('resolves every choice field generically and finds the Removed state by category', async () => {
    const ado = fakeAdo(routes);
    const out = await runProcessProbe({ ado, workItemType: 'Requirement', workItemId: 42 });
    expect(out.removedState).toBe('Removed');
    const phase = out.domains.find((d) => d.referenceName === 'Custom.Phase')!;
    expect(phase).toMatchObject({ kind: 'multi', allowedValues: ['QT', 'ATP'], serverEnforced: false, cascaded: true, writeSeparator: ';' });
    const method = out.domains.find((d) => d.referenceName === 'Custom.Method')!;
    expect(method).toMatchObject({ kind: 'single', serverEnforced: true, cascaded: false });
    expect(out.domains.some((d) => d.referenceName === 'System.Title')).toBe(false);
    expect(ado.calls.some((c) => c.startsWith('PATCH') && c.includes('validateOnly=true'))).toBe(true);
    expect(out.result.verdict).toBe('works');
  });

  it('falls back to "layout unavailable" on an XML process instead of failing', async () => {
    const ado = fakeAdo(routes.map(([re, fn]) => (String(re).includes('7\\.0-preview\\.1$') ? [re, () => ({ value: [] })] : [re, fn])));
    const out = await runProcessProbe({ ado, workItemType: 'Requirement' });
    const phase = out.domains.find((d) => d.referenceName === 'Custom.Phase')!;
    expect(phase.kind).toBe('single'); // no layout and no data probe here → stays single until confirmed
    expect(out.result.verdict).toBe('works_with_change');
  });
});

describe('runRevisionsProbe', () => {
  it('checks ASOF WIQL, batch asOf and pages revisions', async () => {
    const asOf = '2026-06-01T00:00:00Z';
    const revs = Array.from({ length: 250 }, (_, i) => ({ rev: i + 1, fields: i === 0 ? { 'System.Id': 1, 'Old.Field': 'x' } : { 'System.Id': 1 } }));
    const ado = fakeAdo([
      [/POST \{project\}\/_apis\/wit\/wiql/, (b) => ({ workItems: String((b as { query: string }).query).includes('ASOF') ? [{ id: 1 }] : [{ id: 1 }, { id: 2 }] })],
      [/workitemsbatch/, (b) => {
        expect(b).toMatchObject({ asOf, ids: [1] });
        return { value: [{ id: 1, fields: { 'System.ChangedDate': '2026-05-01T00:00:00Z' } }] };
      }],
      [/workitems\/1\?asOf=/, () => ({ rev: 3 })],
      [/revisions\?\$top=200&\$skip=0/, () => ({ value: revs.slice(0, 200) })],
      [/revisions\?\$top=200&\$skip=200/, () => ({ value: revs.slice(200) })],
    ]);
    const r = await runRevisionsProbe({ ado, workItemType: 'Requirement', asOfIso: asOf, workItemId: 1 });
    expect(r.verdict).toBe('works');
    expect(r.steps.find((s) => s.name.startsWith('revisions of'))?.detail).toContain('250 revision(s)');
    expect(r.steps.find((s) => s.name.startsWith('fields in older'))?.detail).toBe('Old.Field');
  });
});

describe('runCustomerIdProbe', () => {
  it('ranks candidate fields by fill rate', async () => {
    const ado = fakeAdo([
      [/fields\?api-version/, () => ({ value: [
        { referenceName: 'System.CustomerId', name: 'Customer ID' },
        { referenceName: 'Custom.ReqId', name: 'Req ID' },
        { referenceName: 'System.Title', name: 'Title' },
      ] })],
      [/wiql/, (b) => {
        const q = (b as { query: string }).query;
        const n = q.includes('System.CustomerId') ? 3 : q.includes('Custom.ReqId') ? 9 : 10;
        return { workItems: Array.from({ length: n }) };
      }],
    ]);
    const out = await runCustomerIdProbe({ ado, workItemType: 'Requirement' });
    expect(out.ranked.map((c) => c.referenceName)).toEqual(['Custom.ReqId', 'System.CustomerId']);
    expect(out.result.summary).toContain('Custom.ReqId (9/10)');
  });
});

describe('runExtDataProbe', () => {
  it('finds the largest size that round-trips and checks etags', async () => {
    const docs = new Map<string, Record<string, unknown>>();
    let etag = 0;
    const mgr: DataManagerLike = {
      async setDocument(_c, doc) {
        const d = doc as Record<string, unknown>;
        if (String(d.payload ?? '').length > 300 * 1024) throw new Error('Document too large');
        const saved = { ...d, __etag: ++etag };
        docs.set(String(d.id), saved);
        return saved;
      },
      async getDocument(_c, id) {
        return docs.get(id)!;
      },
      async updateDocument(_c, doc) {
        const d = doc as Record<string, unknown>;
        if (docs.get(String(d.id))?.__etag !== d.__etag) throw new Error('etag conflict');
        const saved = { ...d, __etag: ++etag };
        docs.set(String(d.id), saved);
        return saved;
      },
      async deleteDocument(_c, id) {
        docs.delete(id);
      },
    };
    const r = await runExtDataProbe(async () => mgr);
    expect(r.summary).toBe('largest document that round-tripped: 256 KB');
    expect(r.steps.find((s) => s.name.startsWith('stale __etag'))?.ok).toBe(true);
    expect(r.verdict).toBe('works_with_change'); // the 1 MB step failed
    expect(docs.size).toBe(0); // cleaned up
  });
});

describe('runQueryProbe', () => {
  it('encodes a query path per segment', () => {
    expect(queryRefToPath('/Shared Queries/VCRM/Falcon reqs/')).toBe('Shared%20Queries/VCRM/Falcon%20reqs');
  });
  it('takes a query link copied from the browser', () => {
    const id = '1c2d3e4f-5a6b-4c7d-8e9f-0a1b2c3d4e5f';
    expect(queryRefToPath(`https://tfs.example/tfs/DefaultCollection/Falcon/_queries/query/${id}/`)).toBe(id);
    expect(queryRefToPath(`https://tfs.example/tfs/DefaultCollection/Falcon/_queries/query-edit/${id.toUpperCase()}`)).toBe(id.toUpperCase());
    expect(queryRefToPath(`http://tfs.example/DefaultCollection/Falcon/_queries?id=${id}&_a=query`)).toBe(id);
    expect(() => queryRefToPath('https://tfs.example/DefaultCollection/Falcon/_workitems')).toThrow(/does not point to a saved query/);
  });

  it('reads a tree query, reduces it to distinct items and checks the columns', async () => {
    let batchBody: unknown;
    const ado = fakeAdo([
      [/queries\/Shared%20Queries\/VCRM\?\$expand=all/, () => ({
        id: 'q1', name: 'VCRM', path: 'Shared Queries/VCRM', queryType: 'tree',
        columns: [{ referenceName: 'System.Id', name: 'ID' }, { referenceName: 'Custom.CustomerId', name: 'Customer ID' }, { referenceName: 'System.Description', name: 'Description' }],
      })],
      [/wiql\/q1/, () => ({ queryType: 'tree', workItemRelations: [
        { rel: null, source: null, target: { id: 1 } },
        { rel: 'System.LinkTypes.Hierarchy-Forward', source: { id: 1 }, target: { id: 2 } },
      ] })],
      [/workitemsbatch/, (b) => { batchBody = b; return { value: [{ id: 1, fields: {} }, { id: 2, fields: {} }] }; }],
    ]);
    const out = await runQueryProbe({ ado, queryRef: 'Shared Queries/VCRM' });
    expect(out.ids).toEqual([1, 2]);
    expect(out.columns).toHaveLength(3);
    expect(batchBody).toMatchObject({ ids: [1, 2], fields: ['System.Id', 'Custom.CustomerId', 'System.Description'] });
    expect(out.result.verdict).toBe('works');
  });

  it('flags a query without a Customer ID column and refuses a folder', async () => {
    const noId = fakeAdo([
      [/queries\//, () => ({ id: 'q2', name: 'X', path: 'P/X', queryType: 'flat', columns: [{ referenceName: 'System.Title', name: 'Title' }] })],
      [/wiql\/q2/, () => ({ queryType: 'flat', workItems: [{ id: 5 }] })],
      [/workitemsbatch/, () => ({ value: [{ id: 5, fields: {} }] })],
    ]);
    const r1 = await runQueryProbe({ ado: noId, queryRef: 'P/X' });
    expect(r1.result.verdict).toBe('works_with_change');
    expect(r1.result.steps.find((s) => s.name.startsWith('a Customer ID'))?.ok).toBe(false);

    const folder = fakeAdo([[/queries\//, () => ({ id: 'f', name: 'F', path: 'Shared Queries', isFolder: true })]]);
    const r2 = await runQueryProbe({ ado: folder, queryRef: 'Shared Queries' });
    expect(r2.result.verdict).toBe('blocked');
  });
});

describe('runColumnTypesProbe', () => {
  it('classifies every column by its field type', async () => {
    const types: Record<string, object> = {
      'System.Id': { referenceName: 'System.Id', name: 'ID', type: 'integer' },
      'System.Description': { referenceName: 'System.Description', name: 'Description', type: 'html' },
      'Custom.Phase': { referenceName: 'Custom.Phase', name: 'Phase', type: 'string', isPicklist: true },
    };
    const ado = fakeAdo([[/fields\/([^?]+)\?/, () => undefined]]);
    ado.get = (async (p: string) => types[decodeURIComponent(/fields\/([^?]+)/.exec(p)![1])]) as AdoRest['get'];
    const out = await runColumnTypesProbe({ ado, columns: Object.values(types) as { referenceName: string; name: string }[] });
    expect(out.classes).toEqual({ 'System.Id': 'excluded', 'System.Description': 'html', 'Custom.Phase': 'choice' });
    expect(out.result.summary).toBe('1 excluded, 1 html, 1 choice');
  });
});

describe('downloadResult', () => {
  const ok = { ok: true, detail: 'ok' };
  it('waits for the user before deciding', () => {
    expect(downloadResult([{ method: 'anchor', triggered: ok }]).verdict).toBe('running');
  });
  it('works via the link, works with a change via a new tab, blocked when neither arrived', () => {
    expect(downloadResult([{ method: 'anchor', triggered: ok, userSawFile: true }]).verdict).toBe('works');
    expect(
      downloadResult([
        { method: 'anchor', triggered: ok, userSawFile: false },
        { method: 'newTab', triggered: ok, userSawFile: true },
      ]).verdict,
    ).toBe('works_with_change');
    expect(downloadResult([{ method: 'anchor', triggered: ok, userSawFile: false }]).verdict).toBe('blocked');
  });
});
