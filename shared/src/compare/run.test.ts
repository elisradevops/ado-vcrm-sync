// Run-level comparison: matching, statuses (DEC-004), exceptions (EXC-1..3,
// DEC-045), empty values (N-8, N-11) and run integrity (PF-04, R-001..R-004).
import { describe, expect, it } from 'vitest';
import { compareRun, type RunInput } from './run';

const fields: RunInput['fields'] = [
  { field: 'System.Title', kind: 'text', isTitle: true },
  { field: 'System.Description', kind: 'html' },
  { field: 'Custom.Method', kind: 'single', pairs: { T: 'Test', A: 'Analysis', S: 'Simulation' }, allowedValues: ['Test', 'Analysis', 'Inspection', 'Demonstration'] },
  { field: 'Custom.Phase', kind: 'multi', pairs: { QT: 'Qualification' }, allowedValues: ['Qualification', 'Acceptance', 'EMC'] },
];
const cust = (row: number, id: string | null, v: Partial<Record<string, string>> = {}) => ({
  row, id, values: { 'System.Title': 'Report BIT results', 'System.Description': 'The system shall report.', 'Custom.Method': 'T', 'Custom.Phase': 'QT', ...v } as Record<string, string>,
});
const item = (id: number, customerId: string | null, v: Partial<Record<string, string>> = {}) => ({
  id, customerId, values: { 'System.Title': 'Report BIT results', 'System.Description': '<p>The system shall report.</p>', 'Custom.Method': 'Test', 'Custom.Phase': 'Qualification', ...v } as Record<string, string>,
});
function input(over: Partial<RunInput> = {}): RunInput {
  const tfs = over.tfs ?? [item(1, 'SYS-1')];
  return { customer: [cust(4, 'SYS-1')], tfs, fields, retrieval: { requestedIds: tfs.map((t) => t.id), returnedIds: tfs.map((t) => t.id) }, ...over };
}
const byKey = (out: ReturnType<typeof compareRun>, key: string) => out.results.find((r) => r.key === key)!;

describe('compareRun: statuses', () => {
  it('equal after rules is Matches, and records the rules per field', () => {
    const out = compareRun(input());
    const r = byKey(out, 'SYS-1');
    expect(r.status).toBe('matches');
    expect(r.fields.find((f) => f.field === 'System.Description')!.rules).toEqual(['N-4']);
    expect(out.integrity.complete).toBe(true);
  });
  it('a changed field is Differs and keeps both original values', () => {
    const out = compareRun(input({ tfs: [item(1, 'SYS-1', { 'Custom.Method': 'Analysis' })] }));
    const f = byKey(out, 'SYS-1').fields.find((x) => x.field === 'Custom.Method')!;
    expect(byKey(out, 'SYS-1').status).toBe('differs');
    expect(f).toMatchObject({ outcome: 'differs', customer: 'T', tfs: 'Analysis' });
  });
  it('Customer only and TFS only', () => {
    const out = compareRun(input({ customer: [cust(4, 'SYS-1'), cust(5, 'SYS-2')], tfs: [item(1, 'SYS-1'), item(2, 'SYS-9')] }));
    expect(byKey(out, 'SYS-2')).toMatchObject({ status: 'customer', provisional: false, customerRow: 5 });
    expect(byKey(out, 'SYS-9')).toMatchObject({ status: 'tfs', tfsId: 2 });
  });
  it('N-9 matches IDs exactly as written: another case or spacing is another ID', () => {
    const out = compareRun(input({ customer: [cust(4, ' sys-1\u00a0')] }));
    expect(byKey(out, ' sys-1\u00a0')).toMatchObject({ status: 'customer', customerRow: 4 });
    expect(byKey(out, 'SYS-1')).toMatchObject({ status: 'tfs', tfsId: 1 });
  });
  it('every customer row and every returned TFS item ends up in exactly one result or exception', () => {
    const out = compareRun(input({
      customer: [cust(4, 'SYS-1'), cust(5, 'SYS-2'), cust(6, null), cust(7, 'SYS-3'), cust(8, 'sys-3')],
      tfs: [item(1, 'SYS-1'), item(2, 'SYS-8')],
    }));
    const rowsSeen = out.results.flatMap((r) => r.customerRows);
    const idsSeen = out.results.flatMap((r) => r.tfsIds);
    expect(rowsSeen.sort()).toEqual([4, 5, 6, 7, 8]);
    expect(idsSeen.sort()).toEqual([1, 2]);
  });
});

