import { describe, expect, it } from 'vitest';
import { afterReread, summarizeRun, type RunItem } from './runOutcome';

const updated = (key: string): RunItem => ({ key, outcome: { kind: 'updated', from: 7, to: 8 } });
const unconfirmed = (key: string): RunItem => ({ key, outcome: { kind: 'unconfirmed', reason: 'TFS did not confirm the update, so it may or may not have saved it. (504)' } });
const changed = (key: string, known = false): RunItem => ({ key, outcome: { kind: 'changed', compared: 3, now: 4 }, known });
const failed = (key: string): RunItem => ({ key, outcome: { kind: 'failed', reason: 'refused' } });

describe('after the reread (VCRM-E02)', () => {
  it('read: updated rows clear, the other outcomes stay on their rows', () => {
    expect(afterReread([updated('a'), changed('b'), unconfirmed('c')], true)).toEqual({ outcomes: { b: changed('b').outcome, c: unconfirmed('c').outcome }, refresh: 'read', tfsOutdated: false });
  });
  it('failed: the rows keep every outcome (none replaced) and the results are marked as from before the update', () => {
    expect(afterReread([updated('a'), changed('b')], false)).toEqual({ refresh: 'failed', tfsOutdated: true });
  });
});

describe('the run summary (VCRM-E01, DEC-102)', () => {
  it('a confirmed run, read again, is acknowledged', () => {
    const s = summarizeRun([updated('a'), updated('b')], 'read');
    expect([s.updated.length, s.attention, s.confirmed]).toEqual([2, false, true]);
  });
  it('a refusal the dry run reported before confirming does not cost the acknowledgement', () => {
    const s = summarizeRun([updated('a'), changed('b', true)], 'read');
    expect([s.refused.length, s.attention, s.confirmed]).toEqual([1, false, true]);
  });
  it('a write that failed needs a look', () => {
    for (const bad of [failed('b'), changed('b')]) expect(summarizeRun([updated('a'), bad], 'read')).toMatchObject({ attention: true, confirmed: false });
  });
  it('unconfirmed is counted apart from refused and never acknowledged as a success', () => {
    const s = summarizeRun([unconfirmed('a')], 'read');
    expect([s.updated.length, s.unconfirmed.length, s.refused.length, s.attention, s.confirmed]).toEqual([0, 1, 0, true, false]);
  });
  it('a failed reread needs a look even when every write was confirmed', () => {
    expect(summarizeRun([updated('a')], 'failed')).toMatchObject({ readFailed: true, attention: true, confirmed: false });
  });
  it('before the reread ends nothing is acknowledged', () => {
    expect(summarizeRun([updated('a')], undefined)).toMatchObject({ attention: false, confirmed: false });
  });
});
