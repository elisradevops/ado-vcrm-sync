// The manual test data (testdata/orion, made by testdata/generate.mjs) through
// the product's own pipeline: every customer file against the TFS side in
// ado-import.csv, with the value pairs the guide gives, must show the designed
// status for every Customer ID. Keeps the data honest before anyone imports it.
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { applyMapping, compareRun, headersOf, readWorkbook, suggestHeaderRow, suggestIdColumn, type TfsItem } from '@vcrm-sync/shared';
import { buildFieldSpecs, toView, type ColumnInfo } from '../workspace/model';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const read = (p: string) => readFileSync(resolve(root, p));
const expected = JSON.parse(read('testdata/orion/expected.json').toString());

// The TFS side: the import CSV, as the work items would be after the import.
// Standard CMMI Requirement fields plus the owner's dev Customer ID field, as ADO defines them.
const RT = 'Microsoft.VSTS.CMMI.RequirementType';
const PRIO = 'Microsoft.VSTS.Common.Priority';
const ID = 'Custom.CustomerRequirementId';
const REF: Record<string, string> = { Title: 'System.Title', Description: 'System.Description', CustomerRequirementId: ID, 'Requirement Type': RT, Priority: PRIO, Tags: 'System.Tags' };
const DEFS: Record<string, { referenceName: string; name: string; type: string; isPicklist?: boolean }> = {
  'System.Title': { referenceName: 'System.Title', name: 'Title', type: 'string' },
  [ID]: { referenceName: ID, name: 'CustomerRequirementId', type: 'string' },
  'System.Description': { referenceName: 'System.Description', name: 'Description', type: 'html' },
  [RT]: { referenceName: RT, name: 'Requirement Type', type: 'string' },
  [PRIO]: { referenceName: PRIO, name: 'Priority', type: 'integer' },
  'System.Tags': { referenceName: 'System.Tags', name: 'Tags', type: 'plainText' },
};
// What the CMMI Requirement type allows ($expand=allowedValues).
const ALLOWED: Record<string, string[]> = {
  [RT]: ['Business Objective', 'Feature', 'Functional', 'Interface', 'Operational', 'Quality of Service', 'Safety', 'Scenario', 'Security'],
  [PRIO]: ['1', '2', '3', '4'],
};
const csv = readWorkbook(new Uint8Array(read('testdata/orion/ado-import.csv'))).grid('Sheet1').rows;
const head = csv[0];
const tfs: TfsItem[] = csv.slice(1).map((row, i) => {
  const values: Record<string, string> = {};
  head.forEach((h, c) => REF[h] && (values[REF[h]] = row[c]));
  return { id: 70000 + i, customerId: values[ID] || null, values };
});
const columns: ColumnInfo[] = ['System.Title', ID, 'System.Description', RT, PRIO, 'System.Tags'].map((ref) => ({
  referenceName: ref,
  name: DEFS[ref].name,
  def: DEFS[ref],
  allowed: ALLOWED[ref],
  sample: tfs.map((t) => t.values[ref]).filter(Boolean),
}));
const VP = expected.valuePairs;
const DICT = {
  classic: VP.classicHebrewCsv, hebrew: VP.classicHebrewCsv, csv: VP.classicHebrewCsv, document: VP.document, plain: {},
} as Record<string, Record<string, Record<string, string>>>;
const FIELD = { 'Requirement Type': RT } as Record<string, string>;

// Pairs the PM sets by hand where the name suggestions cannot (Hebrew headers, "Requirement Text"...), by column position.
const BY_POSITION: Record<string, string[]> = {
  classic: ['', 'System.Title', 'System.Description', RT, PRIO, 'System.Tags'],
  hebrew: ['', 'System.Title', 'System.Description', RT, PRIO, 'System.Tags'],
  plain: ['System.Description', '', RT, 'System.Tags', PRIO, 'System.Title'],
  csv: ['', 'System.Title', 'System.Description', RT, PRIO, 'System.Tags'],
  document: ['', 'System.Title', 'System.Description', RT, 'System.Tags', PRIO, '', '', ''],
};
const FILES: [string, string, string][] = [
  ['classic', 'testdata/orion/orion-vcrm-classic.xlsx', 'VCRM'],
  ['plain', 'testdata/orion/orion-vcrm-plain.xlsx', 'Requirements'],
  ['document', 'testdata/orion/orion-vcrm-document.xlsx', 'Requirements'],
  ['hebrew', 'testdata/orion/orion-vcrm-hebrew.xlsx', 'דרישות'],
  ['csv', 'testdata/orion/orion-vcrm.csv', 'Sheet1'],
];

