import { describe, expect, it } from 'vitest';
import { comparisonClass, distinctWorkItemIds } from './query';

describe('distinctWorkItemIds', () => {
  it('flat query', () => {
    expect(distinctWorkItemIds({ queryType: 'flat', workItems: [{ id: 3 }, { id: 1 }, { id: 3 }] })).toEqual([3, 1]);
  });
  it('tree query: roots (source null) and children, each once', () => {
    expect(
      distinctWorkItemIds({
        queryType: 'tree',
        workItemRelations: [
          { rel: null, source: null, target: { id: 10 } },
          { rel: 'System.LinkTypes.Hierarchy-Forward', source: { id: 10 }, target: { id: 11 } },
          { rel: 'System.LinkTypes.Hierarchy-Forward', source: { id: 10 }, target: { id: 12 } },
          { rel: null, source: null, target: { id: 11 } },
        ],
      }),
    ).toEqual([10, 11, 12]);
  });
  it('one-hop (direct links) query includes both ends', () => {
    expect(
      distinctWorkItemIds({
        queryType: 'oneHop',
        workItemRelations: [
          { rel: null, source: null, target: { id: 1 } },
          { rel: 'Microsoft.VSTS.Common.TestedBy-Forward', source: { id: 1 }, target: { id: 50 } },
        ],
      }),
    ).toEqual([1, 50]);
  });
  it('empty result', () => {
    expect(distinctWorkItemIds({})).toEqual([]);
  });
});

describe('comparisonClass', () => {
  const f = (referenceName: string, type: string, isPicklist = false) => comparisonClass({ referenceName, type, isPicklist });
  it('maps ADO field types to comparison rules', () => {
    expect(f('System.Title', 'string')).toBe('text');
    expect(f('System.Description', 'html')).toBe('html');
    expect(f('Custom.Phase', 'string', true)).toBe('choice');
    expect(f('Custom.Prio', 'picklistInteger')).toBe('choice');
    expect(f('Microsoft.VSTS.Common.Priority', 'integer')).toBe('number');
    expect(f('System.ChangedDate', 'dateTime')).toBe('date');
    expect(f('System.AssignedTo', 'identity')).toBe('identity');
    expect(f('System.AreaPath', 'treePath')).toBe('path');
    expect(f('Custom.Flag', 'boolean')).toBe('boolean');
  });
  it('never compares identifying or unsupported columns', () => {
    expect(f('System.Id', 'integer')).toBe('excluded');
    expect(f('System.WorkItemType', 'string')).toBe('excluded');
    expect(f('System.History', 'history')).toBe('excluded');
  });
});
