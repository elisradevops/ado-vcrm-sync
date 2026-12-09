// R-005: the customer file is read as displayed, so IDs like "3.10" or "007"
// keep their form. Workbooks are written and read back to behave like real files.
import { describe, expect, it } from 'vitest';
import * as XLSX from 'xlsx';
import { readWorkbook, workbookFormatProblem } from './readSheet';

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
    expect(wb.encoding).toBe('utf-8');
  });
  // Excel on Hebrew Windows saves "CSV" in Windows-1255: Hebrew letters are the bytes 0xE0-0xFA.
  const cp1255 = (text: string) => Uint8Array.from([...text].map((ch) => { const c = ch.codePointAt(0)!; return c >= 0x5d0 && c <= 0x5ea ? 0xe0 + (c - 0x5d0) : c; }));
  it('reads a Windows-1255 (Hebrew) CSV as Hebrew, keeps cells as written, and says so', () => {
    const wb = readWorkbook(cp1255('מזהה דרישה,כותרת,Value\n007,המערכת תציג את המצב,3.10\n'));
    expect(wb.grid(wb.sheets[0]).rows).toEqual([
      ['מזהה דרישה', 'כותרת', 'Value'],
      ['007', 'המערכת תציג את המצב', '3.10'],
    ]);
    expect(wb.encoding).toBe('windows-1255');
  });
  it('reads a non-UTF-8 CSV without Hebrew as Windows-1252', () => {
    const wb = readWorkbook(Uint8Array.from([...'ID,Title\nA-1,Caf', 0xe9, ' r\xe9sum\xe9\n'].flatMap((x) => (typeof x === 'number' ? [x] : [...x].map((ch) => ch.charCodeAt(0))))));
    expect(wb.grid(wb.sheets[0]).rows).toEqual([['ID', 'Title'], ['A-1', 'Café résumé']]);
    expect(wb.encoding).toBe('windows-1252');
  });
  it('a workbook has no text encoding', () => {
    expect(readWorkbook(workbook({ A1: { t: 's', v: 'Req ID' } }, 'A1:A1')).encoding).toBeUndefined();
  });
});

describe('workbookFormatProblem (UX review VCRM-03)', () => {
  const text = new TextEncoder().encode('This is not a spreadsheet');
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['a']]), 'S');
  const xlsx = new Uint8Array(XLSX.write(wb, { type: 'array', bookType: 'xlsx' }));
  it('refuses text named .xlsx or .xlsm, and binary bytes named .xls', () => {
    expect(workbookFormatProblem('broken.xlsx', text)).toBe('broken.xlsx is not an Excel workbook, though its name ends in .xlsx.');
    expect(workbookFormatProblem('broken.XLSM', text)).toMatch(/not an Excel workbook/);
    expect(workbookFormatProblem('image.xls', new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0, 0, 0, 0x0d]))).toMatch(/not an Excel workbook/);
  });
  it('accepts a real workbook, an encrypted one (OLE), and the text tools save as .xls: HTML, UTF-16 HTML, tab-separated', () => {
    expect(workbookFormatProblem('vcrm.xlsx', xlsx)).toBeNull();
    expect(workbookFormatProblem('locked.xlsx', new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]))).toBeNull();
    expect(workbookFormatProblem('legacy.xls', new TextEncoder().encode('\uFEFF  <html><table><tr><td>a</td></tr></table></html>'))).toBeNull();
    expect(workbookFormatProblem('utf16.xls', new Uint8Array([0xff, 0xfe, 0x3c, 0x00, 0x68, 0x00]))).toBeNull();
    expect(workbookFormatProblem('export.xls', new TextEncoder().encode('Req ID\tTitle\nFAL-1\tA requirement\n'))).toBeNull();
    expect(workbookFormatProblem('vcrm.csv', text)).toBeNull();
    expect(workbookFormatProblem('vcrm', text)).toBeNull();
  });
});

const SHEETS_ROWS = (r: { sheets: string[]; rowsOf(s: string): number }) => r.sheets.map((s) => r.rowsOf(s));

describe('readWorkbook hidden sheets (A1)', () => {
  it('lists every sheet in order and marks the hidden ones', () => {
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['Sample cover']]), 'Sample cover');
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['ID', 'Requirement']]), 'Sample requirements');
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['code', 'meaning']]), 'Sample legend');
    XLSX.utils.book_set_sheet_visibility(wb, 'Sample legend', XLSX.utils.consts.SHEET_HIDDEN);
    const read = readWorkbook(XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer);
    expect(read.sheets).toEqual(['Sample cover', 'Sample requirements', 'Sample legend']);
    expect(read.hidden).toEqual(['Sample legend']);
    expect(SHEETS_ROWS(read)).toEqual([1, 1, 1]);
  });

  it('marks nothing hidden in a CSV', () => {
    expect(readWorkbook(new TextEncoder().encode('ID,Requirement\nA-1,x\n')).hidden).toEqual([]);
  });
});
