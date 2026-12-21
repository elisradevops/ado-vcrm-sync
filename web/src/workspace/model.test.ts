// @vitest-environment node
// The workspace model on the fixtures: field settings from ADO metadata
// (DEC-011, no hard-coded fields), values that need a dictionary pair, and
// the rows the ledger shows.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { applyMapping, compareRun, headersOf, readWorkbook, suggestHeaderRow, suggestIdColumn, suggestPairs, type TfsItem } from '@vcrm-sync/shared';
import { applyFilter, buildFieldSpecs, countDictChanges, dictUnsaved, finalizeDictionary, rebaseDraft, valueUsage, fieldsToAddToQuery, textToHtml, updateWrites, writeProblem, STRING_FIELD_MAX, isStalePair, columnsNotCompared, countBy, fieldFilterOptions, TITLE_FIELD, notComparedNote, revisionText, toView, valuesNeedingPairs, valuesFrom, requirementTextOf, codeReviewRows, countsAccounting, type ColumnInfo, type ViewRow as ViewRowT } from './model';

const fx = (p: string) => readFileSync(fileURLToPath(new URL(`../../../fixtures/${p}`, import.meta.url)));
const ado = JSON.parse(fx('ado/falcon.json').toString());
const expected = JSON.parse(fx('expected/falcon-rev-c.json').toString());
const tfs: TfsItem[] = ado.items.map((i: { id: number; fields: Record<string, unknown> }) => ({ id: i.id, customerId: (i.fields['Custom.CustomerID'] as string) ?? null, values: Object.fromEntries(Object.entries(i.fields).map(([k, v]) => [k, String(v)])) }));
const columns: ColumnInfo[] = ado.query.columns.map((c: { referenceName: string; name: string }) => ({
  ...c,
  def: ado.fields[c.referenceName] ?? null,
  allowed: ado.allowedValues[c.referenceName],
  sample: tfs.map((t) => t.values[c.referenceName]).filter(Boolean),
}));
const grid = readWorkbook(new Uint8Array(fx('vcrm/falcon-rev-c.xlsx'))).grid('VCRM');
const headerRow = suggestHeaderRow(grid)!;
const headers = headersOf(grid, headerRow);
const pairs = [...suggestPairs(headers, columns.filter((c) => c.referenceName !== 'Custom.CustomerID')), { header: 'Requirement', field: 'System.Description' }];
const mapped = applyMapping(grid, { headerRow, idColumn: suggestIdColumn(headers)!, pairs });
const paired = pairs.map((p) => p.field);

describe('buildFieldSpecs', () => {
  const specs = buildFieldSpecs(columns, paired, {});
  const by = (f: string) => specs.find((s) => s.field === f)!;
  it('takes each field kind from ADO metadata and TFS values', () => {
    expect(by('System.Title')).toMatchObject({ kind: 'text', isTitle: true });
    expect(by('System.Description').kind).toBe('html');
    expect(by('Custom.VerificationMethod')).toMatchObject({ kind: 'single', allowedValues: ado.allowedValues['Custom.VerificationMethod'] });
    expect(by('Custom.TestPhase').kind).toBe('multi');
  });
  it('carries the query column\'s name, so messages name the field as the user sees it', () => {
    expect(by('Custom.VerificationMethod').label).toBe(columns.find((c) => c.referenceName === 'Custom.VerificationMethod')!.name);
  });
  it('a suggested picklist is marked open (F-3: TFS may hold other values); an enforced one is not', () => {
    expect(by('Custom.TestPhase').openValues).toBe(true);
    expect(by('Custom.VerificationMethod').openValues).toBe(false);
  });
  it('only paired fields are compared, never the Customer ID field or System.Id', () => {
    expect(specs.map((s) => s.field).sort()).toEqual(['Custom.Level', 'Custom.TestPhase', 'Custom.VerificationMethod', 'System.Description', 'System.Title']);
  });
});

