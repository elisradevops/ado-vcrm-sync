// The comparison report (OUT-2, DEC-039): Summary, Differences, One side
// only, Exceptions and Values to fix (ALM, DEC-100), with the diff colors of the inspector (DEC-075).
// Built from the same view the screen shows; exported only on an explicit
// user action (PF-05). Status labels as on screen (DEC-056).
import type { ExceptionKind, RunException } from '@vcrm-sync/shared';
import { countBy, formatDateTime, plain, STATUS_LABEL, type RunView, type ViewRow, type ViewStatus } from '../workspace/model';
import { wordDiff, type Part } from '../workspace/wordDiff';
import type { Cell, Run, Sheet } from './xlsx';

/** Palette P1 light values (palette.css): the diff and status inks. */
const RED = 'ce2c31';
const GREEN = '193b2d';
const BLUE = '1b458f'; // the Elbit brand blue (DEC-092): the TFS side
const GREY = '60646c'; // the customer side
const AMBER = '4f3422';

export interface ReportMeta {
  fileName: string;
  sheetName: string;
  queryPath: string;
  idField: string;
  /** Value pairs set for this session. */
  valuePairs: number;
  comparedAt: Date;
}

export const EXCEPTION_LABEL: Record<ExceptionKind, string> = {
  'missing-id': 'No Customer ID',
  'several-ids': 'Several Customer IDs in one row',
  'duplicate-id': 'Customer ID used twice',
  'value-not-in-dictionary': 'Value not in the dictionary',
  'cell-not-read': 'Cell not read yet',
  'several-values': 'Several values in a one-value field',
  'value-not-allowed': 'Value not allowed in TFS',
  'same-id-different-requirement': 'Different requirement',
  'items-not-read': 'Work items not read',
  'query-truncated': 'Query cut at the limit',
  'column-not-compared': 'Column not compared',
  'profile-out-of-date': 'Setup out of date',
  'items-without-customer-id': 'Work items without a Customer ID',
  'formula-without-value': 'Formula without a saved value',
  'field-not-paired': 'Query column not compared',
};

const pad = (n: number) => String(n).padStart(2, '0');
const stamp = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;

/** "vcrm-comparison-falcon-rev-c-2026-12-07.xlsx" */
export function reportFileName(fileName: string, at: Date): string {
  const base = fileName.replace(/\.[^.]+$/, '').replace(/[^\p{L}\p{N}._-]+/gu, '-').replace(/^-+|-+$/g, '') || 'vcrm';
  return `vcrm-comparison-${base}-${stamp(at).slice(0, 10)}.xlsx`;
}

/**
 * Each status starts with a text symbol in its colour (DEC-095), the report's form of the status shapes on screen:
 * = and ≠ as in the circles, the half of the side the requirement is on, and ! for the exception diamond.
 */
export const STATUS_SYMBOL: Record<ViewStatus, string> = { matches: '=', differs: '≠', customer: '◐', tfs: '◑', exception: '!' };
const STATUS_COLOR: Record<ViewStatus, string> = { matches: GREEN, differs: RED, customer: GREY, tfs: BLUE, exception: AMBER };

/** The symbol, then the label; Matches keeps a plain label so the statuses that need a look stand out. */
const statusText = (s: ViewStatus): Cell => ({
  runs: [{ text: `${STATUS_SYMBOL[s]} `, color: STATUS_COLOR[s], bold: true }, s === 'matches' ? { text: STATUS_LABEL[s] } : { text: STATUS_LABEL[s], color: STATUS_COLOR[s], bold: true }],
});
const statusCell = (row: ViewRow): Cell => statusText(row.status);

/** Customer value with removed words in red, struck through; TFS value with added words in green, underlined. */
export function diffCells(customer: string, tfs: string, parts?: { left: Part[]; right: Part[] }): [Cell, Cell] {
  const d = parts ?? wordDiff(customer, tfs);
  const runs = (list: Part[], side: 'del' | 'add'): Cell => ({
    runs: list.map<Run>((p) => (p.changed ? { text: p.text, color: side === 'del' ? RED : GREEN, bold: true, strike: side === 'del', underline: side === 'add' } : { text: p.text })),
  });
  return [runs(d.left, 'del'), runs(d.right, 'add')];
}