describe('compareRun: empty values', () => {
  it('N-8 an empty customer value against a TFS value differs', () => {
    const out = compareRun(input({ customer: [cust(4, 'SYS-1', { 'Custom.Method': '' }), cust(5, 'SYS-2')], tfs: [item(1, 'SYS-1'), item(2, 'SYS-2')] }));
    expect(byKey(out, 'SYS-1').fields.find((f) => f.field === 'Custom.Method')!.outcome).toBe('differs');
  });
  it('N-11 a column empty in the whole customer file is not compared, with a run warning', () => {
    const out = compareRun(input({ customer: [cust(4, 'SYS-1', { 'Custom.Method': '' })], tfs: [item(1, 'SYS-1')] }));
    expect(byKey(out, 'SYS-1').fields.find((f) => f.field === 'Custom.Method')!.outcome).toBe('not-compared');
    expect(byKey(out, 'SYS-1').status).toBe('matches');
    expect(out.exceptions).toContainEqual(expect.objectContaining({ kind: 'column-not-compared', scope: 'run', field: 'Custom.Method' }));
  });
});

describe('compareRun: row-level exceptions', () => {
  it('EXC-1 a row without a Customer ID is an exception, not compared', () => {
    const out = compareRun(input({ customer: [cust(4, 'SYS-1'), cust(6, '  ')] }));
    expect(out.exceptions).toContainEqual(expect.objectContaining({ kind: 'missing-id', scope: 'row', rows: [6] }));
    expect(out.results.find((r) => r.customerRows.includes(6))!.status).toBe('exception');
  });
  it('EXC-2 a duplicated customer ID excludes every row that has it', () => {
    const out = compareRun(input({ customer: [cust(4, 'SYS-1'), cust(7, 'SYS-3'), cust(8, 'SYS-3')], tfs: [item(1, 'SYS-1'), item(3, 'SYS-3')] }));
    expect(out.exceptions).toContainEqual(expect.objectContaining({ kind: 'duplicate-id', rows: [7, 8] }));
    const r = byKey(out, 'SYS-3');
    expect(r.status).toBe('exception');
    expect(r.fields).toEqual([]);
  });
  it('EXC-2 a customer ID held by two TFS items is also excluded', () => {
    const out = compareRun(input({ tfs: [item(1, 'SYS-1'), item(2, 'SYS-1')] }));
    expect(out.exceptions).toContainEqual(expect.objectContaining({ kind: 'duplicate-id', tfsIds: [1, 2] }));
    expect(byKey(out, 'SYS-1').status).toBe('exception');
  });
  it('EXC-3 a single value with no pair is "not in dictionary"', () => {
    const out = compareRun(input({ customer: [cust(4, 'SYS-1', { 'Custom.Method': 'Sim' })] }));
    expect(out.exceptions).toContainEqual(expect.objectContaining({ kind: 'value-not-in-dictionary', field: 'Custom.Method', values: ['Sim'] }));
  });
  it('EXC-3 the message names the field by its label when it has one, else by its reference name', () => {
    const labelled = fields.map((f) => (f.field === 'Custom.Method' ? { ...f, label: 'Verification Method' } : f));
    const named = compareRun(input({ fields: labelled, customer: [cust(4, 'SYS-1', { 'Custom.Method': 'Sim' })] }));
    expect(named.exceptions.find((e) => e.kind === 'value-not-in-dictionary')?.detail).toBe('Row 4: Sim has no pair in the dictionary for Verification Method.');
    const bare = compareRun(input({ customer: [cust(4, 'SYS-1', { 'Custom.Method': 'Sim' })] }));
    expect(bare.exceptions.find((e) => e.kind === 'value-not-in-dictionary')?.detail).toContain('for Custom.Method.');
  });
  it('EXC-3 a value with no pair makes the row an exception and the field unpaired', () => {
    const out = compareRun(input({ customer: [cust(4, 'SYS-1', { 'Custom.Phase': 'QT; EMI' })], tfs: [item(1, 'SYS-1', { 'Custom.Phase': 'Qualification; EMC' })] }));
    expect(out.exceptions).toContainEqual(expect.objectContaining({ kind: 'value-not-in-dictionary', field: 'Custom.Phase', values: ['EMI'] }));
    expect(byKey(out, 'SYS-1').status).toBe('exception');
    expect(byKey(out, 'SYS-1').fields.find((f) => f.field === 'Custom.Phase')!.outcome).toBe('unpaired');
  });
  it('DEC-045 a value whose pair TFS does not allow is "value not allowed"', () => {
    const out = compareRun(input({ customer: [cust(4, 'SYS-1', { 'Custom.Method': 'S' })] }));
    expect(out.exceptions).toContainEqual(expect.objectContaining({ kind: 'value-not-allowed', field: 'Custom.Method' }));
    expect(byKey(out, 'SYS-1').status).toBe('exception');
  });
  it('DEC-045 same ID but titles with no word in common is flagged for review', () => {
    const out = compareRun(input({ tfs: [item(1, 'SYS-1', { 'System.Title': 'Deploy the antenna mast' })] }));
    expect(out.exceptions).toContainEqual(expect.objectContaining({ kind: 'same-id-different-requirement', rows: [4], tfsIds: [1] }));
    expect(byKey(out, 'SYS-1').status).toBe('exception');
  });
  it('a reworded title that shares words is an ordinary difference', () => {
    const out = compareRun(input({ tfs: [item(1, 'SYS-1', { 'System.Title': 'Report all BIT results' })] }));
    expect(byKey(out, 'SYS-1').status).toBe('differs');
  });
});

