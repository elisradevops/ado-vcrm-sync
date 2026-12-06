// DIC-1: from a customer sheet to customer rows. The PM confirms a pairing
// (header row, Customer ID column, column-to-field pairs); suggestions only
// help. The Customer ID is taken exactly as written (DEC-069).
import { describe, expect, it } from 'vitest';
import * as XLSX from 'xlsx';
import { compareRun } from '../compare/run';
import { readWorkbook, type SheetGrid } from './readSheet';
import { applyMapping, headersOf, suggestHeaderRow, suggestIdColumn, suggestPairs, type SheetMapping } from './mapping';

const grid = (rows: string[][], extra: Partial<SheetGrid> = {}): SheetGrid => ({ rows, hiddenRows: [], warnings: [], firstRow: 1, firstColumn: 0, ...extra });

const sheet = grid(
  [
    ['Falcon VCRM, revision C', '', '', ''],
    ['', '', '', ''],
    ['Req ID', 'Requirement text', 'Verification Method', 'Test Phase'],
    ['SYS-1', 'The system shall report.', 'T', 'QT'],
    ['SYS-2', 'The system shall log.', 'A', 'QT; ATP'],
    ['', '', '', ''],
    ['', 'Power section', '', ''],
    ['SYS-3', 'The system shall power up.', 'T', ''],
    ['SYS-4', 'The system shall cool.', '', 'QT'],
  ],
  { hiddenRows: [8], warnings: [{ cell: 'C9', kind: 'formula-without-value', row: 9, index: 2 }] },
);
const fields = [
  { referenceName: 'System.Title', name: 'Title' },
  { referenceName: 'System.Description', name: 'Description' },
  { referenceName: 'Custom.VerificationMethod', name: 'Verification Method' },
  { referenceName: 'Custom.TestPhase', name: 'Test Phase' },
];
const mapping: SheetMapping = {
  headerRow: 3,
  idColumn: 'Req ID',
  pairs: [
    { header: 'Requirement text', field: 'System.Description' },
    { header: 'Verification Method', field: 'Custom.VerificationMethod' },
    { header: 'Test Phase', field: 'Custom.TestPhase' },
  ],
};

describe('suggestions (the PM confirms them)', () => {
  it('suggests the fullest early row as the header row, skipping title banners', () => {
    expect(suggestHeaderRow(sheet)).toBe(3);
  });
  it('reads the headers of a row', () => {
    expect(headersOf(sheet, 3)).toEqual(['Req ID', 'Requirement text', 'Verification Method', 'Test Phase']);
  });
  it('suggests the Customer ID column by its header', () => {
    expect(suggestIdColumn(['Req ID', 'Text'])).toBe('Req ID');
    expect(suggestIdColumn(['No.', 'Customer Requirement ID', 'Text'])).toBe('Customer Requirement ID');
    expect(suggestIdColumn(['ID', 'Text'])).toBe('ID');
    expect(suggestIdColumn(['Paragraph', 'Text'])).toBeNull();
  });
  it('pairs a column with a field of the same name, ignoring case, spaces and punctuation', () => {
    expect(suggestPairs(['Req ID', 'Requirement text', 'verification method', 'Test-Phase'], fields)).toEqual([
      { header: 'verification method', field: 'Custom.VerificationMethod' },
      { header: 'Test-Phase', field: 'Custom.TestPhase' },
    ]);
  });
  it('also pairs by the last part of the reference name', () => {
    expect(suggestPairs(['VerificationMethod'], fields)).toEqual([{ header: 'VerificationMethod', field: 'Custom.VerificationMethod' }]);
  });
});

