// Generates the test fixtures (deterministic; run `node fixtures/generate.mjs`).
// All content is invented example data: no customer, project or TFS content.
//
// Every requirement is declared once below with the status it is meant to
// end in. The expected-results file is written from those declarations, not
// from the comparison code, so the tests check the code against intent.
//
// Outputs:
//   vcrm/falcon-rev-c.xlsx        layout A: title banner, headers on row 3, hidden row, formula without a value
//   vcrm/falcon-rev-c-moved.xlsx  layout B: same content, columns moved and renamed, headers on row 1
//   ado/falcon.json               the TFS side for the stub ADO: query, field definitions, work items
//   expected/falcon-rev-c.json    the intended status per Customer ID, and the run notes
//   vcrm/sample-multi.xlsx        several sheets (a cover, the requirements, a hidden legend); cells holding a value
//                                 with a note, two values, a sentence, and a short phrase no rule can read (A1, A2b)
//   ado/sample.json               its TFS side: a method field (one value) and a suggested stage list (several values),
//                                 and a misleading Customer ID candidate listed first (A4)
import * as XLSX from 'xlsx';
import { mkdirSync, writeFileSync } from 'node:fs';

const here = (p) => new URL(p, import.meta.url);
const VM = { T: 'Test', A: 'Analysis', I: 'Inspection', D: 'Demonstration' };
const TP = { QT: 'Qualification', ATP: 'Acceptance' };

const VERBS = [
  'report built-in test results to the operator',
  'record every fault with a time stamp',
  'restart the data link after a power loss',
  'show the current mode on the status display',
  'limit the update rate of the position output',
  'store the last 200 events in memory',
  'reject commands with an invalid checksum',
  'switch to backup power without data loss',
  'log every operator command',
  'raise an alarm when the temperature exceeds the limit',
];
const HE = ['תציג את מצב המערכת למפעיל', 'תשמור את יומן התקלות לאחר כיבוי'];

/**
 * One entry per requirement. `cust` is the customer row (null: TFS only),
 * `tfs` the work item (null: Customer only). `status` is the intended result.
 */
const reqs = [];
function add(id, status, cust, tfs, note) {
  reqs.push({ id, status, cust, tfs, note });
}
const base = (i, extra = {}) => {
  const title = i % 9 === 4 ? `המערכת ${HE[i % 2]}` : `The system shall ${VERBS[i % VERBS.length]}`;
  return { title, text: `${title} within ${2 + (i % 4)} seconds.`, vm: 'TAID'[i % 4], tp: i % 3 === 0 ? 'QT; ATP' : 'QT', level: ['System', 'Subsystem', 'Unit'][i % 3], ...extra };
};
const tfsOf = (c, extra = {}) => ({
  title: c.title,
  description: `<p>${c.text}</p>`,
  vm: VM[c.vm] ?? c.vm,
  tp: c.tp.split(/;\s*/).map((v) => TP[v] ?? v).join(';'),
  level: c.level,
  ...extra,
});

// 1-14: equal, some only after the comparison rules
for (let i = 1; i <= 14; i++) {
  const c = base(i);
  const t = tfsOf(c);
  if (i === 3) t.description = `<p>${c.text.replace('The system shall', 'The System Shall')}</p>`; // N-1 case only
  if (i === 5) t.description = `<div>${c.text.replace(' within', '  within')}</div>`; // N-3 spacing, N-4 markup
  add(`FAL-1.${i}`, 'matches', c, t);
}
// 15-19: real differences
add('FAL-2.1', 'differs', base(15), tfsOf(base(15), { description: `<p>${base(15).title} within 9 seconds.</p>` }), 'description: time changed');
add('FAL-2.2', 'differs', base(16), tfsOf(base(16), { vm: 'Inspection' }), 'verification method changed');
add('FAL-2.3', 'differs', base(17, { tp: 'QT; ATP' }), tfsOf(base(17, { tp: 'QT' })), 'test phase lost a value');
add('FAL-2.4', 'differs', base(18), tfsOf(base(18), { level: 'Unit' }), 'level changed');
add('FAL-2.5', 'differs', base(19), tfsOf(base(19), { title: `${base(19).title} and the backup display` }), 'title reworded, shares words');
// one side only
add('FAL-3.1', 'customer', base(20), null, 'new in the customer file');
add('FAL-3.2', 'customer', base(21), null, 'new in the customer file');
add('FAL-3.3', 'tfs', null, tfsOf(base(22)), 'removed from the customer file');
add('FAL-3.4', 'tfs', null, tfsOf(base(23)), 'removed from the customer file');
// exceptions
add('FAL-4.1', 'exception', base(24, { vm: 'Sim' }), tfsOf(base(24)), 'value not in the dictionary (Sim)');
add('FAL-4.2', 'exception', base(25), tfsOf(base(25), { title: 'Deploy the antenna mast' }), 'same ID, different requirement');
add('FAL-4.3', 'exception', base(26), tfsOf(base(26)), 'duplicate Customer ID in the file');
// rule cases
add('FAL-5.1', 'matches', base(27), tfsOf(base(27)), 'hidden row in Excel: still compared (DEC-049)');
add('FAL-5.2', 'matches', base(28), tfsOf(base(28), { vm: 'Test' }), 'formula without a saved value in Verification Method: not compared (DEC-050)');
add('FAL-5.3.', 'customer', base(29), null, 'trailing dot: an exact key (DEC-069), so it does not match FAL-5.3');
add('FAL-5.3', 'tfs', null, tfsOf(base(29)), 'the TFS item without the trailing dot');

