// Plain query errors (task: "clear error if the query is invalid or the user
// has no permission"): the cause and the fix, plus the status and TF code. Also reading the query again (performance
// review #4) and the column samples (#11).
import { describe, expect, it } from 'vitest';
import { AdoHttpError } from '../probe/adoRest';
import { fakeAdo, type FakeHandler } from '../test/fakeAdo';
import { columnSample, explainQueryError, loadQuery, type QueryData } from './pipeline';

const http = (status: number, body = '') => new AdoHttpError(status, 'https://tfs.example/x', body);

describe('explainQueryError', () => {
  it('names the cause and the fix for each common failure, with the code', () => {
    expect(explainQueryError(http(404, '{"message":"TF401243: The query does not exist."}'))).toBe('The query was not found in this project. Check the path, ID or link, and that the query is in this project. (404 TF401243)');
    expect(explainQueryError(http(403))).toMatch(/^You do not have permission .+ \(403\)$/);
    expect(explainQueryError(http(401))).toMatch(/^Azure DevOps did not accept your sign-in\..+\(401\)$/);
    expect(explainQueryError(http(400, 'TF51005: bad wiql'))).toMatch(/could not run this query.+\(400 TF51005\)$/);
    expect(explainQueryError(http(503))).toMatch(/give your administrator this code: \(503\)$/);
  });
  it('does not repeat server text, which can name items or paths (DEC-063)', () => {
    expect(explainQueryError(http(404, 'TF401243: Shared Queries/Secret project/q does not exist'))).not.toContain('Secret');
  });
  it('a network failure says so; other errors keep their message', () => {
    expect(explainQueryError(new TypeError('Failed to fetch'))).toMatch(/could not be reached/);
    expect(explainQueryError(new Error('This link does not point to a saved query.'))).toBe('This link does not point to a saved query.');
  });
});

