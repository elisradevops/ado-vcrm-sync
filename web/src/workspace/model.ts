// The workspace model: comparison settings from ADO metadata (DEC-011: no
// hard-coded fields), the customer values that still need a dictionary pair,
// and the rows the ledger shows. Pure functions; the screens call them.
import {
  comparisonClass,
  comparisonForm,
  mapValue,
  resolveFieldDomain,
  splitMulti,
  type AdoFieldDefinition,
  type CustomerRow,
  type FieldSpec,
  type RunException,
  type RunOutput,
  type TfsItem,
} from '@vcrm-sync/shared';

export interface ColumnInfo {
  referenceName: string;
  name: string;
  def: AdoFieldDefinition | null;
  /** Allowed values from the work item type ($expand=allowedValues). */
  allowed?: string[];
  /** Values the field holds in the query's items (data probe for multi-value). */
  sample: string[];
}

/** Comparison settings for the paired fields, from each field's definition, allowed values and TFS values. */
export function buildFieldSpecs(columns: ColumnInfo[], pairedFields: string[], dictionary: Record<string, Record<string, string>>): FieldSpec[] {
  const specs: FieldSpec[] = [];
  // In the query's column order, so the inspector reads like the query.
  const order = (f: string) => { const i = columns.findIndex((c) => c.referenceName === f); return i < 0 ? columns.length : i; };
  for (const field of [...pairedFields].sort((a, b) => order(a) - order(b))) {
    const col = columns.find((c) => c.referenceName === field);
    const def = col?.def ?? { referenceName: field, name: col?.name ?? field, type: 'string' };
    const cls = comparisonClass(def);
    if (cls === 'excluded') continue;
    const base = { field, isTitle: field === 'System.Title' || undefined, pairs: dictionary[field] };
    if (cls === 'number') {
      specs.push({ ...base, kind: 'number' });
      continue;
    }
    const domain = resolveFieldDomain({ field: def, picklistItems: col?.allowed, control: null, sampleValues: col?.sample });
    specs.push({ ...base, kind: domain.kind, allowedValues: domain.allowedValues, openValues: domain.allowedValues ? !domain.serverEnforced : undefined });
  }
  return specs.map((s) => Object.fromEntries(Object.entries(s).filter(([, v]) => v !== undefined)) as FieldSpec);
}

export interface PendingValue {
  value: string;
  rows: number;
}

/** Per field: customer values that have no pair and no matching allowed value, most frequent first. */
export function valuesNeedingPairs(customer: CustomerRow[], specs: FieldSpec[]): Record<string, PendingValue[]> {
  const out: Record<string, PendingValue[]> = {};
  for (const spec of specs) {
    if ((spec.kind !== 'single' && spec.kind !== 'multi') || !spec.allowedValues) continue;
    const counts = new Map<string, { value: string; rows: number }>();
    for (const row of customer) {
      const raw = row.values[spec.field] ?? '';
      const values = spec.kind === 'multi' ? splitMulti(raw) : raw.trim() ? [raw.trim()] : [];
      for (const v of values) {
        const m = mapValue(v, { pairs: spec.pairs, allowedValues: spec.allowedValues });
        if (m.mapped !== null) continue; // paired, or already an allowed value
        const key = comparisonForm(v);
        const hit = counts.get(key);
        if (hit) hit.rows++;
        else counts.set(key, { value: v, rows: 1 });
      }
    }
    if (counts.size) out[spec.field] = [...counts.values()].sort((a, b) => b.rows - a.rows || a.value.localeCompare(b.value));
  }
  return out;
}

export type ViewStatus = 'matches' | 'differs' | 'customer' | 'tfs' | 'exception';
export type Mark = 'equal' | 'differs' | 'not-compared' | 'unpaired' | 'none';

export interface FieldView {
  field: string;
  label: string;
  mark: Mark;
  note: string;
  html: boolean;
  customer: string | null;
  tfs: string | null;
}

export interface ViewRow {
  key: string;
  customerId: string;
  customerTitle: string | null;
  tfsTitle: string | null;
  row?: number;
  workItem?: number;
  status: ViewStatus;
  provisional: boolean;
  hidden: boolean;
  fields: FieldView[];
  exceptions: RunException[];
}

