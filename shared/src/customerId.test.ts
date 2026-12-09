import { describe, expect, it } from 'vitest';
import { chooseIdField, customerIdCandidates, rankCandidates } from './customerId';

describe('customerIdCandidates', () => {
  it('includes known references and name lookalikes, case-insensitively', () => {
    const fields = [
      { referenceName: 'System.CustomerId', name: 'Customer ID' },
      { referenceName: 'Custom.CustReqNo', name: 'Cust. Req No' },
      { referenceName: 'Custom.ReqID', name: 'Req ID' },
      { referenceName: 'System.Title', name: 'Title' },
      { referenceName: 'custom.customerid', name: 'x' },
    ];
    expect(customerIdCandidates(fields)).toEqual(['System.CustomerId', 'Custom.CustReqNo', 'Custom.ReqID', 'custom.customerid']);
  });
});

describe('rankCandidates', () => {
  it('ranks by key overlap, then fill rate', () => {
    const ranked = rankCandidates([
      { referenceName: 'A', filled: 90, total: 100, keyOverlap: 10 },
      { referenceName: 'B', filled: 50, total: 100, keyOverlap: 200 },
      { referenceName: 'C', filled: 99, total: 100, keyOverlap: 10 },
    ]);
    expect(ranked.map((r) => r.referenceName)).toEqual(['B', 'C', 'A']);
  });
  it('without a VCRM, ranks by fill rate', () => {
    const ranked = rankCandidates([
      { referenceName: 'A', filled: 1, total: 10 },
      { referenceName: 'B', filled: 9, total: 10 },
    ]);
    expect(ranked[0].referenceName).toBe('B');
  });
});

describe('chooseIdField (A4)', () => {
  const values: Record<string, string[]> = {
    'Sample.LegacyRef': ['L-1', 'L-2', 'S-1'], // listed first, misleading: holds one file ID by chance
    'Sample.CustomerId': ['S-1', 'S-2', 'S-3', 'S-4'],
  };
  const of = (f: string) => values[f] ?? [];
  const cands = ['Sample.LegacyRef', 'Sample.CustomerId'];
  const file = ['S-1', 'S-2', 'S-3', 'X-9'];

  it('picks the field holding clearly more of the file\'s IDs, not the first listed', () => {
    const c = chooseIdField(cands, of, file);
    expect([c.field, c.by]).toEqual(['Sample.CustomerId', 'overlap']);
    expect(c.scores).toEqual([{ referenceName: 'Sample.CustomerId', overlap: 3 }, { referenceName: 'Sample.LegacyRef', overlap: 1 }]);
  });
  it('asks when no field is a clear winner, or none matches', () => {
    expect(chooseIdField(cands, of, ['S-1', 'L-1', 'S-2']).by).toBe('ask'); // 2 against 2
    expect(chooseIdField(cands, of, ['Z-1']).field).toBe('');
  });
  it('keeps a saved choice while it matches any ID, and drops it when it matches none', () => {
    expect(chooseIdField(cands, of, file, 'Sample.LegacyRef')).toMatchObject({ field: 'Sample.LegacyRef', by: 'saved' });
    expect(chooseIdField(cands, of, ['S-2', 'S-3'], 'Sample.LegacyRef')).toMatchObject({ field: 'Sample.CustomerId', by: 'overlap' });
  });
  it('matches IDs exactly (DEC-069)', () => {
    expect(chooseIdField(cands, of, ['s-1', ' S-2']).by).toBe('ask');
  });
  it('without a file: a saved or only candidate stands, else it asks', () => {
    expect(chooseIdField(cands, of, null, 'Sample.CustomerId').by).toBe('saved');
    expect(chooseIdField(['Sample.CustomerId'], of, null).by).toBe('only');
    expect(chooseIdField(cands, of, null).field).toBe('');
  });
});