describe('compareRun: run integrity (PF-04)', () => {
  it('R-001 an item requested but not returned makes the run incomplete and Customer only provisional', () => {
    const out = compareRun(input({
      customer: [cust(4, 'SYS-1'), cust(5, 'SYS-2')],
      tfs: [item(1, 'SYS-1')],
      retrieval: { requestedIds: [1, 2, 3], returnedIds: [1] },
    }));
    expect(out.integrity).toMatchObject({ complete: false, unreadIds: [2, 3] });
    expect(out.exceptions).toContainEqual(expect.objectContaining({ kind: 'items-not-read', scope: 'run', tfsIds: [2, 3] }));
    expect(byKey(out, 'SYS-2')).toMatchObject({ status: 'customer', provisional: true });
  });
  it('R-003 a truncated query makes the run incomplete', () => {
    const out = compareRun(input({ customer: [cust(4, 'SYS-1'), cust(5, 'SYS-2')], retrieval: { requestedIds: [1], returnedIds: [1], truncated: true } }));
    expect(out.integrity.complete).toBe(false);
    expect(out.exceptions).toContainEqual(expect.objectContaining({ kind: 'query-truncated', scope: 'run' }));
    expect(byKey(out, 'SYS-2').provisional).toBe(true);
  });
  it('R-004 a mapped field that is not among the query\'s fields is a stale profile, not a mass of differences', () => {
    const out = compareRun(input({ availableFields: ['System.Title', 'System.Description', 'Custom.Method'] }));
    expect(out.exceptions).toContainEqual(expect.objectContaining({ kind: 'profile-out-of-date', scope: 'run', field: 'Custom.Phase' }));
    expect(byKey(out, 'SYS-1').fields.find((f) => f.field === 'Custom.Phase')!.outcome).toBe('not-compared');
  });
  it('R-004 a field empty on every item is not a stale profile: ADO leaves empty fields out of its responses', () => {
    const noPhase = { id: 1, customerId: 'SYS-1', values: { 'System.Title': 'Report BIT results', 'System.Description': 'The system shall report.', 'Custom.Method': 'Test' } };
    const out = compareRun(input({ tfs: [noPhase], availableFields: fields.map((f) => f.field) }));
    expect(out.exceptions.filter((e) => e.kind === 'profile-out-of-date')).toEqual([]);
    expect(byKey(out, 'SYS-1').fields.find((f) => f.field === 'Custom.Phase')).toMatchObject({ outcome: 'differs', rules: ['N-8'] });
  });
  it('R-004 without the list of available fields, nothing is assumed out of date', () => {
    const noPhase = { id: 1, customerId: 'SYS-1', values: { 'System.Title': 'Report BIT results', 'System.Description': 'The system shall report.', 'Custom.Method': 'Test' } };
    expect(compareRun(input({ tfs: [noPhase] })).exceptions.filter((e) => e.kind === 'profile-out-of-date')).toEqual([]);
  });
  it('a complete run has no provisional result', () => {
    const out = compareRun(input({ customer: [cust(4, 'SYS-1'), cust(5, 'SYS-2')] }));
    expect(out.results.every((r) => !r.provisional)).toBe(true);
  });
});

