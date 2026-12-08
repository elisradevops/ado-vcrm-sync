// Generic field-domain resolution. No field reference name is special-cased:
// everything comes from metadata (field definition, picklist, form-layout
// control, cascade manifest) plus, as a last resort, the data itself.
import { baseAllowedValues, cascadedTargetFields, type CascadeManifest } from './cascade.js';

export type ValueKind = 'text' | 'html' | 'single' | 'multi';

/** Subset of the ADO field definition we rely on (GET _apis/wit/fields/{ref}). */
export interface AdoFieldDefinition {
  referenceName: string;
  name: string;
  type: string; // 'string' | 'html' | 'plainText' | 'integer' | ...
  isPicklist?: boolean;
  isPicklistSuggested?: boolean;
  picklistId?: string | null;
  /** ADO's own read-only flag (DEC-100): a write to it would be refused. */
  readOnly?: boolean;
}

/** What the form layout tells us about the control bound to this field, if it could be read. */
export interface FormControlInfo {
  multiValueControl: boolean;
  /** The control's `Values` input (';'-separated), when configured. */
  valuesInput?: string;
  /** The control's `AllowCustom` input: the form lets users type values outside the list. */
  allowCustom?: boolean;
}

/** Contribution id suffix of the multivalue control, publisher-agnostic (our fork may republish it). */
export const MULTIVALUE_CONTROL_SUFFIX = '.multivalue-form-control';

export type DomainSource = 'field' | 'picklist' | 'formControl' | 'cascade' | 'dataProbe' | 'profileOverride';

export interface FieldDomain {
  referenceName: string;
  name: string;
  kind: ValueKind;
  /** Undefined means "any value" (free text). */
  allowedValues?: string[];
  /** False when ADO itself accepts values outside the list (suggested picklists, multivalue strings). */
  serverEnforced: boolean;
  /** Separator used when writing a multi value back; matches the multivalue control. */
  writeSeparator?: ';';
  /** True when a cascade rule can narrow allowedValues per item. */
  cascaded: boolean;
  /** The form accepts typed values outside allowedValues (control AllowCustom). VCRM Sync still never invents values. */
  allowsCustomValues: boolean;
  /** Which evidence produced each decision, shown to the user and recorded in the run summary. */
  sources: DomainSource[];
  /** Set when the kind is only a guess from data and needs user confirmation. */
  needsConfirmation: boolean;
}

export interface ResolveInput {
  field: AdoFieldDefinition;
  picklistItems?: string[];
  control?: FormControlInfo | null; // null = layout read failed / unavailable
  manifest?: CascadeManifest | null;
  /** Existing ADO values for this field, used only when the layout is unavailable. */
  sampleValues?: string[];
  override?: Partial<Pick<FieldDomain, 'kind' | 'allowedValues'>>;
}

export function resolveFieldDomain(input: ResolveInput): FieldDomain {
  const { field, picklistItems, control, manifest, sampleValues, override } = input;
  const sources: DomainSource[] = ['field'];
  let kind: ValueKind;
  let allowedValues: string[] | undefined;
  let serverEnforced = false;
  let needsConfirmation = false;

  if (field.type === 'html') kind = 'html';
  else if (field.isPicklist) kind = 'single';
  else kind = 'text';

  if (field.isPicklist && picklistItems) {
    allowedValues = picklistItems;
    serverEnforced = !field.isPicklistSuggested;
    sources.push('picklist');
  } else if (!field.isPicklist && kind === 'text' && picklistItems?.length) {
    // Allowed values from the work item type's rules, not a picklist: standard
    // fields such as CMMI's Requirement Type, and XML-process fields. The
    // server enforces them, so they are a fixed list like a picklist.
    kind = 'single';
    allowedValues = picklistItems;
    serverEnforced = true;
    sources.push('picklist');
  }

  if (control?.multiValueControl) {
    kind = 'multi';
    allowedValues = baseAllowedValues(control.valuesInput, picklistItems ?? []);
    serverEnforced = false; // stored as one string; the server cannot check the parts
    sources.push('formControl');
  } else if (control === null && kind !== 'html' && (sampleValues ?? []).some((v) => v.includes(';'))) {
    // Layout unreadable (e.g. hosted XML process): data suggests a multi value.
    kind = 'multi';
    allowedValues = allowedValues ? baseAllowedValues(undefined, allowedValues) : undefined;
    serverEnforced = false;
    needsConfirmation = true;
    sources.push('dataProbe');
  }

  const cascaded = cascadedTargetFields(manifest).includes(field.referenceName);
  if (cascaded) sources.push('cascade');

  if (override?.kind) {
    kind = override.kind;
    needsConfirmation = false;
    sources.push('profileOverride');
  }
  if (override?.allowedValues) {
    allowedValues = override.allowedValues;
    if (!sources.includes('profileOverride')) sources.push('profileOverride');
  }

  return {
    referenceName: field.referenceName,
    name: field.name,
    kind,
    allowedValues,
    serverEnforced,
    writeSeparator: kind === 'multi' ? ';' : undefined,
    cascaded,
    allowsCustomValues: Boolean(control?.allowCustom),
    sources,
    needsConfirmation,
  };
}