describe('applyMapping', () => {
  const out = applyMapping(sheet, mapping);

  it('turns each non-blank row after the header into a customer row with its sheet row number', () => {
    expect(out.problems).toEqual([]);
    expect(out.customer.map((r) => r.row)).toEqual([4, 5, 7, 8, 9]);
    expect(out.customer[0]).toEqual({
      row: 4,
      id: 'SYS-1',
      values: { 'System.Description': 'The system shall report.', 'Custom.VerificationMethod': 'T', 'Custom.TestPhase': 'QT' },
      hidden: false,
      noValue: [],
    });
  });
  it('EXC-1 a non-blank row without a Customer ID keeps an empty ID, so the comparison raises it', () => {
    expect(out.customer.find((r) => r.row === 7)!.id).toBeNull();
  });
  it('DEC-049 marks hidden rows, DEC-050 lists formula cells without a value', () => {
    expect(out.customer.find((r) => r.row === 8)!.hidden).toBe(true);
    expect(out.customer.find((r) => r.row === 9)!.noValue).toEqual(['Custom.VerificationMethod']);
  });
  it('DEC-069 takes the Customer ID exactly as written', () => {
    const o = applyMapping(grid([['Req ID', 'Test Phase'], [' sys-1.', 'QT']]), { headerRow: 1, idColumn: 'Req ID', pairs: [{ header: 'Test Phase', field: 'Custom.TestPhase' }] });
    expect(o.customer[0].id).toBe(' sys-1.');
  });
  it('uses sheet row numbers when the sheet does not start at row 1', () => {
    const o = applyMapping(grid([['Req ID'], ['SYS-1']], { firstRow: 5 }), { headerRow: 5, idColumn: 'Req ID', pairs: [] });
    expect(o.customer.map((r) => r.row)).toEqual([6]);
  });
  it('finds columns by header text, so a moved column still pairs', () => {
    const moved = grid([['Test Phase', 'Req ID'], ['QT', 'SYS-1']]);
    const o = applyMapping(moved, { headerRow: 1, idColumn: 'Req ID', pairs: [{ header: 'Test Phase', field: 'Custom.TestPhase' }] });
    expect(o.customer[0]).toMatchObject({ id: 'SYS-1', values: { 'Custom.TestPhase': 'QT' } });
  });
  it('ignores spaces around a header but not other differences', () => {
    const o = applyMapping(grid([['Req ID ', ' Test Phase'], ['SYS-1', 'QT']]), { headerRow: 1, idColumn: 'Req ID', pairs: [{ header: 'Test Phase', field: 'Custom.TestPhase' }] });
    expect(o.customer[0]).toMatchObject({ id: 'SYS-1', values: { 'Custom.TestPhase': 'QT' } });
    expect(o.problems).toEqual([]);
  });
  it('reports a paired header that is gone, and leaves that field out', () => {
    const o = applyMapping(grid([['Req ID', 'Text'], ['SYS-1', 'x']]), { headerRow: 1, idColumn: 'Req ID', pairs: [{ header: 'Owner', field: 'System.AssignedTo' }] });
    expect(o.problems).toEqual([{ kind: 'header-not-found', header: 'Owner', field: 'System.AssignedTo' }]);
    expect(o.customer[0].values).toEqual({});
  });
  it('reports a header that appears twice instead of guessing which column is meant', () => {
    const o = applyMapping(grid([['Req ID', 'Phase', 'Phase'], ['SYS-1', 'QT', 'ATP']]), { headerRow: 1, idColumn: 'Req ID', pairs: [{ header: 'Phase', field: 'Custom.TestPhase' }] });
    expect(o.problems).toEqual([{ kind: 'header-ambiguous', header: 'Phase', field: 'Custom.TestPhase' }]);
    expect(o.customer[0].values).toEqual({});
  });
  it('without the Customer ID column there are no rows, only the problem', () => {
    const o = applyMapping(grid([['Number', 'Text'], ['SYS-1', 'x']]), { headerRow: 1, idColumn: 'Req ID', pairs: [] });
    expect(o.customer).toEqual([]);
    expect(o.problems).toEqual([{ kind: 'id-column-not-found', header: 'Req ID' }]);
  });
});

describe('end to end: a real workbook through reading, pairing and the comparison', () => {
  it('matches, differs and Customer only come out as expected', () => {
    const ws = XLSX.utils.aoa_to_sheet([
      ['Falcon VCRM'],
      ['Req ID', 'Verification Method', 'Test Phase'],
      ['SYS-1', 'T', 'QT'],
      ['SYS-2', 'A', 'QT'],
      ['SYS-9', 'T', 'QT'],
    ]);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'VCRM');
    const g = readWorkbook(XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer).grid('VCRM');
    const headerRow = suggestHeaderRow(g)!;
    const headers = headersOf(g, headerRow);
    const { customer } = applyMapping(g, { headerRow, idColumn: suggestIdColumn(headers)!, pairs: suggestPairs(headers, fields) });
    const tfsValues = (method: string) => ({ 'Custom.VerificationMethod': method, 'Custom.TestPhase': 'Qualification' });
    const out = compareRun({
      customer,
      tfs: [{ id: 101, customerId: 'SYS-1', values: tfsValues('Test') }, { id: 102, customerId: 'SYS-2', values: tfsValues('Test') }],
      fields: [
        { field: 'Custom.VerificationMethod', kind: 'single', pairs: { T: 'Test', A: 'Analysis' } },
        { field: 'Custom.TestPhase', kind: 'multi', pairs: { QT: 'Qualification' } },
      ],
      retrieval: { requestedIds: [101, 102], returnedIds: [101, 102] },
    });
    const status = (k: string) => out.results.find((r) => r.key === k)!.status;
    expect([status('SYS-1'), status('SYS-2'), status('SYS-9')]).toEqual(['matches', 'differs', 'customer']);
    expect(out.results.find((r) => r.key === 'SYS-9')!.customerRow).toBe(5);
  });
});
