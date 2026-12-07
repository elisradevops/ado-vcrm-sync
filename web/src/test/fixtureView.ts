// The fixture run (fixtures/), through the product's own pipeline, for tests
// that need a whole RunView: the workbook, the query, the dictionary.
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { applyMapping, compareRun, headersOf, readWorkbook, suggestHeaderRow, suggestIdColumn, suggestPairs, type TfsItem } from '@vcrm-sync/shared';
import { buildFieldSpecs, toView, type ColumnInfo, type RunView } from '../workspace/model';

const FIXTURES = resolve(dirname(fileURLToPath(import.meta.url)), '../../../fixtures');
const fx = (p: string) => readFileSync(resolve(FIXTURES, p));

export function fixtureView(): RunView {
  const ado = JSON.parse(fx('ado/falcon.json').toString());
  const expected = JSON.parse(fx('expected/falcon-rev-c.json').toString());
  const tfs: TfsItem[] = ado.items.map((i: { id: number; fields: Record<string, unknown> }) => ({ id: i.id, customerId: (i.fields['Custom.CustomerID'] as string) ?? null, values: Object.fromEntries(Object.entries(i.fields).map(([k, v]) => [k, String(v)])) }));
  const columns: ColumnInfo[] = ado.query.columns.map((c: { referenceName: string; name: string }) => ({ ...c, def: ado.fields[c.referenceName] ?? null, allowed: ado.allowedValues[c.referenceName], sample: tfs.map((t) => t.values[c.referenceName]).filter(Boolean) }));
  const grid = readWorkbook(new Uint8Array(fx('vcrm/falcon-rev-c.xlsx'))).grid('VCRM');
  const headerRow = suggestHeaderRow(grid)!;
  const headers = headersOf(grid, headerRow);
  const pairs = [...suggestPairs(headers, columns.filter((c) => c.referenceName !== 'Custom.CustomerID')), { header: 'Requirement', field: 'System.Description' }];
  const mapped = applyMapping(grid, { headerRow, idColumn: suggestIdColumn(headers)!, pairs });
  const specs = buildFieldSpecs(columns, pairs.map((p) => p.field), expected.dictionary);
  const ids = tfs.map((t) => t.id);
  const out = compareRun({ customer: mapped.customer, tfs, fields: specs, retrieval: { requestedIds: ids, returnedIds: ids }, availableFields: columns.map((c) => c.referenceName) });
  return toView(out, mapped.customer, tfs, specs, Object.fromEntries(columns.map((c) => [c.referenceName, c.name])));
}