describe('valuesNeedingPairs', () => {
  it('lists the customer codes with no pair and no matching allowed value, with how often they appear', () => {
    const specs = buildFieldSpecs(columns, paired, {});
    const need = valuesNeedingPairs(mapped.customer, specs);
    expect(need['Custom.VerificationMethod'].map((v) => v.value).sort()).toEqual(['A', 'D', 'I', 'Sim', 'T']);
    expect(need['Custom.TestPhase'].map((v) => v.value).sort()).toEqual(['ATP', 'QT']);
    expect(need['Custom.Level']).toBeUndefined();
  });
  it('a value with a pair no longer needs one', () => {
    const specs = buildFieldSpecs(columns, paired, expected.dictionary);
    expect(valuesNeedingPairs(mapped.customer, specs)['Custom.VerificationMethod'].map((v) => v.value)).toEqual(['Sim']);
  });
});

describe('toView', () => {
  const specs = buildFieldSpecs(columns, paired, expected.dictionary);
  const out = compareRun({ customer: mapped.customer, tfs, fields: specs, retrieval: { requestedIds: tfs.map((t) => t.id), returnedIds: tfs.map((t) => t.id) }, availableFields: columns.map((c) => c.referenceName) });
  const view = toView(out, mapped.customer, tfs, specs);
  it('one row per result, with both titles and the intended statuses', () => {
    for (const [id, status] of Object.entries(expected.statuses)) expect([id, view.rows.find((r) => r.key === id)?.status]).toEqual([id, status]);
    const tfsOnly = view.rows.find((r) => r.key === 'FAL-3.3')!;
    expect(tfsOnly).toMatchObject({ customerTitle: null, row: undefined });
    expect(tfsOnly.tfsTitle).toBeTruthy();
  });
  it('counts by status for the ledger header', () => {
    const n = countBy(view.rows);
    expect([n.matches, n.differs, n.customer, n.tfs]).toEqual([16, 5, 3, 3]);
    expect(n.exception).toBe(4); // three intended exceptions plus the section row without an ID
  });
  it('says which value pairs made an equal field equal; fields equal as written get no such note', () => {
    const fields = view.rows.find((r) => r.key === 'FAL-2.1')!.fields;
    expect(fields.find((f) => f.field === 'Custom.VerificationMethod')!.note).toBe('Equal through your value pairs: D = Demonstration.');
    expect(fields.find((f) => f.field === 'Custom.TestPhase')!.note).toMatch(/^Equal through your value pairs: QT = .+, ATP = .+\./);
    expect(fields.find((f) => f.field === 'Custom.Level')!.note).not.toMatch(/value pairs/);
  });
  it('filters by changed field, combined with status and search', () => {
    const opts = fieldFilterOptions(view.rows);
    expect(Object.fromEntries(opts.map((o) => [o.field, o.count]))).toMatchObject({ 'System.Title': 2, 'System.Description': 1, 'Custom.VerificationMethod': 2, 'Custom.TestPhase': 1, 'Custom.Level': 1 });
    expect(applyFilter(view.rows, 'all', '', 'Custom.TestPhase').map((r) => r.key)).toEqual(['FAL-2.3']);
    expect(applyFilter(view.rows, 'differs', '', 'Custom.VerificationMethod').map((r) => r.key)).toEqual(['FAL-2.2']);
    expect(applyFilter(view.rows, 'all', '2.5', TITLE_FIELD).map((r) => r.key)).toEqual(['FAL-2.5']);
  });
  it('the update plan writes TFS values: dictionary applied, multi-values joined with ";", HTML for HTML fields (DEC-084)', () => {
    const w = (id: string) => Object.fromEntries(view.rows.find((r) => r.key === id)!.writes.map((x) => [x.field, x.value]));
    expect(w('FAL-2.3')).toEqual({ 'Custom.TestPhase': 'Qualification;Acceptance' });
    expect(w('FAL-2.2')).toEqual({ 'Custom.VerificationMethod': 'Test' });
    expect(w('FAL-2.1')['System.Description']).toBe('<p>The system shall store the last 200 events in memory within 5 seconds.</p>');
    expect(Object.keys(w('FAL-2.5'))).toEqual(['System.Title']);
    for (const r of view.rows.filter((x) => x.status !== 'differs')) expect([r.key, r.writes]).toEqual([r.key, []]);
  });
  it('customer text never becomes markup in an HTML field', () => {
    expect(textToHtml('a < b & <script>x</script>\nline two\n\nnext')).toBe('<p>a &lt; b &amp; &lt;script&gt;x&lt;/script&gt;<br>line two</p><p>next</p>');
  });
  it('exception text names fields by their names, not reference names', () => {
    const labelled = toView(out, mapped.customer, tfs, specs, { 'Custom.VerificationMethod': 'Verification Method' });
    const e = labelled.rows.find((r) => r.key === 'FAL-4.1')!.exceptions.find((x) => x.kind === 'value-not-in-dictionary')!;
    expect(e.detail).toMatch(/Sim has no pair in the dictionary for Verification Method\.$/);
    expect(e.field).toBe('Custom.VerificationMethod');
  });
  it('names the project fields to add to the query for unpaired customer columns', () => {
    const project = [{ referenceName: 'System.Title', name: 'Title' }, { referenceName: 'Microsoft.VSTS.CMMI.RequirementType', name: 'Requirement Type' }, { referenceName: 'Microsoft.VSTS.Common.Priority', name: 'Priority' }, { referenceName: 'System.Rev', name: 'Rev' }];
    const query = [{ referenceName: 'System.Id' }, { referenceName: 'System.Title' }];
    expect(fieldsToAddToQuery(['Requirement Type', 'Priority', 'Requirement Text', 'Rev'], project, query)).toEqual([
      { header: 'Requirement Type', field: 'Microsoft.VSTS.CMMI.RequirementType', name: 'Requirement Type' },
      { header: 'Priority', field: 'Microsoft.VSTS.Common.Priority', name: 'Priority' },
    ]);
  });
  it('reports query columns that no customer column is paired with', () => {
    const cols = columnsNotCompared(columns, ['System.Title', 'Custom.TestPhase'], 'Custom.CustomerID');
    expect(cols.map((c) => c.name)).toEqual(['Description', 'Verification Method', 'Verification Level']);
    expect(notComparedNote(cols)!.detail).toBe('3 query columns have no customer column, so they were not compared: Description, Verification Method, Verification Level.');
    expect(notComparedNote(cols.slice(0, 1))!.detail).toBe('1 query column has no customer column, so it was not compared: Description.');
    expect(notComparedNote(columnsNotCompared(columns, paired, 'Custom.CustomerID'))).toBeNull();
  });
  it('each TFS row carries the revision it was read at', () => {
    const r = view.rows.find((x) => x.key === 'FAL-2.1')!;
    expect(r.rev).toBe(ado.items.find((i: { id: number }) => i.id === r.workItem).fields['System.Rev']);
    expect(revisionText(r)).toMatch(/^Revision \d+, 2026-11-\d{2} \d{2}:\d{2}$/);
    expect(view.rows.find((x) => x.key === 'FAL-3.1')!.rev).toBeUndefined(); // Customer only: no work item
  });
  it('choice fields are diffed after the dictionary, value by value', () => {
    const field = (id: string, f: string) => view.rows.find((r) => r.key === id)!.fields.find((x) => x.field === f)!;
    const changed = (ps: { text: string; changed: boolean }[]) => ps.filter((p) => p.changed).map((p) => p.text);
    const tp = field('FAL-2.3', 'Custom.TestPhase');
    expect(tp.parts!.left.map((p) => p.text).join('')).toMatch(/^Qualification \(QT\); .+ \(ATP\)$/);
    expect(changed(tp.parts!.left)).toEqual([expect.stringMatching(/\(ATP\)$/)]); // only the lost value
    expect(changed(tp.parts!.right)).toEqual([]);
    const vm = field('FAL-2.2', 'Custom.VerificationMethod');
    expect(changed(vm.parts!.left)).toEqual([expect.stringMatching(/\(T\)$/)]);
    expect(changed(vm.parts!.right)).toEqual(['Inspection']);
    expect(field('FAL-2.1', 'System.Description').parts).toBeUndefined(); // text fields keep the word diff
  });
  it('run notes carry the run-level exceptions, such as the item without a Customer ID', () => {
    expect(view.runNotes.map((e) => e.kind)).toContain('items-without-customer-id');
  });
});