const titleDiffers = (r: ViewRow) => !!r.customerTitle?.trim() && r.tfsTitle !== null && r.customerTitle !== r.tfsTitle; // empty: no title given (A5)
const num = (n: number | undefined) => (n === undefined ? null : n);

/** Every row exception once (one exception can cover several rows), in ledger order. */
function rowExceptions(rows: ViewRow[]): { e: RunException; row: ViewRow }[] {
  const seen = new Set<RunException>();
  const out: { e: RunException; row: ViewRow }[] = [];
  for (const row of rows) for (const e of row.exceptions) if (!seen.has(e)) {
    seen.add(e);
    out.push({ e, row });
  }
  return out;
}

/** A value the ALM team must settle (DEC-100): its cell in light red, the text bold red (4.54:1). */
const almCell = (cell: Cell): Cell => {
  const runs = typeof cell === 'object' && cell !== null && 'runs' in cell ? cell.runs : [{ text: cell === null ? '' : String(typeof cell === 'object' ? cell.text : cell) }];
  return { runs: runs.map((r) => ({ ...r, color: RED, bold: true })), fill: 'alm' };
};
const isAlm = (e: RunException) => e.kind === 'value-not-allowed' && !!e.cause;

/** A work item TFS's rules refused, in the dry run or at write time (DEC-100). */
export interface RuleRefusal {
  customerId: string;
  workItem?: number;
  reason: string;
}

/** One line of "Values to fix (ALM)": a field and a customer value, the rows it is in, why, and who acts. */
interface FixLine { field: string; value: string; rows: Set<number>; reason: string; action: string; alm: boolean }

/**
 * The values to fix, one line per field and customer value, grouped by field (DEC-100): values TFS lacks (a stale pair
 * or a value not on the list), values a cascade rule rules out, and codes with no pair yet.
 */
export function valuesToFix(rows: ViewRow[]): FixLine[] {
  const lines = new Map<string, FixLine>();
  for (const { e, row } of rowExceptions(rows)) {
    if (e.kind !== 'value-not-in-dictionary' && !isAlm(e)) continue;
    const field = row.fields.find((f) => f.field === e.field)?.label ?? e.field ?? '';
    (e.values ?? []).forEach((v, n) => {
      const from = e.customerValues?.[n] ?? v;
      const [reason, action, alm] =
        e.kind === 'value-not-in-dictionary' ? ['No pair in the dictionary yet', 'Pair it in the dictionary. If TFS has no such value, contact the ALM team.', false]
        : e.cause === 'cascade' ? [`A cascade rule rules out ${v} for these requirements`, 'ALM: review the cascade rule', true]
        : from !== v ? [`The dictionary pairs it with ${v}, which TFS's list no longer has`, `Fix the pair in the dictionary, or ALM: add ${v} to the list`, true]
        : ["TFS's list has no such value", 'ALM: add the value to the list', true];
      const key = `${field}\u0000${from}\u0000${reason}`;
      const line = lines.get(key) ?? { field, value: from, rows: new Set<number>(), reason, action, alm };
      for (const r of e.rows ?? []) line.rows.add(r);
      lines.set(key, line);
    });
  }
  return [...lines.values()].sort((a, b) => a.field.localeCompare(b.field) || Number(b.alm) - Number(a.alm) || a.value.localeCompare(b.value));
}

/** What the screen showed when the report was exported: the filtered rows and the filter in words. */
export interface ReportScope {
  rows: ViewRow[];
  filter: string;
}

