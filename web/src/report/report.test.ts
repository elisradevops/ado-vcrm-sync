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

  it('has the four sheets of DEC-039 and the ALM appendix of DEC-100', () => {
    expect(wb.SheetNames).toEqual(['Summary', 'Differences', 'One side only', 'Exceptions', 'Values to fix (ALM)']);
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
    expect(d[0]).toEqual(['Customer ID', 'Status', 'Field', 'Customer value', 'TFS value', 'Work item', 'Revision', 'Changed', 'Row in file', 'Notes not compared']);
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
  it('Values to fix: the codes with no pair, one line per field and value, with its rows; none for the ALM team here', () => {
    const v = rows('Values to fix (ALM)');
    expect(v[0]).toEqual(['Field', 'Customer value', 'Rows', 'Reason', 'Action']);
    expect(v.slice(1).every((r) => r[3] === 'No pair in the dictionary yet')).toBe(true);
    expect(v.length).toBeGreaterThan(1);
    expect(rows('Summary').find((r) => r[0] === 'Values to fix')?.[1]).toBe(`${v.length - 1} (ALM: 0)`);
  });
  it('a filtered export whose rows have nothing to fix says so for those rows, and how many the full comparison has (VCRM-02)', () => {
    const only = view.rows.filter((r) => r.status === 'matches').slice(0, 1);
    const f = XLSX.read(writeXlsx(buildReport(view, { fileName: 'f.xlsx', sheetName: 'VCRM', queryPath: 'q', idField: 'Customer ID', valuePairs: 0, comparedAt: at }, { rows: only, filter: 'Matches' })));
    const v = XLSX.utils.sheet_to_json<string[]>(f.Sheets['Values to fix (ALM)'], { header: 1, defval: '' });
    const full = rows('Values to fix (ALM)').length - 1;
    expect(v[1][1]).toBe(`No values to fix in the exported rows. The full comparison has ${full} value${full === 1 ? '' : 's'} to fix (ALM: 0). Export without a filter to list them all.`);
  });
  it('a filtered export with values to fix says it lists only the rows exported, even when every value still appears (review)', () => {
    const shown = view.rows.filter((r) => r.exceptions.some((e) => e.kind === 'value-not-in-dictionary'));
    const f = XLSX.read(writeXlsx(buildReport(view, { fileName: 'f.xlsx', sheetName: 'VCRM', queryPath: 'q', idField: 'Customer ID', valuePairs: 0, comparedAt: at }, { rows: shown, filter: 'Exception' })));
    const v = XLSX.utils.sheet_to_json<string[]>(f.Sheets['Values to fix (ALM)'], { header: 1, defval: '' });
    expect(v.some((r) => r[0] === 'Filtered' && String(r[1]).startsWith('This sheet lists the rows exported (Exception).'))).toBe(true);
  });
  it('names the file after the customer file and the date', () => {
    expect(reportFileName('Falcon VCRM (rev C).xlsx', at)).toBe('vcrm-comparison-Falcon-VCRM-rev-C-2026-12-07.xlsx');
  });
});

