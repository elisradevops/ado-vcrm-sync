// One aligned row per value for a choice field in the details dialog (single or multi value), after the dictionary: a customer code
// lines up with the TFS value it is paired with, and the row names the pair. A value without a counterpart stands alone on its
// side, with the reason when it is known. Uses the same pairing as the comparison (`mapValue`), so the rows cannot disagree with it.
import { comparisonForm, mapValue, splitMulti, type FieldSpec } from '@vcrm-sync/shared';
import type { DiffRow } from './lineDiff';

export function choiceRows(raw: string, tfsRaw: string, spec: FieldSpec): DiffRow[] {
  const values = (v: string) => (spec.kind === 'multi' ? splitMulti(v) : v.trim() ? [v.trim()] : []);
  const key = (v: string) => comparisonForm(v).toLowerCase();
  const tfs = values(tfsRaw).map((text) => ({ text, key: key(text), used: false }));
  const cust = values(raw).map((text) => {
    const m = mapValue(text, { pairs: spec.pairs, allowedValues: spec.allowedValues });
    return { text, mapped: m.mapped, key: m.mapped === null ? null : key(m.mapped) };
  });
  const out: DiffRow[] = [];
  let n = 0;
  cust.forEach((c, i) => {
    const hit = c.key === null ? undefined : tfs.find((t) => !t.used && t.key === c.key);
    if (hit) {
      hit.used = true;
      const viaPair = c.mapped !== null && key(c.mapped) !== key(c.text);
      out.push({ kind: c.text === hit.text ? 'same' : viaPair ? 'same' : 'rules', l: { n: i + 1, text: c.text }, r: { n: ++n, text: hit.text }, ...(viaPair ? { note: `via your pair: ${c.text} = ${c.mapped}` } : {}) });
    } else {
      const note = c.mapped === null ? 'no pair in your dictionary' : `${c.mapped} is not on the TFS item`;
      out.push({ kind: 'left', l: { n: i + 1, text: c.text }, note });
    }
  });
  tfs.forEach((t, j) => { if (!t.used) out.push({ kind: 'right', r: { n: j + 1, text: t.text } }); });
  return out;
}
