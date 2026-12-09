// Reads the TFS side for the workspace: the saved query's items (retrieval
// with run integrity), each column's field definition, and the allowed
// values of the requirement work item type, its form's multivalue controls and the project's cascade rules (DEC-098).
// Read-only (DEC-001).
import { CASCADE_MANIFEST_PROPERTY, controlsByField, customerIdCandidates, type AdoFieldDefinition, type CascadeManifest, type FormControlInfo, type FormLayout } from '@vcrm-sync/shared';
import { parseManifest, readProjectProperties } from '../probe/processProbe';
import { AdoHttpError, adoErrorCode, API, type AdoRest } from '../probe/adoRest';
import { fieldText, retrieveQuery, type QueryRetrieval } from '../compare/retrieve';
import type { ColumnInfo } from './model';

export interface QueryData {
  retrieval: QueryRetrieval;
  columns: ColumnInfo[];
  /** Query columns that look like a Customer ID field, best first. */
  idFields: string[];
  /** The project's cascade rules (Elisra.CascadeManifest), or null when it has none (DEC-098). */
  manifest: CascadeManifest | null;
}

/**
 * The form's controls per field, for the requirement type: which fields use the multivalue control and its own list
 * of values (DEC-098). Only inherited processes expose the layout; null when it cannot be read (an XML process, or
 * no permission), and the field kinds then fall back to what the data shows.
 */
async function readFormControls(ado: AdoRest, workItemType: string): Promise<Map<string, FormControlInfo> | null> {
  try {
    const props = await readProjectProperties(ado, ['System.ProcessTemplateType']);
    const processId = props.find((p) => p.name === 'System.ProcessTemplateType')?.value;
    if (typeof processId !== 'string' || !processId) return null;
    const types = await ado.get<{ value: { name: string; referenceName: string }[] }>(`_apis/work/processes/${processId}/workitemtypes?api-version=${API}`);
    const ref = types.value.find((w) => w.name.toLowerCase() === workItemType.toLowerCase())?.referenceName;
    if (!ref) return null;
    return controlsByField(await ado.get<FormLayout>(`_apis/work/processes/${processId}/workItemTypes/${encodeURIComponent(ref)}/layout?api-version=${API}`));
  } catch {
    return null;
  }
}

async function readManifest(ado: AdoRest): Promise<CascadeManifest | null> {
  try {
    return parseManifest((await readProjectProperties(ado, [CASCADE_MANIFEST_PROPERTY]))[0]?.value);
  } catch {
    return null;
  }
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

/** A few example values per column, plus the first holding ";": all `resolveFieldDomain` reads, without a copy of every value (performance review #11). */
export function columnSample(values: string[]): string[] {
  const out = values.slice(0, 3);
  const multi = values.find((v) => v.includes(';'));
  if (multi !== undefined && !out.includes(multi)) out.push(multi);
  return out;
}

/**
 * Reads the query. With `previous` (reading again after an update or a retry), the field metadata already read is kept
 * when the query still has the same columns: only the query and its items are read (performance review #4).
 */
export async function loadQuery(ado: AdoRest, queryRef: string, onProgress?: (read: number, total: number) => void, previous?: QueryData): Promise<QueryData> {
  let retrieval: QueryRetrieval;
  try {
    retrieval = await retrieveQuery({ ado, queryRef, extraFields: ['System.WorkItemType', 'System.Rev', 'System.ChangedDate'], onProgress });
  } catch (err) {
    throw new Error(explainQueryError(err), { cause: err });
  }
  const idFields = customerIdCandidates(retrieval.columns);
  if (!idFields.length) throw new Error('The query has no Customer ID column. Add the field that holds the Customer ID to the query\'s columns, then read it again.');
  const sameColumns = !!previous && previous.columns.length === retrieval.columns.length && previous.columns.every((c, n) => c.referenceName === retrieval.columns[n].referenceName);
  if (previous && sameColumns) {
    return {
      retrieval,
      idFields,
      manifest: previous.manifest,
      columns: previous.columns.map((c) => ({ ...c, sample: columnSample(retrieval.items.map((i) => fieldText(i.fields[c.referenceName])).filter(Boolean)) })),
    };
  }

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
  // Fields the type always requires (DEC-100): never written empty. Rules by state are ADO's dry run's to catch.
  const required = new Set<string>();
  if (wit) {
    try {
      const r = await ado.get<{ value: { referenceName: string; allowedValues?: string[]; alwaysRequired?: boolean }[] }>(`{project}/_apis/wit/workitemtypes/${encodeURIComponent(wit)}/fields?$expand=allowedValues&api-version=${API}`);
      for (const f of r.value) {
        if (f.allowedValues?.length) allowed.set(f.referenceName, f.allowedValues);
        if (f.alwaysRequired) required.add(f.referenceName);
      }
    } catch {
      // Without allowed values every choice field compares as free text; the comparison still runs.
    }
  }
  const [controls, manifest] = await Promise.all([wit ? readFormControls(ado, wit) : Promise.resolve(null), readManifest(ado)]);
  // Every picklist's items from the list itself (as the probe does): the type's allowed values can be partial for a
  // suggested list. The list wins; without it the type's values stay, and without either the field compares as free
  // text. Once per field, for mapping and validation alike (DEC-098).
  await Promise.all(retrieval.columns.map(async (c, n) => {
    const id = defs[n]?.picklistId;
    if (!id) return;
    try {
      const list = await ado.get<{ items?: string[] }>(`_apis/work/processes/lists/${id}?api-version=${API}`);
      if (list.items?.length) allowed.set(c.referenceName, list.items);
    } catch {
      /* the type's allowed values, if any, stand */
    }
  }));
  const columns: ColumnInfo[] = retrieval.columns.map((c, n) => ({
    referenceName: c.referenceName,
    name: c.name,
    def: defs[n],
    allowed: allowed.get(c.referenceName),
    // Read but not on the form: an ordinary control. Not readable: null, so the data decides (DEC-098).
    control: controls ? controls.get(c.referenceName) ?? { multiValueControl: false } : null,
    sample: columnSample(retrieval.items.map((i) => fieldText(i.fields[c.referenceName])).filter(Boolean)),
    required: required.has(c.referenceName) || undefined,
  }));
  return { retrieval, columns, idFields, manifest };
}
