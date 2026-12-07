// M04 data: the fixture workbook and TFS project through the product's own
// pipeline (shared core + web/src/workspace/model). Nothing here is mock data
// except the fixtures themselves, which are invented examples.
import { type AdoFieldDefinition, applyMapping, compareRun, headersOf, readWorkbook, suggestHeaderRow, suggestIdColumn, suggestPairs, type CustomerRow, type SheetGrid, type TfsItem } from '@vcrm-sync/shared';
import { buildFieldSpecs, toView, valuesNeedingPairs, type ColumnInfo, type PendingValue, type RunView } from '../../web/src/workspace/model';
import ado from '../../fixtures/ado/falcon.json';
import expected from '../../fixtures/expected/falcon-rev-c.json';
import workbookUrl from '../../fixtures/vcrm/falcon-rev-c.xlsx?url';

export const FILE_NAME = 'falcon-rev-c.xlsx';
export const QUERY_PATH = ado.query.path;
export const ID_FIELD = 'Custom.CustomerID';

export interface Setup {
  grid: SheetGrid;
  sheets: string[];
  headerRow: number;
  headers: string[];
  idColumn: string;
  /** Customer header -> TFS field ('' = not compared). */
  pairs: Record<string, string>;
  dictionary: Record<string, Record<string, string>>;
  columns: ColumnInfo[];
  tfs: TfsItem[];
}

export const tfsItems: TfsItem[] = ado.items.map((i) => ({
  id: i.id,
  customerId: ((i.fields as Record<string, unknown>)[ID_FIELD] as string | undefined) ?? null,
  values: Object.fromEntries(Object.entries(i.fields).map(([k, v]) => [k, String(v)])),
}));

export const columns: ColumnInfo[] = ado.query.columns.map((c) => ({
  ...c,
  def: (ado.fields as unknown as Record<string, AdoFieldDefinition>)[c.referenceName] ?? null,
  allowed: (ado.allowedValues as Record<string, string[]>)[c.referenceName],
  sample: tfsItems.map((t) => t.values[c.referenceName]).filter(Boolean),
}));
export const labels: Record<string, string> = Object.fromEntries(columns.map((c) => [c.referenceName, c.name]));
export const pairable = columns.filter((c) => !['System.Id', ID_FIELD].includes(c.referenceName));

/** The state a PM reaches after accepting the suggestions and pairing the rest; "Sim" is left unpaired on purpose. */
export async function initialSetup(): Promise<Setup> {
  const wb = readWorkbook(await (await fetch(workbookUrl)).arrayBuffer());
  const grid = wb.grid('VCRM');
  const headerRow = suggestHeaderRow(grid)!;
  const headers = headersOf(grid, headerRow);
  const pairs: Record<string, string> = Object.fromEntries(suggestPairs(headers, pairable).map((p) => [p.header, p.field]));
  pairs.Requirement = 'System.Description';
  return { grid, sheets: wb.sheets, headerRow, headers, idColumn: suggestIdColumn(headers)!, pairs, dictionary: structuredClone(expected.dictionary), columns, tfs: tfsItems };
}

export function derive(s: Setup): { customer: CustomerRow[]; pending: Record<string, PendingValue[]>; problems: string[]; paired: string[] } {
  const pairList = Object.entries(s.pairs).filter(([h, f]) => f && h !== s.idColumn).map(([header, field]) => ({ header, field }));
  const mapped = applyMapping(s.grid, { headerRow: s.headerRow, idColumn: s.idColumn, pairs: pairList });
  const paired = pairList.map((p) => p.field);
  return {
    customer: mapped.customer,
    pending: valuesNeedingPairs(mapped.customer, buildFieldSpecs(s.columns, paired, {})),
    problems: mapped.problems.map((p) => `${p.kind}: ${p.header}`),
    paired,
  };
}

export function run(s: Setup): RunView {
  const { customer, paired } = derive(s);
  const specs = buildFieldSpecs(s.columns, paired, s.dictionary);
  const ids = s.tfs.map((t) => t.id);
  const out = compareRun({ customer, tfs: s.tfs, fields: specs, retrieval: { requestedIds: ids, returnedIds: ids }, availableFields: s.columns.map((c) => c.referenceName) });
  return toView(out, customer, s.tfs, specs, labels);
}

/** The first non-empty value under a header, shown as an example next to each column pair. */
export function sampleOf(s: Setup, header: string): string {
  const i = s.headers.indexOf(header);
  const start = s.headerRow - s.grid.firstRow + 1;
  for (let r = start; r < s.grid.rows.length; r++) if (s.grid.rows[r][i]?.trim()) return s.grid.rows[r][i];
  return '';
}
