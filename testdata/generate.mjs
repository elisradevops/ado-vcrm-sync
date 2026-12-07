// Manual test data for a real ADO Server (project "Orion", example data only).
// One seeded set of 250 customer requirements, written as:
//   ado-import.csv               the TFS side, for Boards > Queries > Import work items (CMMI Requirement)
//   ado-import-minimal.csv       the same items with only Title, Description and the Customer ID field
//                                (imports without adding the method, phase and level fields)
//   orion-vcrm-classic.xlsx      title banner, headers on row 3, Requirement Type as codes (F/I/O/S), a hidden row, a formula without a value
//   orion-vcrm-plain.xlsx        headers on row 1, columns in another order, full words ("Functional")
//   orion-vcrm-document.xlsx     a cover sheet and a revision history; headers on row 5 under a document block; extra columns; abbreviations ("Func.", "Intf.")
//   orion-vcrm-hebrew.xlsx       Hebrew headers on row 2, codes
//   orion-vcrm.csv               the plain layout as UTF-8 CSV, codes
//   expected.json                what each Customer ID should show, by design
// All five customer files hold the same requirements; only layout and wording differ.
// Standard CMMI Requirement fields only (owner, 2026-12-07: no custom method/phase/level fields in dev):
//   Requirement Type (Microsoft.VSTS.CMMI.RequirementType)  a fixed list: customer codes need value pairs
//   Tags (System.Tags)                                      multi-value, ";" separated, order ignored
//   Priority (Microsoft.VSTS.Common.Priority)               a number
// plus the Customer ID field (the owner's dev field: CustomerRequirementId).
// Run: node testdata/generate.mjs [--id-field "<display name of your Customer ID field>"]
// The default is the field in the owner's dev environment, CustomerRequirementId
// (Custom.CustomerRequirementId); ADO's CSV import matches columns by display name.
import * as XLSX from 'xlsx';
import { mkdirSync, writeFileSync } from 'node:fs';

const argAt = process.argv.indexOf('--id-field');
const ID_FIELD = argAt > 0 ? process.argv[argAt + 1] : 'CustomerRequirementId';
const OUT = new URL('./orion/', import.meta.url);
mkdirSync(OUT, { recursive: true });
const out = (f) => new URL(f, OUT);

// Seeded random numbers, so every run writes the same files.
let seed = 20261207;
const rnd = () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const pick = (xs) => xs[Math.floor(rnd() * xs.length)];

const SECTIONS = [
  ['3.1', ['battery voltage', 'power bus', 'load current']],
  ['3.2', ['radio link', 'message queue', 'data link']],
  ['3.3', ['position', 'heading', 'GPS fix']],
  ['3.4', ['display brightness', 'operating mode', 'alert list']],
  ['3.5', ['fault record', 'event log', 'operator action']],
  ['3.6', ['safety interlock', 'emergency stop', 'watchdog']],
  ['3.7', ['temperature', 'fan speed', 'heater']],
  ['3.8', ['built-in test', 'self check', 'sensor status']],
];
const ACTIONS = [
  (x) => `report the ${x} to the operator`,
  (x) => `record every ${x} change with a time stamp`,
  (x) => `raise an alarm when the ${x} exceeds its limit`,
  (x) => `switch to the backup ${x} without data loss`,
  (x) => `show the current ${x} on the status display`,
  (x) => `store the last 200 ${x} events in memory`,
  (x) => `reject ${x} commands with an invalid checksum`,
  (x) => `restore the ${x} after a power loss`,
  (x) => `limit the update rate of the ${x} output`,
  (x) => `log every ${x} command`,
];
const HEBREW = ['המערכת תציג את מצב המערכת למפעיל', 'המערכת תתריע כאשר הטמפרטורה חורגת מהגבול', 'המערכת תשמור את 200 האירועים האחרונים בזיכרון', 'המערכת תדחה פקודות עם סיכום ביקורת שגוי'];
// vm: Requirement Type (codes in the customer file); tp: Tags; level: Priority.
const VM = { F: 'Functional', I: 'Interface', O: 'Operational', S: 'Safety' };
const TP = { QT: 'Qualification', ATP: 'Acceptance', FAT: 'Factory acceptance' };
const PHASE_SETS = [['QT'], ['QT', 'ATP'], ['ATP'], ['QT', 'FAT'], ['QT']];
const LEVELS = [1, 2, 3];

