// Reads the TFS side for the workspace: the saved query's items (retrieval
// with run integrity), each column's field definition, and the allowed
// values of the requirement work item type. Read-only (DEC-001).
import { customerIdCandidates, type AdoFieldDefinition } from '@vcrm-sync/shared';
import { AdoHttpError, adoErrorCode, API, type AdoRest } from '../probe/adoRest';
import { fieldText, retrieveQuery, type QueryRetrieval } from '../compare/retrieve';
import type { ColumnInfo } from './model';

export interface QueryData {
  retrieval: QueryRetrieval;
  columns: ColumnInfo[];
  /** Query columns that look like a Customer ID field, best first. */
  idFields: string[];
}

/** The cause and the fix for a failed query read, in plain words; the status and TF code stay for support. */
export function explainQueryError(err: unknown): string {
  if (!(err instanceof AdoHttpError)) {
    if (err instanceof TypeError) return 'Azure DevOps could not be reached. Check the network connection, then try again.';
    return err instanceof Error ? err.message : String(err);
  }
  const code = `(${adoErrorCode(err)})`;
  if (err.status === 401) return `Azure DevOps did not accept your sign-in. Sign in again, then read the query. ${code}`;
  if (err.status === 403) return `You do not have permission to read this query or its work items. Ask the query's owner for access. ${code}`;
  if (err.status === 404) return `The query was not found in this project. Check the path, ID or link, and that the query is in this project. ${code}`;
  if (err.status === 400) return `Azure DevOps could not run this query. Open it in Azure DevOps to check that it runs. ${code}`;
  return `Azure DevOps could not read the query. Try again; if it keeps failing, give your administrator this code: ${code}`;
}

export async function loadQuery(ado: AdoRest, queryRef: string, onProgress?: (read: number, total: number) => void): Promise<QueryData> {
  let retrieval: QueryRetrieval;
  try {
    retrieval = await retrieveQuery({ ado, queryRef, extraFields: ['System.WorkItemType', 'System.Rev', 'System.ChangedDate'], onProgress });
  } catch (err) {
    throw new Error(explainQueryError(err), { cause: err });
  }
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