describe('buildReport: values the ALM team must settle (DEC-100)', () => {
  const base = fixtureView();
  const at = new Date(2026, 11, 8, 10, 0);
  // FAL-2.3's Test Phase differs; make one of its values a stale pair (BI → Burn-in) and add a cascade case.
  const row = base.rows.find((r) => r.key === 'FAL-2.3')!;
  const field = row.fields.find((f) => f.label === 'Test Phase')!;
  const stale = { kind: 'value-not-allowed' as const, scope: 'row' as const, rows: [row.row!], tfsIds: [row.workItem!], field: field.field, values: ['Burn-in'], customerValues: ['BI'], cause: 'not-in-tfs' as const, detail: `Row ${row.row}: Burn-in is not allowed in Test Phase in TFS.` };
  const cascade = { ...stale, values: ['EMC'], customerValues: ['EMC'], cause: 'cascade' as const, detail: `Row ${row.row}: EMC is not allowed in Test Phase for this item: a cascade rule narrows it by another field's value.` };
  const view = { ...base, rows: base.rows.map((r) => (r === row ? { ...r, exceptions: [...r.exceptions, stale, cascade] } : r)) };
  const sheets = buildReport(view, { fileName: 'f.xlsx', sheetName: 'VCRM', queryPath: 'q', idField: 'Customer ID', valuePairs: 0, comparedAt: at }, undefined, [{ customerId: 'FAL-2.1', workItem: 51006, reason: "TFS's rules refuse the value of Custom.Level. Nothing was written. (400 TF401320)" }]);
  const bytes = writeXlsx(sheets);
  const wb = XLSX.read(bytes);
  const rows = (name: string) => XLSX.utils.sheet_to_json<string[]>(wb.Sheets[name], { header: 1, defval: '' });

  it('lists the stale pair and the cascade with their reasons and actions, ALM lines first in the field', () => {
    const v = rows('Values to fix (ALM)').filter((r) => r[0] === 'Test Phase');
    expect(v[0]).toEqual(['Test Phase', 'BI', `1: ${row.row}`, "The dictionary pairs it with Burn-in, which TFS's list no longer has", 'Fix the pair in the dictionary, or ALM: add Burn-in to the list']);
    expect(v[1]).toEqual(['Test Phase', 'EMC', `1: ${row.row}`, 'A cascade rule rules out EMC for these requirements', 'ALM: review the cascade rule']);
  });
  it('the rule refusals of the last update follow, under their own heading', () => {
    const v = rows('Values to fix (ALM)');
    const at = v.findIndex((r) => r[0] === "Refused by TFS's rules");
    expect(at).toBeGreaterThan(0);
    expect(v[at + 2]).toEqual(['FAL-2.1', 51006, '', "TFS's rules refuse the value of Custom.Level. Nothing was written. (400 TF401320)", 'ALM: review the rule, or the value it refuses']);
  });
  it('the Summary counts the values to fix, the ALM ones and the refusals', () => {
    const s = rows('Summary');
    expect(s.find((r) => r[0] === 'Values to fix')?.[1]).toMatch(/^\d+ \(ALM: 2\)$/);
    expect(s.find((r) => r[0] === 'Refused by TFS')?.[1]).toBe('1 work item: its rules refused a value');
  });
  it('a filtered export counts the values to fix for the whole comparison in the Summary, as its status counts', () => {
    const only = view.rows.filter((r) => r.key === 'FAL-1.1');
    const f = XLSX.read(writeXlsx(buildReport(view, { fileName: 'f.xlsx', sheetName: 'VCRM', queryPath: 'q', idField: 'Customer ID', valuePairs: 0, comparedAt: at }, { rows: only, filter: 'search "FAL-1.1"' })));
    const s = XLSX.utils.sheet_to_json<string[]>(f.Sheets.Summary, { header: 1, defval: '' });
    expect(s.find((r) => r[0] === 'Values to fix')?.[1]).toMatch(/\(ALM: 2\)$/);
  });
  it('highlights the ALM cells: light red fill, bold red text', () => {
    const xml = parts(bytes);
    expect(xml['xl/styles.xml']).toContain('<fgColor rgb="FFFEEBEC"/>');
    // The Differences sheet's customer value of FAL-2.3's Test Phase and the Exceptions' ALM rows use the fill style (s="5").
    expect(xml['xl/worksheets/sheet2.xml']).toContain('s="5"');
    expect(xml['xl/worksheets/sheet4.xml']).toContain('s="5"');
    expect(rows('Exceptions').some((r) => r[1] === 'Value not allowed in TFS (ALM)')).toBe(true);
  });
  it('writes well-formed XML with the new style', () => {
    for (const [name, body] of Object.entries(parts(bytes))) expect([name, wellFormed(body)]).toEqual([name, true]);
  });
});