describe('dictionary screen (task 6, DEC-087)', () => {
  const row = (n: number, v: Record<string, string>) => ({ row: n, id: `SYS-${n}`, values: v });
  it('counts the rows that use each value, splitting multi-values and ignoring case as the comparison does', () => {
    const customer = [row(1, { T: 'QT; AT' }), row(2, { T: 'qt' }), row(3, { T: '' }), row(4, { R: 'F' })];
    const tags = valueUsage(customer, { field: 'T', kind: 'multi' });
    expect(tags.get('qt')).toBe(2);
    expect(tags.get('at')).toBe(1);
    expect(tags.size).toBe(2);
    expect(valueUsage(customer, { field: 'R', kind: 'single' }).get('f')).toBe(1);
  });
  it('drops removed pairs and keeps a field it empties, so the save removes them (setups merge by field)', () => {
    const draft = { R: { F: 'Functional', I: 'Interface' }, T: { QT: 'Qualification' } };
    expect(finalizeDictionary(draft, { R: ['I'], T: ['QT'] })).toEqual({ R: { F: 'Functional' }, T: {} });
    expect(finalizeDictionary(draft, {})).toEqual(draft);
  });
  it('counts changed, added and removed pairs against what is applied', () => {
    const applied = { R: { F: 'Functional', I: 'Interface' } };
    expect(countDictChanges(applied, { draft: applied, removed: {} })).toBe(0);
    expect(countDictChanges(applied, { draft: { R: { F: 'Feature', I: 'Interface', 'Perf.': 'Performance' } }, removed: { R: ['I'] } })).toBe(3);
  });
  it('a kept draft takes in pairs made elsewhere since, and keeps its own edits', () => {
    const kept = { draft: { R: { F: 'Feature' } }, removed: { R: ['I'] } };
    expect(rebaseDraft({ R: { F: 'Functional', I: 'Interface', O: 'Operational' } }, kept)).toEqual({ draft: { R: { F: 'Feature', I: 'Interface', O: 'Operational' } }, removed: { R: ['I'] } });
  });
});

