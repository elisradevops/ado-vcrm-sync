// AI structure detection (task 5, DEC-083): what is sent, how the answer is
// read, and which parts of it may be used, on the fixture workbook.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { readWorkbook } from '../vcrm/readSheet';
import { checkStudy, columnStats, parseStudyAnswer, STUDY_CELL_CHARS, STUDY_SAMPLE_ROWS, studyMessages, studySentRows, type StudyField } from './sheetStudy';

const root = new URL('../../../fixtures/', import.meta.url);
const grid = readWorkbook(readFileSync(new URL('vcrm/falcon-rev-c.xlsx', root))).grid('VCRM');
const ado = JSON.parse(readFileSync(new URL('ado/falcon.json', root), 'utf8'));
const fields: StudyField[] = ado.query.columns;
const ID = 'Custom.CustomerID';

describe('studyMessages (DEC-083: headers, about 10 sample rows and statistics, never the whole file)', () => {
  const [system, user] = studyMessages(grid, fields, ID);
  const body = JSON.parse(user.content);
  it('sends at most the top rows, each cell cut to a short length', () => {
    expect(body.topRows.map((r: { row: number }) => r.row)).toEqual([1, 2, 3, ...Array.from({ length: STUDY_SAMPLE_ROWS }, (_, i) => 4 + i)]); // title, blank, header, 10 samples
    expect(body.topRows.every((r: { cells: string[] }) => r.cells.every((c) => c.length <= STUDY_CELL_CHARS + 1))).toBe(true);
    const lastSent = body.topRows.at(-1).row;
    const sent = new Set(grid.rows.slice(0, lastSent - grid.firstRow + 1).flat());
    const later = grid.rows.slice(lastSent - grid.firstRow + 1).flat().filter((c) => c.trim().length > 8 && !sent.has(c));
    expect(later.length).toBeGreaterThan(0);
    for (const c of later) expect(user.content).not.toContain(JSON.stringify(c).slice(1, -1));
  });
  it('the rows the page names are exactly the rows sent', () => {
    const rows = body.topRows.map((r: { row: number }) => r.row);
    expect(studySentRows(grid)).toEqual({ first: rows[0], last: rows.at(-1) });
  });
  it('statistics are numbers only, per column', () => {
    expect(body.columnStatistics.length).toBe(Math.max(...grid.rows.map((r) => r.length)));
    expect(Object.keys(body.columnStatistics[0]).sort()).toEqual(['averageLength', 'column', 'distinct', 'filled']);
    expect(columnStats(grid).every((s) => Number.isInteger(s.filled) && Number.isInteger(s.distinct))).toBe(true);
  });
  it('lists the query fields and asks for one JSON object', () => {
    expect(body.fields.map((f: StudyField) => f.referenceName)).toContain('System.Description');
    expect(system.content).toMatch(/Answer with one JSON object and nothing else/);
  });
});

describe('parseStudyAnswer', () => {
  const json = '{"headerRow":3,"idColumn":"Req ID","pairs":[{"header":"Requirement","field":"System.Description","confidence":"high","reason":"Long text."}]}';
  it('reads plain, fenced or wrapped JSON', () => {
    expect(parseStudyAnswer(json).headerRow).toBe(3);
    expect(parseStudyAnswer('```json\n' + json + '\n```').idColumn).toBe('Req ID');
    expect(parseStudyAnswer('Here is the layout: ' + json + ' Hope this helps.').pairs).toHaveLength(1);
  });
  it('an unknown confidence becomes low; a broken answer is a plain error', () => {
    expect(parseStudyAnswer(json.replace('"high"', '"certain"')).pairs[0].confidence).toBe('low');
    expect(() => parseStudyAnswer('I cannot help with that.')).toThrow('The model did not answer with JSON.');
    expect(() => parseStudyAnswer('{"headerRow": 3}')).toThrow(/missing the header row/);
  });
});