export function buildReport(view: RunView, meta: ReportMeta, scope?: ReportScope, refusals: RuleRefusal[] = []): Sheet[] {
  const c = countBy(view.rows);
  const shown = scope?.rows ?? view.rows;
  const fixes = valuesToFix(shown);
  // The Summary counts the whole comparison, like its status counts; the sheet holds the rows shown.
  const allFixes = scope ? valuesToFix(view.rows) : fixes;
  const almCount = allFixes.filter((f) => f.alm).length;

  const summary: Cell[][] = [
    [{ text: 'VCRM comparison report', style: 'title' }],
    [],
    [{ text: 'Customer file', style: 'label' }, `${meta.fileName}, sheet ${meta.sheetName}`],
    [{ text: 'TFS query', style: 'label' }, meta.queryPath],
    [{ text: 'Customer ID field', style: 'label' }, meta.idField],
    [{ text: 'Value pairs', style: 'label' }, `${meta.valuePairs} set for this session (not saved)`],
    [{ text: 'Compared', style: 'label' }, stamp(meta.comparedAt)],
    [{ text: 'TFS values', style: 'label' }, 'The latest revision of each work item, read when compared. Each row names the revision.'],
    ...(scope
      ? [
          [{ text: 'Filter', style: 'label' } as Cell, scope.filter],
          [{ text: 'In this report', style: 'label' } as Cell, `${shown.length} of ${c.all} requirements, as filtered on screen. The counts below are for the whole comparison.`],
        ]
      : []),
    [
      { text: 'Run', style: 'label' },
      view.complete
        ? 'Complete: every work item in the query was read.'
        : { runs: [{ text: view.unread > 0 ? `Incomplete: ${view.unread} work item${view.unread === 1 ? '' : 's'} could not be read. Customer only results are provisional.` : 'Incomplete: the query returned the server\'s limit of results, so some work items may be missing. Customer only results are provisional.', color: AMBER, bold: true }] },
    ],
    [],
    [{ text: 'Status', style: 'label' }, { text: 'Requirements', style: 'label' }],
    [statusText('matches'), c.matches],
    [statusText('differs'), c.differs],
    [statusText('customer'), c.customer],
    [statusText('tfs'), c.tfs],
    [statusText('exception'), c.exception],
    [{ text: 'Total', style: 'label' }, c.all],
    [],
    [{ text: 'Customer rows', style: 'label' }, view.customerRows],
    ...(view.leftOut?.length ? [[{ text: 'Left out', style: 'label' } as Cell, `${view.leftOut.length} row${view.leftOut.length === 1 ? '' : 's'} with no Customer ID and no paired data (rows ${view.leftOut.join(', ')})`]] : []),
    [{ text: 'TFS work items', style: 'label' }, view.tfsItems],
    [],
    [{ text: 'Values to fix', style: 'label' }, almCount ? { runs: [{ text: `${allFixes.length} (ALM: ${almCount})`, color: RED, bold: true }] } : `${allFixes.length} (ALM: 0)`],
    ...(refusals.length ? [[{ text: 'Refused by TFS', style: 'label' } as Cell, { runs: [{ text: `${refusals.length} work item${refusals.length === 1 ? '' : 's'}: its rules refused a value`, color: RED, bold: true }] } as Cell]] : []),
  ];
  if (view.runNotes.length) summary.push([], [{ text: 'Notes', style: 'label' }], ...view.runNotes.map((n) => [EXCEPTION_LABEL[n.kind], n.detail]));

  const differences: Cell[][] = [['Customer ID', 'Status', 'Field', 'Customer value', 'TFS value', 'Work item', 'Revision', 'Changed', 'Row in file', 'Notes not compared']];
  const rev = (r: ViewRow): Cell[] => [num(r.rev), r.changedDate ? formatDateTime(r.changedDate) : null];
  for (const r of shown) {
    const fields: [string, string, string, ViewRow['fields'][number]['parts'], string][] = [];
    // Unrelated titles of a different-requirement exception are listed under Exceptions, not diffed word by word.
    if (titleDiffers(r) && !r.exceptions.some((e) => e.kind === 'same-id-different-requirement')) fields.push(['Title', r.customerTitle!, r.tfsTitle!, undefined, '']);
    // The notes read out of a customer cell stay with its row (DEC-103).
    for (const f of r.fields) if (f.mark === 'differs') fields.push([f.label, f.customer ?? '', (f.html ? plain(f.tfs) : f.tfs) ?? '', f.parts, (f.notes ?? []).join('; ')]);
    // The customer value of a field with a value TFS lacks is highlighted (DEC-100).
    const almFields = new Set(r.exceptions.filter(isAlm).map((e) => r.fields.find((f) => f.field === e.field)?.label));
    for (const [label, cust, tfs, parts, notes] of fields) {
      const [left, right] = diffCells(cust, tfs, parts);
      differences.push([r.customerId, statusCell(r), label, almFields.has(label) ? almCell(left) : left, right, num(r.workItem), ...rev(r), num(r.row), notes || null]);
    }
  }

  const oneSide: Cell[][] = [['Customer ID', 'Status', 'Title', 'Row in file', 'Work item', 'Revision', 'Changed', 'Note']];
  for (const r of shown.filter((x) => x.status === 'customer' || x.status === 'tfs'))
    oneSide.push([r.customerId, statusCell(r), r.requirementText ?? r.customerTitle ?? r.tfsRequirementText ?? r.tfsTitle ?? '', num(r.row), num(r.workItem), ...rev(r), r.provisional ? 'Provisional: some work items could not be read.' : r.hidden ? 'Hidden in Excel.' : '']);

  const exceptions: Cell[][] = [['Customer ID', 'Exception', 'Detail', 'Rows in file', 'Work items']];
  for (const { e, row } of rowExceptions(shown)) {
    const kind: Cell = { runs: [{ text: EXCEPTION_LABEL[e.kind], color: AMBER, bold: true }] };
    exceptions.push([row.customerId, isAlm(e) ? almCell({ runs: [{ text: `${EXCEPTION_LABEL[e.kind]} (ALM)` }] }) : kind, isAlm(e) ? almCell(e.detail) : e.detail, (e.rows ?? []).join(', '), (e.tfsIds ?? []).join(', ')]);
  }
  for (const n of view.runNotes) exceptions.push(['', { runs: [{ text: EXCEPTION_LABEL[n.kind], color: AMBER, bold: true }] }, n.detail, (n.rows ?? []).join(', '), (n.tfsIds ?? []).join(', ')]);

  const rowList = (rows: Set<number>) => { const list = [...rows].sort((a, b) => a - b); return `${list.length}: ${list.join(', ')}`; };
  const toFix: Cell[][] = [['Field', 'Customer value', 'Rows', 'Reason', 'Action']];
  for (const f of fixes) toFix.push([f.field, f.alm ? almCell(f.value) : f.value, rowList(f.rows), f.alm ? almCell(f.reason) : f.reason, f.action]);
  // A filtered export says so on this sheet too, so "nothing here" is never read as "nothing to fix" (UX review VCRM-02).
  const whole = `The full comparison has ${allFixes.length} value${allFixes.length === 1 ? '' : 's'} to fix (ALM: ${almCount}). Export without a filter to list them all.`;
  if (!fixes.length) toFix.push(['', scope && allFixes.length ? `No values to fix in the exported rows. ${whole}` : 'Nothing to fix: every customer value pairs with a value TFS accepts.']);
  else if (scope && shown.length !== view.rows.length) toFix.push([], [{ text: 'Filtered', style: 'label' }, `This sheet lists the rows exported (${scope.filter}). ${whole}`]);
  if (refusals.length) {
    toFix.push([], [{ text: "Refused by TFS's rules", style: 'label' }], [{ text: 'Customer ID', style: 'label' }, { text: 'Work item', style: 'label' }, '', { text: 'Reason', style: 'label' }, { text: 'Action', style: 'label' }]);
    for (const r of refusals) toFix.push([r.customerId, num(r.workItem), '', almCell(r.reason), 'ALM: review the rule, or the value it refuses']);
  }

  return [
    { name: 'Summary', widths: [22, 70], rows: summary },
    { name: 'Differences', widths: [16, 14, 22, 60, 60, 11, 10, 17, 11, 36], rows: differences, header: true },
    { name: 'One side only', widths: [16, 16, 70, 11, 11, 10, 17, 40], rows: oneSide, header: true },
    { name: 'Exceptions', widths: [16, 30, 80, 14, 14], rows: exceptions, header: true },
    { name: 'Values to fix (ALM)', widths: [22, 26, 24, 60, 50], rows: toFix, header: true },
  ];
}
