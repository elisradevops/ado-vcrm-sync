// What the project offers before a query is read (as in DocGen): its saved
// queries, for a searchable picker, and its fields, to check up front that a
// Customer ID field exists. Read-only.
import { customerIdCandidates } from '@vcrm-sync/shared';
import { API, type AdoRest } from '../probe/adoRest';

export interface QueryEntry {
  id: string;
  name: string;
  /** "Shared Queries/VCRM/VCRM Orion" */
  path: string;
  /** The folders above it, for display: "Shared Queries / VCRM" */
  folder: string;
  queryType: 'flat' | 'tree' | 'oneHop' | string;
}

interface QueryNode {
  id: string;
  name: string;
  path: string;
  isFolder?: boolean;
  hasChildren?: boolean;
  children?: QueryNode[];
  queryType?: string;
}

/** Folders opened beyond the first two levels, at most; a project with more is cut and says so. */
export const MAX_FOLDER_READS = 200;
/** Folder reads in flight at once: faster on large projects, without flooding the server. */
const PARALLEL_FOLDER_READS = 6;

/**
 * Every saved query in the project, My Queries and Shared Queries, sorted by
 * path. ADO returns at most two levels per call, so deeper folders are read
 * one by one.
 */
export async function listQueries(ado: AdoRest): Promise<{ queries: QueryEntry[]; cut: boolean }> {
  const root = await ado.get<{ value?: QueryNode[] }>(`{project}/_apis/wit/queries?$depth=2&api-version=${API}`);
  const queries: QueryEntry[] = [];
  let reads = 0;
  let cut = false;
  // Folders deeper than two levels are read in parallel, a few at a time (Q1).
  let active = 0;
  const waiting: (() => void)[] = [];
  async function limited<T>(read: () => Promise<T>): Promise<T> {
    while (active >= PARALLEL_FOLDER_READS) await new Promise<void>((resolve) => waiting.push(resolve));
    active++;
    try {
      return await read();
    } finally {
      active--;
      waiting.shift()?.();
    }
  }
  async function walk(node: QueryNode): Promise<void> {
    if (!node.isFolder) {
      const parts = node.path.split('/');
      queries.push({ id: node.id, name: node.name, path: node.path, folder: parts.slice(0, -1).join(' / '), queryType: node.queryType ?? 'flat' });
      return;
    }
    let children = node.children;
    if (!children && node.hasChildren) {
      if (reads >= MAX_FOLDER_READS) {
        cut = true;
        return;
      }
      reads++;
      children = (await limited(() => ado.get<QueryNode>(`{project}/_apis/wit/queries/${encodeURIComponent(node.id)}?$depth=2&api-version=${API}`))).children ?? [];
    }
    await Promise.all((children ?? []).map(walk));
  }
  await Promise.all((root.value ?? []).map(walk));
  queries.sort((a, b) => a.path.localeCompare(b.path));
  return { queries, cut };
}

export const QUERY_TYPE_LABEL: Record<string, string> = { flat: 'Flat list', tree: 'Tree', oneHop: 'Direct links' };

export interface FieldRef {
  referenceName: string;
  name: string;
}

/**
 * The project's fields, and those that can hold a Customer ID (known names
 * first, then any "customer"/"req id" field). The full list also tells the PM
 * which customer columns match a field the query does not have as a column.
 */
export async function projectFields(ado: AdoRest): Promise<{ fields: FieldRef[]; customerIdFields: FieldRef[] }> {
  const r = await ado.get<{ value?: FieldRef[] }>(`{project}/_apis/wit/fields?api-version=${API}`);
  const fields = (r.value ?? []).map((f) => ({ referenceName: f.referenceName, name: f.name }));
  const ids = customerIdCandidates(fields);
  return { fields, customerIdFields: ids.map((ref) => fields.find((f) => f.referenceName === ref)!).filter(Boolean) };
}

/** Filters queries by every word typed, against the name and the folder path. */
export function filterQueries(queries: QueryEntry[], text: string): QueryEntry[] {
  const words = text.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return queries;
  return queries.filter((q) => words.every((w) => q.path.toLowerCase().includes(w)));
}