describe.each(FILES)('Orion test data: %s', (name, file, sheet) => {
  const grid = readWorkbook(new Uint8Array(read(file))).grid(sheet);
  const headerRow = suggestHeaderRow(grid)!;
  const headers = headersOf(grid, headerRow);
  const idColumn = name === 'hebrew' ? headers[0] : suggestIdColumn(headers)!;
  const pairs = headers.map((h, i) => ({ header: h, field: BY_POSITION[name][i] })).filter((p) => p.field);
  const dictionary = Object.fromEntries(Object.entries(DICT[name]).map(([label, m]) => [FIELD[label], m]));
  const mapped = applyMapping(grid, { headerRow, idColumn, pairs });
  const specs = buildFieldSpecs(columns, pairs.map((p) => p.field), dictionary);
  const ids = tfs.map((t) => t.id);
  const view = toView(compareRun({ customer: mapped.customer, tfs, fields: specs, retrieval: { requestedIds: ids, returnedIds: ids }, availableFields: columns.map((c) => c.referenceName) }), mapped.customer, tfs, specs);

  it('finds the layout', () => {
    expect([headerRow, idColumn]).toEqual([{ classic: 3, plain: 1, document: 5, hebrew: 2, csv: 1 }[name], { classic: 'Req ID', plain: 'Customer ID', document: 'Req. No.', hebrew: 'מזהה דרישה', csv: 'Customer ID' }[name]]);
    expect(mapped.problems).toEqual([]);
  });
  it('every Customer ID shows its designed status', () => {
    const got = Object.fromEntries(view.rows.filter((r) => r.customerId !== '(no Customer ID)').map((r) => [r.key, r.status]));
    const want: Record<string, string> = { ...expected.statuses, ...(expected.perFile[name] ?? {}) };
    // Every row the comparison shows is designed: no stray Customer ID on either side.
    expect(Object.keys(got).filter((id) => !(id in want))).toEqual([]);
    const wrong = Object.entries(want).filter(([id, s]) => got[id] !== s).map(([id, s]) => `${id}: ${got[id]} (want ${s}; ${expected.notes[id] ?? ''})`);
    expect(wrong).toEqual([]);
  });
});

// The minimal import (Title, Description and the Customer ID only): what the classic file then shows.
describe('Orion test data: minimal import (Title and Description compared)', () => {
  it('counts by status', () => {
    const grid = readWorkbook(new Uint8Array(read('testdata/orion/orion-vcrm-classic.xlsx'))).grid('VCRM');
    const headerRow = suggestHeaderRow(grid)!;
    const headers = headersOf(grid, headerRow);
    const pairs = [{ header: 'Title', field: 'System.Title' }, { header: 'Requirement', field: 'System.Description' }];
    const mapped = applyMapping(grid, { headerRow, idColumn: suggestIdColumn(headers)!, pairs });
    const cols = columns.filter((c) => ['System.Title', ID, 'System.Description'].includes(c.referenceName));
    const specs = buildFieldSpecs(cols, pairs.map((p) => p.field), {});
    const ids = tfs.map((t) => t.id);
    const view = toView(compareRun({ customer: mapped.customer, tfs, fields: specs, retrieval: { requestedIds: ids, returnedIds: ids }, availableFields: cols.map((c) => c.referenceName) }), mapped.customer, tfs, specs);
    const n: Record<string, number> = {};
    for (const r of view.rows) n[r.status] = (n[r.status] ?? 0) + 1;
    // Measured through the pipeline; the guide quotes these numbers.
    expect(n).toEqual({ matches: 224, differs: 11, customer: 12, tfs: 8, exception: 3 });
  });
});
