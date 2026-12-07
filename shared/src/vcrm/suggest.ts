// Suggestions the setup page offers to accept (DEC-091, mockup M08). Deterministic and conservative: a suggestion is
// made only when exactly one candidate fits; more than one, or none, leaves the decision to the person. Nothing here
// applies a pair: the page shows it and the person accepts it (NN/g: people rarely change defaults).
import { comparisonForm } from '../compare/text.js';
import { splitMulti } from '../compare/multiValue.js';

const lower = (s: string) => comparisonForm(s).toLowerCase();
/** Letters and digits only, lower case: "Intf." → "intf". */
const letters = (s: string) => lower(s).replace(/[^\p{L}\p{N}]/gu, '');

function isSubsequence(needle: string, hay: string): boolean {
  let i = 0;
  for (const ch of hay) if (ch === needle[i]) i++;
  return i === needle.length;
}

/**
 * A TFS value a customer code most likely means, from the field's allowed values. Rules, in order, each needing exactly
 * one fit: the code is the start of the value ("Func." → Functional); the code's letters appear in order in the value,
 * starting with its first letter ("Intf" → Interface, "QT" → Qualification); only one value starts with the code's first
 * letter ("A" → Analysis, "ATP" → Acceptance). A code that already is an allowed value needs none.
 */
export function suggestValue(code: string, allowedValues: string[]): string | null {
  const c = letters(code);
  if (!c || !allowedValues.length) return null;
  if (allowedValues.some((v) => lower(v) === lower(code))) return null;
  const vals = allowedValues.map((v) => ({ v, l: letters(v) }));
  const one = (fits: typeof vals) => (fits.length === 1 ? fits[0].v : null);
  if (c.length >= 2) {
    const prefix = vals.filter((x) => x.l.startsWith(c));
    if (prefix.length) return one(prefix);
  }
  const ordered = vals.filter((x) => x.l[0] === c[0] && isSubsequence(c, x.l));
  if (ordered.length) return one(ordered);
  return one(vals.filter((x) => x.l[0] === c[0]));
}

export interface FieldCandidate {
  referenceName: string;
  name: string;
  kind: 'text' | 'html' | 'single' | 'multi' | 'number';
  allowedValues?: string[];
}

/**
 * A query field an unpaired customer column most likely holds, from its cells. Long free text (sentences) points to the
 * one rich-text field; codes point to the one field most of whose cells fit (an allowed value, or a suggested one).
 * Null when nothing fits clearly, or more than one does.
 */
export function suggestColumnField(cells: string[], fields: FieldCandidate[]): string | null {
  const filled = cells.map((c) => c.trim()).filter(Boolean);
  if (!filled.length) return null;
  const sentences = filled.filter((c) => c.length >= 30 && c.split(/\s+/).length >= 5).length;
  if (sentences / filled.length >= 0.6) {
    const rich = fields.filter((f) => f.kind === 'html');
    return rich.length === 1 ? rich[0].referenceName : null;
  }
  const fits = (value: string, allowed: string[]) => allowed.some((a) => lower(a) === lower(value)) || suggestValue(value, allowed) !== null;
  const coded = fields.filter((f) => (f.kind === 'single' || f.kind === 'multi') && f.allowedValues?.length).filter((f) => {
    const ok = filled.filter((cell) => {
      const parts = f.kind === 'multi' ? splitMulti(cell) : [cell];
      return parts.length > 0 && parts.every((p) => fits(p, f.allowedValues!));
    }).length;
    return ok / filled.length >= 0.6;
  });
  return coded.length === 1 ? coded[0].referenceName : null;
}
