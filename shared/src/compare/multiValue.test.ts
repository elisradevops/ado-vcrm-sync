// N-7: multi-value fields compare as sets after dictionary pairing.
import { describe, expect, it } from 'vitest';
import { compareMulti, splitMulti } from './multiValue';

describe('splitMulti', () => {
  it('splits on , ; / and new lines and drops empties', () => {
    expect(splitMulti('A, T')).toEqual(['A', 'T']);
    expect(splitMulti('Qualification;Acceptance')).toEqual(['Qualification', 'Acceptance']);
    expect(splitMulti('I/T')).toEqual(['I', 'T']);
    expect(splitMulti('QT\nATP;;')).toEqual(['QT', 'ATP']);
    expect(splitMulti('  ')).toEqual([]);
  });
});

describe('compareMulti', () => {
  const pairs = { A: 'Analysis', T: 'Test', QT: 'Qualification' };

  it('same set after pairing, any order or separator, matches', () => {
    expect(compareMulti('A, T', 'Test; Analysis', { pairs })).toEqual({ equal: true, rules: ['N-7'], unpaired: [] });
  });
  it('identical lists need no rule', () => {
    expect(compareMulti('Qualification; Acceptance', 'Qualification; Acceptance', {})).toEqual({ equal: true, rules: [], unpaired: [] });
  });
  it('pairs are looked up ignoring case and spacing', () => {
    expect(compareMulti(' qt ', 'Qualification', { pairs }).equal).toBe(true);
  });
  it('a value on one side only differs', () => {
    expect(compareMulti('Qualification', 'Qualification; Acceptance', {}).equal).toBe(false);
  });
  it('reports customer values with no pair and no allowed TFS value', () => {
    const r = compareMulti('Qualification; EMI', 'Qualification; EMC', { pairs, allowedValues: ['Qualification', 'Acceptance', 'EMC'] });
    expect(r.unpaired).toEqual(['EMI']);
    expect(r.equal).toBe(false);
  });
  it('a customer value that is already an allowed TFS value needs no pair', () => {
    expect(compareMulti('acceptance', 'Acceptance', { allowedValues: ['Acceptance'] })).toEqual({ equal: true, rules: ['N-1'], unpaired: [] });
  });
  it('both empty is equal', () => expect(compareMulti('', '', {}).equal).toBe(true));
});
