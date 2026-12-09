// Reads the TFS side of a comparison: the saved query (any type, reduced to
// distinct items, ADO-1/1a) and the values of its columns (ADO-2). Read-only
// (DEC-001). Every requested ID ends up either returned or listed as unread
// with a reason, so the comparison can tell "absent" from "not read" (PF-04):
// a failed batch is retried once, then read one item at a time (DEC-051), and
// a query that fills the cap is reported as truncated (DEC-052).
import { distinctWorkItemIds, type Retrieval, type TfsItem, type WiqlResult } from '@vcrm-sync/shared';
import { AdoHttpError, API, adoErrorCode, describeError, type AdoRest } from '../probe/adoRest';
import { queryRefToPath, type QueryColumn } from '../probe/queryProbe';

/** ADO's WIQL result limit. */
export const WIQL_CAP = 20000;
/** workitemsbatch accepts at most 200 IDs per call. */
export const BATCH_SIZE = 200;
/** Calls to ADO in flight at once: faster than one at a time, gentle on ADO's request limits. */
export const IN_FLIGHT = 4;

/** Runs the tasks at most `limit` at a time; the results keep the tasks' order. */
export async function inFlight<T>(tasks: (() => Promise<T>)[], limit = IN_FLIGHT): Promise<T[]> {
  const out = new Array<T>(tasks.length);
  let next = 0;
  const worker = async () => {
    while (next < tasks.length) {
      const i = next++;
      out[i] = await tasks[i]();
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, tasks.length) }, worker));
  return out;
}

export interface RetrievedItem {
  id: number;
  fields: Record<string, unknown>;
}

export interface UnreadItem {
  id: number;
  /** Status and TF/VS code only, safe to show outside production (DEC-063). */
  code: string;
  /** Full error text, for the PM inside the product. */
  reason: string;
}

export interface BatchTiming {
  size: number;
  ms: number;
  /** False when both attempts failed and the items were read one at a time. */
  ok: boolean;
}

export interface QueryRetrieval {
  query: { id: string; name: string; path: string };
  columns: QueryColumn[];
  items: RetrievedItem[];
  unread: UnreadItem[];
  /** Requested fields the project doesn't define (TF51535). They were dropped and not read (F-1). */
  unknownFields: string[];
  retrieval: Retrieval;
}

export interface RetrieveOptions {
  ado: AdoRest;
  /** A query GUID or path, e.g. "Shared Queries/VCRM". */
  queryRef: string;
  /** Fields to read besides the query's columns, e.g. the Customer ID field. */
  extraFields?: string[];
  /** Fields the run can't do without, e.g. the Customer ID field: if one doesn't exist, retrieval stops. */
  requiredFields?: string[];
  cap?: number;
  batchSize?: number;
  /** Called after each workitemsbatch call (with its retry), for timing. */
  onBatch?: (timing: BatchTiming) => void;
  /** Work items read so far, of the query's total: once the total is known, then after each batch. */
  onProgress?: (read: number, total: number) => void;
}

interface QueryDefinition {
  id: string;
  name: string;
  path: string;
  isFolder?: boolean;
  columns?: QueryColumn[];
}