describe('checkStudy against the whole sheet and the query', () => {
  it('a good answer passes whole', () => {
    const ans = parseStudyAnswer(JSON.stringify({ headerRow: 3, idColumn: 'Req ID', pairs: [
      { header: 'Title', field: 'System.Title', confidence: 'high', reason: 'Same name.' },
      { header: 'Requirement', field: 'System.Description', confidence: 'medium', reason: 'The long text.' },
      { header: 'Verification Method', field: 'Custom.VerificationMethod', confidence: 'high', reason: 'Codes A, I, D, T.' },
    ] }));
    const c = checkStudy(ans, grid, fields, ID);
    expect(c).toMatchObject({ headerRow: 3, idColumn: 'Req ID', problems: [] });
    expect(c.pairs.map((p) => `${p.header}=${p.field}`)).toEqual(['Title=System.Title', 'Verification Method=Custom.VerificationMethod', 'Requirement=System.Description']);
  });
  it('a header row outside the sheet or without headers uses nothing', () => {
    const out = checkStudy({ headerRow: 999, idColumn: 'Req ID', pairs: [] }, grid, fields, ID);
    expect([out.headerRow, out.pairs]).toEqual([undefined, []]);
    expect(checkStudy({ headerRow: 1, idColumn: 'Req ID', pairs: [] }, grid, fields, ID).problems[0]).toMatch(/does not look like a header row/);
  });
  it('drops what does not hold: a missing column, a field not in the query, a field used twice, a non-unique ID column', () => {
    const c = checkStudy({ headerRow: 3, idColumn: 'Verification Method', pairs: [
      { header: 'Nope', field: 'System.Title', confidence: 'high', reason: '' },
      { header: 'Title', field: 'Custom.Invented', confidence: 'high', reason: '' },
      { header: 'Requirement', field: 'System.Description', confidence: 'high', reason: '' },
      { header: 'Test Phase', field: 'System.Description', confidence: 'low', reason: '' },
      { header: 'Req ID', field: 'Custom.CustomerID', confidence: 'high', reason: '' },
    ] }, grid, fields, ID);
    expect(c.idColumn).toBeUndefined();
    expect(c.pairs.map((p) => p.header)).toEqual(['Requirement']);
    expect(c.problems).toEqual([
      '"Verification Method" repeats too many values to be the Customer ID column; it was not used.',
      'There is no "Nope" column in row 3; its pair was not used.',
      '"Title" was paired with Custom.Invented, which is not a field in this query; the pair was not used.',
      '"Req ID" was paired with Custom.CustomerID, which is not a field in this query; the pair was not used.',
      '"Test Phase" was paired with a field another column already has; the pair was not used.',
    ]);
  });
});

describe('checkStudy quality (A7)', () => {
  const g = (rows: string[][]) => ({ rows, hiddenRows: [], warnings: [], firstRow: 1, firstColumn: 0 });
  const sample = g([
    ['Ref', 'Legacy', 'Requirement', 'Method', 'Remarks'],
    ['S-1', 'L-1', 'The unit shall log faults.', 'M-A', 'See the sample section for details'],
    ['S-2', 'L-2', 'The unit shall show status.', 'METHOD-B', 'Reviewed in the sample meeting'],
    ['S-3', 'L-3', 'The unit shall report health.', 'M-A\n(See sample section)', 'Covered by the sample analysis report'],
  ]);
  const f: StudyField[] = [
    { referenceName: 'Sample.Method', name: 'Method', allowed: ['METHOD-A', 'METHOD-B'], pairs: { 'M-A': 'METHOD-A' } },
    { referenceName: 'Sample.Notes', name: 'Notes' },
    { referenceName: 'System.WorkItemType', name: 'Work Item Type' },
  ];
  const ans = (over: object) => ({ headerRow: 1, idColumn: 'Ref', pairs: [], ...over });

  it('applies a pair whose cells are the field\'s values or known codes; a value with a note still fits', () => {
    const c = checkStudy(ans({ idColumn: 'Requirement', pairs: [{ header: 'Method', field: 'Sample.Method', confidence: 'high', reason: 'codes' }] }), sample, f, 'Sample.Id');
    expect(c.pairs[0].review).toBeUndefined();
  });
  it('keeps for review a choice-field pair whose column mostly holds prose', () => {
    const c = checkStudy(ans({ idColumn: 'Requirement', pairs: [{ header: 'Remarks', field: 'Sample.Method', confidence: 'high', reason: 'x' }] }), sample, f, 'Sample.Id');
    expect(c.pairs[0].review).toBe('Only 0% of its 3 filled cells are Method values or known codes.');
  });
  it('keeps a low-confidence pair for review', () => {
    const c = checkStudy(ans({ idColumn: 'Requirement', pairs: [{ header: 'Remarks', field: 'Sample.Notes', confidence: 'low', reason: 'x' }] }), sample, f, 'Sample.Id');
    expect(c.pairs[0].review).toBe('AI was not sure of this pair.');
  });
  it('never pairs a column with the work item type', () => {
    const c = checkStudy(ans({ idColumn: 'Requirement', pairs: [{ header: 'Remarks', field: 'System.WorkItemType', confidence: 'high', reason: 'x' }] }), sample, f, 'Sample.Id');
    expect(c.pairs).toEqual([]);
  });
  it('does not choose an ID column when another is just as ID-like, unless its header names the ID', () => {
    const c = checkStudy(ans({ idColumn: 'Legacy' }), sample, f, 'Sample.Id');
    expect(c.idColumn).toBeUndefined();
    expect(c.problems[0]).toBe('"Legacy" and "Ref" both look like the Customer ID column, so neither was chosen. Choose it below.');
    const named = g(sample.rows.map((r, i) => (i ? r : ['Req ID', ...r.slice(1)])));
    expect(checkStudy(ans({ idColumn: 'Req ID' }), named, f, 'Sample.Id').idColumn).toBe('Req ID');
  });
});