describe('the multivalue control and the write guard (DEC-098)', () => {
  const methodDef = { referenceName: 'Custom.Method', name: 'Method', type: 'string' as const };
  const col = (over: Partial<ColumnInfo>): ColumnInfo => ({ referenceName: 'Custom.Method', name: 'Method', def: methodDef, sample: [], ...over });
  it("a field on the multivalue control takes the control's own Values as its list", () => {
    const [spec] = buildFieldSpecs([col({ control: { multiValueControl: true, valuesInput: 'Method 1;Method 2;Method 3' } })], ['Custom.Method'], {});
    expect(spec).toMatchObject({ kind: 'multi', allowedValues: ['Method 1', 'Method 2', 'Method 3'] });
  });
  it('a multivalue control with no Values and no picklist has no known list, not an empty one', () => {
    const [spec] = buildFieldSpecs([col({ control: { multiValueControl: true } })], ['Custom.Method'], {});
    expect(spec.kind).toBe('multi');
    expect(spec.allowedValues).toBeUndefined();
  });
  it("when the form is readable, an ordinary control wins over the data's guess", () => {
    const [spec] = buildFieldSpecs([col({ sample: ['A;B'], control: { multiValueControl: false } })], ['Custom.Method'], {});
    expect(spec.kind).toBe('text');
  });
  it('Update never writes a value outside the list, even through a stale dictionary pair', () => {
    const spec = { field: 'Custom.Method', label: 'Method', kind: 'multi' as const, allowedValues: ['Method 1', 'Method 4'], pairs: { 'Method D': 'Method 4', 'Method G': 'Method 11' }, openValues: true };
    const view = (customer: string) => [{ field: 'Custom.Method', label: 'Method', mark: 'differs' as const, note: '', html: false, customer, tfs: 'Method 1' }];
    expect(updateWrites('differs', view('Method 1; Method D'), null, null, [spec], { 'Custom.Method': 'Method 1; Method D' }).writes).toEqual([expect.objectContaining({ value: 'Method 1;Method 4' })]);
    expect(updateWrites('differs', view('Method G'), null, null, [spec], { 'Custom.Method': 'Method G' }).writes).toEqual([]);
    expect(updateWrites('differs', view('Method alpha'), null, null, [spec], { 'Custom.Method': 'Method alpha' }).writes).toEqual([]);
  });
});

