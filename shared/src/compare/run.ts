// Run-level comparison of customer rows against TFS items: matching by
// Customer ID (N-9), statuses (DEC-004), exceptions (EXC-1..3, DEC-045),
// empty values (N-8, N-11) and run integrity (PF-04, R-001..R-004).
import { customerIdKey } from './ids.js';
import { byRuleNumber, compareMulti, indexOfAllowed, mapValue, splitMulti, type MultiRule, type ValueMapping } from './multiValue.js';
import { compareText, comparisonForm } from './text.js';
import { allowedValuesFor, cascadedTargetFields, type CascadeManifest } from '../cascade.js';

export type FieldKind = 'text' | 'html' | 'single' | 'multi' | 'number';
export type FieldRule = MultiRule | 'N-8' | 'N-11';

export interface FieldSpec extends ValueMapping {
  /** TFS field reference name; customer values are keyed by it after column pairing. */
  field: string;
  kind: FieldKind;
  /** The requirement title, used to flag a reused ID (DEC-045). */
  isTitle?: boolean;
  /** The field's display name (the query column's name), used in messages; the reference name when absent. */
  label?: string;
  /** Write checks only (DEC-100), never used by the comparison: ADO's field type, its read-only flag, and whether the work item type always requires it. */
  adoType?: string;
  readOnly?: boolean;
  required?: boolean;
}

export interface CustomerRow {
  /** 1-based sheet row number. */
  row: number;
  id: string | null;
  values: Record<string, string>;
  /** The row is hidden in Excel. It is still compared (DEC-049). */
  hidden?: boolean;
  /** Fields whose cell is a formula without a saved result; they are not compared (DEC-050). */
  noValue?: string[];
  /** Per choice field, text read as notes and left out of the comparison (DEC-103, `readCustomerCells`). */
  notes?: Record<string, string[]>;
  /** Per choice field, text no rule or confirmed reading placed: the cell is not compared until it is read (DEC-103). */
  unread?: Record<string, string[]>;
  /** Per single-value field, the several values its cell holds (DEC-103). */
  several?: Record<string, string[]>;
}

export interface TfsItem {
  id: number;
  customerId: string | null;
  values: Record<string, string>;
}

export interface Retrieval {
  /** Work item IDs the query returned. */
  requestedIds: number[];
  /** IDs whose fields were actually read. */
  returnedIds: number[];
  /** The query result hit a server limit. */
  truncated?: boolean;
}

export interface RunInput {
  customer: CustomerRow[];
  tfs: TfsItem[];
  fields: FieldSpec[];
  retrieval: Retrieval;
  /**
   * Fields that exist on the TFS side for this run: the query's columns. A
   * mapped field outside this list means the saved settings are out of date
   * (R-004). Item values can't tell, because ADO leaves empty fields out of
   * its responses. When omitted, no field is assumed out of date.
   */
  availableFields?: string[];
  /**
   * The project's cascade rules (Elisra.CascadeManifest), as the multivalue control applies them on the form: one
   * field's value narrows another's allowed values, per item (DEC-098). Each item is checked in its resulting state:
   * the customer value where the field is compared, else the TFS value.
   */
  manifest?: CascadeManifest | null;
}

export type Status = 'matches' | 'differs' | 'customer' | 'tfs' | 'exception';
export type FieldOutcome = 'equal' | 'differs' | 'not-compared' | 'unpaired';

export interface FieldResult {
  field: string;
  outcome: FieldOutcome;
  rules: FieldRule[];
  customer: string;
  tfs: string;
}

export interface RunResult {
  key: string;
  status: Status;
  /** A Customer only result from an incomplete run: the item may exist but was not read. */
  provisional: boolean;
  /** A customer row of this result is hidden in Excel (DEC-049). */
  hidden: boolean;
  customerRow?: number;
  tfsId?: number;
  customerRows: number[];
  tfsIds: number[];
  fields: FieldResult[];
}

