// The comparison report (OUT-2, DEC-039): the writer produces a well-formed
// workbook that Excel's readers accept, and the four sheets carry the fixture
// run with the diff colors.
import { strFromU8, unzipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import * as XLSX from 'xlsx';
import { fixtureView } from '../test/fixtureView';
import { buildReport, reportFileName } from './report';
import { CELL_LIMIT, columnName, writeXlsx, type Sheet } from './xlsx';

const parts = (bytes: Uint8Array) => Object.fromEntries(Object.entries(unzipSync(bytes)).map(([k, v]) => [k, strFromU8(v)]));
const wellFormed = (xml: string) => !new DOMParser().parseFromString(xml, 'application/xml').querySelector('parsererror');

describe('writeXlsx', () => {
  const sheet: Sheet = {
    name: 'Odd: name/with [chars]',
    widths: [20, 20],
    header: true,
    rows: [
      ['Head A', 'Head B'],
      ['=SUM(A1:A2)', 42],
      [{ runs: [{ text: 'kept ' }, { text: 'gone', color: 'ce2c31', strike: true, bold: true }] }, 'bad\u0001chars & <tags> "quoted"'],
      ['x'.repeat(CELL_LIMIT + 500), null],
    ],
  };
  const bytes = writeXlsx([sheet, { name: 'Second', widths: [10], rows: [['only']] }]);
  const xml = parts(bytes);

  it('writes every part as well-formed XML', () => {
    for (const [name, body] of Object.entries(xml)) expect([name, wellFormed(body)]).toEqual([name, true]);
  });
  it('reads back: sheet names cleaned and cut to 31 characters, values in place', () => {
    const wb = XLSX.read(bytes);
    expect(wb.SheetNames).toEqual(['Odd  name with  chars ', 'Second']);
    const ws = wb.Sheets[wb.SheetNames[0]];
    expect(ws.A1.v).toBe('Head A');
    expect(ws.B2.v).toBe(42);
    expect(ws.B3.v).toBe('badchars & <tags> "quoted"');
    expect(ws.A3.v).toBe('kept gone');
  });
  it('a value that looks like a formula stays text', () => {
    const ws = XLSX.read(bytes).Sheets[XLSX.read(bytes).SheetNames[0]];
    expect(ws.A2).toMatchObject({ t: 's', v: '=SUM(A1:A2)' });
    expect(ws.A2.f).toBeUndefined();
  });
  it('cuts a value over Excel’s cell limit and says so', () => {
    const v = XLSX.read(bytes).Sheets[XLSX.read(bytes).SheetNames[0]].A4.v as string;
    expect(v.length).toBeLessThanOrEqual(CELL_LIMIT);
    expect(v).toMatch(/\(cut: [\d,]+ more characters\)$/);
  });
  it('writes colored, struck runs, a frozen header and filters', () => {
    const s1 = xml['xl/worksheets/sheet1.xml'];
    expect(xml['xl/sharedStrings.xml']).toContain('<strike/>');
    expect(xml['xl/sharedStrings.xml']).toContain('<color rgb="FFCE2C31"/>');
    expect(s1).toContain('state="frozen"');
    expect(s1).toContain('<autoFilter ref="A1:B4"/>');
    expect(xml['xl/worksheets/sheet2.xml']).not.toContain('autoFilter');
  });
  it('names columns past Z', () => {
    expect([0, 25, 26, 701, 702].map(columnName)).toEqual(['A', 'Z', 'AA', 'ZZ', 'AAA']);
  });
});

describe('buildReport on the fixtures', () => {
  const view = fixtureView();
  const at = new Date(2026, 11, 7, 9, 5);
  const sheets = buildReport(view, { fileName: 'falcon-rev-c.xlsx', sheetName: 'VCRM', queryPath: 'Shared Queries/VCRM Falcon', idField: 'Customer ID', valuePairs: 6, comparedAt: at });
  const bytes = writeXlsx(sheets);
  const wb = XLSX.read(bytes);
  const rows = (name: string) => XLSX.utils.sheet_to_json<string[]>(wb.Sheets[name], { header: 1, defval: '' });

  it('has the four sheets of DEC-039', () => {
    expect(wb.SheetNames).toEqual(['Summary', 'Differences', 'One side only', 'Exceptions']);
  });
  it('Summary: sources, run state and the counts the screen shows', () => {
    const s = rows('Summary');
    const val = (label: string) => s.find((r) => r[0] === label)?.[1];
    expect(val('Customer file')).toBe('falcon-rev-c.xlsx, sheet VCRM');
    expect(val('Compared')).toBe('2026-12-07 09:05');
    expect(val('Run')).toMatch(/^Complete/);
    expect([val('= Matches'), val('≠ Differs'), val('◐ Customer only'), val('◑ TFS only'), val('! Exception'), val('Total')]).toEqual([16, 5, 3, 3, 4, 31]);
    expect(s.some((r) => r[0] === 'Work items without a Customer ID')).toBe(true);
  });
  it('Differences: one row per differing field of the five Differs requirements', () => {
    const d = rows('Differences');
    expect(d[0]).toEqual(['Customer ID', 'Status', 'Field', 'Customer value', 'TFS value', 'Work item', 'Revision', 'Changed', 'Row in file']);
    expect(d.slice(1).every((r) => typeof r[6] === 'number' && /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(String(r[7])))).toBe(true);
    const byId = Object.fromEntries(d.slice(1).filter((r) => String(r[1]).includes('Differs')).map((r) => [r[0], r[2]]));
    expect(byId).toEqual({ 'FAL-2.1': 'Description', 'FAL-2.2': 'Verification Method', 'FAL-2.3': 'Test Phase', 'FAL-2.4': 'Verification Level', 'FAL-2.5': 'Title' });
  });
  it('Differences: changed words carry the diff colors (red struck on the Customer side, green underlined on the TFS side)', () => {
    const xml = parts(bytes)['xl/sharedStrings.xml'];
    expect(xml).toMatch(/<r><rPr><b\/><strike\/><sz val="11"\/><color rgb="FFCE2C31"\/><rFont val="Calibri"\/><\/rPr><t xml:space="preserve">5<\/t><\/r>/);
    expect(xml).toMatch(/<r><rPr><b\/><u\/><sz val="11"\/><color rgb="FF193B2D"\/><rFont val="Calibri"\/><\/rPr><t xml:space="preserve">9<\/t><\/r>/);
  });
  it('One side only: the three Customer only and three TFS only requirements', () => {
    const o = rows('One side only').slice(1);
    expect(o.map((r) => `${r[0]} ${r[1]}`).sort()).toEqual(['FAL-3.1 ◐ Customer only', 'FAL-3.2 ◐ Customer only', 'FAL-3.3 ◑ TFS only', 'FAL-3.4 ◑ TFS only', 'FAL-5.3 ◑ TFS only', 'FAL-5.3. ◐ Customer only']);
  });
  it('each status starts with its symbol in the status colour (DEC-095)', () => {
    const xml = parts(bytes)['xl/sharedStrings.xml'];
    const symbol = (text: string, rgb: string) => new RegExp(`<r><rPr><b/><sz val="11"/><color rgb="FF${rgb}"/><rFont val="Calibri"/></rPr><t xml:space="preserve">${text} </t></r>`);
    for (const [text, rgb] of [['=', '193B2D'], ['≠', 'CE2C31'], ['◐', '60646C'], ['◑', '1B458F'], ['!', '4F3422']]) expect(xml).toMatch(symbol(text, rgb));
  });
  it('Exceptions: each row exception once, then the run notes', () => {
    const e = rows('Exceptions').slice(1);
    const kinds = e.map((r) => r[1]);
    for (const k of ['No Customer ID', 'Customer ID used twice', 'Value not in the dictionary', 'Different requirement', 'Work items without a Customer ID']) expect(kinds).toContain(k);
    expect(new Set(e.map((r) => `${r[0]}|${r[1]}|${r[2]}`)).size).toBe(e.length);
  });
  it('a filtered export holds only the rows shown and says how it was filtered', () => {
    const shown = view.rows.filter((r) => r.key === 'FAL-2.3' || r.key === 'FAL-3.1');
    const wbf = XLSX.read(writeXlsx(buildReport(view, { fileName: 'f.xlsx', sheetName: 'VCRM', queryPath: 'q', idField: 'Customer ID', valuePairs: 0, comparedAt: at }, { rows: shown, filter: 'changed field Test Phase' })));
    const s = XLSX.utils.sheet_to_json<string[]>(wbf.Sheets.Summary, { header: 1, defval: '' });
    expect(s.find((r) => r[0] === 'Filter')?.[1]).toBe('changed field Test Phase');
    expect(s.find((r) => r[0] === 'In this report')?.[1]).toMatch(/^2 of 31 requirements/);
    expect(s.find((r) => r[0] === 'Total')?.[1]).toBe(31);
    const ids = (n: string) => XLSX.utils.sheet_to_json<string[]>(wbf.Sheets[n], { header: 1, defval: '' }).slice(1).map((r) => r[0]);
    expect(ids('Differences')).toEqual(['FAL-2.3']);
    expect(ids('One side only')).toEqual(['FAL-3.1']);
  });
  it('names the file after the customer file and the date', () => {
    expect(reportFileName('Falcon VCRM (rev C).xlsx', at)).toBe('vcrm-comparison-Falcon-VCRM-rev-C-2026-12-07.xlsx');
  });
});
