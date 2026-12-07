// The comparison report (OUT-2, DEC-039): Summary, Differences, One side
// only and Exceptions, with the diff colors of the inspector (DEC-075).
// Built from the same view the screen shows; exported only on an explicit
// user action (PF-05). Status labels as on screen (DEC-056).
import type { ExceptionKind, RunException } from '@vcrm-sync/shared';
import { countBy, plain, STATUS_LABEL, type RunView, type ViewRow } from '../workspace/model';
import { wordDiff } from '../workspace/wordDiff';
import type { Cell, Run, Sheet } from './xlsx';

/** Palette P1 light values (palette.css): the diff and status inks. */
const RED = 'ce2c31';
const GREEN = '193b2d';
const BLUE = '3a5bc7';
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
  'duplicate-id': 'Customer ID used twice',
  'value-not-in-dictionary': 'Value not in the dictionary',
  'value-not-allowed': 'Value not allowed in TFS',
  'same-id-different-requirement': 'Different requirement',
  'items-not-read': 'Work items not read',
  'query-truncated': 'Query cut at the limit',
  'column-not-compared': 'Column not compared',
  'profile-out-of-date': 'Setup out of date',
  'items-without-customer-id': 'Work items without a Customer ID',
  'formula-without-value': 'Formula without a saved value',
};

const pad = (n: number) => String(n).padStart(2, '0');
const stamp = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;

/** "vcrm-comparison-falcon-rev-c-2026-12-07.xlsx" */
export function reportFileName(fileName: string, at: Date): string {
  const base = fileName.replace(/\.[^.]+$/, '').replace(/[^\p{L}\p{N}._-]+/gu, '-').replace(/^-+|-+$/g, '') || 'vcrm';
  return `vcrm-comparison-${base}-${stamp(at).slice(0, 10)}.xlsx`;
}

const statusCell = (row: ViewRow): Cell => {
  const s = row.status;
  const glyph = s === 'differs' ? '≠ ' : s === 'exception' ? '! ' : s === 'matches' ? '= ' : '';
  const color = s === 'differs' ? RED : s === 'exception' ? AMBER : s === 'matches' ? undefined : BLUE;
  return { runs: [{ text: `${glyph}${STATUS_LABEL[s]}`, color, bold: s !== 'matches' }] };
};

/** Customer value with removed words in red, struck through; TFS value with added words in green, underlined. */
export function diffCells(customer: string, tfs: string): [Cell, Cell] {
  const d = wordDiff(customer, tfs);
  const runs = (parts: { text: string; changed: boolean }[], side: 'del' | 'add'): Cell => ({
    runs: parts.map<Run>((p) => (p.changed ? { text: p.text, color: side === 'del' ? RED : GREEN, bold: true, strike: side === 'del', underline: side === 'add' } : { text: p.text })),
  });
  return [runs(d.left, 'del'), runs(d.right, 'add')];
}

const titleDiffers = (r: ViewRow) => r.customerTitle !== null && r.tfsTitle !== null && r.customerTitle !== r.tfsTitle;
const num = (n: number | undefined) => (n === undefined ? null : n);

/** Every row exception once (one exception can cover several rows), in ledger order. */
function rowExceptions(view: RunView): { e: RunException; row: ViewRow }[] {
  const seen = new Set<RunException>();
  const out: { e: RunException; row: ViewRow }[] = [];
  for (const row of view.rows) for (const e of row.exceptions) if (!seen.has(e)) {
    seen.add(e);
    out.push({ e, row });
  }
  return out;
}

