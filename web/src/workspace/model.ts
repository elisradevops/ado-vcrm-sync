// The workspace model: comparison settings from ADO metadata (DEC-011: no
// hard-coded fields), the customer values that still need a dictionary pair,
// and the rows the ledger shows. Pure functions; the screens call them.
import {
  comparisonClass,
  comparisonForm,
  htmlToText,
  indexOfAllowed,
  mapValue,
  resolveFieldDomain,
  splitMulti,
  suggestPairs,
  suggestValue,
  type AdoFieldDefinition,
  type CustomerRow,
  type FieldSpec,
  type FormControlInfo,
  type RunException,
  type RunOutput,
  type TfsItem,
} from '@vcrm-sync/shared';
import type { Part } from './wordDiff';
import type { DiffRow } from './lineDiff';
import { choiceRows } from './valueRows';
import type { IconName } from '../icons/iconSet';

export interface ColumnInfo {
  referenceName: string;
  name: string;
  def: AdoFieldDefinition | null;
  /** Allowed values: the field's picklist, else the work item type's rules ($expand=allowedValues). */
  allowed?: string[];
  /** Where `allowed` came from (A3), shown beside the field. */
  allowedFrom?: 'picklist' | 'type';
  /** The form's control for the field (DEC-098): the multivalue control and its own values; null when the layout could not be read. */
  control?: FormControlInfo | null;
  /** Values the field holds in the query's items (data probe for multi-value). */
  sample: string[];
  /** The work item type always requires the field (alwaysRequired), so it can never be written empty (DEC-100). */
  required?: boolean;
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
    const base = { field, label: col?.name, isTitle: field === 'System.Title' || undefined, pairs: dictionary[field], adoType: col?.def ? def.type : undefined, readOnly: def.readOnly || undefined, required: col?.required || undefined };
    if (cls === 'number') {
      specs.push({ ...base, kind: 'number' });
      continue;
    }
    const domain = resolveFieldDomain({ field: def, picklistItems: col?.allowed, control: col?.control ?? null, sampleValues: col?.sample });
    // An empty list means none is known (e.g. a multivalue control with no Values and no picklist), not "nothing allowed".
    const allowedValues = domain.allowedValues?.length ? domain.allowedValues : undefined;
    specs.push({ ...base, kind: domain.kind, allowedValues, openValues: allowedValues ? !domain.serverEnforced : undefined });
  }
  return specs.map((s) => Object.fromEntries(Object.entries(s).filter(([, v]) => v !== undefined)) as FieldSpec);
}

/** A saved pair whose TFS value the field's list (as fetched from ADO) no longer holds: it needs pairing again (DEC-098). No list known: never stale. */
export function isStalePair(to: string | undefined, list: string[]): boolean {
  return !!to && list.length > 0 && !indexOfAllowed(list).has(comparisonForm(to));
}

export interface PendingValue {
  value: string;
  rows: number;
}

/**
 * Per field: customer values that have no pair and no matching allowed value, most frequent first. Takes the rows as
 * `readCustomerCells` reads them (DEC-103), so notes and unread text are never offered as codes, and a one-value cell
 * holding several values is left to its own Exception.
 */
