// Example data for the prototypes, generated. Not real requirements, customers
// or TFS items (R-38). It goes through the real comparison core, so every
// status, rule note and exception on screen is what the product would compute.
import { compareRun, type CustomerRow, type FieldSpec, type RunException, type RunOutput, type TfsItem } from '@shared/compare/run';

export type ViewStatus = 'matches' | 'differs' | 'customer' | 'tfs' | 'exception';
export type Mark = 'equal' | 'differs' | 'not-compared' | 'unpaired' | 'none';

export interface FieldDef extends FieldSpec {
  label: string;
}

export const FIELDS: FieldDef[] = [
  { field: 'System.Title', kind: 'text', isTitle: true, label: 'Title' },
  { field: 'System.Description', kind: 'html', label: 'Description' },
  { field: 'Custom.VerificationMethod', kind: 'single', label: 'Verification method', pairs: { T: 'Test', A: 'Analysis', I: 'Inspection', D: 'Demonstration' }, allowedValues: ['Test', 'Analysis', 'Inspection', 'Demonstration'] },
  { field: 'Custom.TestPhase', kind: 'multi', label: 'Test phase', pairs: { QT: 'Qualification', ATP: 'Acceptance', FAT: 'Factory acceptance' }, allowedValues: ['Qualification', 'Acceptance', 'Factory acceptance'] },
  { field: 'Custom.Level', kind: 'single', label: 'Verification level', allowedValues: ['System', 'Subsystem', 'Unit'] },
  { field: 'Microsoft.VSTS.Common.Priority', kind: 'number', label: 'Priority' },
];
/** The fields shown as mark columns in the matrix (the title has its own column). */
export const MARK_FIELDS = FIELDS.filter((f) => !f.isTitle);

export interface FieldView {
  field: string;
  label: string;
  mark: Mark;
  note: string;
  customer: string | null;
  tfs: string | null;
}

export interface ViewRow {
  key: string;
  customerId: string;
  title: string;
  customerTitle: string | null;
  tfsTitle: string | null;
  row?: number;
  workItem?: number;
  status: ViewStatus;
  provisional: boolean;
  fields: FieldView[];
  exceptions: RunException[];
}

export interface RunView {
  rows: ViewRow[];
  runExceptions: RunException[];
  complete: boolean;
  unread: number;
}

const RULE_NOTES: Record<string, string> = {
  'N-1': 'Equal after ignoring case (N-1).',
  'N-3': 'Equal after ignoring extra spaces (N-3).',
  'N-4': 'Equal as text; formatting ignored (N-4).',
  'N-5': 'Equal after treating lookalike characters as the same (N-5).',
  'N-6': 'Equal after ignoring Hebrew vowel points (N-6).',
  'N-7': 'Same values, in another order or with other separators (N-7).',
  'N-8': 'Empty on one side (N-8).',
  'N-10': 'Equal by numeric value (N-10).',
  'N-11': 'Not compared: the column is empty in the whole file (N-11).',
};

function rng(seed: number) {
  return () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
}

const EN = ['report built-in test results to the operator', 'record every fault with a time stamp', 'restart the data link after a power loss', 'show the current mode on the status display', 'limit the update rate of the position output', 'store the last 200 events in memory', 'reject commands with an invalid checksum', 'switch to backup power without data loss'];
const HE = ['תציג את מצב המערכת למפעיל', 'תשמור את יומן התקלות לאחר כיבוי', 'תדווח על כשל בתקשורת תוך שתי שניות'];
const VM = ['T', 'A', 'I', 'D'];
const VM_FULL: Record<string, string> = { T: 'Test', A: 'Analysis', I: 'Inspection', D: 'Demonstration' };
const TP = ['QT', 'QT; ATP', 'FAT', 'ATP'];
const TP_FULL: Record<string, string> = { QT: 'Qualification', 'QT; ATP': 'Qualification;Acceptance', FAT: 'Factory acceptance', ATP: 'Acceptance' };
const LV = ['System', 'Subsystem', 'Unit'];

