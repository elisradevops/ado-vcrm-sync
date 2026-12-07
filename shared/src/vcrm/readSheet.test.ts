// R-005: the customer file is read as displayed, so IDs like "3.10" or "007"
// keep their form. Workbooks are written and read back to behave like real files.
import { describe, expect, it } from 'vitest';
import * as XLSX from 'xlsx';
import { readWorkbook } from './readSheet';

function workbook(cells: Record<string, XLSX.CellObject>, ref = 'A1:C3', name = 'Requirements'): ArrayBuffer {
  const ws: XLSX.WorkSheet = { '!ref': ref, ...cells };
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, name);
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['other']]), 'Notes');
  return XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;
}

describe('readWorkbook', () => {
  it('lists sheets in order', () => {
    expect(readWorkbook(workbook({ A1: { t: 's', v: 'Req ID' } })).sheets).toEqual(['Requirements', 'Notes']);
  });

  it('reads numbers as displayed: 3.10 stays 3.10, 007 stays 007', () => {
    const wb = readWorkbook(workbook({
      A1: { t: 's', v: 'Req ID' },
      A2: { t: 'n', v: 3.1, z: '0.00' },
      A3: { t: 'n', v: 7, z: '000' },
    }, 'A1:A3'));
    expect(wb.grid('Requirements').rows.map((r) => r[0])).toEqual(['Req ID', '3.10', '007']);
  });

  it('keeps empty cells as empty strings and keeps the grid rectangular', () => {
    const wb = readWorkbook(workbook({ A1: { t: 's', v: 'a' }, C2: { t: 's', v: 'c' } }, 'A1:C2'));
    expect(wb.grid('Requirements').rows).toEqual([['a', '', ''], ['', '', 'c']]);
  });

  it('warns about formulas with no stored result instead of guessing', () => {
    const wb = readWorkbook(workbook({ A1: { t: 's', v: 'x' }, B1: { t: 'n', f: 'A1*2' } as XLSX.CellObject }, 'A1:B1'));
    const g = wb.grid('Requirements');
    expect(g.rows[0][1]).toBe('');
    expect(g.warnings).toContainEqual(expect.objectContaining({ cell: 'B1', kind: 'formula-without-value' }));
  });

  it('reports hidden rows so they are not silently compared or dropped', () => {
    const ws = XLSX.utils.aoa_to_sheet([['h'], ['visible'], ['hidden']]);
    ws['!rows'] = [{}, {}, { hidden: true }];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Requirements');
    const g = readWorkbook(XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer).grid('Requirements');
    expect(g.hiddenRows).toEqual([3]);
  });

  it('tells where the grid starts and where each warning sits', () => {
    const g = readWorkbook(workbook({ B3: { t: 's', v: 'Req ID' }, C4: { t: 'n', f: 'B3*2' } as XLSX.CellObject }, 'B3:C4')).grid('Requirements');
    expect(g).toMatchObject({ firstRow: 3, firstColumn: 1 });
    expect(g.warnings).toEqual([{ cell: 'C4', kind: 'formula-without-value', row: 4, index: 1 }]);
  });

  it('names an unknown sheet in the error', () => {
    expect(() => readWorkbook(workbook({ A1: { t: 's', v: 'x' } })).grid('Nope')).toThrow(/Nope/);
  });
});

describe('readWorkbook with a CSV file', () => {
  it('keeps every cell as written: IDs with leading zeros, trailing zeros, Hebrew with a BOM', () => {
    const csv = '﻿Req ID,Title,Value\n007,"המערכת תציג, את המצב",3.10\n1e3,Plain,1/2\n';
    const wb = readWorkbook(new TextEncoder().encode(csv));
    expect(wb.grid(wb.sheets[0]).rows).toEqual([
      ['Req ID', 'Title', 'Value'],
      ['007', 'המערכת תציג, את המצב', '3.10'],
      ['1e3', 'Plain', '1/2'],
    ]);
  });
});