export function valuesNeedingPairs(customer: CustomerRow[], specs: FieldSpec[]): Record<string, PendingValue[]> {
  const out: Record<string, PendingValue[]> = {};
  for (const spec of specs) {
    if ((spec.kind !== 'single' && spec.kind !== 'multi') || !spec.allowedValues) continue;
    const counts = new Map<string, { value: string; rows: number }>();
    for (const row of customer) {
      if (row.several?.[spec.field]) continue;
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

/** The form a dictionary code is matched by: its comparison form, regardless of case (as mapValue matches pairs). */
export const pairForm = (code: string) => comparisonForm(code).toLowerCase();

/**
 * The dictionary screen (task 6, DEC-087): how many rows of the file use each
 * value of a field, keyed by pairForm, so a pair shows its use in the current
 * file however the code is cased or spaced.
 */
export function valueUsage(customer: CustomerRow[], spec: Pick<FieldSpec, 'field' | 'kind'>): Map<string, number> {
  const out = new Map<string, number>();
  for (const row of customer) {
    const raw = row.values[spec.field] ?? '';
    const values = spec.kind === 'multi' ? splitMulti(raw) : raw.trim() ? [raw.trim()] : [];
    for (const key of new Set(values.map(pairForm))) out.set(key, (out.get(key) ?? 0) + 1);
  }
  return out;
}

/**
 * The dictionary to save from the screen: the draft without the removed
 * codes. A field the edits empty stays, as {}, because saved setups merge
 * value pairs field by field: leaving it out would bring its old pairs back.
 */
export function finalizeDictionary(draft: Record<string, Record<string, string>>, removed: Record<string, string[]>): Record<string, Record<string, string>> {
  return Object.fromEntries(Object.entries(draft).map(([field, pairs]) => [field, Object.fromEntries(Object.entries(pairs).filter(([code]) => !(removed[field] ?? []).includes(code)))]));
}

export type Dict = Record<string, Record<string, string>>;

/** The dictionary screen's unsaved edits: the pairs as edited, and the codes marked for removal. */
export interface DictDraft {
  draft: Dict;
  removed: Record<string, string[]>;
}

/** Pairs that differ between what is applied and the draft (changed, added or removed). */
export function countDictChanges(applied: Dict, { draft, removed }: DictDraft): number {
  const next = finalizeDictionary(draft, removed);
  let n = 0;
  for (const field of new Set([...Object.keys(applied), ...Object.keys(next)])) {
    const a = applied[field] ?? {};
    const b = next[field] ?? {};
    for (const code of new Set([...Object.keys(a), ...Object.keys(b)])) if (a[code] !== b[code]) n++;
  }
  return n;
}

/**
 * Unsaved changes in the dictionary drawer (VCRM-E03): measured against the session's pairs, or, after a failed save,
 * against the project's last saved ones, so the failure stays visible until a save succeeds.
 */
export function dictUnsaved(applied: Dict, saved: Dict | null, failed: boolean, state: DictDraft): { changes: number; failed: boolean } {
  const changes = countDictChanges(failed && saved ? saved : applied, state);
  return { changes, failed: failed && changes > 0 };
}

/** A kept draft, reopened: pairs made elsewhere since (Values step, inspector) join it; the draft's own edits win. */
export function rebaseDraft(applied: Dict, { draft, removed }: DictDraft): DictDraft {
  const next: Dict = { ...draft };
  for (const [field, pairs] of Object.entries(applied)) next[field] = { ...pairs, ...(draft[field] ?? {}) };
  return { draft: next, removed };
}

export type ViewStatus = 'matches' | 'differs' | 'customer' | 'tfs' | 'exception';
/** Each status has its own shape (DEC-095), so it reads without colour: = and ≠ in a circle, the half of the side it is on, a diamond. */
export const STATUS_ICON: Record<ViewStatus, IconName> = { matches: 'status-matches', differs: 'status-differs', customer: 'status-customer', tfs: 'status-tfs', exception: 'status-exception' };
export type Mark = 'equal' | 'differs' | 'not-compared' | 'unpaired' | 'none';

export interface FieldView {
  field: string;
  label: string;
  mark: Mark;
  note: string;
  html: boolean;
  customer: string | null;
  tfs: string | null;
  /** Text of the customer cell read as notes and left out of the comparison (DEC-103). */
  notes?: string[];
  /**
   * For choice fields: the values side by side after the dictionary, each
   * customer code shown with the TFS value it pairs to, changed values marked.
   * Absent for text fields, which get a word diff.
   */
  parts?: { left: Part[]; right: Part[] };
  /** For a choice field that differs, is not in the dictionary, or is equal through a pair: one aligned row per value, for the details dialog. */
  choice?: DiffRow[];
}

/** One field an update would write (DEC-084): what TFS has now and the value it would get. */
export interface FieldWrite {
  field: string;
  label: string;
  /** The TFS value now, as shown (HTML as text). */
  now: string;
  /** The value written, in TFS terms: dictionary pairs applied, multi-values joined with ";", HTML for HTML fields. */
  value: string;
  /** The written value as text, for the confirmation and the inspector. */
  shown: string;
}

const escapeHtml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
/** Customer text into an HTML field: paragraphs on blank lines, line breaks kept, nothing interpreted as markup. */
export function textToHtml(text: string): string {
  return text.trim().split(/\n\s*\n/).map((p) => `<p>${escapeHtml(p).replace(/\n/g, '<br>')}</p>`).join('');
}

/** Why a value is the ALM team's to settle (DEC-100): the field's list in TFS lacks it, or a cascade rule rules it out. */
export const ALM_WHY = { 'not-in-tfs': 'TFS lacks this value', cascade: 'A cascade rule rules it out' } as const;
export const almNote = (why: string) => `${why} · Contact the ALM team`;

/** A differing field left out of the update, and why (DEC-100). */
export interface SkippedWrite {
  field: string;
  label: string;
  reason: string;
}

/** The most characters ADO keeps in a single-line (string) field. */
export const STRING_FIELD_MAX = 255;

/**
 * Why ADO would refuse writing this value to the field, from the field's own metadata (DEC-100); null when nothing
 * known stops it. Rules that depend on the work item (its state, other fields) are left to ADO's dry run.
 */
export function writeProblem(spec: Pick<FieldSpec, 'adoType' | 'readOnly' | 'required' | 'kind'>, value: string): string | null {
  if (spec.readOnly) return 'TFS marks this field read-only.';
  const text = spec.kind === 'html' ? plain(value) ?? '' : value;
  if (!text.trim()) return spec.required ? 'TFS requires this field, and the customer value is empty.' : null;
  const type = spec.adoType?.toLowerCase();
  const v = value.trim();
  if (type === 'string' && value.length > STRING_FIELD_MAX) return `TFS keeps at most ${STRING_FIELD_MAX} characters here; the customer value has ${value.length}.`;
  if (type === 'integer' && !(/^[-+]?\d+$/.test(v) && Number(v) >= -(2 ** 31) && Number(v) <= 2 ** 31 - 1)) return `TFS needs a whole number here; "${v}" is not one.`;
  if (type === 'double' && !(/^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i.test(v) && Number.isFinite(Number(v)))) return `TFS needs a number here; "${v}" is not one.`;
  if (type === 'datetime' && Number.isNaN(Date.parse(v))) return `TFS needs a date here; "${v}" is not one.`;
  return null;
}

/**
 * What updating a Differs row writes: the customer value of each differing
 * field (and the title), as a TFS value. A field with a value the dictionary
 * does not cover is never written (its exception says why). A value ADO would
 * refuse by the field's metadata is left out with its reason (DEC-100). Other
 * statuses write nothing.
 */
export function updateWrites(status: ViewStatus, fields: FieldView[], customerTitle: string | null, tfsTitle: string | null, specs: FieldSpec[], rawCustomer: Record<string, string>): { writes: FieldWrite[]; skipped: SkippedWrite[] } {
  const out: FieldWrite[] = [];
  const skipped: SkippedWrite[] = [];
  if (status !== 'differs') return { writes: out, skipped };
  const add = (spec: FieldSpec | undefined, w: FieldWrite) => {
    const reason = spec ? writeProblem(spec, w.value) : null;
    if (reason) skipped.push({ field: w.field, label: w.label, reason });
    else out.push(w);
  };
  if (customerTitle !== null && tfsTitle !== null && customerTitle !== tfsTitle && customerTitle.trim()) add(specs.find((s) => s.field === 'System.Title'), { field: 'System.Title', label: 'Title', now: tfsTitle, value: customerTitle, shown: customerTitle });
  for (const f of fields) {
    if (f.mark !== 'differs' || f.customer === null) continue;
    const spec = specs.find((s) => s.field === f.field);
    if (!spec) continue;
    const raw = rawCustomer[f.field] ?? '';
    const now = (f.html ? plain(f.tfs) : f.tfs) ?? '';
    if (spec.kind === 'single' || spec.kind === 'multi') {
      const mapped = (spec.kind === 'multi' ? splitMulti(raw) : raw.trim() ? [raw.trim()] : []).map((v) => mapValue(v, { pairs: spec.pairs, allowedValues: spec.allowedValues }).mapped);
      if (mapped.some((m) => m === null)) continue;
      // Second safety net (DEC-098): only values on the field's list reach TFS, whatever the comparison said.
      if (spec.allowedValues && mapped.some((m) => !indexOfAllowed(spec.allowedValues!).has(comparisonForm(m!)))) continue;
      const value = (mapped as string[]).join(';');
      add(spec, { field: f.field, label: f.label, now, value, shown: (mapped as string[]).join('; ') });
    } else if (spec.kind === 'html') {
      add(spec, { field: f.field, label: f.label, now, value: textToHtml(raw), shown: raw.trim() });
    } else {
      add(spec, { field: f.field, label: f.label, now, value: raw.trim(), shown: raw.trim() });
    }
  }
  return { writes: out, skipped };
}

export interface ViewRow {
  key: string;
  customerId: string;
  customerTitle: string | null;
  /**
   * The requirement as the customer file states it (A5): the column paired with Description (the VCRM's Requirement,
   * in most files), else the one paired with Title. Null without a customer row or a column for either. Display and
   * search only: the title comparison keeps `customerTitle`.
   */
  requirementText: string | null;
  /**
   * The work item's own requirement text (Description, else Title), only on a row with no customer side: a TFS only
   * row has no customer text, and the person needs the TFS data (owner, 2026-12-21). Null where a customer row exists.
   */
  tfsRequirementText: string | null;
  tfsTitle: string | null;
  row?: number;
  workItem?: number;
  /** The work item's revision the comparison read (the latest at run time), and when it was made. */
  rev?: number;
  changedDate?: string;
  status: ViewStatus;
  provisional: boolean;
  hidden: boolean;
  fields: FieldView[];
  exceptions: RunException[];
  /** For Differs rows: what an update to TFS would write (DEC-084). */
  writes: FieldWrite[];
  /** Differing fields left out of the update because TFS would refuse the value (DEC-100). */
  skipped: SkippedWrite[];
}

export interface RunView {
  rows: ViewRow[];
  runNotes: RunException[];
  complete: boolean;
  unread: number;
  /** The query returned the server's limit of results: items may be missing even with none unread (A6). */
  truncated?: boolean;
  customerRows: number;
  /** Sheet rows with no Customer ID and no data in any paired column: left out of the list and counted once. Absent in results kept before 2026-12-21. */
  leftOut?: number[];
  tfsItems: number;
  /** Every work item the query returned, with or without a Customer ID (DEC-104); absent in results kept by 0.1.1. */
  queryItems?: number;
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

/**
 * Value-level diff of a choice field after the dictionary: "QT; ATP" against
 * "Qualification" shows Qualification (QT) as kept and Acceptance (ATP) as
 * removed, not both codes as changed text.
 */
export function choiceDiff(raw: string, tfsRaw: string, spec: FieldSpec): { left: Part[]; right: Part[] } | undefined {
  const values = (v: string) => (spec.kind === 'multi' ? splitMulti(v) : v.trim() ? [v.trim()] : []);
  const key = (v: string) => comparisonForm(v).toLowerCase();
  const cust = values(raw).map((v) => {
    const m = mapValue(v, { pairs: spec.pairs, allowedValues: spec.allowedValues });
    const to = m.mapped ?? v;
    return { text: key(to) === key(v) ? v : `${to} (${v})`, key: key(to) };
  });
  const tfs = values(tfsRaw).map((v) => ({ text: v, key: key(v) }));
  const inTfs = new Set(tfs.map((t) => t.key));
  const inCust = new Set(cust.map((c) => c.key));
  const join = (xs: Part[]) => xs.flatMap((x, i) => (i ? [{ text: '; ', changed: false }, x] : [x]));
  const left = join(cust.map((c) => ({ text: c.text, changed: !inTfs.has(c.key) })));
  const right = join(tfs.map((t) => ({ text: t.text, changed: !inCust.has(t.key) })));
  // If no single value explains the difference (a rule this view does not model), fall back to the word diff.
  return [...left, ...right].some((p) => p.changed) ? { left, right } : undefined;
}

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
  // Exception text names fields by reference ("Custom.VerificationMethod"); show their names. Built once per
  // exception, so one exception shared by several rows stays one object (the report lists it once).
  const named = (e: RunException): RunException => (e.field && labels[e.field] ? { ...e, detail: e.detail.split(e.field).join(labels[e.field]) } : e);
  const rowExceptions = out.exceptions.filter((e) => e.scope === 'row').map(named);
  // Each exception indexed by its rows and work items, so a result finds its own without a scan (performance review #9).
  const byRowNum = new Map<number, RunException[]>();
  const byTfsId = new Map<number, RunException[]>();
  for (const e of rowExceptions) {
    for (const n of e.rows ?? []) byRowNum.set(n, [...(byRowNum.get(n) ?? []), e]);
    for (const n of e.tfsIds ?? []) byTfsId.set(n, [...(byTfsId.get(n) ?? []), e]);
  }
  const order = new Map(rowExceptions.map((e, i) => [e, i]));
  const exceptionsOf = (res: RunOutput['results'][number]) =>
    [...new Set([...res.customerRows.flatMap((n) => byRowNum.get(n) ?? []), ...res.tfsIds.flatMap((n) => byTfsId.get(n) ?? [])])].sort((a, b) => order.get(a)! - order.get(b)!); // the run's order, as before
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
        ...(c?.notes?.[s.field]?.length ? { notes: c.notes[s.field] } : {}),
        // E2: multi-values show "A; B", so a narrow column breaks between values, not inside one. Display only.
        tfs: t ? (s.kind === 'multi' ? (t.values[s.field] ?? '').replace(/\s*;\s*/g, '; ') : (t.values[s.field] ?? '')) : null,
        parts: fr?.outcome === 'differs' && c && t && (s.kind === 'single' || s.kind === 'multi') ? choiceDiff(c.values[s.field] ?? '', t.values[s.field] ?? '', s) : undefined,
        choice: c && t && fr && (s.kind === 'single' || s.kind === 'multi') && (fr.outcome === 'differs' || fr.outcome === 'unpaired' || (fr.outcome === 'equal' && !!s.pairs && Object.keys(s.pairs).length > 0)) ? choiceRows(c.values[s.field] ?? '', t.values[s.field] ?? '', s) : undefined,
      };
    });
    return {
      key: res.key,
      customerId: c?.id ?? t?.customerId ?? '(no Customer ID)',
      customerTitle: c ? (c.values['System.Title'] ?? '') : null,
      requirementText: c ? requirementTextOf(c.values) : null,
      tfsRequirementText: !c && t ? requirementTextOf(t.values) : null,
      tfsTitle: t ? (t.values['System.Title'] ?? '') : null,
      row: c?.row,
      workItem: t?.id,
      rev: t?.values['System.Rev'] ? Number(t.values['System.Rev']) : undefined,
      changedDate: t?.values['System.ChangedDate'] || undefined,
      status: res.status,
      provisional: res.provisional,
      hidden: res.hidden,
      fields,
      exceptions: exceptionsOf(res),
      ...(c && t ? updateWrites(res.status, fields, c.values['System.Title'] ?? '', t.values['System.Title'] ?? '', specs, c.values) : { writes: [], skipped: [] }),
    };
  });
  return {
    rows,
    runNotes: out.exceptions.filter((e) => e.scope === 'run').map(named),
    complete: out.integrity.complete,
    unread: out.integrity.unreadIds.length,
    ...(out.integrity.truncated ? { truncated: true } : {}),
    customerRows: customer.length,
    ...(out.leftOut?.length ? { leftOut: out.leftOut } : {}),
    tfsItems: tfs.filter((t) => t.customerId).length,
    queryItems: tfs.length,
  };
}