describe('compareRun: owner decisions 2026-12-06', () => {
  it('DEC-048 TFS items without a Customer ID are one run-level note, not results', () => {
    const out = compareRun(input({ tfs: [item(1, 'SYS-1'), item(2, null), item(3, '  ')] }));
    expect(out.exceptions.filter((e) => e.kind === 'missing-id' && e.tfsIds)).toEqual([]);
    expect(out.exceptions).toContainEqual(expect.objectContaining({ kind: 'items-without-customer-id', scope: 'run', tfsIds: [2, 3] }));
    expect(out.results.flatMap((r) => r.tfsIds)).toEqual([1]);
  });
  it('DEC-049 a hidden customer row is compared and marked hidden', () => {
    const out = compareRun(input({ customer: [{ ...cust(4, 'SYS-1'), hidden: true }, cust(5, 'SYS-2')], tfs: [item(1, 'SYS-1'), item(2, 'SYS-2')] }));
    expect(byKey(out, 'SYS-1')).toMatchObject({ status: 'matches', hidden: true });
    expect(byKey(out, 'SYS-2').hidden).toBe(false);
  });
  it('DEC-049 a hidden customer-only row is marked hidden too', () => {
    const out = compareRun(input({ customer: [cust(4, 'SYS-1'), { ...cust(5, 'SYS-2'), hidden: true }] }));
    expect(byKey(out, 'SYS-2')).toMatchObject({ status: 'customer', hidden: true });
  });
  it('DEC-050 a formula cell without a saved result is not compared, with a row warning', () => {
    const out = compareRun(input({ customer: [{ ...cust(4, 'SYS-1', { 'Custom.Method': '' }), noValue: ['Custom.Method'] }, cust(5, 'SYS-2')], tfs: [item(1, 'SYS-1'), item(2, 'SYS-2')] }));
    const r = byKey(out, 'SYS-1');
    expect(r.fields.find((f) => f.field === 'Custom.Method')!.outcome).toBe('not-compared');
    expect(r.status).toBe('matches');
    expect(out.exceptions).toContainEqual(expect.objectContaining({ kind: 'formula-without-value', scope: 'row', rows: [4], field: 'Custom.Method' }));
  });
});