export type ExceptionKind =
  | 'missing-id'
  /** The Customer ID cell lists several IDs (a row that points at other requirements); it is not matched on that text. */
  | 'several-ids'
  | 'items-without-customer-id'
  | 'formula-without-value'
  | 'duplicate-id'
  | 'value-not-in-dictionary'
  | 'value-not-allowed'
  | 'same-id-different-requirement'
  | 'cell-not-read'
  | 'several-values'
  | 'items-not-read'
  | 'query-truncated'
  | 'column-not-compared'
  | 'profile-out-of-date'
  /** A query column no customer column is paired with (reported by the workspace, not the core). */
  | 'field-not-paired';

export interface RunException {
  kind: ExceptionKind;
  scope: 'row' | 'run';
  rows?: number[];
  tfsIds?: number[];
  field?: string;
  values?: string[];
  /**
   * For value-not-allowed (DEC-100): 'not-in-tfs' when the field's list has no such value (TFS lacks it, or a stale
   * pair points to it), 'cascade' when the list has it but a cascade rule rules it out for this item. Both are the ALM
   * team's to settle.
   */
  cause?: 'not-in-tfs' | 'cascade';
  /** For value-not-allowed: the customer value each of `values` came from (a code the dictionary paired, or the value itself), one per code. */
  customerValues?: string[];
  detail: string;
}

export interface Integrity {
  complete: boolean;
  unreadIds: number[];
  truncated: boolean;
}

export interface RunOutput {
  results: RunResult[];
  exceptions: RunException[];
  integrity: Integrity;
  /**
   * Sheet rows with no Customer ID and no data in any paired column (placeholders, spacing rows): not compared, not
   * exceptions, counted once (owner, 2026-12-21). A row with no ID but some data is still the missing-id exception.
   */
  leftOut: number[];
}

/** "29", "29 and 30", "4, 5 and 9". */
const listWords = (xs: (string | number)[]) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);
const isEmpty = (v: string | undefined) => v === undefined || v.trim() === '';
/** The IDs a Customer ID cell lists when it holds more than one (separated by line breaks, ';' or ','); otherwise none. */
const SEVERAL_IDS = /[\n\r;,]+/;
export function idsListed(raw: string | null | undefined): string[] {
  const parts = (raw ?? '').split(SEVERAL_IDS).map((p) => p.trim()).filter(Boolean);
  return parts.length > 1 ? parts : [];
}
const items = (n: number) => `${n} work item${n === 1 ? '' : 's'}`;

