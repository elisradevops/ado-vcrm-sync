// The ADO side of a comparison is a saved query of any type (requirement
// ADO-1/1a): results are reduced to distinct work items, and the query's
// columns decide which fields are compared (ADO-2).
import type { AdoFieldDefinition } from './fieldDomain.js';

export type QueryType = 'flat' | 'tree' | 'oneHop';

/** Shape of POST/GET _apis/wit/wiql results, for every query type. */
export interface WiqlResult {
  queryType?: QueryType;
  columns?: { referenceName: string; name: string }[];
  workItems?: { id: number }[];
  workItemRelations?: { rel?: string | null; source?: { id: number } | null; target?: { id: number } | null }[];
}

/** Distinct work item ids in first-seen order. Links are ignored (ADO-1a). */
export function distinctWorkItemIds(result: WiqlResult): number[] {
  const seen = new Set<number>();
  const add = (id: number | undefined) => {
    if (typeof id === 'number' && !seen.has(id)) seen.add(id);
  };
  for (const w of result.workItems ?? []) add(w.id);
  for (const r of result.workItemRelations ?? []) {
    add(r.source?.id);
    add(r.target?.id);
  }
  return [...seen];
}

/** How values of a field are normalized before comparing. */
export type ComparisonClass = 'text' | 'html' | 'choice' | 'number' | 'date' | 'identity' | 'boolean' | 'path' | 'excluded';

/** Columns that identify or version an item; never compared as content. */
export const NON_CONTENT_FIELDS = ['System.Id', 'System.Rev', 'System.Watermark', 'System.WorkItemType', 'System.TeamProject'];

export function comparisonClass(field: Pick<AdoFieldDefinition, 'referenceName' | 'type' | 'isPicklist'>): ComparisonClass {
  if (NON_CONTENT_FIELDS.includes(field.referenceName)) return 'excluded';
  const t = field.type.toLowerCase();
  if (field.isPicklist || t.startsWith('picklist')) return 'choice';
  switch (t) {
    case 'string':
    case 'plaintext':
      return 'text';
    case 'html':
      return 'html';
    case 'integer':
    case 'double':
      return 'number';
    case 'datetime':
      return 'date';
    case 'identity':
      return 'identity';
    case 'boolean':
      return 'boolean';
    case 'treepath':
      return 'path';
    default:
      return 'excluded'; // history, guid, unknown: not comparable content
  }
}