// ---- Customer workbooks
const HEAD_A = ['Req ID', 'Title', 'Requirement', 'Verification Method', 'Test Phase', 'Verification Level'];
const rowA = (id, c) => [id, c.title, c.text, c.vm, c.tp, c.level];
function sheetA() {
  const aoa = [['Falcon VCRM, revision C (example data)'], [], HEAD_A];
  const marks = {};
  for (const r of reqs) {
    if (!r.cust) continue;
    if (r.id === 'FAL-2.1') aoa.push(['', 'Power and data section', '', '', '', '']); // a section row without an ID (EXC-1)
    if (r.id === 'FAL-3.1') aoa.push([]); // a blank row: skipped
    aoa.push(rowA(r.id, r.cust));
    if (r.id === 'FAL-4.3') aoa.push(rowA(r.id, base(30))); // the same Customer ID twice (EXC-2)
    marks[r.id] = aoa.length; // 1-based sheet row of this requirement
  }
  const ws = XLSX.utils.aoa_to_sheet(aoa);
  ws['!rows'] = [];
  ws['!rows'][marks['FAL-5.1'] - 1] = { hidden: true };
  const cell = XLSX.utils.encode_cell({ r: marks['FAL-5.2'] - 1, c: 3 });
  ws[cell] = { t: 'n', f: 'LEN(B1)' }; // formula with no saved result
  return { ws, marks };
}
function sheetB() {
  // Layout B: moved and renamed columns, headers on row 1.
  const aoa = [['Test Phase', 'Customer Requirement ID', 'Requirement', 'Method', 'Level', 'Title']];
  for (const r of reqs) if (r.cust) aoa.push([r.cust.tp, r.id, r.cust.text, r.cust.vm, r.cust.level, r.cust.title]);
  return XLSX.utils.aoa_to_sheet(aoa);
}

mkdirSync(here('./vcrm/'), { recursive: true });
mkdirSync(here('./ado/'), { recursive: true });
mkdirSync(here('./expected/'), { recursive: true });

const a = sheetA();
const wbA = XLSX.utils.book_new();
XLSX.utils.book_append_sheet(wbA, a.ws, 'VCRM');
XLSX.utils.book_append_sheet(wbA, XLSX.utils.aoa_to_sheet([['Rev', 'Date', 'Description'], ['C', '2026-11-30', 'Example revision']]), 'Revision history');
writeFileSync(here('./vcrm/falcon-rev-c.xlsx'), XLSX.write(wbA, { type: 'buffer', bookType: 'xlsx' }));

const wbB = XLSX.utils.book_new();
XLSX.utils.book_append_sheet(wbB, sheetB(), 'Requirements');
writeFileSync(here('./vcrm/falcon-rev-c-moved.xlsx'), XLSX.write(wbB, { type: 'buffer', bookType: 'xlsx' }));