describe('writeProblem (DEC-100)', () => {
  const text = { kind: 'text' as const };
  it('a read-only field is never written', () => {
    expect(writeProblem({ ...text, adoType: 'string', readOnly: true }, 'x')).toMatch(/read-only/);
  });
  it('a required field is never written empty; an optional one may be cleared', () => {
    expect(writeProblem({ ...text, adoType: 'string', required: true }, '  ')).toMatch(/requires this field/);
    expect(writeProblem({ kind: 'html', adoType: 'html', required: true }, '<p>&nbsp;</p>')).toMatch(/requires this field/);
    expect(writeProblem({ ...text, adoType: 'string' }, '')).toBeNull();
    expect(writeProblem({ kind: 'number', adoType: 'integer' }, '')).toBeNull();
  });
  it('a single-line field keeps at most 255 characters; multi-line fields have no such limit', () => {
    expect(writeProblem({ ...text, adoType: 'string' }, 'a'.repeat(STRING_FIELD_MAX))).toBeNull();
    expect(writeProblem({ ...text, adoType: 'string' }, 'a'.repeat(STRING_FIELD_MAX + 1))).toMatch(/at most 255 characters here; the customer value has 256/);
    expect(writeProblem({ ...text, adoType: 'plainText' }, 'a'.repeat(4000))).toBeNull();
    expect(writeProblem({ kind: 'html', adoType: 'html' }, `<p>${'a'.repeat(4000)}</p>`)).toBeNull();
  });
  it('a whole number field takes only whole numbers within its range', () => {
    for (const ok of ['3', '-12', '+7', ' 42 ', '2147483647', '-2147483648']) expect(writeProblem({ kind: 'number', adoType: 'integer' }, ok)).toBeNull();
    for (const bad of ['3.5', '1,000', 'three', '2147483648', '-2147483649', '1e3']) expect(writeProblem({ kind: 'number', adoType: 'integer' }, bad)).toMatch(/whole number/);
  });
  it('a decimal field takes plain numbers', () => {
    for (const ok of ['3.5', '-0.25', '.5', '1e3', '7']) expect(writeProblem({ kind: 'number', adoType: 'double' }, ok)).toBeNull();
    for (const bad of ['1,5', 'N/A', 'Infinity', '1e999']) expect(writeProblem({ kind: 'number', adoType: 'double' }, bad)).toMatch(/needs a number/);
  });
  it('a date field takes dates', () => {
    expect(writeProblem({ ...text, adoType: 'dateTime' }, '2026-12-08')).toBeNull();
    expect(writeProblem({ ...text, adoType: 'dateTime' }, 'next week')).toMatch(/needs a date/);
  });
  it('a field with no known type is left to ADO', () => {
    expect(writeProblem(text, 'a'.repeat(1000))).toBeNull();
  });
});

