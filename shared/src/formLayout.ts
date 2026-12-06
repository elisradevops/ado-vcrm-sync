// Reads a work item type form layout (GET _apis/work/processes/{p}/
// workItemTypes/{wit}/layout) and reports, per field, which control the form
// uses. Generic: any field bound to the multivalue control becomes multi.
import { MULTIVALUE_CONTROL_SUFFIX, type FormControlInfo } from './fieldDomain.js';

interface LayoutControl {
  id?: string;
  isContribution?: boolean;
  contribution?: { contributionId?: string; inputs?: Record<string, unknown> };
}
interface LayoutGroup {
  controls?: LayoutControl[];
}
interface LayoutSection {
  groups?: LayoutGroup[];
}
interface LayoutPage {
  sections?: LayoutSection[];
}
export interface FormLayout {
  pages?: LayoutPage[];
}

const asBool = (v: unknown): boolean => v === true || String(v).toLowerCase() === 'true';

export function controlsByField(layout: FormLayout): Map<string, FormControlInfo> {
  const out = new Map<string, FormControlInfo>();
  for (const page of layout.pages ?? []) {
    for (const section of page.sections ?? []) {
      for (const group of section.groups ?? []) {
        for (const control of group.controls ?? []) {
          const contributionId = control.contribution?.contributionId ?? '';
          const inputs = control.contribution?.inputs ?? {};
          if (control.isContribution && contributionId.endsWith(MULTIVALUE_CONTROL_SUFFIX)) {
            const field = String(inputs.FieldName ?? '');
            if (!field) continue;
            out.set(field, {
              multiValueControl: true,
              valuesInput: typeof inputs.Values === 'string' && inputs.Values ? inputs.Values : undefined,
              allowCustom: asBool(inputs.AllowCustom),
            });
          } else if (!control.isContribution && control.id && !out.has(control.id)) {
            out.set(control.id, { multiValueControl: false });
          }
        }
      }
    }
  }
  return out;
}