export function compareRun(input: RunInput): RunOutput {
  // The allowed values of a choice field for one item: its list, narrowed by any cascade rule (DEC-098).
  const cascaded = new Set(cascadedTargetFields(input.manifest));
  const rowAllowed = (spec: FieldSpec, row: CustomerRow, item: TfsItem): string[] | undefined => {
    if (!spec.allowedValues || !cascaded.has(spec.field)) return spec.allowedValues;
    return allowedValuesFor(spec.field, spec.allowedValues, input.manifest, (source) => {
      const src = input.fields.find((f) => f.field === source);
      const c = row.values[source];
      if (src && !isEmpty(c)) return src.kind === 'single' ? mapValue(c.trim(), src).mapped ?? c.trim() : c.trim();
      return item.values[source] ?? '';
    });
  };
  const exceptions: RunException[] = [];
  const results: RunResult[] = [];

  // Integrity first: what was asked for and not read cannot be called absent.
  const returned = new Set(input.retrieval.returnedIds);
  const unreadIds = input.retrieval.requestedIds.filter((id) => !returned.has(id));
  const truncated = input.retrieval.truncated === true;
  const integrity: Integrity = { complete: unreadIds.length === 0 && !truncated, unreadIds, truncated };
  if (unreadIds.length) {
    exceptions.push({ kind: 'items-not-read', scope: 'run', tfsIds: unreadIds, detail: `${items(unreadIds.length)} in the query could not be read. Customer only results may be wrong.` });
  }
  if (truncated) {
    exceptions.push({ kind: 'query-truncated', scope: 'run', detail: 'The query returned the server limit of results. Customer only results may be wrong.' });
  }

  // Fields that cannot be compared in this run at all.
  const skipped = new Map<string, FieldRule[]>();
  for (const spec of input.fields) {
    if (input.customer.length && input.customer.every((r) => isEmpty(r.values[spec.field]))) {
      skipped.set(spec.field, ['N-11']);
      exceptions.push({ kind: 'column-not-compared', scope: 'run', field: spec.field, detail: `The column for ${spec.label ?? spec.field} is empty in the whole file, so it was not compared.` });
    } else if (input.availableFields && !input.availableFields.includes(spec.field)) {
      skipped.set(spec.field, []);
      exceptions.push({ kind: 'profile-out-of-date', scope: 'run', field: spec.field, detail: `${spec.label ?? spec.field} is not among the query's columns. The saved settings may be out of date, so it was not compared.` });
    }
  }

  // Group both sides by Customer ID key.
  const custByKey = new Map<string, CustomerRow[]>();
  const leftOut: number[] = [];
  for (const row of input.customer) {
    const key = customerIdKey(row.id);
    if (key === null && input.fields.every((spec) => isEmpty(row.values[spec.field]) && !row.noValue?.includes(spec.field))) {
      leftOut.push(row.row);
      continue;
    }
    const listed = key === null ? [] : idsListed(row.id);
    if (listed.length) {
      exceptions.push({ kind: 'several-ids', scope: 'row', rows: [row.row], values: listed, detail: `Row ${row.row} lists several Customer IDs (${listed.join(', ')}), so it was not compared. It usually points to other requirements; give it one Customer ID, or leave it as it is.` });
      results.push(exceptionResult(`row:${row.row}`, [row], []));
      continue;
    }
    if (key === null) {
      exceptions.push({ kind: 'missing-id', scope: 'row', rows: [row.row], detail: `Row ${row.row} has no Customer ID, so it was not compared. If it is a requirement, add its Customer ID in the file, then compare again; a section heading or a note can stay as it is.` });
      results.push(exceptionResult(`row:${row.row}`, [row], []));
      continue;
    }
    custByKey.set(key, [...(custByKey.get(key) ?? []), row]);
  }
  const tfsByKey = new Map<string, TfsItem[]>();
  const withoutId: number[] = [];
  for (const item of input.tfs) {
    const key = customerIdKey(item.customerId);
    if (key === null) {
      withoutId.push(item.id);
      continue;
    }
    tfsByKey.set(key, [...(tfsByKey.get(key) ?? []), item]);
  }
  if (withoutId.length) {
    // DEC-048: query items with no Customer ID are not the customer's requirements; one note, not a row each.
    exceptions.push({ kind: 'items-without-customer-id', scope: 'run', tfsIds: withoutId, detail: `${items(withoutId.length)} in the query ${withoutId.length === 1 ? 'has' : 'have'} no Customer ID and ${withoutId.length === 1 ? 'was' : 'were'} not compared.` });
  }

  const keys = [...custByKey.keys(), ...[...tfsByKey.keys()].filter((k) => !custByKey.has(k))];
  for (const key of keys) {
    const rows = custByKey.get(key) ?? [];
    const items = tfsByKey.get(key) ?? [];
    const rowNums = rows.map((r) => r.row);
    const ids = items.map((t) => t.id);

    if (rows.length > 1 || items.length > 1) {
      // Where it repeats and what to do, so the PM can fix it without opening the report (UX review VCRM-08).
      const where = [rows.length > 1 && `in rows ${listWords(rowNums)} of the customer file`, items.length > 1 && `on work items ${listWords(ids)} in TFS`].filter(Boolean).join(' and ');
      const fix = [rows.length > 1 && 'give each requirement its own Customer ID in the file', items.length > 1 && 'keep the ID on one work item in TFS'].filter(Boolean).join(' and ');
      exceptions.push({ kind: 'duplicate-id', scope: 'row', rows: rowNums, tfsIds: ids, detail: `Customer ID ${rows[0]?.id ?? items[0].customerId} appears more than once, ${where}, so none of them were compared. To compare it, ${fix}, then compare again.` });
      results.push(exceptionResult(key, rows, ids));
      continue;
    }
    if (!items.length) {
      results.push({ key, status: 'customer', provisional: !integrity.complete, hidden: isHidden(rows), customerRow: rows[0].row, customerRows: rowNums, tfsIds: [], fields: [] });
      continue;
    }
    if (!rows.length) {
      results.push({ key, status: 'tfs', provisional: false, hidden: false, tfsId: items[0].id, customerRows: [], tfsIds: ids, fields: [] });
      continue;
    }

    const row = rows[0];
    const item = items[0];
    const rowExceptions: RunException[] = [];
    const fields = input.fields.map((spec) => {
      const c = row.values[spec.field] ?? '';
      const t = item.values[spec.field] ?? '';
      const skip = skipped.get(spec.field);
      if (skip) return { field: spec.field, outcome: 'not-compared' as const, rules: skip, customer: c, tfs: t };
      const where = { rows: [row.row], tfsIds: [item.id], field: spec.field };
      if (row.noValue?.includes(spec.field)) {
        // DEC-050: the file was saved without recalculating; there is no value to compare, not an empty one.
        exceptions.push({ kind: 'formula-without-value', scope: 'row', ...where, detail: `Row ${row.row}: the cell for ${spec.label ?? spec.field} is a formula with no saved result, so it was not compared. Recalculate and save the file in Excel to compare it.` });
        return { field: spec.field, outcome: 'not-compared' as const, rules: [], customer: c, tfs: t };
      }
      const unread = row.unread?.[spec.field];
      if (unread?.length) {
        rowExceptions.push({ kind: 'cell-not-read', scope: 'row', ...where, values: unread, detail: `Row ${row.row}: the ${spec.label ?? spec.field} cell holds ${unread.map((u) => `"${u}"`).join(', ')}, not yet read as a value or a note. Confirm how to read it under Customer codes.` });
        return { field: spec.field, outcome: 'unpaired' as const, rules: [], customer: c, tfs: t };
      }
      const several = row.several?.[spec.field];
      if (several?.length) {
        rowExceptions.push({ kind: 'several-values', scope: 'row', ...where, values: several, detail: `Row ${row.row}: ${spec.label ?? spec.field} holds ${several.length} values (${several.join(', ')}), but the TFS field takes one.` });
        return { field: spec.field, outcome: 'unpaired' as const, rules: [], customer: c, tfs: t };
      }
      const f = compareField(spec, c, t, rowAllowed(spec, row, item));
      if (f.unpaired.length) {
        rowExceptions.push({ kind: 'value-not-in-dictionary', scope: 'row', ...where, values: f.unpaired, detail: `Row ${row.row}: ${f.unpaired.join(', ')} has no pair in the dictionary for ${spec.label ?? spec.field}.` });
      }
      // One exception per cause (DEC-100): a value the list lacks, and one a cascade rule rules out for this item. One
      // entry per customer code (values[i] is what customerValues[i] pairs to), so two codes paired to the same value
      // are both named.
      const onList = (v: string) => !!spec.allowedValues && indexOfAllowed(spec.allowedValues).has(comparisonForm(v));
      const given = spec.kind === 'multi' ? splitMulti(c) : isEmpty(c) ? [] : [c.trim()];
      const seen = new Set<string>();
      const refused = given
        .map((from) => ({ from, to: mapValue(from, spec).mapped }))
        .filter((x): x is { from: string; to: string } => x.to !== null && f.notAllowed.some((n) => comparisonForm(n) === comparisonForm(x.to!)))
        .filter((x) => !seen.has(comparisonForm(x.from)) && !!seen.add(comparisonForm(x.from)));
      for (const [cause, list] of [['not-in-tfs', refused.filter((x) => !onList(x.to))], ['cascade', refused.filter((x) => onList(x.to))]] as const) {
        if (!list.length) continue;
        const why = cause === 'cascade' ? ' for this item: a cascade rule narrows it by another field\'s value' : ' in TFS';
        const named = [...new Set(list.map((x) => x.to))];
        rowExceptions.push({ kind: 'value-not-allowed', scope: 'row', ...where, values: list.map((x) => x.to), customerValues: list.map((x) => x.from), cause, detail: `Row ${row.row}: ${named.join(', ')} is not allowed in ${spec.label ?? spec.field}${why}.` });
      }
      if (spec.isTitle && f.outcome === 'differs' && !isEmpty(c) && !isEmpty(t) && !shareWord(c, t)) {
        rowExceptions.push({ kind: 'same-id-different-requirement', scope: 'row', rows: [row.row], tfsIds: [item.id], detail: `Row ${row.row} and work item ${item.id} share Customer ID ${row.id} but their titles have no word in common. Check that they are the same requirement.` });
      }
      return { field: spec.field, outcome: f.outcome, rules: f.rules, customer: c, tfs: t };
    });
    exceptions.push(...rowExceptions);
    const status: Status = rowExceptions.length ? 'exception' : fields.some((f) => f.outcome === 'differs' || f.outcome === 'unpaired') ? 'differs' : 'matches';
    results.push({ key, status, provisional: false, hidden: isHidden(rows), customerRow: row.row, tfsId: item.id, customerRows: rowNums, tfsIds: ids, fields });
  }

  return { results, exceptions, integrity, leftOut };
}

