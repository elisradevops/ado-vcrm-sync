// The project's saved queries for the picker, and its Customer ID fields.
import { describe, expect, it } from 'vitest';
import type { AdoRest } from '../probe/adoRest';
import { filterQueries, listQueries, projectFields } from './projectCatalog';

const ado = (routes: Record<string, unknown>, calls: string[] = []): AdoRest => ({
  collectionUri: 'https://tfs/', project: 'Falcon',
  async get<T>(path: string) {
    calls.push(path);
    const key = Object.keys(routes).find((k) => path.startsWith(k));
    if (!key) throw new Error(`no route ${path}`);
    return routes[key] as T;
  },
  async send<T>() { return undefined as T; },
});

describe('listQueries', () => {
  it('lists every query in My and Shared Queries, reading folders deeper than two levels', async () => {
    const calls: string[] = [];
    const r = await listQueries(ado({
      '{project}/_apis/wit/queries/f-deep': { id: 'f-deep', name: 'Deep', path: 'Shared Queries/VCRM/Deep', isFolder: true, children: [{ id: 'q3', name: 'Old revision', path: 'Shared Queries/VCRM/Deep/Old revision', queryType: 'tree' }] },
      '{project}/_apis/wit/queries?': { value: [
        { id: 'my', name: 'My Queries', path: 'My Queries', isFolder: true, children: [{ id: 'q1', name: 'Mine', path: 'My Queries/Mine', queryType: 'flat' }] },
        { id: 'sh', name: 'Shared Queries', path: 'Shared Queries', isFolder: true, children: [
          { id: 'f-vcrm', name: 'VCRM', path: 'Shared Queries/VCRM', isFolder: true, hasChildren: true, children: [
            { id: 'q2', name: 'VCRM Orion', path: 'Shared Queries/VCRM/VCRM Orion', queryType: 'oneHop' },
            { id: 'f-deep', name: 'Deep', path: 'Shared Queries/VCRM/Deep', isFolder: true, hasChildren: true },
          ] },
        ] },
      ] },
    }, calls));
    expect(r.cut).toBe(false);
    expect(r.queries.map((q) => [q.path, q.folder, q.queryType])).toEqual([
      ['My Queries/Mine', 'My Queries', 'flat'],
      ['Shared Queries/VCRM/Deep/Old revision', 'Shared Queries / VCRM / Deep', 'tree'],
      ['Shared Queries/VCRM/VCRM Orion', 'Shared Queries / VCRM', 'oneHop'],
    ]);
    expect(calls.filter((c) => c.includes('f-deep'))).toHaveLength(1);
  });
  it('filters by every word typed, against the folder path and the name', async () => {
    const qs = [{ id: '1', name: 'VCRM Orion', path: 'Shared Queries/VCRM/VCRM Orion', folder: '', queryType: 'flat' }, { id: '2', name: 'Bugs', path: 'Shared Queries/Bugs', folder: '', queryType: 'flat' }];
    expect(filterQueries(qs, 'vcrm or').map((q) => q.id)).toEqual(['1']);
    expect(filterQueries(qs, '  ')).toHaveLength(2);
  });
});

describe('projectFields', () => {
  it('finds the fields that can hold a Customer ID among the project fields', async () => {
    const r = await projectFields(ado({ '{project}/_apis/wit/fields': { value: [
      { referenceName: 'System.Title', name: 'Title' }, { referenceName: 'Custom.CustomerRequirementId', name: 'CustomerRequirementId' }, { referenceName: 'Custom.Owner', name: 'Owner' },
    ] } }));
    expect(r.customerIdFields).toEqual([{ referenceName: 'Custom.CustomerRequirementId', name: 'CustomerRequirementId' }]);
    expect(r.fields).toHaveLength(3);
  });
  it('none found is an empty list', async () => {
    expect((await projectFields(ado({ '{project}/_apis/wit/fields': { value: [{ referenceName: 'System.Title', name: 'Title' }] } }))).customerIdFields).toEqual([]);
  });
});