export function buildReport(view: RunView, meta: ReportMeta): Sheet[] {
  const c = countBy(view.rows);

  const summary: Cell[][] = [
    [{ text: 'VCRM comparison report', style: 'title' }],
    [],
    [{ text: 'Customer file', style: 'label' }, `${meta.fileName}, sheet ${meta.sheetName}`],
    [{ text: 'TFS query', style: 'label' }, meta.queryPath],
    [{ text: 'Customer ID field', style: 'label' }, meta.idField],
    [{ text: 'Value pairs', style: 'label' }, `${meta.valuePairs} set for this session (not saved)`],
    [{ text: 'Compared', style: 'label' }, stamp(meta.comparedAt)],
    [
      { text: 'Run', style: 'label' },
      view.complete
        ? 'Complete: every work item in the query was read.'
        : { runs: [{ text: `Incomplete: ${view.unread} work item${view.unread === 1 ? '' : 's'} could not be read. Customer only results are provisional.`, color: AMBER, bold: true }] },
    ],
    [],
    [{ text: 'Status', style: 'label' }, { text: 'Requirements', style: 'label' }],
    ['Matches', c.matches],
    [{ runs: [{ text: '≠ Differs', color: RED, bold: true }] }, c.differs],
    [{ runs: [{ text: 'Customer only', color: BLUE, bold: true }] }, c.customer],
    [{ runs: [{ text: 'TFS only', color: BLUE, bold: true }] }, c.tfs],
    [{ runs: [{ text: '! Exception', color: AMBER, bold: true }] }, c.exception],
    [{ text: 'Total', style: 'label' }, c.all],
    [],
    [{ text: 'Customer rows', style: 'label' }, view.customerRows],
    [{ text: 'TFS work items', style: 'label' }, view.tfsItems],
  ];
  if (view.runNotes.length) summary.push([], [{ text: 'Notes', style: 'label' }], ...view.runNotes.map((n) => [EXCEPTION_LABEL[n.kind], n.detail]));

  const differences: Cell[][] = [['Customer ID', 'Status', 'Field', 'Customer value', 'TFS value', 'Work item', 'Row in file']];
  for (const r of view.rows) {
    const fields: [string, string, string][] = [];
    // Unrelated titles of a different-requirement exception are listed under Exceptions, not diffed word by word.
    if (titleDiffers(r) && !r.exceptions.some((e) => e.kind === 'same-id-different-requirement')) fields.push(['Title', r.customerTitle!, r.tfsTitle!]);
    for (const f of r.fields) if (f.mark === 'differs') fields.push([f.label, f.customer ?? '', (f.html ? plain(f.tfs) : f.tfs) ?? '']);
    for (const [label, cust, tfs] of fields) differences.push([r.customerId, statusCell(r), label, ...diffCells(cust, tfs), num(r.workItem), num(r.row)]);
  }

  const oneSide: Cell[][] = [['Customer ID', 'Status', 'Title', 'Row in file', 'Work item', 'Note']];
  for (const r of view.rows.filter((x) => x.status === 'customer' || x.status === 'tfs'))
    oneSide.push([r.customerId, statusCell(r), r.customerTitle ?? r.tfsTitle ?? '', num(r.row), num(r.workItem), r.provisional ? 'Provisional: some work items could not be read.' : r.hidden ? 'Hidden in Excel.' : '']);

  const exceptions: Cell[][] = [['Customer ID', 'Exception', 'Detail', 'Rows in file', 'Work items']];
  for (const { e, row } of rowExceptions(view)) exceptions.push([row.customerId, { runs: [{ text: EXCEPTION_LABEL[e.kind], color: AMBER, bold: true }] }, e.detail, (e.rows ?? []).join(', '), (e.tfsIds ?? []).join(', ')]);
  for (const n of view.runNotes) exceptions.push(['', { runs: [{ text: EXCEPTION_LABEL[n.kind], color: AMBER, bold: true }] }, n.detail, (n.rows ?? []).join(', '), (n.tfsIds ?? []).join(', ')]);

  return [
    { name: 'Summary', widths: [22, 70], rows: summary },
    { name: 'Differences', widths: [16, 14, 22, 60, 60, 11, 11], rows: differences, header: true },
    { name: 'One side only', widths: [16, 16, 70, 11, 11, 40], rows: oneSide, header: true },
    { name: 'Exceptions', widths: [16, 30, 80, 14, 14], rows: exceptions, header: true },
  ];
}
