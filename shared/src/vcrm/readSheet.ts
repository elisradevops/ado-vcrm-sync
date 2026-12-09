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

export type TextEncodingName = 'utf-8' | 'windows-1255' | 'windows-1252';

export interface CustomerWorkbook {
  sheets: string[];
  /** Sheets the workbook hides (or very-hides): still offered, marked, so the person knows (A1). */
  hidden: string[];
  /** A sheet's size from the workbook's own range (rows from first to last used), without reading its cells (DEC-104). */
  rowsOf(sheet: string): number;
  grid(sheet: string): SheetGrid;
  /** A text file (CSV) only: the encoding it was read in. A non-UTF-8 one is told to the user. */
  encoding?: TextEncodingName;
}

/** .xlsx/.xlsm (ZIP) and .xls (OLE) start with a signature; anything else is read as text. */
function isContainer(b: Uint8Array): boolean {
  return (b[0] === 0x50 && b[1] === 0x4b) || (b[0] === 0xd0 && b[1] === 0xcf && b[2] === 0x11 && b[3] === 0xe0);
}

/**
 * Why a file's bytes are not what its name says (UX review VCRM-03), or null. Text in a file named .xlsx would
 * otherwise be read as a one-column CSV. An .xlsx or .xlsm is a zip, or an OLE container when it is password- or
 * label-encrypted (then reading it says so). An .xls may be a binary workbook or text a tool saved under that name
 * (HTML, XML, tab-separated), so only bytes that are neither are refused. Other names (.csv, none) are read as they come.
 */
export function workbookFormatProblem(name: string, data: ArrayBuffer | Uint8Array): string | null {
  const b = data instanceof Uint8Array ? data : new Uint8Array(data);
  const ext = /\.([a-z0-9]+)$/i.exec(name)?.[1]?.toLowerCase();
  const zip = b[0] === 0x50 && b[1] === 0x4b;
  const ole = b[0] === 0xd0 && b[1] === 0xcf && b[2] === 0x11 && b[3] === 0xe0;
  if ((ext === 'xlsx' || ext === 'xlsm') && !zip && !ole) return `${name} is not an Excel workbook, though its name ends in .${ext}.`;
  if (ext === 'xls' && !zip && !ole) {
    const utf16 = (b[0] === 0xff && b[1] === 0xfe) || (b[0] === 0xfe && b[1] === 0xff);
    const head = b.subarray(0, 1024);
    if (!utf16 && head.includes(0)) return `${name} is not an Excel workbook, though its name ends in .xls.`;
  }
  return null;
}

/**
 * The encoding of a text file. UTF-8 when the bytes are valid UTF-8 (with or
 * without a BOM). Otherwise Windows-1255, as Excel on Hebrew Windows writes
 * "CSV", when most non-ASCII bytes are Hebrew letters there (0xE0-0xFA) in
 * runs, as words are; else Windows-1252. The run matters: Latin accents
 * (é is 0xE9 in Windows-1252) share that range but stand alone between ASCII
 * letters.
 */
export function detectTextEncoding(b: Uint8Array): TextEncodingName {
  try {
    new TextDecoder('utf-8', { fatal: true }).decode(b);
    return 'utf-8';
  } catch {
    const letter = (x: number | undefined) => x !== undefined && x >= 0xe0 && x <= 0xfa;
    let high = 0;
    let inWords = 0;
    for (let i = 0; i < b.length; i++) {
      if (b[i] < 0x80) continue;
      high++;
      if (letter(b[i]) && (letter(b[i - 1]) || letter(b[i + 1]))) inWords++;
    }
    return inWords >= high * 0.6 ? 'windows-1255' : 'windows-1252';
  }
}

const OPTIONS = { cellText: true, cellFormula: true, cellStyles: true, cellDates: false } as const;

export function readWorkbook(data: ArrayBuffer | Uint8Array): CustomerWorkbook {
  const bytes = data instanceof Uint8Array ? data : new Uint8Array(data);
  const encoding = isContainer(bytes) ? undefined : detectTextEncoding(bytes);
  // UTF-8 text keeps SheetJS's own reading; other text is decoded first, then read as a string.
  const wb = encoding && encoding !== 'utf-8'
    ? XLSX.read(new TextDecoder(encoding).decode(bytes), { type: 'string', ...OPTIONS })
    : XLSX.read(data, { type: 'array', ...OPTIONS });
  return {
    encoding,
    sheets: [...wb.SheetNames],
    hidden: wb.SheetNames.filter((_, i) => !!wb.Workbook?.Sheets?.[i]?.Hidden),
    rowsOf(sheet: string): number {
      const ref = wb.Sheets[sheet]?.['!ref'];
      if (!ref) return 0;
      const r = XLSX.utils.decode_range(ref);
      return r.e.r - r.s.r + 1;
    },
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