describe('updateWrites: values TFS would refuse (DEC-100)', () => {
  const view = (field: string, customer: string) => [{ field, label: field, mark: 'differs' as const, note: '', html: false, customer, tfs: 'old' }];
  it('leaves the field out with its reason, and keeps the other writes', () => {
    const specs = [{ field: 'Custom.Ref', kind: 'text' as const, adoType: 'string', readOnly: true }, { field: 'Custom.Note', kind: 'text' as const, adoType: 'string' }];
    const fields = [...view('Custom.Ref', 'R-1'), ...view('Custom.Note', 'fine')];
    const out = updateWrites('differs', fields, null, null, specs, { 'Custom.Ref': 'R-1', 'Custom.Note': 'fine' });
    expect(out.writes.map((w) => w.field)).toEqual(['Custom.Note']);
    expect(out.skipped).toEqual([{ field: 'Custom.Ref', label: 'Custom.Ref', reason: 'TFS marks this field read-only.' }]);
  });
  it('checks the joined multi-value against the 255-character limit', () => {
    const many = Array.from({ length: 30 }, (_, n) => `Verification method ${n}`);
    const spec = { field: 'Custom.Method', kind: 'multi' as const, adoType: 'string', allowedValues: many };
    const out = updateWrites('differs', view('Custom.Method', many.join('; ')), null, null, [spec], { 'Custom.Method': many.join('; ') });
    expect(out.writes).toEqual([]);
    expect(out.skipped[0].reason).toMatch(/at most 255/);
  });
  it('rows that are not Differs write and skip nothing', () => {
    expect(updateWrites('matches', view('Custom.Note', 'x'), null, null, [{ field: 'Custom.Note', kind: 'text', readOnly: true }], {})).toEqual({ writes: [], skipped: [] });
  });
});

describe('buildFieldSpecs: write facts (DEC-100)', () => {
  it('carries the ADO type, read-only and always-required flags into the spec', () => {
    const cols: ColumnInfo[] = [{ referenceName: 'Custom.Ref', name: 'Ref', def: { referenceName: 'Custom.Ref', name: 'Ref', type: 'string', readOnly: true }, sample: [], required: true }];
    expect(buildFieldSpecs(cols, ['Custom.Ref'], {})[0]).toMatchObject({ adoType: 'string', readOnly: true, required: true });
  });
});

describe('isStalePair (DEC-098)', () => {
  const list = ['Method 1', 'Method 4', 'Method 5'];
  it('a pair to a listed value is valid, whatever the case', () => {
    expect(isStalePair('Method 4', list)).toBe(false);
    expect(isStalePair('method 4', list)).toBe(false);
  });
  it('a pair to a value ADO no longer lists is stale', () => expect(isStalePair('Method 11', list)).toBe(true));
  it('no pair, or no known list, is never stale', () => {
    expect(isStalePair(undefined, list)).toBe(false);
    expect(isStalePair('Anything', [])).toBe(false);
  });
});

describe('unsaved dictionary changes (VCRM-E03)', () => {
  const saved = { 'Custom.TestPhase': { QT: 'Qualification' } };
  const session = { 'Custom.TestPhase': { QT: 'Acceptance' } };
  const draft = (d: typeof saved) => ({ draft: d, removed: {} });
  it('normally: measured against the session, so an applied edit is not "unsaved"', () => {
    expect(dictUnsaved(session, saved, false, draft(session))).toEqual({ changes: 0, failed: false });
  });
  it('after a failed save: measured against the project, so the edit stays unsaved, also when reopened', () => {
    expect(dictUnsaved(session, saved, true, draft(session))).toEqual({ changes: 1, failed: true });
  });
  it('after a failed save, editing back to the saved pairs leaves nothing unsaved', () => {
    expect(dictUnsaved(session, saved, true, draft(saved))).toEqual({ changes: 0, failed: false });
  });
  it('with the store off (nothing saved here) the session is the reference', () => {
    expect(dictUnsaved(session, null, true, draft(session))).toEqual({ changes: 0, failed: false });
  });
});

describe('valuesFrom (A3)', () => {
  const col = (x: Partial<ColumnInfo>): ColumnInfo => ({ referenceName: 'Sample.F', name: 'F', def: { referenceName: 'Sample.F', name: 'F', type: 'string', isPicklist: true }, sample: [], ...x });
  it('names the source of each list and its size', () => {
    expect(valuesFrom(col({ allowedFrom: 'picklist', def: { referenceName: 'Sample.F', name: 'F', type: 'string', isPicklist: true, isPicklistSuggested: true } }), ['A', 'B'], 'Requirement', false)).toBe('its suggested picklist, 2 values');
    expect(valuesFrom(col({ allowedFrom: 'type' }), ['A'], 'Requirement', true)).toBe('the Requirement rules, 1 value, narrowed per item by the cascade rules');
    expect(valuesFrom(col({ control: { multiValueControl: true, valuesInput: 'A;B;C' } }), ['A', 'B', 'C'], 'Requirement', false)).toBe('the form\'s multivalue control, 3 values');
    expect(valuesFrom(col({}), [], 'Requirement', false)).toBe('not read, so it compares as free text');
    expect(valuesFrom(col({ def: { referenceName: 'Sample.F', name: 'F', type: 'string' } }), [], undefined, false)).toBeNull();
  });
});

