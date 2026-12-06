// Port of the allowed-value logic in vsts-extension-multivalue-control
// (src/getSuggestedValues.ts). Kept behaviour-identical on purpose: the
// work item form shows the user exactly this list, so VCRM Sync must accept
// and reject the same values the form would. Parity is pinned by
// cascade.test.ts; change both together or not at all.

export const CASCADE_MANIFEST_PROPERTY = 'Elisra.CascadeManifest';

export type CascadeConfiguration = {
  [sourceField: string]: {
    [sourceValue: string]: {
      [targetField: string]: string[] | 'all';
    };
  };
};

export interface CascadeManifest {
  version?: string;
  cascades?: CascadeConfiguration;
}

/**
 * Base list before cascades. The control prefers its own `Values` input
 * (';'-separated) and otherwise uses the field's allowed values, minus any
 * entry that itself contains ';' (those are stored multi-value combinations,
 * not options).
 */
export function baseAllowedValues(controlValuesInput: string | undefined, fieldAllowedValues: string[]): string[] {
  if (controlValuesInput) {
    return controlValuesInput
      .split(';')
      .filter((v) => !!v)
      .map((s) => s.trim());
  }
  return fieldAllowedValues.filter((value) => value.indexOf(';') === -1);
}

/**
 * Allowed values for `targetField` on one item. `fieldValueOf` must return
 * the item's value for a source field in its *resulting* state (current
 * value with any selected VCRM changes applied); that is what makes the
 * check generic instead of special-casing field pairs.
 */
export function allowedValuesFor(
  targetField: string,
  base: string[],
  manifest: CascadeManifest | null | undefined,
  fieldValueOf: (sourceField: string) => string | null | undefined,
): string[] {
  if (!manifest?.cascades || Object.keys(manifest.cascades).length === 0) {
    return base;
  }

  let allowed = new Set<string>(base);
  for (const sourceField of Object.keys(manifest.cascades)) {
    const perSource = manifest.cascades[sourceField];
    const valueStr = (fieldValueOf(sourceField) ?? '').trim();
    const perValue = perSource[valueStr];
    if (perValue === undefined) continue; // no rule for this source value
    const opt = perValue[targetField];
    if (opt === undefined || opt === 'all') continue; // source doesn't constrain this field
    const subset = new Set<string>(opt);
    const next = new Set<string>();
    for (const v of allowed) {
      if (subset.has(v)) next.add(v);
    }
    allowed = next;
  }
  return Array.from(allowed);
}

/** Fields that some cascade rule narrows, so the app knows which fields need per-item validation. */
export function cascadedTargetFields(manifest: CascadeManifest | null | undefined): string[] {
  const out = new Set<string>();
  for (const perSource of Object.values(manifest?.cascades ?? {})) {
    for (const perValue of Object.values(perSource)) {
      for (const [target, opt] of Object.entries(perValue)) {
        if (opt !== 'all') out.add(target);
      }
    }
  }
  return Array.from(out);
}
