// Suggestions the setup page offers to accept (DEC-091, mockup M08): a TFS value for a customer code, and a TFS
// field for a column the header name did not pair. Only when exactly one candidate fits; never applied by themselves.
import { describe, expect, it } from 'vitest';
import { suggestColumnField, suggestValue } from './suggest';

const VM = ['Test', 'Analysis', 'Inspection', 'Demonstration'];
const TP = ['Qualification', 'Acceptance', 'Factory acceptance'];
const CMMI = ['Business Objective', 'Feature', 'Functional', 'Interface', 'Operational', 'Performance', 'Quality of Service', 'Safety', 'Scenario', 'Security'];

describe('suggestValue', () => {
  it('Falcon: single letters and test-phase codes find their one TFS value', () => {
    expect(['A', 'I', 'D', 'T'].map((c) => suggestValue(c, VM))).toEqual(['Analysis', 'Inspection', 'Demonstration', 'Test']);
    expect(suggestValue('QT', TP)).toBe('Qualification');
    expect(suggestValue('ATP', TP)).toBe('Acceptance');
  });
  it('Orion: abbreviations with a dot are read as the start of the value, or its letters in order', () => {
    expect(suggestValue('Func.', CMMI)).toBe('Functional');
    expect(suggestValue('Intf.', CMMI)).toBe('Interface');
    expect(suggestValue('Oper.', CMMI)).toBe('Operational');
  });
  it('more than one fit means no suggestion: the person decides', () => {
    expect(suggestValue('F', CMMI)).toBeNull(); // Feature, Functional
    expect(suggestValue('S', CMMI)).toBeNull(); // Safety, Scenario, Security
    expect(suggestValue('I', CMMI)).toBe('Interface');
    expect(suggestValue('O', CMMI)).toBe('Operational');
  });
  it('no fit means no suggestion', () => {
    expect(suggestValue('Sim', VM)).toBeNull();
    expect(suggestValue('X', CMMI)).toBeNull();
    expect(suggestValue('', VM)).toBeNull();
    expect(suggestValue('A', [])).toBeNull();
  });
  it('ignores case, and a code that already is a TFS value needs no suggestion', () => {
    expect(suggestValue('qt', TP)).toBe('Qualification');
    expect(suggestValue('Test', VM)).toBeNull();
  });
});

describe('suggestColumnField', () => {
  const fields = [
    { referenceName: 'System.Description', name: 'Description', kind: 'html' as const },
    { referenceName: 'Custom.VerificationMethod', name: 'Verification Method', kind: 'single' as const, allowedValues: VM },
    { referenceName: 'Custom.TestPhase', name: 'Test Phase', kind: 'multi' as const, allowedValues: TP },
  ];
  const long = ['The system shall record every fault with a time stamp within 50 ms', 'The system shall report BIT results to the operator console', 'The unit shall restart after a power loss without losing the log'];
  it('long text points to the one unpaired rich-text field', () => {
    expect(suggestColumnField(long, fields)).toBe('System.Description');
  });
  it('codes point to the one field whose values most of them fit', () => {
    expect(suggestColumnField(['A', 'T', 'I', 'D', 'T', 'Sim'], fields)).toBe('Custom.VerificationMethod');
    expect(suggestColumnField(['QT', 'QT; ATP', 'ATP'], fields)).toBe('Custom.TestPhase');
  });
  it('no clear fit, no suggestion', () => {
    expect(suggestColumnField(['Owner A', 'Owner B'], fields)).toBeNull();
    expect(suggestColumnField(long, fields.filter((f) => f.kind !== 'html'))).toBeNull();
    expect(suggestColumnField(long, [...fields, { referenceName: 'Custom.Notes', name: 'Notes', kind: 'html' as const }])).toBeNull();
    expect(suggestColumnField([], fields)).toBeNull();
  });
});