// ---- The customer's requirements (the new revision)
const reqs = [];
let n = 0;
for (const [sec, objects] of SECTIONS) {
  for (let k = 1; k <= 32 && reqs.length < 250; k++) {
    n++;
    const id = `ORN-${sec}.${k}`;
    const hebrew = n % 25 === 7;
    const title = hebrew ? HEBREW[Math.floor(n / 25) % HEBREW.length] : `The system shall ${pick(ACTIONS)(pick(objects))}`;
    const secs = 1 + Math.floor(rnd() * 9);
    const text = hebrew ? `${title} תוך ${secs} שניות.` : `${title} within ${secs} seconds.`;
    reqs.push({ id, title, text, secs, vm: pick(Object.keys(VM)), tp: pick(PHASE_SETS), level: pick(LEVELS), expect: 'matches', note: '' });
  }
}

// ---- What TFS has (the previous revision), and the designed differences
const tfs = reqs.map((r) => ({ ...r, tp: [...r.tp] }));
const byId = (id) => tfs.find((t) => t.id === id);
const designed = [];
reqs.forEach((r, i) => {
  if (i % 9 !== 1) return;
  const t = byId(r.id);
  const kind = designed.length % 5;
  r.expect = 'differs';
  if (kind === 0) { t.text = t.text.replace(`${r.secs} `, `${r.secs + 1} `); r.note = 'description: time changed'; }
  if (kind === 1) { t.vm = r.vm === 'F' ? 'I' : 'F'; r.note = 'requirement type changed'; }
  if (kind === 2) { r.tp = ['QT', 'ATP']; t.tp = ['QT']; r.note = 'tags: Acceptance added by the customer'; }
  if (kind === 3) { t.level = r.level === 3 ? 1 : 3; r.note = 'priority changed'; }
  if (kind === 4) { t.title = `${t.title} and the backup display`; r.note = 'title reworded'; }
  designed.push(r.id);
});
// Customer only: new in the customer file (no work item yet).
const customerOnly = reqs.filter((r, i) => i % 21 === 5 && r.expect === 'matches').slice(0, 12);
for (const r of customerOnly) { r.expect = 'customer'; r.note = 'new in the customer file'; tfs.splice(tfs.indexOf(byId(r.id)), 1); }
// TFS only: removed from the customer file.
for (let k = 1; k <= 8; k++) tfs.push({ id: `ORN-9.${k}`, title: `The system shall keep the legacy ${pick(['report', 'interface', 'mode', 'output'])} ${k}`, text: `Legacy requirement ${k}, removed by the customer in this revision.`, vm: 'I', tp: ['QT'], level: 3, expect: 'tfs', note: 'removed from the customer file' });
// Exceptions on the customer side.
const plain = reqs.filter((r) => r.expect === 'matches');
const sim = plain.slice(40, 42);
for (const r of sim) { r.vm = 'X'; r.expect = 'exception'; r.note = 'Requirement Type code X: not in the dictionary'; }
const diffReq = plain[60];
byId(diffReq.id).title = 'The system shall support the antenna deployment sequence';
byId(diffReq.id).text = 'The system shall support the antenna deployment sequence within 30 seconds.';
diffReq.expect = 'exception'; diffReq.note = 'same ID, different requirement';
const dup = [plain[80], plain[81]];
const lostId = dup[1].id; // its work item goes: the row now repeats the other ID
tfs.splice(tfs.indexOf(byId(lostId)), 1);
dup[1].id = dup[0].id; dup[0].expect = dup[1].expect = 'exception'; dup[0].note = dup[1].note = 'Customer ID used twice in the file';
const noId = { id: '', title: 'The system shall record the operator name with every command', text: 'The system shall record the operator name with every command within 2 seconds.', secs: 2, vm: 'F', tp: ['QT'], level: 1, expect: 'exception', note: 'no Customer ID in the file' };
reqs.splice(100, 0, noId);
const hidden = plain[100]; hidden.note = 'hidden row in the classic file (still compared)';
const formula = plain[110]; formula.note = 'classic file only: its Requirement Type is a formula without a saved value, so that cell is not compared (DEC-050) and a run note says so; the row still matches';
// Two work items without a Customer ID: one run note, not a result.
tfs.push({ id: '', title: 'Internal: keep the build log for 30 days', text: 'Internal requirement.', vm: 'O', tp: ['QT'], level: 2, internal: true });
tfs.push({ id: '', title: 'Internal: rotate the signing keys every year', text: 'Internal requirement.', vm: 'S', tp: ['QT'], level: 2, internal: true });