function exceptionResult(key: string, rows: CustomerRow[], ids: number[]): RunResult {
  return { key, status: 'exception', provisional: false, hidden: isHidden(rows), customerRows: rows.map((r) => r.row), tfsIds: ids, fields: [] };
}

const isHidden = (rows: CustomerRow[]) => rows.some((r) => r.hidden === true);

interface FieldComparison {
  outcome: 'equal' | 'differs' | 'unpaired';
  rules: FieldRule[];
  unpaired: string[];
  notAllowed: string[];
}

/**
 * Every choice field checks the customer's values (DEC-098): each must pair to, or be, an allowed TFS value. A value
 * with no valid mapping is "not in the dictionary"; one that maps outside the values allowed for this item (a stale
 * pair, or a cascade rule) is "not allowed". A suggested list or a multivalue control (F-3) only means TFS may already
 * hold other values: those are compared, never reported.
 */
function compareField(spec: FieldSpec, c: string, t: string, allowed: string[] | undefined): FieldComparison {
  if (isEmpty(c) && isEmpty(t)) return { outcome: 'equal', rules: [], unpaired: [], notAllowed: [] };
  const choice = spec.kind === 'single' || spec.kind === 'multi';
  const values = spec.kind === 'multi' ? splitMulti(c) : isEmpty(c) ? [] : [c.trim()];
  const notAllowed = choice && allowed
    ? values.map((v) => mapValue(v, spec).mapped).filter((m): m is string => m !== null && !indexOfAllowed(allowed).has(comparisonForm(m)))
    : [];
  if (isEmpty(c) || isEmpty(t)) {
    // An empty TFS field is exactly where a customer value would be written, so it is checked too.
    const unpaired = choice && spec.allowedValues ? values.filter((v) => mapValue(v, spec).mapped === null) : [];
    return { outcome: unpaired.length ? 'unpaired' : 'differs', rules: unpaired.length ? [] : ['N-8'], unpaired, notAllowed };
  }

  if (choice) {
    if (spec.kind === 'multi') {
      const m = compareMulti(c, t, spec);
      if (m.unpaired.length) return { outcome: 'unpaired', rules: [], unpaired: m.unpaired, notAllowed };
      return { outcome: m.equal ? 'equal' : 'differs', rules: m.rules, unpaired: [], notAllowed };
    }
    const mapped = mapValue(values[0], spec);
    if (mapped.mapped === null) return { outcome: 'unpaired', rules: [], unpaired: [values[0]], notAllowed };
    const r = compareText(mapped.mapped, t);
    const rules = [...new Set([...mapped.rules, ...r.rules])].sort(byRuleNumber);
    return { outcome: r.equal ? 'equal' : 'differs', rules: r.equal ? rules : [], unpaired: [], notAllowed };
  }

  const r = compareText(c, t, { htmlB: spec.kind === 'html' });
  return { outcome: r.equal ? 'equal' : 'differs', rules: r.rules, unpaired: [], notAllowed: [] };
}

/** Words that don't show two titles describe the same requirement (DEC-079): common English and requirement boilerplate. */
const COMMON_WORDS = new Set([
  'the', 'and', 'for', 'with', 'from', 'into', 'onto', 'that', 'this', 'these', 'those', 'are', 'was', 'were', 'has', 'have', 'its', 'not', 'any', 'all', 'each', 'per', 'via', 'when', 'within', 'than', 'then', 'shall', 'should', 'must', 'will', 'may', 'can', 'able', 'system',
]);

function shareWord(a: string, b: string): boolean {
  const words = (s: string) => new Set(comparisonForm(s).toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((w) => w.length >= 3 && !COMMON_WORDS.has(w)));
  const wa = words(a);
  return [...words(b)].some((w) => wa.has(w));
}
