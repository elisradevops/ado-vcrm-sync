// Probes 9 and 11: the saved query is the ADO side of a comparison.
// 9 reads its definition and runs it (any type, reduced to distinct items);
// 11 classifies each column's field type into a comparison rule.
import {
  comparisonClass,
  customerIdCandidates,
  distinctWorkItemIds,
  type AdoFieldDefinition,
  type ComparisonClass,
  type ProbeResult,
  type WiqlResult,
} from '@vcrm-sync/shared';
import { API, type AdoRest } from './adoRest';
import { StepLog } from './runner';

export interface QueryColumn {
  referenceName: string;
  name: string;
}

/** A GUID, or a path like "Shared Queries/VCRM/Falcon" (each segment URL-encoded). */
const GUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;

/**
 * A saved query as a path, an ID, or a link copied from the browser
 * (".../_queries/query/<id>/", "query-edit", or "?id=<id>"): the path segment
 * for the queries API.
 */
export function queryRefToPath(ref: string): string {
  if (/^https?:\/\//i.test(ref.trim())) {
    const id = GUID.exec(ref)?.[0];
    if (!id) throw new Error('This link does not point to a saved query. Open the query in Azure DevOps and copy its link, or enter its path, such as Shared Queries/VCRM.');
    return id;
  }
  const trimmed = ref.trim().replace(/^\/+|\/+$/g, '');
  return trimmed.split('/').map(encodeURIComponent).join('/');
}

export async function runQueryProbe(input: { ado: AdoRest; queryRef: string }): Promise<{ result: ProbeResult; columns: QueryColumn[]; ids: number[] }> {
  const { ado } = input;
  const log = new StepLog();

  const def = await log.step(
    'query definition',
    async () => {
      const q = await ado.get<{ id: string; name: string; path: string; isFolder?: boolean; queryType?: string; wiql?: string; columns?: QueryColumn[] }>(
        `{project}/_apis/wit/queries/${queryRefToPath(input.queryRef)}?$expand=all&api-version=${API}`,
      );
      if (q.isFolder) throw new Error(`"${q.path}" is a folder, not a query`);
      return q;
    },
    (q) => `${q.path} · type ${q.queryType} · ${q.columns?.length ?? 0} column(s)`,
  );
  const columns = def?.columns ?? [];
  if (def) {
    log.record('columns', columns.length > 0, columns.map((c) => c.referenceName).join(', ') || 'none');
    const idColumns = customerIdCandidates(columns);
    log.record(
      'a Customer ID candidate is among the columns',
      idColumns.length > 0,
      idColumns.join(', ') || 'none: the user must add the Customer ID field to the query, or the app must fetch it separately',
    );
  }

  let ids: number[] = [];
  if (def) {
    const result = await log.step(
      'query runs',
      () => ado.get<WiqlResult>(`{project}/_apis/wit/wiql/${def.id}?api-version=${API}`),
      (r) => `queryType ${r.queryType} · ${r.workItems?.length ?? r.workItemRelations?.length ?? 0} row(s)`,
    );
    if (result) {
      ids = distinctWorkItemIds(result);
      log.record('reduced to distinct work items', ids.length > 0, `${ids.length} distinct item(s)`);
    }
  }

  if (ids.length && columns.length) {
    await log.step(
      'column values readable (first 200 items)',
      async () => {
        const fields = [...new Set(['System.Id', ...columns.map((c) => c.referenceName)])];
        const r = await ado.send<{ value: { id: number; fields: Record<string, unknown> }[] }>('POST', `_apis/wit/workitemsbatch?api-version=${API}`, {
          ids: ids.slice(0, 200),
          fields,
          errorPolicy: 'Omit',
        });
        return r.value.filter(Boolean).length;
      },
      (n) => `${n} item(s) returned with the query's columns`,
    );
  }

  return {
    result: log.result('query', def ? `${def.name}: ${ids.length} distinct item(s), ${columns.length} column(s)` : 'query not readable', ['query definition', 'query runs']),
    columns,
    ids,
  };
}

export async function runColumnTypesProbe(input: { ado: AdoRest; columns: QueryColumn[] }): Promise<{ result: ProbeResult; classes: Record<string, ComparisonClass> }> {
  const log = new StepLog();
  const classes: Record<string, ComparisonClass> = {};
  if (!input.columns.length) {
    log.record('query columns available', false, 'run check 9 first');
    return { result: log.result('columnTypes', 'no columns to classify'), classes };
  }
  for (const col of input.columns) {
    const def = await log.step(
      `field · ${col.referenceName}`,
      () => input.ado.get<AdoFieldDefinition>(`_apis/wit/fields/${encodeURIComponent(col.referenceName)}?api-version=${API}`),
      (d) => {
        classes[col.referenceName] = comparisonClass(d);
        return `type ${d.type}${d.isPicklist ? ' (picklist)' : ''} → compare as ${classes[col.referenceName]}`;
      },
    );
    if (!def) classes[col.referenceName] = 'excluded';
  }
  const counts = Object.values(classes).reduce<Record<string, number>>((acc, c) => ((acc[c] = (acc[c] ?? 0) + 1), acc), {});
  return {
    result: log.result('columnTypes', Object.entries(counts).map(([c, n]) => `${n} ${c}`).join(', ')),
    classes,
  };
}