// ---- TFS side
const FIELDS = {
  'System.Id': { referenceName: 'System.Id', name: 'ID', type: 'integer' },
  'System.WorkItemType': { referenceName: 'System.WorkItemType', name: 'Work Item Type', type: 'string' },
  'System.Title': { referenceName: 'System.Title', name: 'Title', type: 'string' },
  'System.Description': { referenceName: 'System.Description', name: 'Description', type: 'html' },
  'System.Rev': { referenceName: 'System.Rev', name: 'Rev', type: 'integer' },
  'System.ChangedDate': { referenceName: 'System.ChangedDate', name: 'Changed Date', type: 'dateTime' },
  'Custom.CustomerID': { referenceName: 'Custom.CustomerID', name: 'Customer ID', type: 'string' },
  'Custom.VerificationMethod': { referenceName: 'Custom.VerificationMethod', name: 'Verification Method', type: 'string', isPicklist: true, isPicklistSuggested: false, picklistId: 'pl-vm' },
  'Custom.TestPhase': { referenceName: 'Custom.TestPhase', name: 'Test Phase', type: 'string', isPicklist: true, isPicklistSuggested: true, picklistId: 'pl-tp' },
  'Custom.Level': { referenceName: 'Custom.Level', name: 'Verification Level', type: 'string', isPicklist: true, isPicklistSuggested: false, picklistId: 'pl-lv' },
};
const ALLOWED = {
  'Custom.VerificationMethod': Object.values(VM),
  'Custom.TestPhase': ['Qualification', 'Acceptance', 'Factory acceptance'],
  'Custom.Level': ['System', 'Subsystem', 'Unit'],
};
let nextId = 51000;
const items = [];
// The latest revision of each item, as ADO returns it (task: compare against the current revision).
const revOf = (id) => ({ 'System.Rev': 2 + (id % 7), 'System.ChangedDate': `2026-11-${String(1 + (id % 28)).padStart(2, '0')}T${String(8 + (id % 9)).padStart(2, '0')}:15:00Z` });
for (const r of reqs) {
  if (!r.tfs) continue;
  items.push({ id: nextId++, fields: {
    'System.Id': nextId - 1, ...revOf(nextId - 1), 'System.WorkItemType': 'Requirement', 'System.Title': r.tfs.title, 'System.Description': r.tfs.description,
    'Custom.CustomerID': r.id, 'Custom.VerificationMethod': r.tfs.vm, 'Custom.TestPhase': r.tfs.tp, 'Custom.Level': r.tfs.level,
  } });
}
// An internal requirement with no Customer ID: one run note, not a result (DEC-048).
items.push({ id: nextId, fields: { 'System.Id': nextId, ...revOf(nextId), 'System.WorkItemType': 'Requirement', 'System.Title': 'Internal: keep the build log for 30 days', 'Custom.VerificationMethod': 'Inspection', 'Custom.Level': 'System' } });

const columns = ['System.Id', 'System.Title', 'Custom.CustomerID', 'System.Description', 'Custom.VerificationMethod', 'Custom.TestPhase', 'Custom.Level'].map((ref) => ({ referenceName: ref, name: FIELDS[ref].name }));
writeFileSync(here('./ado/falcon.json'), JSON.stringify({
  project: 'Falcon',
  workItemType: 'Requirement',
  query: { id: 'b7a1f0c2-3d4e-4f56-8a9b-0c1d2e3f4a5b', name: 'VCRM Falcon', path: 'Shared Queries/VCRM Falcon', queryType: 'flat', columns },
  fields: FIELDS,
  allowedValues: ALLOWED,
  items,
}, null, 2) + '\n');

// ---- Expected results (from the declarations above)
const expected = {
  description: 'Intended status per Customer ID for falcon-rev-c.xlsx against ado/falcon.json, with the dictionary below.',
  dictionary: { 'Custom.VerificationMethod': VM, 'Custom.TestPhase': TP },
  statuses: Object.fromEntries(reqs.map((r) => [r.id, r.status])),
  rowsWithoutId: [a.marks['FAL-2.1'] - 1],
  hiddenRows: [a.marks['FAL-5.1']],
  formulaWithoutValue: { row: a.marks['FAL-5.2'], field: 'Custom.VerificationMethod' },
  itemsWithoutCustomerId: 1,
  notes: Object.fromEntries(reqs.filter((r) => r.note).map((r) => [r.id, r.note])),
};
writeFileSync(here('./expected/falcon-rev-c.json'), JSON.stringify(expected, null, 2) + '\n');
console.log(`fixtures written: ${reqs.length} requirements, ${items.length} work items`);

