import type { FieldSpec } from '@vcrm-sync/shared';
import { choiceRows } from './valueRows';

const spec = (kind: 'single' | 'multi', pairs: Record<string, string> = {}, allowedValues = ['Qualification', 'Acceptance', 'Test', 'Demonstration']): FieldSpec => ({ field: 'F', kind, pairs, allowedValues }) as FieldSpec;
const brief = (raw: string, tfs: string, s: FieldSpec) => choiceRows(raw, tfs, s).map((r) => [r.kind, r.l?.text ?? null, r.r?.text ?? null, r.note ?? '']);

describe('choiceRows (one aligned row per value)', () => {
  it('a code and its TFS value line up, with the pair named', () => {
    expect(brief('QT', 'Qualification', spec('multi', { QT: 'Qualification' }))).toEqual([['same', 'QT', 'Qualification', 'via your pair: QT = Qualification']]);
  });
  it('a value TFS lacks stands alone on the customer side, and one only TFS has on the TFS side', () => {
    const rows = brief('QT; ATP', 'Qualification; EMC', spec('multi', { QT: 'Qualification', ATP: 'Acceptance' }));
    expect(rows.map((r) => r[0])).toEqual(['same', 'left', 'right']);
    expect(rows[1][1]).toBe('ATP');
    expect(rows[1][3]).toBe('Acceptance is not on the TFS item');
    expect(rows[2][2]).toBe('EMC');
  });
  it('a value no pair covers says so', () => {
    expect(brief('Sim', 'Test', spec('single', {}))).toEqual([['left', 'Sim', null, 'no pair in your dictionary'], ['right', null, 'Test', '']]);
  });
  it('the same value written differently is "same after rules"', () => {
    expect(brief('test', 'Test', spec('single'))).toEqual([['rules', 'test', 'Test', '']]);
  });
  it('an exact match is plain same', () => {
    expect(brief('Test; Demonstration', 'Demonstration; Test', spec('multi')).map((r) => r[0])).toEqual(['same', 'same']);
  });
  it('an empty side leaves the other side\'s values alone', () => {
    expect(choiceRows('', 'Test', spec('single')).map((r) => r.kind)).toEqual(['right']);
    expect(choiceRows('Test', '', spec('single')).map((r) => r.kind)).toEqual(['left']);
  });
});