// ---- 1. The ADO import CSV (CMMI Requirement with four custom fields)
const csvCell = (v) => `"${String(v).replace(/"/g, '""')}"`;
const html = (t) => `<p>${t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')}</p>`;
const adoRows = [['Work Item Type', 'Title', 'Description', ID_FIELD, 'Requirement Type', 'Priority', 'Tags']];
for (const t of tfs) adoRows.push(['Requirement', t.title, html(t.text), t.id, VM[t.vm] ?? t.vm, t.level, t.tp.map((p) => TP[p]).join('; ')]);
const csvText = (rows) => '\uFEFF' + rows.map((r) => r.map(csvCell).join(',')).join('\r\n') + '\r\n';
writeFileSync(out('ado-import.csv'), csvText(adoRows));
writeFileSync(out('ado-import-minimal.csv'), csvText(adoRows.map((r) => r.slice(0, 4))));

// ---- 2. The customer files
// Tags have no fixed list in ADO, so every file writes the tag words; only the separator changes.
const tagWords = (r, sep) => r.tp.map((p) => TP[p]).join(sep);
const codes = (r) => ({ vm: r.vm, tp: tagWords(r, '; ') });
const words = (r) => ({ vm: VM[r.vm] ?? r.vm, tp: tagWords(r, ', ') });
const ABBR_VM = { F: 'Func.', I: 'Intf.', O: 'Oper.', S: 'Safety' };
const abbr = (r) => ({ vm: ABBR_VM[r.vm] ?? r.vm, tp: tagWords(r, '/') });