const columns = [{ referenceName: 'System.Id', name: 'ID' }, { referenceName: 'System.Title', name: 'Title' }, { referenceName: 'Custom.CustomerId', name: 'Customer ID' }];
const record = (id: number) => ({ id, fields: { 'System.Id': id, 'System.Title': `Requirement ${id}`, 'Custom.CustomerId': `SYS-${id}`, 'System.WorkItemType': 'Requirement' } });
const routes = (cols = columns): [RegExp, FakeHandler][] => [
  [/^GET \{project\}\/_apis\/wit\/queries\//, () => ({ id: 'q-1', name: 'VCRM', path: 'Shared Queries/VCRM', columns: cols })],
  [/^GET \{project\}\/_apis\/wit\/wiql\/q-1/, () => ({ queryType: 'flat', workItems: [1, 2, 3].map((id) => ({ id })) })],
  [/^POST _apis\/wit\/workitemsbatch/, (b) => ({ value: (b as { ids: number[] }).ids.map(record) })],
];

describe('reading the query again (performance review #4)', () => {
  it('with the same columns, only the query and its items are read; the field metadata is kept', async () => {
    const previous = { columns: columns.map((c) => ({ ...c, def: null, allowed: ['A'], control: null, sample: [] })), manifest: null } as unknown as QueryData;
    const ado = fakeAdo(routes());
    const data = await loadQuery(ado, 'q', undefined, previous);
    expect(ado.calls.map((c) => c.split(' ')[1].split('?')[0])).toEqual(['{project}/_apis/wit/queries/q', '{project}/_apis/wit/wiql/q-1', '_apis/wit/workitemsbatch']);
    expect(data.columns[1].allowed).toBe(previous.columns[1].allowed); // the same list object: its lookups stay cached
    expect(data.retrieval.items).toHaveLength(3);
  });
  it('when the query\'s columns changed since, everything is read again', async () => {
    const previous = { columns: columns.slice(0, 2).map((c) => ({ ...c, def: null, allowed: undefined, control: null, sample: [] })), manifest: null } as unknown as QueryData;
    const ado = fakeAdo(routes());
    await loadQuery(ado, 'q', undefined, previous);
    expect(ado.calls.some((c) => c.includes('_apis/wit/fields/'))).toBe(true);
  });
});

describe('column samples (performance review #11)', () => {
  it('keeps a few values and the first holding ";", which the field kind is read from', () => {
    expect(columnSample(['a', 'b', 'c', 'd', 'e; f', 'g; h'])).toEqual(['a', 'b', 'c', 'e; f']);
    expect(columnSample(['a; b', 'c'])).toEqual(['a; b', 'c']);
    expect(columnSample([])).toEqual([]);
  });
});

describe('field metadata honesty (A3)', () => {
  const cols = [...columns, { referenceName: 'Sample.Stage', name: 'Stage' }, { referenceName: 'Sample.Method', name: 'Method' }];
  const mixed = (id: number) => ({ id, fields: { ...record(id).fields, 'System.WorkItemType': id === 3 ? 'Task' : 'Requirement' } });
  const meta = (extra: [RegExp, FakeHandler][]) => fakeAdo([
    ...routes(cols).slice(0, 2),
    [/^POST _apis\/wit\/workitemsbatch/, (b) => ({ value: (b as { ids: number[] }).ids.map(mixed) })],
    [/^GET _apis\/wit\/fields\/Sample\.Stage/, () => ({ referenceName: 'Sample.Stage', name: 'Stage', type: 'string', isPicklist: true, isPicklistSuggested: true, picklistId: 'pl-stage' })],
    [/^GET _apis\/wit\/fields\/Sample\.Method/, () => ({ referenceName: 'Sample.Method', name: 'Method', type: 'string', isPicklist: true, picklistId: 'pl-method' })],
    [/^GET _apis\/wit\/fields\//, (_b, p) => ({ referenceName: p!.split('/')[3].split('?')[0], name: 'x', type: 'string' })],
    [/^GET \{project\}\/_apis\/wit\/workitemtypes\/Requirement\/fields/, () => ({ value: [{ referenceName: 'Sample.Stage', allowedValues: ['STAGE-A'] }, { referenceName: 'Sample.Method', allowedValues: ['METHOD-A', 'METHOD-B'] }] })],
    [/^GET _apis\/work\/processes\/lists\/pl-method/, () => ({ items: ['METHOD-A', 'METHOD-B'] })],
    ...extra,
  ]);

  it('names the type the values came from, the mix of types, and where each list came from', async () => {
    const data = await loadQuery(meta([[/^GET _apis\/work\/processes\/lists\/pl-stage/, () => ({ items: ['STAGE-A', 'STAGE-B'] })]]), 'q');
    expect(data.meta.workItemType).toBe('Requirement');
    expect(data.meta.types).toEqual([['Requirement', 2], ['Task', 1]]);
    const col = (r: string) => data.columns.find((c) => c.referenceName === r)!;
    expect([col('Sample.Stage').allowedFrom, col('Sample.Stage').allowed]).toEqual(['picklist', ['STAGE-A', 'STAGE-B']]);
    expect(col('Sample.Method').allowedFrom).toBe('picklist');
  });

  it('says each failed read instead of swallowing it, and keeps the type rules as the fallback', async () => {
    const data = await loadQuery(meta([[/^GET _apis\/work\/processes\/lists\/pl-stage/, () => { throw http(500); }]]), 'q');
    const col = data.columns.find((c) => c.referenceName === 'Sample.Stage')!;
    expect([col.allowedFrom, col.allowed]).toEqual(['type', ['STAGE-A']]);
    expect(data.meta.problems.some((m) => m.startsWith('The picklist of Stage could not be read, so its values come from the Requirement rules.'))).toBe(true);
    // The project properties are not mocked: the form layout and the cascade rules are said to be unreadable.
    expect(data.meta.problems.some((m) => m.startsWith('The form layout of Requirement could not be read'))).toBe(true);
    expect(data.meta.problems.some((m) => m.startsWith('The project\'s cascade rules could not be read'))).toBe(true);
  });
});
