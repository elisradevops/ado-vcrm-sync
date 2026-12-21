// The rows the details dialog shows for one field: a choice field's aligned values, or the line diff of its text (a TFS HTML field
// first becomes text with its paragraph breaks). When the comparison core calls the field equal, the dialog does too: texts that
// differ only in line breaks or formatting (N-4) are one "same after rules" row, never a difference the ledger does not show.
import { htmlToText } from '@vcrm-sync/shared';
import { diffLines, isDiff, type DiffRow } from './lineDiff';
import type { FieldView } from './model';

export const EQUAL_BY_RULES = 'Equal after the comparison rules: formatting and line breaks are ignored.';

export function fieldRows(f: FieldView): DiffRow[] {
  if (f.choice) return f.choice;
  const left = f.customer ?? '';
  const right = f.tfs === null ? '' : f.html ? htmlToText(f.tfs) : f.tfs;
  const rows = diffLines(left, right);
  if (f.mark === 'equal' && rows.some((r) => isDiff(r.kind))) return [{ kind: 'rules', l: { n: 1, text: left }, r: { n: 1, text: right }, note: EQUAL_BY_RULES }];
  return rows;
}