export interface RunView {
  rows: ViewRow[];
  runNotes: RunException[];
  complete: boolean;
  unread: number;
  customerRows: number;
  tfsItems: number;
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

/** Says which dictionary pairs made an equal field equal, so "D" next to "Demonstration" is explained. */
function pairNote(outcome: string | undefined, raw: string | undefined, spec: FieldSpec): string {
  if (outcome !== 'equal' || !raw || !spec.pairs) return '';
  const used = splitMulti(raw).map((v) => mapValue(v, { pairs: spec.pairs })).filter((m) => m.mapped !== null && m.mapped !== m.original);
  return used.length ? `Equal through your value pairs: ${used.map((m) => `${m.original} = ${m.mapped}`).join(', ')}.` : '';
}

export function toView(out: RunOutput, customer: CustomerRow[], tfs: TfsItem[], specs: FieldSpec[], labels: Record<string, string> = {}): RunView {
  const byRow = new Map(customer.map((c) => [c.row, c]));
  const byId = new Map(tfs.map((t) => [t.id, t]));
  const shown = specs.filter((s) => !s.isTitle);
  const rowExceptions = out.exceptions.filter((e) => e.scope === 'row');
  const rows: ViewRow[] = out.results.map((res) => {
    const c = res.customerRows.length ? byRow.get(res.customerRows[0]) : undefined;
    const t = res.tfsIds.length ? byId.get(res.tfsIds[0]) : undefined;
    const fields: FieldView[] = shown.map((s) => {
      const fr = res.fields.find((x) => x.field === s.field);
      return {
        field: s.field,
        label: labels[s.field] ?? s.field,
        mark: fr ? fr.outcome : 'none',
        note: [pairNote(fr?.outcome, c?.values[s.field], s), ...(fr?.rules.map((r) => RULE_NOTES[r] ?? r) ?? [])].filter(Boolean).join(' '),
        html: s.kind === 'html',
        customer: c ? (c.values[s.field] ?? '') : null,
        tfs: t ? (t.values[s.field] ?? '') : null,
      };
    });
    return {
      key: res.key,
      customerId: c?.id ?? t?.customerId ?? '(no Customer ID)',
      customerTitle: c ? (c.values['System.Title'] ?? '') : null,
      tfsTitle: t ? (t.values['System.Title'] ?? '') : null,
      row: c?.row,
      workItem: t?.id,
      status: res.status,
      provisional: res.provisional,
      hidden: res.hidden,
      fields,
      exceptions: rowExceptions.filter((e) => (e.rows ?? []).some((n) => res.customerRows.includes(n)) || (e.tfsIds ?? []).some((n) => res.tfsIds.includes(n))),
    };
  });
  return {
    rows,
    runNotes: out.exceptions.filter((e) => e.scope === 'run'),
    complete: out.integrity.complete,
    unread: out.integrity.unreadIds.length,
    customerRows: customer.length,
    tfsItems: tfs.filter((t) => t.customerId).length,
  };
}

export const STATUS_LABEL: Record<ViewStatus, string> = { matches: 'Matches', differs: 'Differs', customer: 'Customer only', tfs: 'TFS only', exception: 'Exception' };
export type Filter = 'all' | ViewStatus;
export const FILTERS: Filter[] = ['all', 'differs', 'customer', 'tfs', 'exception', 'matches'];

export function countBy(rows: ViewRow[]): Record<Filter, number> {
  const n: Record<Filter, number> = { all: rows.length, matches: 0, differs: 0, customer: 0, tfs: 0, exception: 0 };
  for (const r of rows) n[r.status]++;
  return n;
}

export function applyFilter(rows: ViewRow[], filter: Filter, query: string): ViewRow[] {
  const q = query.trim().toLowerCase();
  return rows.filter((r) => (filter === 'all' || r.status === filter) && (!q || r.customerId.toLowerCase().includes(q) || (r.customerTitle ?? r.tfsTitle ?? '').toLowerCase().includes(q)));
}

/** Plain text of a TFS HTML value, for display. */
export const plain = (html: string | null) => (html === null ? null : html.replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim());