/** A5: the requirement's own text from a customer row: Description first (as plain text), then Title. */
export function requirementTextOf(values: Record<string, string>): string | null {
  const description = values['System.Description'] !== undefined ? htmlToText(values['System.Description']).trim() : '';
  if (description) return description;
  const title = values['System.Title']?.trim();
  return title || null;
}

/** Query columns that hold requirement data but no customer column is paired with. */
export function columnsNotCompared(columns: ColumnInfo[], pairedFields: string[], idField: string): ColumnInfo[] {
  const skip = new Set(['System.Id', 'System.WorkItemType', idField, ...pairedFields]);
  return columns.filter((c) => !skip.has(c.referenceName));
}

/**
 * Customer columns left unpaired whose name matches a project field that is
 * not one of the query's columns: the fields to add to the query to compare
 * them (only the query's columns can be paired).
 */
export function fieldsToAddToQuery(unpairedHeaders: string[], projectFields: { referenceName: string; name: string }[], queryColumns: { referenceName: string }[]): { header: string; field: string; name: string }[] {
  const notInQuery = projectFields.filter((f) => !queryColumns.some((c) => c.referenceName === f.referenceName) && !['System.Id', 'System.Rev', 'System.WorkItemType', 'System.TeamProject'].includes(f.referenceName));
  return suggestPairs(unpairedHeaders, notInQuery).map((p) => ({ header: p.header, field: p.field, name: notInQuery.find((f) => f.referenceName === p.field)!.name }));
}

