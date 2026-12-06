import { describe, expect, it } from 'vitest';
import { allowedValuesFor, baseAllowedValues, cascadedTargetFields, type CascadeManifest } from './cascade';

describe('baseAllowedValues (parity with multivalue control)', () => {
  it('prefers the control Values input, split on ; and trimmed, empties dropped', () => {
    expect(baseAllowedValues('A; B;;C ', ['X'])).toEqual(['A', 'B', 'C']);
  });
  it('falls back to field allowed values without stored combinations', () => {
    expect(baseAllowedValues(undefined, ['A', 'B', 'A;B'])).toEqual(['A', 'B']);
    expect(baseAllowedValues('', ['A', 'A;B'])).toEqual(['A']);
  });
});

describe('allowedValuesFor', () => {
  const base = ['QT', 'ATP', 'FAT', 'SAT'];
  const manifest: CascadeManifest = {
    cascades: {
      'Custom.Level': {
        System: { 'Custom.Phase': ['QT', 'ATP'] },
        Unit: { 'Custom.Phase': 'all' },
      },
      'Custom.Method': {
        Test: { 'Custom.Phase': ['ATP', 'FAT'] },
      },
    },
  };
  const values = (m: Record<string, string>) => (f: string) => m[f];

  it('returns base when there is no manifest', () => {
    expect(allowedValuesFor('Custom.Phase', base, null, () => 'x')).toEqual(base);
    expect(allowedValuesFor('Custom.Phase', base, { cascades: {} }, () => 'x')).toEqual(base);
  });
  it('intersects every constraining source', () => {
    expect(allowedValuesFor('Custom.Phase', base, manifest, values({ 'Custom.Level': 'System', 'Custom.Method': 'Test' }))).toEqual(['ATP']);
  });
  it("treats 'all', missing rules and missing source values as unconstrained", () => {
    expect(allowedValuesFor('Custom.Phase', base, manifest, values({ 'Custom.Level': 'Unit' }))).toEqual(base);
    expect(allowedValuesFor('Custom.Phase', base, manifest, values({}))).toEqual(base);
  });
  it('trims the source value like the control does', () => {
    expect(allowedValuesFor('Custom.Phase', base, manifest, values({ 'Custom.Level': ' System ' }))).toEqual(['QT', 'ATP']);
  });
  it('never adds values that are not in the base set', () => {
    const m: CascadeManifest = { cascades: { S: { v: { T: ['NEW'] } } } };
    expect(allowedValuesFor('T', ['A'], m, () => 'v')).toEqual([]);
  });
  it('lists cascaded target fields generically', () => {
    expect(cascadedTargetFields(manifest)).toEqual(['Custom.Phase']);
  });
});
