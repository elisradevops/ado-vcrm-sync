// @vitest-environment node
// The workspace model on the fixtures: field settings from ADO metadata
// (DEC-011, no hard-coded fields), values that need a dictionary pair, and
// the rows the ledger shows.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { applyMapping, compareRun, headersOf, readWorkbook, suggestHeaderRow, suggestIdColumn, suggestPairs, type TfsItem } from '@vcrm-sync/shared';
import { buildFieldSpecs, countBy, toView, valuesNeedingPairs, type ColumnInfo } from './model';

const fx = (p: string) => readFileSync(fileURLToPath(new URL(`../../../fixtures/${p}`, import.meta.url)));
const ado = JSON.parse(fx('ado/falcon.json').toString());
const expected = JSON.parse(fx('expected/falcon-rev-c.json').toString());
const tfs: TfsItem[] = ado.items.map((i: { id: number; fields: Record<string, unknown> }) => ({ id: i.id, customerId: (i.fields['Custom.CustomerID'] as string) ?? null, values: Object.fromEntries(Object.entries(i.fields).map(([k, v]) => [k, String(v)])) }));
const columns: ColumnInfo[] = ado.query.columns.map((c: { referenceName: string; name: string }) => ({
  ...c,
  def: ado.fields[c.referenceName] ?? null,
  allowed: ado.allowedValues[c.referenceName],
  sample: tfs.map((t) => t.values[c.referenceName]).filter(Boolean),
}));
const grid = readWorkbook(new Uint8Array(fx('vcrm/falcon-rev-c.xlsx'))).grid('VCRM');
const headerRow = suggestHeaderRow(grid)!;
const headers = headersOf(grid, headerRow);
const pairs = [...suggestPairs(headers, columns.filter((c) => c.referenceName !== 'Custom.CustomerID')), { header: 'Requirement', field: 'System.Description' }];
const mapped = applyMapping(grid, { headerRow, idColumn: suggestIdColumn(headers)!, pairs });
const paired = pairs.map((p) => p.field);

describe('buildFieldSpecs', () => {
  const specs = buildFieldSpecs(columns, paired, {});
  const by = (f: string) => specs.find((s) => s.field === f)!;
  it('takes each field kind from ADO metadata and TFS values', () => {
    expect(by('System.Title')).toMatchObject({ kind: 'text', isTitle: true });
    expect(by('System.Description').kind).toBe('html');
    expect(by('Custom.VerificationMethod')).toMatchObject({ kind: 'single', allowedValues: ado.allowedValues['Custom.VerificationMethod'] });
    expect(by('Custom.TestPhase').kind).toBe('multi');
  });
  it('a suggested picklist accepts any value (F-3); an enforced one does not', () => {
    expect(by('Custom.TestPhase').openValues).toBe(true);
    expect(by('Custom.VerificationMethod').openValues).toBe(false);
  });
  it('only paired fields are compared, never the Customer ID field or System.Id', () => {
    expect(specs.map((s) => s.field).sort()).toEqual(['Custom.Level', 'Custom.TestPhase', 'Custom.VerificationMethod', 'System.Description', 'System.Title']);
  });
});

describe('valuesNeedingPairs', () => {
  it('lists the customer codes with no pair and no matching allowed value, with how often they appear', () => {
    const specs = buildFieldSpecs(columns, paired, {});
    const need = valuesNeedingPairs(mapped.customer, specs);
    expect(need['Custom.VerificationMethod'].map((v) => v.value).sort()).toEqual(['A', 'D', 'I', 'Sim', 'T']);
    expect(need['Custom.TestPhase'].map((v) => v.value).sort()).toEqual(['ATP', 'QT']);
    expect(need['Custom.Level']).toBeUndefined();
  });
  it('a value with a pair no longer needs one', () => {
    const specs = buildFieldSpecs(columns, paired, expected.dictionary);
    expect(valuesNeedingPairs(mapped.customer, specs)['Custom.VerificationMethod'].map((v) => v.value)).toEqual(['Sim']);
  });
});

describe('toView', () => {
  const specs = buildFieldSpecs(columns, paired, expected.dictionary);
  const out = compareRun({ customer: mapped.customer, tfs, fields: specs, retrieval: { requestedIds: tfs.map((t) => t.id), returnedIds: tfs.map((t) => t.id) }, availableFields: columns.map((c) => c.referenceName) });
  const view = toView(out, mapped.customer, tfs, specs);
  it('one row per result, with both titles and the intended statuses', () => {
    for (const [id, status] of Object.entries(expected.statuses)) expect([id, view.rows.find((r) => r.key === id)?.status]).toEqual([id, status]);
    const tfsOnly = view.rows.find((r) => r.key === 'FAL-3.3')!;
    expect(tfsOnly).toMatchObject({ customerTitle: null, row: undefined });
    expect(tfsOnly.tfsTitle).toBeTruthy();
  });
  it('counts by status for the ledger header', () => {
    const n = countBy(view.rows);
    expect([n.matches, n.differs, n.customer, n.tfs]).toEqual([16, 5, 3, 3]);
    expect(n.exception).toBe(4); // three intended exceptions plus the section row without an ID
  });
  it('says which value pairs made an equal field equal; fields equal as written get no such note', () => {
    const fields = view.rows.find((r) => r.key === 'FAL-2.1')!.fields;
    expect(fields.find((f) => f.field === 'Custom.VerificationMethod')!.note).toBe('Equal through your value pairs: D = Demonstration.');
    expect(fields.find((f) => f.field === 'Custom.TestPhase')!.note).toMatch(/^Equal through your value pairs: QT = .+, ATP = .+\./);
    expect(fields.find((f) => f.field === 'Custom.Level')!.note).not.toMatch(/value pairs/);
  });
  it('run notes carry the run-level exceptions, such as the item without a Customer ID', () => {
    expect(view.runNotes.map((e) => e.kind)).toContain('items-without-customer-id');
  });
});
