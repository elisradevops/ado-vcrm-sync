// Reads a customer workbook as the customer sees it: each cell's displayed
// text, so an ID formatted as "3.10" or "007" keeps that form (R-005). Formula
// cells without a stored result and hidden rows are reported, never guessed.
import * as XLSX from 'xlsx';

export interface SheetWarning {
  cell: string;
  kind: 'formula-without-value';
  /** 1-based sheet row. */
  row: number;
  /** Position of the cell within its grid row. */
  index: number;
}

export interface SheetGrid {
  /** Rectangular, row by row, displayed text; empty cells are "". */
  rows: string[][];
  /** 1-based sheet row numbers that are hidden in Excel. */
  hiddenRows: number[];
  warnings: SheetWarning[];
  /** 1-based sheet row of rows[0] (a sheet need not start at row 1). */
  firstRow: number;
  /** 0-based sheet column of the first cell in each row. */
  firstColumn: number;
}

export interface CustomerWorkbook {
  sheets: string[];
  grid(sheet: string): SheetGrid;
}

export function readWorkbook(data: ArrayBuffer | Uint8Array): CustomerWorkbook {
  const wb = XLSX.read(data, { type: 'array', cellText: true, cellFormula: true, cellStyles: true, cellDates: false });
  return {
    sheets: [...wb.SheetNames],
    grid(sheet: string): SheetGrid {
      const ws = wb.Sheets[sheet];
      if (!ws) throw new Error(`The workbook has no sheet named "${sheet}".`);
      const rows: string[][] = [];
      const warnings: SheetWarning[] = [];
      const hiddenRows: number[] = [];
      if (!ws['!ref']) return { rows, hiddenRows, warnings, firstRow: 1, firstColumn: 0 };
      const range = XLSX.utils.decode_range(ws['!ref']);
      for (let r = range.s.r; r <= range.e.r; r++) {
        const row: string[] = [];
        for (let c = range.s.c; c <= range.e.c; c++) {
          const ref = XLSX.utils.encode_cell({ r, c });
          const cell = ws[ref] as XLSX.CellObject | undefined;
          if (!cell) { row.push(''); continue; }
          if (cell.f !== undefined && cell.v === undefined) { warnings.push({ cell: ref, kind: 'formula-without-value', row: r + 1, index: c - range.s.c }); row.push(''); continue; }
          row.push(cell.w ?? (cell.v === undefined || cell.v === null ? '' : String(cell.v)));
        }
        rows.push(row);
        if (ws['!rows']?.[r]?.hidden) hiddenRows.push(r + 1);
      }
      return { rows, hiddenRows, warnings, firstRow: range.s.r + 1, firstColumn: range.s.c };
    },
  };
}
