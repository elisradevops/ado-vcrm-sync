import { describe, expect, it } from 'vitest';
import { listWords, setupChanges, type SetupSig } from './navState';

const labels = (a: SetupSig, b: SetupSig) => setupChanges(a, b).map((c) => c.label);

const base: SetupSig = {
  query: 'Shared Queries/VCRM Falcon',
  idField: 'Custom.CustomerID',
  headerRow: 3,
  idColumn: 'Req ID',
  pairs: { Requirement: 'System.Description', Method: 'Custom.VerificationMethod' },
  dictionary: { 'Custom.VerificationMethod': { T: 'Test', A: 'Analysis' } },
};

describe('setupChanges (DEC-096)', () => {
  it('finds nothing when only the order of pairs or dictionary entries differs', () => {
    const now = { ...base, pairs: { Method: 'Custom.VerificationMethod', Requirement: 'System.Description' }, dictionary: { 'Custom.VerificationMethod': { A: 'Analysis', T: 'Test' } } };
    expect(labels(base, now)).toEqual([]);
  });
  it('treats a column left out ("") like a column not listed', () => {
    expect(labels(base, { ...base, pairs: { ...base.pairs, Notes: '' } })).toEqual([]);
  });
  it('treats an empty field map in the dictionary like none', () => {
    expect(labels(base, { ...base, dictionary: { ...base.dictionary, 'Custom.TestPhase': {} } })).toEqual([]);
  });
  it('names a column left out as a change of the column pairs', () => {
    expect(labels(base, { ...base, pairs: { Requirement: 'System.Description', Method: '' } })).toEqual(['the column pairs']);
  });
  it('names a new value pair as a change of the dictionary', () => {
    expect(labels(base, { ...base, dictionary: { 'Custom.VerificationMethod': { T: 'Test', A: 'Analysis', Sim: 'Simulation' } } })).toEqual(['the dictionary']);
  });
  it('says which part of the setup each change belongs to', () => {
    expect(setupChanges(base, { ...base, idColumn: 'ID', dictionary: {} }).map((c) => c.part)).toEqual(['id', 'dictionary']);
  });
  it('names each part that changed, in a fixed order', () => {
    const now = { ...base, query: 'Shared Queries/Other', headerRow: 1, idColumn: 'ID', dictionary: {} };
    expect(labels(base, now)).toEqual(['the query', 'the Customer ID', 'the header row', 'the dictionary']);
  });
});

describe('listWords', () => {
  it('joins with commas and "and"', () => {
    expect(listWords([])).toBe('');
    expect(listWords(['a'])).toBe('a');
    expect(listWords(['a', 'b'])).toBe('a and b');
    expect(listWords(['a', 'b', 'c'])).toBe('a, b and c');
  });
});
