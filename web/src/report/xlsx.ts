// A small xlsx writer for the comparison report (DEC-039): text cells with
// colored runs (rich text), a styled and frozen header row, filters and column
// widths. Our own writer over fflate's zip (owner, 2026-12-07): the xlsx
// libraries that write rich text bring dependencies with open advisories.
// Every value is written as text, so a value starting with "=" never becomes
// a formula.
import { strToU8, zipSync } from 'fflate';

export interface Run {
  text: string;
  /** Hex color without '#', e.g. 'ce2c31'. */
  color?: string;
  bold?: boolean;
  strike?: boolean;
  underline?: boolean;
}

export type CellStyle = 'title' | 'label' | 'header';
/** fill 'alm': a light red fill for a value the ALM team must settle (DEC-100). */
export type Cell = string | number | null | { runs: Run[]; fill?: 'alm' } | { text: string; style: CellStyle };

export interface Sheet {
  /** At most 31 characters, none of []:*?/\ */
  name: string;
  /** Column widths in characters. */
  widths: number[];
  rows: Cell[][];
  /** Row 1 is a header: styled, frozen, with filters. */
  header?: boolean;
}

/** Excel's limit for the text in one cell. */
export const CELL_LIMIT = 32767;

const FONT = 'Calibri';

// Characters XML 1.0 does not allow, and lone surrogates. Matching control characters is the point here.
// eslint-disable-next-line no-control-regex
const INVALID = /[\u0000-\u0008\u000B\u000C\u000E-\u001F￾￿]|[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g;
const esc = (s: string) => s.replace(INVALID, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export function columnName(index: number): string {
  let n = index + 1;
  let s = '';
  while (n > 0) {
    const m = (n - 1) % 26;
    s = String.fromCharCode(65 + m) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}

/** Cuts runs so the cell stays within Excel's limit, and says so in the cell. */
export function fitRuns(runs: Run[]): Run[] {
  const total = runs.reduce((n, r) => n + r.text.length, 0);
  if (total <= CELL_LIMIT) return runs;
  const note = ` … (cut: ${(total - (CELL_LIMIT - 60)).toLocaleString('en-US')} more characters)`;
  let room = CELL_LIMIT - 60;
  const out: Run[] = [];
  for (const r of runs) {
    if (room <= 0) break;
    out.push({ ...r, text: r.text.slice(0, room) });
    room -= r.text.length;
  }
  out.push({ text: note });
  return out;
}

const STYLE_INDEX: Record<CellStyle | 'body' | 'alm', number> = { body: 1, header: 2, label: 3, title: 4, alm: 5 };

function runXml(r: Run): string {
  const props = `${r.bold ? '<b/>' : ''}${r.strike ? '<strike/>' : ''}${r.underline ? '<u/>' : ''}<sz val="11"/>${r.color ? `<color rgb="FF${r.color.toUpperCase()}"/>` : ''}<rFont val="${FONT}"/>`;
  return `<r><rPr>${props}</rPr><t xml:space="preserve">${esc(r.text)}</t></r>`;
}

/** The workbook's shared strings: one entry per distinct text or rich text, as Excel writes them. */
class SharedStrings {
  private index = new Map<string, number>();
  readonly items: string[] = [];
  add(si: string): number {
    let i = this.index.get(si);
    if (i === undefined) {
      i = this.items.length;
      this.items.push(si);
      this.index.set(si, i);
    }
    return i;
  }
  xml(): string {
    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" count="${this.items.length}" uniqueCount="${this.items.length}">${this.items.map((si) => `<si>${si}</si>`).join('')}</sst>`;
  }
}

function cellXml(cell: Cell, ref: string, headerRow: boolean, sst: SharedStrings): string {
  if (cell === null || cell === '') return '';
  if (typeof cell === 'number') return Number.isFinite(cell) ? `<c r="${ref}" s="${STYLE_INDEX.body}"><v>${cell}</v></c>` : '';
  const style = headerRow ? 'header' : typeof cell === 'object' && 'style' in cell ? cell.style : typeof cell === 'object' && 'fill' in cell && cell.fill === 'alm' ? 'alm' : 'body';
  const runs = typeof cell === 'string' ? [{ text: cell }] : 'runs' in cell ? cell.runs : [{ text: cell.text }];
  const fitted = fitRuns(runs);
  const plain = fitted.length === 1 && !fitted[0].color && !fitted[0].bold && !fitted[0].strike && !fitted[0].underline;
  const body = plain ? `<t xml:space="preserve">${esc(fitted[0].text)}</t>` : fitted.map(runXml).join('');
  return `<c r="${ref}" s="${STYLE_INDEX[style]}" t="s"><v>${sst.add(body)}</v></c>`;
}

function sheetXml(sheet: Sheet, sst: SharedStrings): string {
  const cols = sheet.widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('');
  const lastCol = columnName(Math.max(sheet.widths.length, ...sheet.rows.map((r) => r.length)) - 1);
  const rows = sheet.rows
    .map((row, r) => `<row r="${r + 1}">${row.map((c, i) => cellXml(c, `${columnName(i)}${r + 1}`, !!sheet.header && r === 0, sst)).join('')}</row>`)
    .join('');
  const view = sheet.header
    ? '<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/><selection pane="bottomLeft" activeCell="A2" sqref="A2"/></sheetView></sheetViews>'
    : '<sheetViews><sheetView workbookViewId="0"/></sheetViews>';
  const filter = sheet.header && sheet.rows.length > 0 ? `<autoFilter ref="A1:${lastCol}${sheet.rows.length}"/>` : '';
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">${view}<sheetFormatPr defaultRowHeight="15"/>${cols ? `<cols>${cols}</cols>` : ''}<sheetData>${rows}</sheetData>${filter}</worksheet>`;
}

const STYLES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<fonts count="3"><font><sz val="11"/><name val="${FONT}"/></font><font><b/><sz val="11"/><name val="${FONT}"/></font><font><b/><sz val="14"/><name val="${FONT}"/></font></fonts>
<fills count="4"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFF0F0F3"/><bgColor indexed="64"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFFEEBEC"/><bgColor indexed="64"/></patternFill></fill></fills>
<borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border><left/><right/><top/><bottom style="thin"><color rgb="FFB9BBC6"/></bottom><diagonal/></border></borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="6">
<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf>
<xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf>
<xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment vertical="top"/></xf>
<xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1"/>
<xf numFmtId="0" fontId="0" fillId="3" borderId="0" xfId="0" applyFill="1" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf>
</cellXfs>
<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
</styleSheet>`;

const SHEET_NAME_BAD = /[[\]:*?/\\]/g;

/** The hidden names Excel uses to remember each sheet's filter range. */
function definedNames(sheets: Sheet[], names: string[]): string {
  const list = sheets
    .map((s, i) => (s.header && s.rows.length ? `<definedName name="_xlnm._FilterDatabase" localSheetId="${i}" hidden="1">'${esc(names[i]).replace(/'/g, "''")}'!$A$1:$${columnName(Math.max(s.widths.length, ...s.rows.map((r) => r.length)) - 1)}$${s.rows.length}</definedName>` : ''))
    .join('');
  return list ? `<definedNames>${list}</definedNames>` : '';
}

/** Writes the workbook. Sheet names are cleaned and cut to Excel's 31 characters. */
export function writeXlsx(sheets: Sheet[]): Uint8Array {
  const names = sheets.map((s) => s.name.replace(SHEET_NAME_BAD, ' ').slice(0, 31));
  const files: Record<string, Uint8Array> = {
    '[Content_Types].xml': strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/><Override PartName="/xl/sharedStrings.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sharedStrings+xml"/>${names.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`),
    '_rels/.rels': strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`),
    'xl/workbook.xml': strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><bookViews><workbookView/></bookViews><sheets>${names.map((n, i) => `<sheet name="${esc(n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets>${definedNames(sheets, names)}</workbook>`),
    'xl/_rels/workbook.xml.rels': strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${names.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${names.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/><Relationship Id="rId${names.length + 2}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/sharedStrings" Target="sharedStrings.xml"/></Relationships>`),
    'xl/styles.xml': strToU8(STYLES),
  };
  const sst = new SharedStrings();
  sheets.forEach((s, i) => (files[`xl/worksheets/sheet${i + 1}.xml`] = strToU8(sheetXml(s, sst))));
  files['xl/sharedStrings.xml'] = strToU8(sst.xml());
  return zipSync(files, { level: 6 });
}
