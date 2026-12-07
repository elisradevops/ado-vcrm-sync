import { describe, expect, it } from 'vitest';
import { resolveFieldDomain } from './fieldDomain';

const suggested = {
  referenceName: 'Custom.AnyPhase',
  name: 'Any Phase',
  type: 'string',
  isPicklist: true,
  isPicklistSuggested: true,
  picklistId: 'g',
};

describe('resolveFieldDomain', () => {
  it('plain string field is free text', () => {
    const d = resolveFieldDomain({ field: { referenceName: 'X.A', name: 'A', type: 'string' } });
    expect(d).toMatchObject({ kind: 'text', allowedValues: undefined, serverEnforced: false, cascaded: false });
  });

  it('html field is html', () => {
    expect(resolveFieldDomain({ field: { referenceName: 'System.Description', name: 'Description', type: 'html' } }).kind).toBe('html');
  });

  it('enforced picklist vs suggested picklist', () => {
    const enforced = resolveFieldDomain({ field: { ...suggested, isPicklistSuggested: false }, picklistItems: ['A', 'B'] });
    expect(enforced).toMatchObject({ kind: 'single', allowedValues: ['A', 'B'], serverEnforced: true });
    const sugg = resolveFieldDomain({ field: suggested, picklistItems: ['A', 'B'] });
    expect(sugg).toMatchObject({ kind: 'single', serverEnforced: false });
  });

  it('allowed values from the work item type rules (not a picklist) make a fixed, enforced list', () => {
    // CMMI Requirement Type: isPicklist false in the field definition; its values come from the type's rules.
    const rt = resolveFieldDomain({ field: { referenceName: 'Microsoft.VSTS.CMMI.RequirementType', name: 'Requirement Type', type: 'string' }, picklistItems: ['Functional', 'Interface'] });
    expect(rt).toMatchObject({ kind: 'single', allowedValues: ['Functional', 'Interface'], serverEnforced: true });
    // Without allowed values it stays free text; an HTML field never becomes a list.
    expect(resolveFieldDomain({ field: { referenceName: 'X.A', name: 'A', type: 'string' }, picklistItems: [] }).kind).toBe('text');
    expect(resolveFieldDomain({ field: { referenceName: 'X.H', name: 'H', type: 'html' }, picklistItems: ['a'] }).kind).toBe('html');
  });

  it('multivalue control on the form makes any field multi, using its Values input', () => {
    const d = resolveFieldDomain({
      field: suggested,
      picklistItems: ['A', 'B', 'A;B'],
      control: { multiValueControl: true, valuesInput: 'X;Y' },
    });
    expect(d).toMatchObject({ kind: 'multi', allowedValues: ['X', 'Y'], writeSeparator: ';', serverEnforced: false });
    expect(d.sources).toContain('formControl');
  });

  it('records AllowCustom from the control', () => {
    const d = resolveFieldDomain({ field: suggested, picklistItems: ['A'], control: { multiValueControl: true, allowCustom: true } });
    expect(d.allowsCustomValues).toBe(true);
  });

  it('multivalue control without Values input uses picklist minus combinations', () => {
    const d = resolveFieldDomain({ field: suggested, picklistItems: ['A', 'B', 'A;B'], control: { multiValueControl: true } });
    expect(d.allowedValues).toEqual(['A', 'B']);
  });

  it('unreadable layout + ";" in data proposes multi and asks for confirmation', () => {
    const d = resolveFieldDomain({ field: suggested, picklistItems: ['A', 'B'], control: null, sampleValues: ['A', 'A;B'] });
    expect(d).toMatchObject({ kind: 'multi', needsConfirmation: true });
    expect(d.sources).toContain('dataProbe');
  });

  it('does not guess multi when the layout was read and shows no multivalue control', () => {
    const d = resolveFieldDomain({ field: suggested, picklistItems: ['A'], control: { multiValueControl: false }, sampleValues: ['A;B'] });
    expect(d.kind).toBe('single');
  });

  it('flags cascaded fields from the manifest, for any field name', () => {
    const d = resolveFieldDomain({
      field: suggested,
      picklistItems: ['A'],
      manifest: { cascades: { 'Custom.Src': { v: { 'Custom.AnyPhase': ['A'] } } } },
    });
    expect(d.cascaded).toBe(true);
  });

  it('profile override wins and clears the confirmation flag', () => {
    const d = resolveFieldDomain({ field: suggested, control: null, sampleValues: ['A;B'], override: { kind: 'single' } });
    expect(d).toMatchObject({ kind: 'single', needsConfirmation: false });
  });
});