describe('compareRun: suggested picklists accept any value (F-3)', () => {
  const open: RunInput['fields'] = fields.map((f) => (f.field === 'Custom.Method' || f.field === 'Custom.Phase' ? { ...f, openValues: true } : f));
  it('a value outside the list is compared, not raised as "not in dictionary"', () => {
    const out = compareRun(input({ fields: open, customer: [cust(4, 'SYS-1', { 'Custom.Phase': 'QT; Burn-in' })], tfs: [item(1, 'SYS-1', { 'Custom.Phase': 'Qualification;Burn-in' })] }));
    expect(out.exceptions.filter((e) => e.scope === 'row')).toEqual([]);
    expect(byKey(out, 'SYS-1')).toMatchObject({ status: 'matches' });
  });
  it('a different value outside the list is an ordinary difference', () => {
    const out = compareRun(input({ fields: open, customer: [cust(4, 'SYS-1', { 'Custom.Phase': 'Burn-in' })], tfs: [item(1, 'SYS-1', { 'Custom.Phase': 'Soak' })] }));
    expect(byKey(out, 'SYS-1').status).toBe('differs');
    expect(byKey(out, 'SYS-1').fields.find((f) => f.field === 'Custom.Phase')!.outcome).toBe('differs');
  });
  it('a pair leading outside the list is not "value not allowed", because TFS accepts it', () => {
    const out = compareRun(input({ fields: open, customer: [cust(4, 'SYS-1', { 'Custom.Method': 'S' })], tfs: [item(1, 'SYS-1', { 'Custom.Method': 'Simulation' })] }));
    expect(out.exceptions.filter((e) => e.kind === 'value-not-allowed')).toEqual([]);
    expect(byKey(out, 'SYS-1').status).toBe('matches');
  });
  it('a value matching a list entry by case still uses the list spelling', () => {
    const out = compareRun(input({ fields: open, customer: [cust(4, 'SYS-1', { 'Custom.Phase': 'acceptance' })], tfs: [item(1, 'SYS-1', { 'Custom.Phase': 'Acceptance' })] }));
    expect(byKey(out, 'SYS-1').fields.find((f) => f.field === 'Custom.Phase')).toMatchObject({ outcome: 'equal', rules: ['N-1'] });
  });
});

describe('compareRun: the title check ignores common words (DEC-079)', () => {
  const titled = (customerTitle: string, tfsTitle: string) =>
    compareRun(input({ customer: [cust(4, 'SYS-1', { 'System.Title': customerTitle })], tfs: [item(1, 'SYS-1', { 'System.Title': tfsTitle })] }));
  it('titles that share only "the" are flagged as a different requirement', () => {
    const out = titled('The system shall switch to backup power without data loss', 'Deploy the antenna mast');
    expect(out.exceptions).toContainEqual(expect.objectContaining({ kind: 'same-id-different-requirement' }));
  });
  it('requirement boilerplate (shall, system, must) does not count as a shared word', () => {
    const out = titled('The system shall restart the data link', 'The system must log every fault');
    expect(out.exceptions).toContainEqual(expect.objectContaining({ kind: 'same-id-different-requirement' }));
  });
  it('a real shared word still makes it an ordinary difference', () => {
    const out = titled('The system shall restart the data link', 'The system shall restart the radio link');
    expect(out.exceptions.filter((e) => e.kind === 'same-id-different-requirement')).toEqual([]);
    expect(byKey(out, 'SYS-1').status).toBe('differs');
  });
});

describe('compareRun: run notes read correctly for one and for several', () => {
  it('one item without a Customer ID is singular, several are plural', () => {
    const one = compareRun(input({ tfs: [item(1, 'SYS-1'), item(2, null)] })).exceptions.find((e) => e.kind === 'items-without-customer-id')!;
    expect(one.detail).toBe('1 work item in the query has no Customer ID and was not compared.');
    const two = compareRun(input({ tfs: [item(1, 'SYS-1'), item(2, null), item(3, null)] })).exceptions.find((e) => e.kind === 'items-without-customer-id')!;
    expect(two.detail).toBe('2 work items in the query have no Customer ID and were not compared.');
  });
});