describe('requirementTextOf (A5)', () => {
  it('takes the Description as plain text first, then the Title', () => {
    expect(requirementTextOf({ 'System.Description': '<p>The unit shall <b>log</b> faults.</p>', 'System.Title': 'Fault log' })).toBe('The unit shall log faults.');
    expect(requirementTextOf({ 'System.Description': '  ', 'System.Title': 'Fault log' })).toBe('Fault log');
    expect(requirementTextOf({ 'System.Title': 'Fault log' })).toBe('Fault log');
    expect(requirementTextOf({ 'Sample.Method': 'METHOD-A' })).toBeNull();
  });
});

describe('codeReviewRows (DEC-104, 5A)', () => {
  const spec = (field: string, kind: 'single' | 'multi', allowedValues: string[]) => ({ field, kind, allowedValues }) as Parameters<typeof codeReviewRows>[1][number];
  const rows = (vals: string[]) => vals.map((v, i) => ({ row: i + 2, id: `S-${i}`, values: { 'Sample.Method': v } }));
  const specs = [spec('Sample.Method', 'multi', ['METHOD-A', 'METHOD-B'])];

  it('lists every distinct value once with its source; the states add up to the values', () => {
    const out = codeReviewRows(rows(['METHOD-B', 'M-A', 'M-A; METHOD-B', 'M-B', 'T-X', 'OLD']), specs, { 'Sample.Method': { 'M-A': 'METHOD-A', OLD: 'METHOD-Z' } })['Sample.Method'];
    expect(out.map((r) => [r.code, r.rows, r.source, r.state, r.to ?? r.was ?? ''])).toEqual([
      ['OLD', 1, 'stale', 'unresolved', 'METHOD-Z'],
      ['T-X', 1, 'none', 'unresolved', ''],
      ['M-B', 1, 'rule', 'proposed', 'METHOD-B'],
      ['M-A', 2, 'dictionary', 'accepted', 'METHOD-A'],
      ['METHOD-B', 2, 'exact', 'accepted', 'METHOD-B'],
    ]);
  });
  it('a rejected suggestion is unresolved', () => {
    const out = codeReviewRows(rows(['M-B']), specs, {}, new Set(['Sample.Method|M-B']))['Sample.Method'];
    expect([out[0].source, out[0].state]).toEqual(['none', 'unresolved']);
  });
  it('a saved pair wins over a value that is also in TFS: the TFS value is a suggestion, not a lock (owner, 2026-12-21)', () => {
    const out = codeReviewRows(rows(['METHOD-B', 'METHOD-A']), specs, { 'Sample.Method': { 'METHOD-B': 'METHOD-A' } })['Sample.Method'];
    expect(out.map((r) => [r.code, r.source, r.state, r.to])).toEqual([
      ['METHOD-A', 'exact', 'accepted', 'METHOD-A'],
      ['METHOD-B', 'dictionary', 'accepted', 'METHOD-A'],
    ]);
  });
  it('a pair that only repeats the TFS value is the same as no pair', () => {
    const out = codeReviewRows(rows(['METHOD-B']), specs, { 'Sample.Method': { 'METHOD-B': 'METHOD-B' } })['Sample.Method'];
    expect([out[0].source, out[0].to]).toEqual(['exact', 'METHOD-B']);
  });
  it('lists a field whose values are all TFS values, so one can be reassigned; skips rows with several values in a one-value field', () => {
    const only = codeReviewRows(rows(['METHOD-A']), specs, {})['Sample.Method'];
    expect(only.map((r) => [r.code, r.source, r.state])).toEqual([['METHOD-A', 'exact', 'accepted']]);
    const several = [{ row: 2, id: 'S-1', values: { 'Sample.Method': 'M-A\nM-B' }, several: { 'Sample.Method': ['M-A', 'M-B'] } }];
    expect(codeReviewRows(several, [spec('Sample.Method', 'single', ['METHOD-A'])], {})).toEqual({});
  });
});