// ---- The mapping-integrity sample (fix spec, 2026-12-09): all names, codes and texts are invented.
{
  const rows = [
    // [Req No., Requirement, Verification code, Verification stage, Comments, in TFS: [method, stage] or null]
    ['S-1', 'The unit shall log every fault with a time stamp.', 'M-A', 'STAGE-A', 'See the sample section for details', ['METHOD-A', 'STAGE-A']],
    ['S-2', 'The unit shall show its status on the panel.', 'M-A\n(See sample section)', 'STAGE-A; STAGE-B', '', ['METHOD-A', 'STAGE-A;STAGE-B']],
    ['S-3', 'The unit shall report its health every second.', 'M-A\nM-B', 'STAGE-B (Example note only)', '', ['METHOD-A', 'STAGE-B']],
    ['S-4', 'The unit shall keep the last 50 events.', 'Sample review by the design team', 'STAGE-A', 'Reviewed in the sample meeting', ['METHOD-B', 'STAGE-A']],
    ['S-5', 'The unit shall restart after a power loss.', 'M-B\nSample design review', 'STAGE-A', '', ['METHOD-B', 'STAGE-A']],
    ['S-6', 'The unit shall limit the output rate.', 'M-B', 'STAGE-B', 'Not yet in the query', null],
    ['S-7', 'The unit shall reject a bad checksum.', 'METHOD-B', 'STAGE-B', '', ['METHOD-B', 'STAGE-B']],
  ];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['Sample cover'], ['An invented verification matrix for tests.'], ['Revision', 'A']]), 'Sample cover');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['Req No.', 'Requirement', 'Verification code', 'Verification stage', 'Comments'], ...rows.map((r) => r.slice(0, 5))]), 'Sample requirements');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['Code', 'Meaning'], ['M-A', 'Method A'], ['M-B', 'Method B']]), 'Sample legend');
  XLSX.utils.book_set_sheet_visibility(wb, 'Sample legend', XLSX.utils.consts.SHEET_HIDDEN);
  writeFileSync(here('./vcrm/sample-multi.xlsx'), XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }));

  const F = {
    'Sample.LegacyRef': { referenceName: 'Sample.LegacyRef', name: 'Customer legacy ref', type: 'string' },
    'Sample.CustomerRef': { referenceName: 'Sample.CustomerRef', name: 'Customer ref', type: 'string' },
    'Sample.Method': { referenceName: 'Sample.Method', name: 'Sample method', type: 'string', isPicklist: true, isPicklistSuggested: false, picklistId: 'pl-sample-method' },
    'Sample.Stage': { referenceName: 'Sample.Stage', name: 'Sample stage', type: 'string', isPicklist: true, isPicklistSuggested: true, picklistId: 'pl-sample-stage' },
  };
  let id = 61001;
  const sampleItems = rows.filter((r) => r[5]).map((r, n) => ({ id: id++, fields: {
    'System.Id': id - 1, 'System.Rev': 3, 'System.ChangedDate': '2026-12-01T09:00:00Z', 'System.WorkItemType': 'Requirement',
    'System.Title': `Sample requirement ${n + 1}`, 'System.Description': `<p>${r[1]}</p>`,
    // The legacy reference is listed first and shares no ID with the file: the Customer ID is chosen by overlap (A4).
    'Sample.LegacyRef': `L-${n + 1}`, 'Sample.CustomerRef': r[0], 'Sample.Method': r[5][0], 'Sample.Stage': r[5][1],
  } }));
  const sampleColumns = ['System.Id', 'System.Title', 'Sample.LegacyRef', 'Sample.CustomerRef', 'System.Description', 'Sample.Method', 'Sample.Stage']
    .map((ref) => ({ referenceName: ref, name: (F[ref] ?? FIELDS[ref]).name }));
  writeFileSync(here('./ado/sample.json'), JSON.stringify({
    project: 'Falcon',
    workItemType: 'Requirement',
    query: { id: '5a3c7e21-0b4d-4e8f-9a1b-2c3d4e5f6a7b', name: 'VCRM Sample', path: 'Shared Queries/VCRM Sample', queryType: 'flat', columns: sampleColumns },
    fields: F,
    allowedValues: { 'Sample.Method': ['METHOD-A', 'METHOD-B'], 'Sample.Stage': ['STAGE-A', 'STAGE-B'] },
    items: sampleItems,
  }, null, 2) + '\n');
  console.log(`sample fixtures written: ${rows.length} rows, ${sampleItems.length} work items`);
}