function classic() {
  const aoa = [['Orion VCRM, revision B (example data)'], [], ['Req ID', 'Title', 'Requirement', 'Requirement Type', 'Priority', 'Test Phase']];
  const at = {};
  for (const r of reqs) { at[r === hidden ? 'hidden' : r === formula ? 'formula' : '_'] = aoa.length; const c = codes(r); aoa.push([r.id, r.title, r.text, c.vm, r.level, c.tp]); }
  const ws = XLSX.utils.aoa_to_sheet(aoa);
  ws['!cols'] = [{ wch: 14 }, { wch: 60 }, { wch: 80 }, { wch: 10 }, { wch: 12 }, { wch: 12 }];
  ws['!merges'] = [{ s: { r: 0, c: 0 }, e: { r: 0, c: 5 } }];
  ws['!rows'] = []; ws['!rows'][at.hidden] = { hidden: true };
  ws[XLSX.utils.encode_cell({ r: at.formula, c: 3 })] = { t: 'n', f: 'LEN(B1)' }; // a formula with no saved result (no cached value is written)
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'VCRM');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['Rev', 'Date', 'Description'], ['A', '2026-09-01', 'First issue'], ['B', '2026-11-30', 'Customer review comments']]), 'Revision history');
  return wb;
}
function plainBook() {
  const aoa = [['Requirement Text', 'Customer ID', 'Type', 'Phase', 'Priority', 'Title']];
  for (const r of reqs) { const w = words(r); aoa.push([r.text, r.id, w.vm, w.tp, r.level, r.title]); }
  const ws = XLSX.utils.aoa_to_sheet(aoa);
  ws['!cols'] = [{ wch: 80 }, { wch: 14 }, { wch: 14 }, { wch: 28 }, { wch: 10 }, { wch: 60 }];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Requirements');
  return wb;
}
function documentBook() {
  const aoa = [
    ['Document', 'Orion Verification Cross Reference Matrix (example data)', '', '', '', '', '', '', ''],
    ['Number', 'ORN-VCRM-001', '', 'Revision', 'B', '', '', '', ''],
    ['Prepared by', 'Customer systems engineering', '', 'Date', '2026-11-30', '', '', '', ''],
    [],
    ['Req. No.', 'Requirement Title', 'Requirement Text', 'Req. Type', 'Test Phases', 'Prio.', 'Owner', 'Status', 'Comments'],
  ];
  for (const r of reqs) { const a = abbr(r); aoa.push([r.id, r.title, r.text, a.vm, a.tp, r.level, pick(['Systems', 'Software', 'Hardware']), 'Approved', '']); }
  const ws = XLSX.utils.aoa_to_sheet(aoa);
  ws['!cols'] = [{ wch: 14 }, { wch: 60 }, { wch: 80 }, { wch: 10 }, { wch: 14 }, { wch: 10 }, { wch: 12 }, { wch: 10 }, { wch: 20 }];
  ws['!merges'] = [{ s: { r: 0, c: 1 }, e: { r: 0, c: 8 } }];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['Orion program'], ['Verification Cross Reference Matrix'], ['Example data for testing VCRM Sync. Not a real program.']]), 'Cover');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['Rev', 'Date', 'Change'], ['A', '2026-09-01', 'First issue'], ['B', '2026-11-30', 'Customer review comments']]), 'Revision history');
  XLSX.utils.book_append_sheet(wb, ws, 'Requirements');
  return wb;
}
function hebrewBook() {
  const aoa = [['מטריצת אימות, פרויקט אוריון (נתוני דוגמה)'], ['מזהה דרישה', 'כותרת', 'תיאור הדרישה', 'סוג דרישה', 'עדיפות', 'שלב בדיקה']];
  for (const r of reqs) { const c = codes(r); aoa.push([r.id, r.title, r.text, c.vm, r.level, c.tp]); }
  const ws = XLSX.utils.aoa_to_sheet(aoa);
  ws['!cols'] = [{ wch: 14 }, { wch: 60 }, { wch: 80 }, { wch: 10 }, { wch: 12 }, { wch: 12 }];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'דרישות');
  return wb;
}
const write = (wb, f) => writeFileSync(out(f), XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }));
write(classic(), 'orion-vcrm-classic.xlsx');
write(plainBook(), 'orion-vcrm-plain.xlsx');
write(documentBook(), 'orion-vcrm-document.xlsx');
write(hebrewBook(), 'orion-vcrm-hebrew.xlsx');
const csv = [['Customer ID', 'Title', 'Requirement Text', 'Requirement Type', 'Priority', 'Tags'], ...reqs.map((r) => { const c = codes(r); return [r.id, r.title, r.text, c.vm, r.level, c.tp]; })];
writeFileSync(out('orion-vcrm.csv'), '﻿' + csv.map((r) => r.map(csvCell).join(',')).join('\r\n') + '\r\n');

// ---- 3. What each Customer ID should show
const statuses = {};
for (const r of reqs) if (r.id) statuses[r.id] = r.expect;
for (const t of tfs) if (t.expect === 'tfs') statuses[t.id] = 'tfs';
const count = (s) => Object.values(statuses).filter((x) => x === s).length;
writeFileSync(out('expected.json'), JSON.stringify({
  description: 'Orion example data: what VCRM Sync should show after the value pairs below are set. Counts are by Customer ID; the row without an ID and the duplicate add exception rows of their own.',
  valuePairs: {
    classicHebrewCsv: { 'Requirement Type': { F: 'Functional', I: 'Interface', O: 'Operational', S: 'Safety' } },
    document: { 'Requirement Type': { 'Func.': 'Functional', 'Intf.': 'Interface', 'Oper.': 'Operational' } },
    plain: 'none: the file already uses TFS values',
  },
  leaveUnpaired: 'X (2 rows, Requirement Type): shown as exceptions on purpose',
  counts: { matches: count('matches'), differs: count('differs'), customerOnly: count('customer'), tfsOnly: count('tfs'), exceptionIds: count('exception') },
  workItemsWithoutCustomerId: 2,
  notes: Object.fromEntries(reqs.filter((r) => r.note).map((r) => [r.id || '(no ID)', r.note])),
  statuses,
  perFile: {},
}, null, 2) + '\n');
console.log(`written to testdata/orion: ${reqs.length} customer rows, ${tfs.length} work items`);
