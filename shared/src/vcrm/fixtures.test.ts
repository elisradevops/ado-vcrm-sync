// The fixtures through the real pipeline: sheet reading, column pairing and
// the comparison. Expected statuses were declared with the fixtures
// (fixtures/generate.mjs), independently of this code.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { compareRun, type FieldSpec, type TfsItem } from '../compare/run';
import { applyMapping, headersOf, suggestHeaderRow, suggestIdColumn, suggestPairs, type ColumnPair } from './mapping';
import { readWorkbook } from './readSheet';

const root = new URL('../../../fixtures/', import.meta.url);
const read = (p: string) => readFileSync(new URL(p, root));
const ado = JSON.parse(read('ado/falcon.json').toString());
const expected = JSON.parse(read('expected/falcon-rev-c.json').toString());

const queryFields = (ado.query.columns as { referenceName: string }[]).map((c) => c.referenceName);
const fieldList = Object.values(ado.fields) as { referenceName: string; name: string; isPicklistSuggested?: boolean }[];
const specs: FieldSpec[] = [
  { field: 'System.Title', kind: 'text', isTitle: true },
  { field: 'System.Description', kind: 'html' },
  { field: 'Custom.VerificationMethod', kind: 'single', pairs: expected.dictionary['Custom.VerificationMethod'], allowedValues: ado.allowedValues['Custom.VerificationMethod'] },
  { field: 'Custom.TestPhase', kind: 'multi', pairs: expected.dictionary['Custom.TestPhase'], allowedValues: ado.allowedValues['Custom.TestPhase'], openValues: true },
  { field: 'Custom.Level', kind: 'single', allowedValues: ado.allowedValues['Custom.Level'] },
];
const tfs: TfsItem[] = ado.items.map((i: { id: number; fields: Record<string, unknown> }) => ({
  id: i.id,
  customerId: (i.fields['Custom.CustomerID'] as string | undefined) ?? null,
  values: Object.fromEntries(Object.entries(i.fields).map(([k, v]) => [k, String(v)])),
}));
const ids = tfs.map((t) => t.id);

function run(file: string, sheet: string, manual: ColumnPair[]) {
  const grid = readWorkbook(new Uint8Array(read(`vcrm/${file}`))).grid(sheet);
  const headerRow = suggestHeaderRow(grid)!;
  const headers = headersOf(grid, headerRow);
  const idColumn = suggestIdColumn(headers)!;
  const suggested = suggestPairs(headers, fieldList.filter((f) => queryFields.includes(f.referenceName) && f.referenceName !== 'Custom.CustomerID'));
  const mapped = applyMapping(grid, { headerRow, idColumn, pairs: [...suggested, ...manual] });
  const out = compareRun({ customer: mapped.customer, tfs, fields: specs, retrieval: { requestedIds: ids, returnedIds: ids }, availableFields: queryFields });
  return { headerRow, idColumn, suggested, mapped, out };
}
const statusOf = (out: ReturnType<typeof compareRun>, id: string) => out.results.find((r) => r.key === id)?.status;

describe('fixture falcon-rev-c.xlsx (layout A)', () => {
  const r = run('falcon-rev-c.xlsx', 'VCRM', [{ header: 'Requirement', field: 'System.Description' }]);

  it('suggestions find the header row under the title banner, the ID column and four pairs', () => {
    expect(r.headerRow).toBe(3);
    expect(r.idColumn).toBe('Req ID');
    expect(r.suggested.map((p) => p.field).sort()).toEqual(['Custom.Level', 'Custom.TestPhase', 'Custom.VerificationMethod', 'System.Title']);
    expect(r.mapped.problems).toEqual([]);
  });
  it('every Customer ID ends in its intended status', () => {
    for (const [id, status] of Object.entries(expected.statuses)) expect([id, statusOf(r.out, id)]).toEqual([id, status]);
  });
  it('the section row without an ID is a missing-ID exception (EXC-1)', () => {
    expect(r.out.exceptions).toContainEqual(expect.objectContaining({ kind: 'missing-id', rows: expected.rowsWithoutId }));
  });
  it('the hidden row is compared and marked (DEC-049)', () => {
    expect(r.out.results.find((x) => x.customerRow === expected.hiddenRows[0])).toMatchObject({ hidden: true, status: 'matches' });
  });
  it('the formula cell without a value is not compared, with a warning (DEC-050)', () => {
    const fr = r.out.results.find((x) => x.customerRow === expected.formulaWithoutValue.row)!;
    expect(fr.fields.find((f) => f.field === expected.formulaWithoutValue.field)!.outcome).toBe('not-compared');
    expect(r.out.exceptions).toContainEqual(expect.objectContaining({ kind: 'formula-without-value', rows: [expected.formulaWithoutValue.row] }));
  });
  it('the work item without a Customer ID is one run note (DEC-048)', () => {
    expect(r.out.exceptions.filter((e) => e.kind === 'items-without-customer-id').map((e) => e.tfsIds?.length)).toEqual([expected.itemsWithoutCustomerId]);
  });
});

describe('fixture falcon-rev-c-moved.xlsx (layout B: moved and renamed columns)', () => {
  const r = run('falcon-rev-c-moved.xlsx', 'Requirements', [
    { header: 'Requirement', field: 'System.Description' },
    { header: 'Method', field: 'Custom.VerificationMethod' },
  ]);
  it('suggestions find headers on row 1 and the renamed ID column', () => {
    expect(r.headerRow).toBe(1);
    expect(r.idColumn).toBe('Customer Requirement ID');
    expect(r.suggested.map((p) => p.field).sort()).toEqual(['Custom.Level', 'Custom.TestPhase', 'System.Title']);
  });
  it('gives the same statuses as layout A, except the duplicate that only layout A has', () => {
    for (const [id, status] of Object.entries(expected.statuses)) {
      const want = id === 'FAL-4.3' ? 'matches' : status;
      expect([id, statusOf(r.out, id)]).toEqual([id, want]);
    }
  });
});