export async function retrieveQuery(opts: RetrieveOptions): Promise<QueryRetrieval> {
  const { ado } = opts;
  const cap = opts.cap ?? WIQL_CAP;
  const batchSize = opts.batchSize ?? BATCH_SIZE;

  const def = await ado.get<QueryDefinition>(`{project}/_apis/wit/queries/${queryRefToPath(opts.queryRef)}?$expand=all&api-version=${API}`);
  if (def.isFolder) throw new Error(`"${def.path}" is a folder, not a query.`);
  const columns = def.columns ?? [];

  const result = await ado.get<WiqlResult>(`{project}/_apis/wit/wiql/${def.id}?$top=${cap}&api-version=${API}`);
  const rowCount = result.workItems?.length ?? result.workItemRelations?.length ?? 0;
  const requestedIds = distinctWorkItemIds(result);
  const fields = [...new Set(['System.Id', ...columns.map((c) => c.referenceName), ...(opts.extraFields ?? [])])];
  const unknownFields: string[] = [];

  opts.onProgress?.(0, requestedIds.length);
  const chunks: number[][] = [];
  for (let i = 0; i < requestedIds.length; i += batchSize) chunks.push(requestedIds.slice(i, i + batchSize));
  let read = 0;
  const readChunk = async (ids: number[]) => {
    const started = performance.now();
    const got = await readBatch(ado, ids, fields, unknownFields, opts.requiredFields ?? []);
    opts.onBatch?.({ size: ids.length, ms: Math.round(performance.now() - started), ok: got !== null });
    const byId = new Map((got ?? []).map((r) => [r.id, r]));
    // Omitted from the batch (deleted, no permission) or the batch failed twice: read each alone to learn why.
    // No field filter here: a filtered read fails on a field the project lacks, an unfiltered one just omits it (F-1).
    const outcomes = await inFlight(ids.map((id) => async (): Promise<RetrievedItem | UnreadItem> => {
      const hit = byId.get(id);
      if (hit) return hit;
      try {
        const one = await ado.get<RetrievedItem>(`_apis/wit/workitems/${id}?api-version=${API}`);
        return { id, fields: Object.fromEntries(Object.entries(one.fields ?? {}).filter(([k]) => fields.includes(k))) };
      } catch (err) {
        return { id, code: adoErrorCode(err), reason: describeError(err) };
      }
    }));
    read += ids.length;
    opts.onProgress?.(read, requestedIds.length);
    return outcomes;
  };
  // The first batch alone finds the fields the project lacks (F-1); the rest then run a few at a time (performance
  // review #3), each kept in its place, so items come back in the query's order.
  const perChunk = chunks.length ? [await readChunk(chunks[0]), ...(await inFlight(chunks.slice(1).map((ids) => () => readChunk(ids))))] : [];
  const items: RetrievedItem[] = [];
  const unread: UnreadItem[] = [];
  for (const o of perChunk.flat()) {
    if ('fields' in o) items.push(o);
    else unread.push(o);
  }

  return {
    query: { id: def.id, name: def.name, path: def.path },
    columns,
    items,
    unread,
    unknownFields,
    retrieval: { requestedIds, returnedIds: items.map((r) => r.id), truncated: rowCount >= cap },
  };
}

/**
 * One workitemsbatch call, retried once. Null when both attempts fail.
 * A field the project doesn't define fails the whole batch (TF51535); it is
 * dropped from `fields` for this and every later batch, as DocGen does
 * (docgen-data-provider-package TicketsDataProvider), and recorded in `unknown`.
 */
async function readBatch(ado: AdoRest, ids: number[], fields: string[], unknown: string[], required: string[]): Promise<RetrievedItem[] | null> {
  let failures = 0;
  while (failures < 2) {
    try {
      const r = await ado.send<{ value: (RetrievedItem | null)[] }>('POST', `_apis/wit/workitemsbatch?api-version=${API}`, { ids, fields, errorPolicy: 'Omit' });
      return r.value.filter((v): v is RetrievedItem => v !== null && typeof v.id === 'number');
    } catch (err) {
      const field = unknownFieldOf(err);
      if (field && field !== 'System.Id' && fields.includes(field)) {
        if (required.includes(field)) throw new Error(`The field ${field} doesn't exist in this project, so the comparison can't run. Check the comparison settings.`);
        fields.splice(fields.indexOf(field), 1);
        unknown.push(field);
        continue;
      }
      failures++; // Retried once; after that the caller reads the items one at a time and records each failure.
    }
  }
  return null;
}

/** The field named by a TF51535 ("Cannot find field X.") error, if any. */
function unknownFieldOf(err: unknown): string | null {
  if (!(err instanceof AdoHttpError)) return null;
  return /TF51535:[^"]*?field\s+([A-Za-z0-9_]+(?:\.[A-Za-z0-9_]+)+)/i.exec(err.body)?.[1] ?? null;
}

/** The text the comparison sees for an ADO field value. */
export function fieldText(value: unknown): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  if (typeof value === 'object' && 'displayName' in value && typeof value.displayName === 'string') return value.displayName;
  return JSON.stringify(value);
}

/**
 * Comparison input for the TFS side. ADO leaves empty fields out of the
 * response; they stay absent here and compare as empty.
 */
export function toTfsItems(items: RetrievedItem[], customerIdField: string): TfsItem[] {
  return items.map((item) => {
    const values = Object.fromEntries(Object.entries(item.fields).map(([k, v]) => [k, fieldText(v)]));
    const customerId = values[customerIdField];
    return { id: item.id, customerId: customerId === undefined || customerId === '' ? null : customerId, values };
  });
}
