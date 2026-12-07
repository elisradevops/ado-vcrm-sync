// M05: what an update would write, per Differs requirement, from the
// fixture run. Customer values go through the dictionary first, so the TFS
// field gets TFS values ("T" becomes "Test"). Mockup only: nothing is written.
import { mapValue, splitMulti, type FieldSpec } from '@vcrm-sync/shared';
import { plain, type ViewRow } from '../../web/src/workspace/model';

export interface FieldWrite {
  field: string;
  label: string;
  now: string;
  next: string;
}

export function writesFor(row: ViewRow, specs: FieldSpec[]): FieldWrite[] {
  if (row.status !== 'differs') return [];
  const out: FieldWrite[] = [];
  if (row.customerTitle !== null && row.tfsTitle !== null && row.customerTitle !== row.tfsTitle) out.push({ field: 'System.Title', label: 'Title', now: row.tfsTitle, next: row.customerTitle });
  for (const f of row.fields) {
    if (f.mark !== 'differs' || f.customer === null) continue;
    const spec = specs.find((s) => s.field === f.field);
    let next = f.customer;
    if (spec && (spec.kind === 'single' || spec.kind === 'multi')) {
      const vals = (spec.kind === 'multi' ? splitMulti(f.customer) : [f.customer.trim()]).map((v) => mapValue(v, { pairs: spec.pairs, allowedValues: spec.allowedValues, openValues: spec.openValues }).mapped ?? v);
      next = vals.join(';');
    }
    out.push({ field: f.field, label: f.label, now: (f.html ? plain(f.tfs) : f.tfs) ?? '', next });
  }
  return out;
}

export type Outcome = { kind: 'updated'; from: number; to: number } | { kind: 'conflict'; compared: number; now: number };

/** The simulated result: FAL-2.4's work item changed in TFS after the comparison, so the revision check refuses it. */
export function simulate(row: ViewRow): Outcome {
  const rev = row.rev ?? 1;
  return row.key === 'FAL-2.4' ? { kind: 'conflict', compared: rev, now: rev + 1 } : { kind: 'updated', from: rev, to: rev + 1 };
}
