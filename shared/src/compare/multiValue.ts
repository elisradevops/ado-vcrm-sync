// N-7: multi-value fields compare as sets after dictionary pairing.
import { compareText, comparisonForm, type TextRule } from './text.js';

export type MultiRule = TextRule | 'N-7';

export interface ValueMapping {
  /** Dictionary value pairs: customer value -> TFS value. Looked up by comparison form. */
  pairs?: Record<string, string>;
  /** Allowed TFS values. When given, a customer value must pair to, or already be, one of them. */
  allowedValues?: string[];
  /**
   * TFS itself accepts values outside allowedValues (a suggested picklist, or a multivalue control: F-3). That only
   * means values already in TFS may lie outside the list. A customer value must still pair to, or be, a listed value
   * (DEC-098); one that matches neither has no valid mapping and is an exception, whatever this says.
   */
  openValues?: boolean;
}

export interface MultiComparison {
  equal: boolean;
  rules: MultiRule[];
  /** Customer values with no pair and no matching allowed value. */
  unpaired: string[];
}

const SEPARATORS = /[,;/\n\r]+/;

export function splitMulti(raw: string): string[] {
  return raw.split(SEPARATORS).map((v) => v.trim()).filter(Boolean);
}

export interface MappedValue {
  original: string;
  mapped: string | null;
  /** Text rules used to match the value to an allowed TFS value, if no pair was used. */
  rules: TextRule[];
}

/** Maps one customer value to the TFS vocabulary: dictionary pair first, then an allowed value with the same comparison form. */
export function mapValue(value: string, mapping: ValueMapping): MappedValue {
  const form = comparisonForm(value);
  // Dictionary keys are codes the PM typed; they match regardless of case.
  const pairKey = Object.keys(mapping.pairs ?? {}).find((k) => comparisonForm(k).toLowerCase() === form.toLowerCase());
  if (pairKey !== undefined) return { original: value, mapped: mapping.pairs![pairKey], rules: [] };
  if (mapping.allowedValues) {
    const allowed = mapping.allowedValues.find((a) => comparisonForm(a) === form);
    if (allowed !== undefined) return { original: value, mapped: allowed, rules: compareText(value, allowed).rules };
    return { original: value, mapped: null, rules: [] }; // no valid mapping, open list or not (DEC-098)
  }
  return { original: value, mapped: value, rules: [] };
}

const separatorsOf = (raw: string) => (raw.match(/[,;/\n\r]+\s*/g) ?? []).map((s) => s.replace(/\s+/g, ''));

export function compareMulti(customerRaw: string, tfsRaw: string, mapping: ValueMapping): MultiComparison {
  const cust = splitMulti(customerRaw).map((v) => mapValue(v, mapping));
  const unpaired = cust.filter((m) => m.mapped === null).map((m) => m.original);
  const tfs = splitMulti(tfsRaw);
  if (unpaired.length) return { equal: false, rules: [], unpaired };

  const cForms = cust.map((m) => comparisonForm(m.mapped!));
  const tForms = tfs.map((v) => comparisonForm(v));
  const sameSet = new Set(cForms).size === new Set(tForms).size && cForms.every((f) => tForms.includes(f)) && tForms.every((f) => cForms.includes(f));
  if (!sameSet) return { equal: false, rules: [], unpaired: [] };

  const rules = new Set<MultiRule>();
  cust.forEach((m) => m.rules.forEach((r) => rules.add(r)));
  cust.forEach((m) => {
    const t = tfs.find((v) => comparisonForm(v) === comparisonForm(m.mapped!))!;
    compareText(m.mapped!, t).rules.forEach((r) => rules.add(r));
  });
  const sameOrder = cForms.length === tForms.length && cForms.every((f, i) => f === tForms[i]);
  const sameSeparators = separatorsOf(customerRaw).join() === separatorsOf(tfsRaw).join();
  if (cForms.length > 1 && (!sameOrder || !sameSeparators)) rules.add('N-7');
  return { equal: true, rules: [...rules].sort(byRuleNumber), unpaired: [] };
}

export function byRuleNumber(a: string, b: string): number {
  return Number(a.slice(2)) - Number(b.slice(2));
}
