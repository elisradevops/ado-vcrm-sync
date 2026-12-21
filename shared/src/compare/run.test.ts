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
    expect(out.exceptions).toContainEqual(expect.objectContaining({ kind: 'missing-id', scope: 'row', rows: [6], detail: 'Row 6 has no Customer ID, so it was not compared. If it is a requirement, add its Customer ID in the file, then compare again; a section heading or a note can stay as it is.' }));
    expect(out.results.find((r) => r.customerRows.includes(6))!.status).toBe('exception');
  });
  it('EXC-2 a duplicated customer ID excludes every row that has it', () => {
    const out = compareRun(input({ customer: [cust(4, 'SYS-1'), cust(7, 'SYS-3'), cust(8, 'SYS-3')], tfs: [item(1, 'SYS-1'), item(3, 'SYS-3')] }));
    expect(out.exceptions).toContainEqual(expect.objectContaining({ kind: 'duplicate-id', rows: [7, 8], detail: 'Customer ID SYS-3 appears more than once, in rows 7 and 8 of the customer file, so none of them were compared. To compare it, give each requirement its own Customer ID in the file, then compare again.' }));
    const r = byKey(out, 'SYS-3');
    expect(r.status).toBe('exception');
    expect(r.fields).toEqual([]);
  });
  it('EXC-2 a customer ID held by two TFS items is also excluded', () => {
    const out = compareRun(input({ tfs: [item(1, 'SYS-1'), item(2, 'SYS-1')] }));
    expect(out.exceptions).toContainEqual(expect.objectContaining({ kind: 'duplicate-id', tfsIds: [1, 2], detail: 'Customer ID SYS-1 appears more than once, on work items 1 and 2 in TFS, so none of them were compared. To compare it, keep the ID on one work item in TFS, then compare again.' }));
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

describe('compareRun: a customer value with no valid mapping is an exception, in every choice field (DEC-098)', () => {
  // The owner's example: TFS allows Method 1 to 10; the file has Method 1 to 3 (as in TFS), D to F (paired with 4 to 6)
  // and Method alpha, which has no valid mapping.
  const allowedValues = Array.from({ length: 10 }, (_, i) => `Method ${i + 1}`);
  const pairs = { 'Method D': 'Method 4', 'Method E': 'Method 5', 'Method F': 'Method 6' };
  const kinds: [string, RunInput['fields'][number]][] = [
    ['a picklist TFS enforces', { field: 'Custom.Method', kind: 'single', allowedValues, pairs }],
    ['a suggested picklist (F-3)', { field: 'Custom.Method', kind: 'single', allowedValues, pairs, openValues: true }],
  ];
  const multi: RunInput['fields'][number] = { field: 'Custom.Method', kind: 'multi', allowedValues, pairs, openValues: true };
  const run = (spec: RunInput['fields'][number], c: string, t: string) =>
    compareRun(input({ fields: [spec], customer: [cust(4, 'SYS-1', { 'Custom.Method': c })], tfs: [item(1, 'SYS-1', { 'Custom.Method': t })] }));
  for (const [name, spec] of kinds) {
    it(`${name}: Method 1 to 3 match as they are, D to F through the dictionary`, () => {
      expect(byKey(run(spec, 'Method 2', 'Method 2'), 'SYS-1').status).toBe('matches');
      expect(byKey(run(spec, 'Method E', 'Method 5'), 'SYS-1').status).toBe('matches');
    });
    it(`${name}: Method alpha is an exception, "no pair in the dictionary"`, () => {
      const out = run(spec, 'Method alpha', 'Method 2');
      expect(byKey(out, 'SYS-1').status).toBe('exception');
      expect(out.exceptions).toContainEqual(expect.objectContaining({ kind: 'value-not-in-dictionary', values: ['Method alpha'] }));
    });
  }
  it('a multi-value field (multivalue control): 1 to 3 and D to F match as sets; Method alpha among them is an exception', () => {
    expect(byKey(run(multi, 'Method 1; Method 3', 'Method 1;Method 3'), 'SYS-1').status).toBe('matches');
    expect(byKey(run(multi, 'Method D; Method F', 'Method 4;Method 6'), 'SYS-1').status).toBe('matches');
    const out = run(multi, 'Method 2; Method alpha', 'Method 2');
    expect(byKey(out, 'SYS-1').status).toBe('exception');
    expect(out.exceptions).toContainEqual(expect.objectContaining({ kind: 'value-not-in-dictionary', values: ['Method alpha'] }));
  });
  it('also when the TFS field is empty, where the value would be written', () => {
    const out = run(multi, 'Method alpha', '');
    expect(byKey(out, 'SYS-1').status).toBe('exception');
  });
  it('a pair leading to a value the list does not hold is "not allowed", also for a suggested list', () => {
    const stale = { ...multi, pairs: { ...pairs, 'Method G': 'Method 11' } };
    const out = run(stale, 'Method G', 'Method 1');
    expect(out.exceptions).toContainEqual(expect.objectContaining({ kind: 'value-not-allowed', values: ['Method 11'], cause: 'not-in-tfs' }));
  });
  it('F-3 still holds for TFS: a value TFS already has outside the list is compared, never reported', () => {
    const out = run(multi, 'Method 1', 'Method 1;Legacy method');
    expect(out.exceptions.filter((e) => e.scope === 'row')).toEqual([]);
    expect(byKey(out, 'SYS-1').status).toBe('differs');
  });
  it('a value matching a list entry by case still uses the list spelling', () => {
    const out = run(multi, 'method 2', 'Method 2');
    expect(byKey(out, 'SYS-1').fields[0]).toMatchObject({ outcome: 'equal', rules: ['N-1'] });
  });
});

describe('compareRun: cascade rules narrow the allowed values per item, as the form does (DEC-098)', () => {
  const level: RunInput['fields'][number] = { field: 'Custom.Level', kind: 'single', allowedValues: ['System', 'Unit'] };
  const phase: RunInput['fields'][number] = { field: 'Custom.Phase', kind: 'multi', allowedValues: ['Qualification', 'Acceptance', 'EMC'], openValues: true };
  const manifest = { cascades: { 'Custom.Level': { Unit: { 'Custom.Phase': ['Qualification'] }, System: { 'Custom.Phase': 'all' as const } } } };
  const run = (c: Record<string, string>, t: Record<string, string>) =>
    compareRun(input({ fields: [level, phase], manifest, customer: [cust(4, 'SYS-1', c)], tfs: [item(1, 'SYS-1', t)] }));
  it('a value the cascade allows for this item is fine', () => {
    expect(byKey(run({ 'Custom.Level': 'Unit', 'Custom.Phase': 'Qualification' }, { 'Custom.Level': 'Unit', 'Custom.Phase': 'Qualification' }), 'SYS-1').status).toBe('matches');
  });
  it('a value the cascade narrows out for this item is "not allowed", naming the cascade', () => {
    const out = run({ 'Custom.Level': 'Unit', 'Custom.Phase': 'Qualification; EMC' }, { 'Custom.Level': 'Unit', 'Custom.Phase': 'Qualification' });
    expect(byKey(out, 'SYS-1').status).toBe('exception');
    expect(out.exceptions).toContainEqual(expect.objectContaining({ kind: 'value-not-allowed', values: ['EMC'], cause: 'cascade', detail: expect.stringContaining('cascade rule') }));
  });
  it('two codes paired to the same value TFS lacks are both named, the value once in the detail (DEC-100)', () => {
    const stale = { ...phase, pairs: { BI: 'Burn-in', BURN: 'Burn-in' } };
    const out = compareRun(input({ fields: [level, stale], manifest, customer: [cust(4, 'SYS-1', { 'Custom.Level': 'System', 'Custom.Phase': 'BI; BURN' })], tfs: [item(1, 'SYS-1', { 'Custom.Level': 'System', 'Custom.Phase': 'Qualification' })] }));
    const na = out.exceptions.find((e) => e.kind === 'value-not-allowed')!;
    expect([na.values, na.customerValues]).toEqual([['Burn-in', 'Burn-in'], ['BI', 'BURN']]);
    expect(na.detail).toBe('Row 4: Burn-in is not allowed in Custom.Phase in TFS.');
  });
  it('a value the list lacks and one the cascade rules out are two exceptions, each with its cause (DEC-100)', () => {
    // BI pairs with Burn-in, which the list no longer has (a stale pair); EMC is on the list, but not for a Unit.
    const stale = { ...phase, pairs: { BI: 'Burn-in' } };
    const out = compareRun(input({ fields: [level, stale], manifest, customer: [cust(4, 'SYS-1', { 'Custom.Level': 'Unit', 'Custom.Phase': 'Qualification; EMC; BI' })], tfs: [item(1, 'SYS-1', { 'Custom.Level': 'Unit', 'Custom.Phase': 'Qualification' })] }));
    const na = out.exceptions.filter((e) => e.kind === 'value-not-allowed');
    expect(na.map((e) => [e.cause, e.values, e.customerValues])).toEqual([['not-in-tfs', ['Burn-in'], ['BI']], ['cascade', ['EMC'], ['EMC']]]);
  });
  it("the item's resulting state counts: the customer's Level when it is compared, TFS's otherwise", () => {
    expect(byKey(run({ 'Custom.Level': 'System', 'Custom.Phase': 'EMC' }, { 'Custom.Level': 'Unit', 'Custom.Phase': 'EMC' }), 'SYS-1').status).not.toBe('exception');
    const onlyPhase = compareRun(input({ fields: [phase], manifest, customer: [cust(4, 'SYS-1', { 'Custom.Phase': 'EMC' })], tfs: [item(1, 'SYS-1', { 'Custom.Level': 'Unit', 'Custom.Phase': 'Qualification' })] }));
    expect(byKey(onlyPhase, 'SYS-1').status).toBe('exception');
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

describe('compareRun: several IDs in one cell, and rows left out (owner, 2026-12-21)', () => {
  it('a Customer ID cell that lists several IDs is an Exception, never matched on its text', () => {
    for (const cell of ['SYS-1\nSYS-2', 'SYS-1, SYS-2', 'SYS-1; SYS-2', 'SYS-1\r\nSYS-2\r\nSYS-3']) {
      const out = compareRun(input({ customer: [cust(4, 'SYS-1'), cust(5, cell)], tfs: [item(1, 'SYS-1'), item(2, 'SYS-2')] }));
      expect(byKey(out, 'row:5')).toMatchObject({ status: 'exception', customerRows: [5], tfsIds: [] });
      expect(out.exceptions).toContainEqual(expect.objectContaining({ kind: 'several-ids', scope: 'row', rows: [5], values: expect.arrayContaining(['SYS-1', 'SYS-2']) }));
      expect(out.results.find((r) => r.key === cell)).toBeUndefined();
      expect(byKey(out, 'SYS-1')).toMatchObject({ status: 'matches' }); // the single-ID row is untouched
    }
  });
  it('one ID with a trailing line break or separator is still one ID, as written', () => {
    const out = compareRun(input({ customer: [cust(4, 'SYS-1\n')], tfs: [item(1, 'SYS-1\n')] }));
    expect(out.exceptions.filter((e) => e.kind === 'several-ids')).toEqual([]);
    expect(byKey(out, 'SYS-1\n')).toMatchObject({ status: 'matches' });
  });
  it('a row with no Customer ID and every paired cell blank is left out, counted once, never an Exception', () => {
    const blank = { 'System.Title': '', 'System.Description': ' ', 'Custom.Method': '', 'Custom.Phase': '\n' };
    const out = compareRun(input({ customer: [cust(4, 'SYS-1'), cust(5, null, blank), cust(6, '  ', blank)], tfs: [item(1, 'SYS-1')] }));
    expect(out.leftOut).toEqual([5, 6]);
    expect(out.exceptions.filter((e) => e.kind === 'missing-id')).toEqual([]);
    expect(out.results.flatMap((r) => r.customerRows)).toEqual([4]);
  });
  it('a row with no Customer ID but real paired data stays an Exception (EXC-1)', () => {
    const out = compareRun(input({ customer: [cust(4, 'SYS-1'), cust(5, null, { 'System.Title': '', 'System.Description': '', 'Custom.Phase': '', 'Custom.Method': 'T' })], tfs: [item(1, 'SYS-1')] }));
    expect(out.leftOut).toEqual([]);
    expect(out.exceptions).toContainEqual(expect.objectContaining({ kind: 'missing-id', rows: [5] }));
  });
  it('a row with an ID and blank data is compared as before', () => {
    const blank = { 'System.Title': '', 'System.Description': '', 'Custom.Method': '', 'Custom.Phase': '' };
    const out = compareRun(input({ customer: [cust(4, 'SYS-1', blank)], tfs: [item(1, 'SYS-1')] }));
    expect(out.leftOut).toEqual([]);
    expect(byKey(out, 'SYS-1').customerRows).toEqual([4]);
  });
});
