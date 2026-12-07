// Reads the TFS side for the workspace: the saved query's items (retrieval
// with run integrity), each column's field definition, and the allowed
// values of the requirement work item type. Read-only (DEC-001).
import { customerIdCandidates, type AdoFieldDefinition } from '@vcrm-sync/shared';
import { API, type AdoRest } from '../probe/adoRest';
import { fieldText, retrieveQuery, type QueryRetrieval } from '../compare/retrieve';
import type { ColumnInfo } from './model';

export interface QueryData {
  retrieval: QueryRetrieval;
  columns: ColumnInfo[];
  /** Query columns that look like a Customer ID field, best first. */
  idFields: string[];
}

export async function loadQuery(ado: AdoRest, queryRef: string): Promise<QueryData> {
  const retrieval = await retrieveQuery({ ado, queryRef, extraFields: ['System.WorkItemType'] });
  const idFields = customerIdCandidates(retrieval.columns);
  if (!idFields.length) throw new Error('The query has no Customer ID column. Add the field that holds the Customer ID to the query\'s columns, then read it again.');

  const defs = await Promise.all(
    retrieval.columns.map((c) => ado.get<AdoFieldDefinition>(`_apis/wit/fields/${encodeURIComponent(c.referenceName)}?api-version=${API}`).catch(() => null)),
  );
  const types = new Map<string, number>();
  for (const i of retrieval.items) {
    const t = fieldText(i.fields['System.WorkItemType']);
    if (t) types.set(t, (types.get(t) ?? 0) + 1);
  }
  const wit = [...types.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
  const allowed = new Map<string, string[]>();
  if (wit) {
    try {
      const r = await ado.get<{ value: { referenceName: string; allowedValues?: string[] }[] }>(`{project}/_apis/wit/workitemtypes/${encodeURIComponent(wit)}/fields?$expand=allowedValues&api-version=${API}`);
      for (const f of r.value) if (f.allowedValues?.length) allowed.set(f.referenceName, f.allowedValues);
    } catch {
      // Without allowed values every choice field compares as free text; the comparison still runs.
    }
  }
  const columns: ColumnInfo[] = retrieval.columns.map((c, n) => ({
    referenceName: c.referenceName,
    name: c.name,
    def: defs[n],
    allowed: allowed.get(c.referenceName),
    sample: retrieval.items.map((i) => fieldText(i.fields[c.referenceName])).filter(Boolean),
  }));
  return { retrieval, columns, idFields };
}
