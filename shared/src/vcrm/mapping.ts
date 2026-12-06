// DIC-1: from a customer sheet to customer rows. The PM confirms a pairing
// (header row, Customer ID column, column-to-field pairs); the suggest*
// functions only propose one. Columns are found by header text, so a saved
// pairing survives a moved column, and anything it can't find is reported,
// never guessed. The Customer ID is taken exactly as written (DEC-069).
import type { CustomerRow } from '../compare/run.js';
import type { SheetGrid } from './readSheet.js';

export interface ColumnPair {
  /** Header text in the customer sheet. */
  header: string;
  /** TFS field reference name. */
  field: string;
}

export interface SheetMapping {
  /** 1-based sheet row that holds the headers. */
  headerRow: number;
  /** Header text of the Customer ID column. */
  idColumn: string;
  pairs: ColumnPair[];
}

export type MappingProblem =
  | { kind: 'id-column-not-found'; header: string }
  | { kind: 'header-not-found'; header: string; field: string }
  | { kind: 'header-ambiguous'; header: string; field: string };

export interface MappedSheet {
  customer: CustomerRow[];
  problems: MappingProblem[];
}

const blank = (v: string) => v.trim() === '';
const rowAt = (grid: SheetGrid, sheetRow: number) => grid.rows[sheetRow - grid.firstRow] ?? [];

export function headersOf(grid: SheetGrid, headerRow: number): string[] {
  return rowAt(grid, headerRow).map((h) => h.trim());
}

/** The fullest of the first 30 rows; the earliest wins a tie, so the header beats the data under it. */
export function suggestHeaderRow(grid: SheetGrid): number | null {
  let best: number | null = null;
  let bestCount = 1; // a row with a single filled cell is a title, not a header
  grid.rows.slice(0, 30).forEach((row, i) => {
    const count = row.filter((v) => !blank(v)).length;
    if (count > bestCount) {
      best = grid.firstRow + i;
      bestCount = count;
    }
  });
  return best;
}

const ID_HEADER = /customer|cust\.?\s*req|req(uirement)?\.?\s*(id|no|number|#)|^id$/i;

export function suggestIdColumn(headers: string[]): string | null {
  return headers.find((h) => ID_HEADER.test(h.trim())) ?? null;
}

const squash = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');

/** Pairs a header with a field whose name, or the last part of its reference name, reads the same. */
export function suggestPairs(headers: string[], fields: { referenceName: string; name: string }[]): ColumnPair[] {
  const pairs: ColumnPair[] = [];
  for (const header of headers) {
    const key = squash(header);
    if (!key) continue;
    const field = fields.find((f) => squash(f.name) === key || squash(f.referenceName.split('.').pop() ?? '') === key);
    if (field && !pairs.some((p) => p.field === field.referenceName)) pairs.push({ header, field: field.referenceName });
  }
  return pairs;
}

export function applyMapping(grid: SheetGrid, mapping: SheetMapping): MappedSheet {
  const headers = headersOf(grid, mapping.headerRow);
  const columnsOf = (header: string) => headers.flatMap((h, i) => (h === header.trim() ? [i] : []));

  const idColumns = columnsOf(mapping.idColumn);
  if (idColumns.length !== 1) return { customer: [], problems: [{ kind: 'id-column-not-found', header: mapping.idColumn }] };
  const idIndex = idColumns[0];

  const problems: MappingProblem[] = [];
  const columns: { index: number; field: string }[] = [];
  for (const pair of mapping.pairs) {
    const found = columnsOf(pair.header);
    if (found.length === 0) problems.push({ kind: 'header-not-found', header: pair.header, field: pair.field });
    else if (found.length > 1) problems.push({ kind: 'header-ambiguous', header: pair.header, field: pair.field });
    else columns.push({ index: found[0], field: pair.field });
  }

  const customer: CustomerRow[] = [];
  const start = mapping.headerRow - grid.firstRow + 1;
  for (let i = start; i < grid.rows.length; i++) {
    const cells = grid.rows[i];
    if (cells.every(blank)) continue;
    const row = grid.firstRow + i;
    const idText = cells[idIndex] ?? '';
    const noValueAt = new Set(grid.warnings.filter((w) => w.row === row).map((w) => w.index));
    customer.push({
      row,
      id: blank(idText) ? null : idText,
      values: Object.fromEntries(columns.map((c) => [c.field, cells[c.index] ?? ''])),
      hidden: grid.hiddenRows.includes(row),
      noValue: columns.filter((c) => noValueAt.has(c.index)).map((c) => c.field),
    });
  }
  return { customer, problems };
}