export function generate(count: number, incomplete: boolean): RunView {
  const r = rng(11);
  const customer: CustomerRow[] = [];
  const tfs: TfsItem[] = [];
  for (let i = 0; i < count; i++) {
    const hebrew = i % 7 === 3;
    const secs = 2 + (i % 5);
    const title = hebrew ? `המערכת ${HE[i % HE.length]}` : `The system shall ${EN[i % EN.length]}`;
    let cid: string | null = `SYS-${3 + Math.floor(i / 40)}.${(i % 40) + 1}`;
    if (i === 6 || i === 7) cid = 'SYS-3.5'; // duplicated Customer ID (EXC-2)
    if (i === 9) cid = null; // missing Customer ID (EXC-1)
    const c: Record<string, string> = {
      'System.Title': title,
      'System.Description': `${title} within ${secs} seconds.`,
      'Custom.VerificationMethod': VM[i % 4],
      'Custom.TestPhase': TP[i % 4],
      'Custom.Level': LV[i % 3],
      'Microsoft.VSTS.Common.Priority': String(1 + (i % 3)),
    };
    const t: Record<string, string> = {
      'System.Title': title,
      'System.Description': `<p>${title} within ${secs} seconds.</p>`,
      'Custom.VerificationMethod': VM_FULL[c['Custom.VerificationMethod']],
      'Custom.TestPhase': TP_FULL[c['Custom.TestPhase']],
      'Custom.Level': c['Custom.Level'],
      'Microsoft.VSTS.Common.Priority': c['Microsoft.VSTS.Common.Priority'],
    };
    const p = r();
    let hasCustomer = true;
    let hasTfs = true;
    if (i === 12 || i === 13 || i === 14) c['Custom.VerificationMethod'] = 'Sim'; // not in the dictionary (EXC-3)
    else if (i === 15) t['System.Title'] = 'Deploy the antenna mast'; // same ID, different requirement (DEC-045)
    else if (p < 0.12) {
      if (i % 3 !== 2) t['System.Description'] = `<p>${title} within ${secs + 3} seconds.</p>`;
      if (i % 3 !== 0) t['Custom.VerificationMethod'] = VM_FULL[VM[(i + 1) % 4]];
      if (i % 2 === 0) t['Custom.TestPhase'] = 'Qualification';
    } else if (p < 0.15) hasTfs = false;
    else if (p < 0.18) hasCustomer = false;
    else if (p < 0.28) {
      if (i % 2) t['System.Description'] = t['System.Description'].replace('The system shall', 'The System Shall');
      else t['Microsoft.VSTS.Common.Priority'] = `${c['Microsoft.VSTS.Common.Priority']}.0`;
    }
    if (hasCustomer) customer.push({ row: i + 4, id: cid, values: c, hidden: i % 97 === 50 });
    if (hasTfs && cid !== null && !(i === 7)) tfs.push({ id: 18000 + i * 7, customerId: cid, values: t });
  }
  const returnedIds = tfs.map((x) => x.id);
  const requestedIds = incomplete ? [...returnedIds, 99001, 99002, 99003] : returnedIds;
  const out = compareRun({ customer, tfs, fields: FIELDS, retrieval: { requestedIds, returnedIds }, availableFields: FIELDS.map((f) => f.field) });
  return toView(out, customer, tfs);
}

function toView(out: RunOutput, customer: CustomerRow[], tfs: TfsItem[]): RunView {
  const byRow = new Map(customer.map((c) => [c.row, c]));
  const byId = new Map(tfs.map((t) => [t.id, t]));
  const rowExceptions = out.exceptions.filter((e) => e.scope === 'row');
  const rows: ViewRow[] = out.results.map((res) => {
    const c = res.customerRows.length ? byRow.get(res.customerRows[0]) : undefined;
    const t = res.tfsIds.length ? byId.get(res.tfsIds[0]) : undefined;
    const fields: FieldView[] = MARK_FIELDS.map((f) => {
      const fr = res.fields.find((x) => x.field === f.field);
      const mark: Mark = fr ? fr.outcome : 'none';
      const note = fr?.rules.map((rule) => RULE_NOTES[rule] ?? rule).join(' ') ?? '';
      return { field: f.field, label: f.label, mark, note, customer: c?.values[f.field] ?? null, tfs: t?.values[f.field] ?? null };
    });
    return {
      key: res.key,
      customerId: c?.id ?? t?.customerId ?? '(no Customer ID)',
      title: c?.values['System.Title'] ?? t?.values['System.Title'] ?? '',
      customerTitle: c?.values['System.Title'] ?? null,
      tfsTitle: t?.values['System.Title'] ?? null,
      row: c?.row,
      workItem: t?.id,
      status: res.status,
      provisional: res.provisional,
      fields,
      exceptions: rowExceptions.filter((e) => (e.rows ?? []).some((n) => res.customerRows.includes(n)) || (e.tfsIds ?? []).some((n) => res.tfsIds.includes(n))),
    };
  });
  return { rows, runExceptions: out.exceptions.filter((e) => e.scope === 'run'), complete: out.integrity.complete, unread: out.integrity.unreadIds.length };
}

export const STATUS_LABEL: Record<ViewStatus, string> = {
  matches: 'Matches',
  differs: 'Differs',
  customer: 'Customer only',
  tfs: 'TFS only',
  exception: 'Exception',
};

export type Filter = 'all' | ViewStatus;
export const FILTERS: Filter[] = ['all', 'differs', 'customer', 'tfs', 'exception', 'matches'];

export function countBy(rows: ViewRow[]): Record<Filter, number> {
  const n: Record<Filter, number> = { all: rows.length, matches: 0, differs: 0, customer: 0, tfs: 0, exception: 0 };
  for (const r of rows) n[r.status]++;
  return n;
}

export function applyFilter(rows: ViewRow[], filter: Filter, query: string): ViewRow[] {
  const q = query.trim().toLowerCase();
  return rows.filter((r) => (filter === 'all' || r.status === filter) && (!q || r.customerId.toLowerCase().includes(q) || r.title.toLowerCase().includes(q)));
}

/** Plain text of a TFS HTML value, for display. */
export const plain = (html: string | null) => (html === null ? null : html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim());
