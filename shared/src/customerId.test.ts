import { describe, expect, it } from 'vitest';
import { customerIdCandidates, rankCandidates } from './customerId';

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