/** The run note for those columns, so they are reported rather than silently ignored. */
export function notComparedNote(cols: ColumnInfo[]): RunException | null {
  if (!cols.length) return null;
  const names = cols.map((c) => c.name).join(', ');
  return {
    kind: 'field-not-paired',
    scope: 'run',
    detail: cols.length === 1 ? `1 query column has no customer column, so it was not compared: ${names}.` : `${cols.length} query columns have no customer column, so they were not compared: ${names}.`,
  };
}

const pad2 = (n: number) => String(n).padStart(2, '0');
/** "2026-11-20 14:05", local time; the text as given if it is not a date. */
export function formatDateTime(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

/** "Revision 4, 2026-11-20 14:05" for the work item the comparison read. */
export function revisionText(row: Pick<ViewRow, 'rev' | 'changedDate'>): string {
  if (row.rev === undefined) return '';
  return `Revision ${row.rev}${row.changedDate ? `, ${formatDateTime(row.changedDate)}` : ''}`;
}

export const STATUS_LABEL: Record<ViewStatus, string> = { matches: 'Matches', differs: 'Differs', customer: 'Customer only', tfs: 'TFS only', exception: 'Exception' };
/** What each status means, in one line (tooltips and the guide, DEC-094). */
export const STATUS_TIP: Record<ViewStatus, string> = {
  matches: 'On both sides, every compared field the same.',
  differs: 'On both sides, at least one field different.',
  customer: 'In the customer file, with no work item for its Customer ID in the selected query.',
  tfs: 'A work item in the query whose Customer ID is not in the file.',
  exception: 'Not compared cleanly: no Customer ID, several Customer IDs in one row, a Customer ID used twice, a value the dictionary does not cover, a cell not read yet, or several values in a one-value field.',
};

/** How the counts add up (DEC-104, 6A; spec #9): each number with its unit, from file rows and query items to the list. */
export interface Accounting {
  fileRows: number;
  fileIds: number;
  noIdRows: number;
  /** Rows whose Customer ID cell lists several IDs (each an Exception, not matched). */
  severalIdRows: number;
  /** Rows with no Customer ID and no paired data, left out of the list. */
  leftOut: number;
  /** Customer IDs on more than one row of the file, and the rows they take. */
  dupIds: number;
  dupRows: number;
  /** Absent for results kept by 0.1.1. */
  queryItems?: number;
  queryIds: number;
  both: number;
  bothBy: { matches: number; differs: number; exception: number };
  customerOnly: number;
  tfsOnly: number;
  /** Exception rows that are not on both sides (no Customer ID, an ID used twice). */
  oneSideExceptions: number;
  listRows: number;
}
export function countsAccounting(view: Pick<RunView, 'rows' | 'customerRows' | 'tfsItems' | 'queryItems' | 'leftOut'>): Accounting {
  const rows = view.rows;
  const both = rows.filter((r) => r.row !== undefined && r.workItem !== undefined);
  const noIdRows = rows.filter((r) => r.exceptions.some((e) => e.kind === 'missing-id')).length;
  const severalIdRows = rows.filter((r) => r.exceptions.some((e) => e.kind === 'several-ids')).length;
  const dups = rows.map((r) => r.exceptions.find((e) => e.kind === 'duplicate-id' && (e.rows?.length ?? 0) > 1)).filter((e): e is RunException => !!e);
  const customerOnly = rows.filter((r) => r.status === 'customer').length;
  const tfsOnly = rows.filter((r) => r.status === 'tfs').length;
  return {
    fileRows: view.customerRows,
    fileIds: rows.filter((r) => r.row !== undefined && !r.exceptions.some((e) => e.kind === 'missing-id' || e.kind === 'several-ids')).length,
    noIdRows,
    severalIdRows,
    leftOut: view.leftOut?.length ?? 0,
    dupIds: dups.length,
    dupRows: dups.reduce((n, e) => n + (e.rows?.length ?? 0), 0),
    queryItems: view.queryItems,
    queryIds: view.tfsItems,
    both: both.length,
    bothBy: { matches: both.filter((r) => r.status === 'matches').length, differs: both.filter((r) => r.status === 'differs').length, exception: both.filter((r) => r.status === 'exception').length },
    customerOnly,
    tfsOnly,
    oneSideExceptions: rows.length - both.length - customerOnly - tfsOnly,
    listRows: rows.length,
  };
}

export type Filter = 'all' | ViewStatus;
export const FILTERS: Filter[] = ['all', 'differs', 'customer', 'tfs', 'exception', 'matches'];

export function countBy(rows: ViewRow[]): Record<Filter, number> {
  const n: Record<Filter, number> = { all: rows.length, matches: 0, differs: 0, customer: 0, tfs: 0, exception: 0 };
  for (const r of rows) n[r.status]++;
  return n;
}

/** The title as a field, so it can be filtered on like the others. */
export const TITLE_FIELD = 'System.Title';

/** The fields that differ in a row (the title included), as the ledger's chips show them. */
export function changedFields(r: ViewRow): string[] {
  // An empty customer title is no title given (no Title column), not a difference (A5).
  const out = r.customerTitle?.trim() && r.tfsTitle !== null && r.customerTitle !== r.tfsTitle ? [TITLE_FIELD] : [];
  for (const f of r.fields) if (f.mark === 'differs' || f.mark === 'unpaired') out.push(f.field);
  return out;
}

/** The "Changed field" filter's choices: every field that differs somewhere, with how many rows. */
export function fieldFilterOptions(rows: ViewRow[]): { field: string; label: string; count: number }[] {
  const labels = new Map<string, string>([[TITLE_FIELD, 'Title']]);
  for (const r of rows) for (const f of r.fields) labels.set(f.field, f.label);
  const counts = new Map<string, number>();
  for (const r of rows) for (const f of changedFields(r)) counts.set(f, (counts.get(f) ?? 0) + 1);
  return [...labels.entries()].filter(([f]) => counts.has(f)).map(([field, label]) => ({ field, label, count: counts.get(field)! }));
}

/** Status, changed field ('' = any) and search, combined. */
export function applyFilter(rows: ViewRow[], filter: Filter, query: string, field = ''): ViewRow[] {
  const q = query.trim().toLowerCase();
  return rows.filter(
    (r) =>
      (filter === 'all' || r.status === filter) &&
      (!field || changedFields(r).includes(field)) &&
      (!q || r.customerId.toLowerCase().includes(q) || (r.requirementText ?? r.customerTitle ?? r.tfsRequirementText ?? r.tfsTitle ?? '').toLowerCase().includes(q)),
  );
}

/** Plain text of a TFS HTML value, for display. */
export const plain = (html: string | null) => (html === null ? null : html.replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim());

/**
 * Where a field's values come from, in words, with how many (A3): "its suggested picklist, 16 values". Null for a
 * field without a list of values (free text, numbers, dates). `list` is the field's final list (DEC-098).
 */
export function valuesFrom(col: ColumnInfo, list: string[], workItemType: string | undefined, cascaded: boolean): string | null {
  const n = `${list.length.toLocaleString('en-US')} ${list.length === 1 ? 'value' : 'values'}`;
  const narrowed = cascaded ? ', narrowed per item by the cascade rules' : '';
  if (col.control?.multiValueControl && col.control.valuesInput?.trim()) return `the form's multivalue control, ${n}${narrowed}`;
  if (col.allowedFrom === 'picklist') return `its ${col.def?.isPicklistSuggested ? 'suggested ' : ''}picklist, ${n}${narrowed}`;
  if (col.allowedFrom === 'type') return `the ${workItemType ?? 'work item type'} rules, ${n}${narrowed}`;
  if (col.def?.isPicklist || col.control?.multiValueControl) return 'not read, so it compares as free text';
  return null;
}

/** Where a code's TFS value comes from (DEC-104, spec #8: provenance). */
export type CodeSource = 'exact' | 'dictionary' | 'rule' | 'stale' | 'none';
export type CodeState = 'accepted' | 'proposed' | 'unresolved';
export interface CodeRow {
  field: string;
  /** The value as the file writes it (its first spelling). */
  code: string;
  /** Rows that use it. */
  rows: number;
  /** Accepted: its TFS value; proposed: the suggested one. */
  to?: string;
  /** Stale: the saved pair TFS no longer accepts. */
  was?: string;
  /** The code is itself a TFS value (this one): the default when no pair is saved. A saved pair can still override it. */
  sameAs?: string;
  source: CodeSource;
  state: CodeState;
}

/**
 * The code review table (DEC-104, 5A): every distinct value of each paired choice column (rows already read by
 * readCustomerCells), with where its TFS value comes from and whether it is accepted, proposed or unresolved. Counts
 * add up by construction: each value is one row. A rejected suggestion is unresolved. Per field: unresolved first, then
 * proposed, then accepted, each by rows used.
 */
export function codeReviewRows(customer: CustomerRow[], specs: FieldSpec[], dictionary: Record<string, Record<string, string>>, rejected: ReadonlySet<string> = new Set()): Record<string, CodeRow[]> {
  const out: Record<string, CodeRow[]> = {};
  const rank: Record<CodeState, number> = { unresolved: 0, proposed: 1, accepted: 2 };
  for (const spec of specs) {
    if ((spec.kind !== 'single' && spec.kind !== 'multi') || !spec.allowedValues?.length) continue;
    const list = spec.allowedValues;
    const index = indexOfAllowed(list);
    const seen = new Map<string, { code: string; rows: number }>();
    for (const row of customer) {
      if (row.several?.[spec.field]) continue;
      const raw = row.values[spec.field] ?? '';
      const values = spec.kind === 'multi' ? splitMulti(raw) : raw.trim() ? [raw.trim()] : [];
      for (const key of new Set(values.map((v) => comparisonForm(v)))) {
        const hit = seen.get(key);
        if (hit) hit.rows++;
        else seen.set(key, { code: values.find((v) => comparisonForm(v) === key)!.trim(), rows: 1 });
      }
    }
    const rows: CodeRow[] = [...seen.entries()].map(([key, { code, rows: n }]) => {
      const exact = index.get(key);
      const base = { field: spec.field, code, rows: n, ...(exact !== undefined ? { sameAs: exact } : {}) };
      // A saved pair comes first, as in the comparison (mapValue): a code that is also a TFS value can be reassigned. The
      // TFS value is only the default (owner, 2026-12-21). Pair keys match regardless of case, like mapValue.
      const pairs = dictionary[spec.field] ?? {};
      const pairKey = pairs[code] !== undefined ? code : Object.keys(pairs).find((k) => comparisonForm(k).toLowerCase() === key.toLowerCase());
      const pair = pairKey !== undefined ? pairs[pairKey] : undefined;
      // A pair that only repeats the TFS value changes nothing: it reads as the default.
      if (exact !== undefined && (!pair || comparisonForm(pair) === key)) return { ...base, to: exact, source: 'exact', state: 'accepted' };
      if (pair && !isStalePair(pair, list)) return { ...base, to: pair, source: 'dictionary', state: 'accepted' };
      if (pair) return { ...base, was: pair, source: 'stale', state: 'unresolved' };
      const to = rejected.has(`${spec.field}|${code}`) ? null : suggestValue(code, list);
      return to ? { ...base, to, source: 'rule', state: 'proposed' } : { ...base, source: 'none', state: 'unresolved' };
    });
    if (rows.length) out[spec.field] = rows.sort((a, b) => rank[a.state] - rank[b.state] || b.rows - a.rows || a.code.localeCompare(b.code));
  }
  return out;
}