describe('countsAccounting (DEC-104, 6A)', () => {
  const r = (over: Partial<ViewRowT>) => ({ key: 'k', customerId: 'x', customerTitle: null, requirementText: null, tfsTitle: null, status: 'matches', provisional: false, fields: [], exceptions: [], writes: [], skipped: [], ...over }) as ViewRowT;
  it('adds the list up from file rows and query items, each with its unit', () => {
    const rows = [
      r({ row: 2, workItem: 1, status: 'matches' }), r({ row: 3, workItem: 2, status: 'differs' }), r({ row: 4, workItem: 3, status: 'exception' }),
      r({ row: 5, status: 'customer' }), r({ workItem: 4, status: 'tfs' }),
      r({ row: 6, status: 'exception', exceptions: [{ kind: 'missing-id', scope: 'row', rows: [6], detail: '' }] }),
      r({ row: 7, status: 'exception', exceptions: [{ kind: 'duplicate-id', scope: 'row', rows: [7, 8], detail: '' }] }),
    ];
    const a = countsAccounting({ rows, customerRows: 7, tfsItems: 4, queryItems: 5 });
    expect(a).toEqual({ fileRows: 7, fileIds: 5, noIdRows: 1, severalIdRows: 0, leftOut: 0, dupIds: 1, dupRows: 2, queryItems: 5, queryIds: 4, both: 3, bothBy: { matches: 1, differs: 1, exception: 1 }, customerOnly: 1, tfsOnly: 1, oneSideExceptions: 2, listRows: 7 });
    expect(a.both + a.customerOnly + a.tfsOnly + a.oneSideExceptions).toBe(a.listRows);
  });
  it('counts rows with several IDs apart from IDs, and rows left out of the list', () => {
    const rows = [
      r({ row: 2, workItem: 1, status: 'matches' }),
      r({ row: 3, status: 'exception', exceptions: [{ kind: 'several-ids', scope: 'row', rows: [3], detail: '' }] }),
    ];
    const a = countsAccounting({ rows, customerRows: 5, tfsItems: 1, queryItems: 1, leftOut: [4, 5] });
    expect(a).toMatchObject({ fileRows: 5, fileIds: 1, severalIdRows: 1, leftOut: 2, listRows: 2, oneSideExceptions: 1 });
  });
  it('an old stored result has nothing left out', () => {
    expect(countsAccounting({ rows: [], customerRows: 0, tfsItems: 0 }).leftOut).toBe(0);
  });
});

describe('TFS only rows show the TFS requirement (owner, 2026-12-21)', () => {
  const specs = buildFieldSpecs(columns, paired, expected.dictionary);
  const out = compareRun({ customer: mapped.customer, tfs, fields: specs, retrieval: { requestedIds: tfs.map((t) => t.id), returnedIds: tfs.map((t) => t.id) }, availableFields: columns.map((c) => c.referenceName) });
  const view = toView(out, mapped.customer, tfs, specs);
  it('a TFS only row has the work item\'s own requirement text, Description first, then Title', () => {
    const only = view.rows.find((r) => r.key === 'FAL-3.3')!;
    expect(only.customerTitle).toBeNull();
    expect(only.tfsRequirementText).toBeTruthy();
    expect(only.tfsRequirementText).toBe(requirementTextOf(tfs.find((t) => t.customerId === 'FAL-3.3')!.values));
  });
  it('rows with a customer side have none', () => {
    expect(view.rows.find((r) => r.key === 'FAL-2.1')!.tfsRequirementText).toBeNull();
  });
  it('search finds a TFS only row by its TFS text', () => {
    const only = view.rows.find((r) => r.key === 'FAL-3.3')!;
    const word = only.tfsRequirementText!.split(/\s+/).find((w) => w.length > 4)!;
    expect(applyFilter(view.rows, 'tfs', word, '').map((r) => r.key)).toContain('FAL-3.3');
  });
});
