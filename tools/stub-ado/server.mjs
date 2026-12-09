// DEV/TEST ONLY: a tiny fake Azure DevOps collection for the standalone
// variant. It answers just the calls the sign-in, probe checks 8, 9 and 11
// and the comparison's retrieval make, with invented data, so the whole browser → relay → ADO path can be
// exercised without a real server. Accepts only the PAT "stub-pat"; any
// other PAT gets ADO's real behaviour for a bad token (203 + HTML sign-in page).
import http from 'node:http';
import { readdirSync, readFileSync, existsSync } from 'node:fs';

const PORT = Number(process.env.PORT ?? 8090);
const PAT = process.env.STUB_PAT ?? 'stub-pat';
const C = '/DefaultCollection';

const columns = [
  { referenceName: 'System.Id', name: 'ID' },
  { referenceName: 'System.Title', name: 'Title' },
  { referenceName: 'Custom.CustomerId', name: 'Customer ID' },
  { referenceName: 'System.Description', name: 'Description' },
  { referenceName: 'Custom.VerificationMethod', name: 'Verification Method' },
  { referenceName: 'Custom.TestPhase', name: 'Test Phase' },
];
const fields = {
  'System.Id': { referenceName: 'System.Id', name: 'ID', type: 'integer' },
  'System.Title': { referenceName: 'System.Title', name: 'Title', type: 'string' },
  'Custom.CustomerId': { referenceName: 'Custom.CustomerId', name: 'Customer ID', type: 'string' },
  'System.Description': { referenceName: 'System.Description', name: 'Description', type: 'html' },
  'Custom.VerificationMethod': { referenceName: 'Custom.VerificationMethod', name: 'Verification Method', type: 'string', isPicklist: true, isPicklistSuggested: false, picklistId: 'pl-vm' },
  'Custom.TestPhase': { referenceName: 'Custom.TestPhase', name: 'Test Phase', type: 'string', isPicklist: true, isPicklistSuggested: true, picklistId: 'pl-tp' },
};
const items = [1, 2, 3].map((id) => ({
  id,
  fields: { 'System.Id': id, 'System.Title': `Example requirement ${id}`, 'Custom.CustomerId': `SYS-${id}.0`, 'Custom.TestPhase': 'QT;ATP' },
}));

// Retrieval edge cases (DEC-051, DEC-052): item 4 is deleted, the first batch
// that asks for item 5 fails once, and the capped query honours $top.
const item5 = { id: 5, fields: { 'System.Id': 5, 'System.Title': 'Example requirement 5', 'Custom.CustomerId': 'SYS-5.0' } };
const readable = [...items, item5];
let batchWithItem5Failed = false;

// Fixture projects (fixtures/ado/*.json, made by fixtures/generate.mjs): a saved
// query, field definitions with allowed values, and work items. Mounted at
// STUB_FIXTURES in compose; read from the repo when run locally.
const fixtureDir = process.env.STUB_FIXTURES ?? new URL('../../fixtures/ado/', import.meta.url).pathname;
const fixtures = existsSync(fixtureDir)
  ? readdirSync(fixtureDir).filter((f) => f.endsWith('.json')).map((f) => JSON.parse(readFileSync(`${fixtureDir}/${f}`, 'utf8')))
  : [];
for (const fx of fixtures) {
  readable.push(...fx.items);
  Object.assign(fields, fx.fields);
}
// Updates (DEC-084) change the fixture items in memory; POST /_stub/reset puts them back.
const pristine = new Map(fixtures.flatMap((fx) => fx.items.map((i) => [i.id, structuredClone(i.fields)])));
const history = new Map();
const withRev = (i) => ({ ...i, rev: i.fields['System.Rev'] ?? 1 });

function send(res, status, body, type = 'application/json') {
  res.writeHead(status, { 'content-type': type });
  res.end(typeof body === 'string' ? body : JSON.stringify(body));
}

// Extension data documents (the saved setup, DEC-081), in memory, versioned by __etag as ADO does.
const DOCS = `${C}/_apis/ExtensionManagement/InstalledExtensions/elisradevops/ado-vcrm-sync/Data/Scopes/Default/Current/Collections/setups/Documents`;
const docs = new Map();

// A fake Open WebUI for AI structure detection (DEC-083): two scripted models.
// fixture-good reads the fixture's layout correctly; fixture-bad answers with
// a wrong ID column, an invented field and a field used twice, which the
// checks must catch. The last chat request is kept for the test to inspect.
const OWUI_KEY = 'stub-owui-key';
// The key the fake Open WebUI accepts; POST /_stub/owui-key changes it, as a rotation would (DEC-090).
let owuiKey = OWUI_KEY;
let lastChat = null;
// The project's cascade rules (Elisra.CascadeManifest): none by default; POST /_stub/manifest sets them (DEC-098).
let manifest = null;
// Process rules and field flags (DEC-100), none by default so other tests see no change:
// - POST /_stub/rules [{ field, name, workItems? }]: the field is required; a write leaving it empty is refused with
//   ADO's rule error (on every item, or only on the listed work items, as a rule by state would);
// - POST /_stub/field-flags { ref: { readOnly?, alwaysRequired? } }: readOnly on the field's definition, alwaysRequired
//   on the work item type's field list; a write to a read-only field is refused as ADO does.
let rules = [];
let fieldFlags = {};
// Every work item PATCH as it arrives, dry runs included (GET /_stub/patches), so a test can prove what was sent.
let patchLog = [];
// An outage (POST /_stub/outage {"on":true}): every ADO route answers 502, as a gateway does when ADO is down.
let outage = false;
// Faults after a request reached ADO, for the error-handling tests (POST /_stub/faults, cleared by reset):
// - ackLost [ids]: the real write (not the dry run) is saved, then the answer is lost: 504, once per item;
// - queryFail n: the next n reads of a fixture query answer 502;
// - docSaveFail n: the next n saves of an extension data document answer 502;
// - unread [ids]: the items come back null from the batch read and 404 alone, until the fault is cleared;
// - checkDelay ms: each dry run (validateOnly) answers after this delay, so a test can see the confirmation checking.
const noFaults = () => ({ ackLost: [], queryFail: 0, docSaveFail: 0, unread: [], checkDelay: 0 });
let faults = noFaults();
const ruleError = (field, name, flags) => ({
  $id: '1',
  innerException: null,
  message: `TF401320: Rule Error for field ${name}. Error code: ${flags}.`,
  typeName: 'Microsoft.TeamFoundation.WorkItemTracking.Server.RuleValidationException, Microsoft.TeamFoundation.WorkItemTracking.Server',
  typeKey: 'RuleValidationException',
  errorCode: 0,
  customProperties: { RuleValidationErrors: [{ fieldReferenceName: field, fieldStatusFlags: flags.toLowerCase(), errorMessage: `TF401320: Rule Error for field ${name}. Error code: ${flags}.`, fieldStatusCode: 0, ruleValidationErrors: null }] },
});
const withFlags = (f) => (fieldFlags[f.referenceName]?.readOnly ? { ...f, readOnly: true } : f);
// The form of the requirement type (an inherited process): Test Phase on the DevLabs multivalue control with its own
// Values, as in production (Phase 0, check 6); the other fields on ordinary controls. EMC is in the control's Values
// only, not in the picklist, so a test can tell which list the app offers (DEC-098: the control's own values win).
const LAYOUT = { pages: [{ sections: [{ groups: [{ controls: [
  { id: 'System.Title' }, { id: 'System.Description' }, { id: 'Custom.CustomerID' }, { id: 'Custom.VerificationMethod' }, { id: 'Custom.Level' },
  { isContribution: true, contribution: { contributionId: 'ms-devlabs.vsts-extensions-multivalue-control.multivalue-form-control', inputs: { FieldName: 'Custom.TestPhase', Values: 'Qualification;Acceptance;Factory acceptance;EMC' } } },
  // The sample fixture's stage list (ado/sample.json): a multivalue control with no Values of its own, so its picklist applies.
  { isContribution: true, contribution: { contributionId: 'ms-devlabs.vsts-extensions-multivalue-control.multivalue-form-control', inputs: { FieldName: 'Sample.Stage' } } },
] }] }] }] };
const GOOD = { headerRow: 3, idColumn: 'Req ID', pairs: [
  { header: 'Title', field: 'System.Title', confidence: 'high', reason: 'Same name as the field.' },
  { header: 'Requirement', field: 'System.Description', confidence: 'medium', reason: 'Long requirement text, like the Description.' },
  { header: 'Verification Method', field: 'Custom.VerificationMethod', confidence: 'high', reason: 'Codes A, I, D and T.' },
  { header: 'Test Phase', field: 'Custom.TestPhase', confidence: 'high', reason: 'Same name as the field.' },
  { header: 'Verification Level', field: 'Custom.Level', confidence: 'high', reason: 'Values System, Subsystem and Unit.' },
] };
// The sample sheet (fixtures/vcrm/sample-multi.xlsx): its own layout; the Comments pair is a guess, kept for review (A7).
const SAMPLE_GOOD = { headerRow: 1, idColumn: 'Req No.', pairs: [
  { header: 'Requirement', field: 'System.Description', confidence: 'high', reason: 'Requirement text, like the Description.' },
  { header: 'Verification code', field: 'Sample.Method', confidence: 'high', reason: 'Method codes.' },
  { header: 'Verification stage', field: 'Sample.Stage', confidence: 'high', reason: 'Stage values.' },
  { header: 'Comments', field: 'System.Title', confidence: 'low', reason: 'Short text, perhaps a title.' },
] };
/**
 * The cell study (DEC-103), answered by a fixed rule: a line that is an allowed value (any case) or a known code is a
 * value, every other line a note to ignore. fixture-bad answers with a value outside the list, which must be rejected.
 */
function cellAnswer(chat) {
  const user = JSON.parse(chat.messages.find((m) => m.role === 'user').content);
  const lower = new Map(user.allowed.map((v) => [v.toLowerCase(), v]));
  return { cells: user.cells.map(({ id, text }) => {
    if (chat.model === 'fixture-bad') return { id, values: ['METHOD-Z'], notes: [], reason: 'Guess.' };
    const values = []; const notes = [];
    for (const line of text.split('\n').map((l) => l.trim()).filter(Boolean)) {
      const v = lower.get(line.toLowerCase()) ?? user.pairs[line];
      if (v) values.push(v); else notes.push({ text: line, treatment: 'ignore' });
    }
    return { id, values, notes, reason: values.length ? 'The code line is the value; the rest describes it.' : 'No value in this cell.' };
  }) };
}
const BAD = { headerRow: 3, idColumn: 'Verification Method', pairs: [
  { header: 'Title', field: 'Custom.Invented', confidence: 'high', reason: 'Guess.' },
  { header: 'Requirement', field: 'System.Description', confidence: 'high', reason: 'Long text.' },
  { header: 'Test Phase', field: 'System.Description', confidence: 'low', reason: 'Guess.' },
] };
function openWebUi(req, res, auth) {
  if (auth !== `Bearer ${owuiKey}`) return send(res, 401, { detail: 'Invalid API key' });
  let body = '';
  req.on('data', (c) => (body += c));
  req.on('end', () => {
    if (req.url === '/api/models') return send(res, 200, { data: [{ id: 'fixture-good' }, { id: 'fixture-bad' }] });
    if (req.url === '/api/_last') return send(res, 200, lastChat ?? {});
    if (req.url === '/api/chat/completions' && req.method === 'POST') {
      lastChat = JSON.parse(body || '{}');
      const system = lastChat.messages?.find((m) => m.role === 'system')?.content ?? '';
      const userText = lastChat.messages?.find((m) => m.role === 'user')?.content ?? '';
      const answer = system.startsWith('You read cells of a customer requirements spreadsheet') ? cellAnswer(lastChat)
        : lastChat.model === 'fixture-bad' ? BAD : userText.includes('Verification code') ? SAMPLE_GOOD : GOOD;
      return send(res, 200, { choices: [{ message: { role: 'assistant', content: '```json\n' + JSON.stringify(answer) + '\n```' } }] });
    }
    return send(res, 404, { detail: 'Not found' });
  });
}

http
  .createServer((req, res) => {
    const auth = req.headers.authorization ?? '';
    if (req.url.startsWith('/api/')) {
      // DEC-097: the page calls Open WebUI directly, as with Open WebUI's CORS_ALLOW_ORIGIN set to the page's origin.
      if (req.headers.origin) {
        res.setHeader('Access-Control-Allow-Origin', req.headers.origin);
        res.setHeader('Vary', 'Origin');
        res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type');
        res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
      }
      if (req.method === 'OPTIONS') { res.writeHead(204); return res.end(); }
      return openWebUi(req, res, auth);
    }
    const pat = auth.startsWith('Basic ') ? Buffer.from(auth.slice(6), 'base64').toString().split(':').slice(1).join(':') : '';
    if (pat !== PAT) return send(res, 203, '<html><body>Sign in</body></html>', 'text/html');

    const url = new URL(req.url, 'http://stub');
    const p = decodeURIComponent(url.pathname);
    let body = '';
    req.on('data', (c) => (body += c));
    req.on('end', () => {
      if (p === '/_stub/outage' && req.method === 'POST') {
        outage = !!JSON.parse(body || '{}').on;
        return send(res, 204, '');
      }
      if (outage && !p.startsWith('/_stub/')) return send(res, 502, 'Bad Gateway', 'text/plain');
      if (p === `${C}/_apis/connectionData`) return send(res, 200, { authenticatedUser: { providerDisplayName: 'Stub User' } });
      // Test hooks: put the fixture items back; make one item change "behind the user's back"; read the history notes.
      if (p === '/_stub/reset' && req.method === 'POST') {
        for (const i of readable) if (pristine.has(i.id)) i.fields = structuredClone(pristine.get(i.id));
        history.clear();
        owuiKey = OWUI_KEY;
        manifest = null;
        rules = [];
        fieldFlags = {};
        patchLog = [];
        outage = false;
        faults = noFaults();
        return send(res, 204, '');
      }
      if (p === '/_stub/faults' && req.method === 'POST') {
        faults = { ...noFaults(), ...JSON.parse(body || '{}') };
        return send(res, 204, '');
      }
      if (p === '/_stub/owui-key' && req.method === 'POST') {
        owuiKey = JSON.parse(body || '{}').key || OWUI_KEY;
        return send(res, 204, '');
      }
      if (p.startsWith('/_stub/bump/') && req.method === 'POST') {
        const hit = readable.find((i) => i.id === Number(p.slice('/_stub/bump/'.length)));
        if (!hit) return send(res, 404, {});
        hit.fields['System.Rev'] = (hit.fields['System.Rev'] ?? 1) + 1;
        return send(res, 200, withRev(hit));
      }
      if (p.startsWith('/_stub/history/')) return send(res, 200, history.get(Number(p.slice('/_stub/history/'.length))) ?? []);
      if (p === DOCS && req.method === 'DELETE') {
        docs.clear(); // test reset
        return send(res, 204, '');
      }
      if (p.startsWith(`${DOCS}/`) && req.method === 'GET') {
        const d = docs.get(p.slice(DOCS.length + 1));
        return d ? send(res, 200, d) : send(res, 404, { message: 'DocumentDoesNotExistException' });
      }
      if (p === DOCS && (req.method === 'POST' || req.method === 'PATCH')) {
        if (faults.docSaveFail > 0) {
          faults.docSaveFail--;
          return send(res, 502, 'Bad Gateway', 'text/plain');
        }
        const doc = JSON.parse(body || '{}');
        const cur = docs.get(doc.id);
        if (req.method === 'POST' && cur) return send(res, 409, { message: 'DocumentExistsException' });
        if (req.method === 'PATCH' && (!cur || String(cur.__etag) !== String(doc.__etag))) return send(res, 409, { message: 'InvalidDocumentVersionException' });
        const saved = { ...doc, __etag: (cur?.__etag ?? 0) + 1 };
        docs.set(doc.id, saved);
        return send(res, 200, saved);
      }
      if (p === `${C}/_apis/projects`) return send(res, 200, { count: 2, value: [{ id: 'proj-1', name: 'Falcon' }, { id: 'proj-2', name: 'Empty example' }] });
      if (p === `${C}/_apis/projects/Falcon`) return send(res, 200, { id: 'proj-1', name: 'Falcon' });
      if (p === '/_stub/patches') {
        if (req.method === 'DELETE') patchLog = [];
        return req.method === 'DELETE' ? send(res, 204, '') : send(res, 200, patchLog);
      }
      if (p === '/_stub/rules' && req.method === 'POST') {
        rules = JSON.parse(body || '[]');
        return send(res, 204, '');
      }
      if (p === '/_stub/field-flags' && req.method === 'POST') {
        fieldFlags = JSON.parse(body || '{}');
        return send(res, 204, '');
      }
      if (p === '/_stub/manifest' && req.method === 'POST') {
        manifest = JSON.parse(body || 'null');
        return send(res, 204, '');
      }
      // Project properties: the process, and the cascade manifest when one is set (DEC-098).
      if (p === `${C}/_apis/projects/proj-1/properties`) {
        const keys = url.searchParams.get('keys')?.split(',');
        const all = [{ name: 'System.ProcessTemplateType', value: 'proc-falcon' }, ...(manifest ? [{ name: 'Elisra.CascadeManifest', value: JSON.stringify(manifest) }] : [])];
        return send(res, 200, { count: all.length, value: keys ? all.filter((x) => keys.includes(x.name)) : all });
      }
      if (p.startsWith(`${C}/_apis/projects/`)) return send(res, 404, { message: 'TF200016: The project does not exist.' });
      // A picklist's items, as ADO's processes/lists route returns them: the fixture field's own list.
      if (p.startsWith(`${C}/_apis/work/processes/lists/`)) {
        const id = p.slice(`${C}/_apis/work/processes/lists/`.length);
        for (const f of fixtures) for (const def of Object.values(f.fields)) if (def.picklistId === id) return send(res, 200, { id, items: f.allowedValues[def.referenceName] ?? [], isSuggested: !!def.isPicklistSuggested });
        return send(res, 404, { message: 'VS402814: The list does not exist.' });
      }
      if (p === `${C}/_apis/work/processes/proc-falcon`) return send(res, 200, { name: 'Falcon process', customizationType: 'inherited' });
      if (p === `${C}/_apis/work/processes/proc-falcon/workitemtypes`) return send(res, 200, { value: [{ name: 'Requirement', referenceName: 'FalconProcess.Requirement' }] });
      if (p === `${C}/_apis/work/processes/proc-falcon/workItemTypes/FalconProcess.Requirement/layout`) return send(res, 200, LAYOUT);
      // The project's query tree, as ADO returns it with $depth=2: deeper folders come without children.
      if (p === `${C}/Falcon/_apis/wit/queries`) {
        const shared = [
          ...fixtures.map((fx) => ({ id: fx.query.id, name: fx.query.name, path: fx.query.path, isFolder: false, queryType: fx.query.queryType })),
          { id: 'f-probe', name: 'Probe', path: 'Shared Queries/Probe', isFolder: true, hasChildren: true, children: [
            { id: 'f-probe-deep', name: 'Deep', path: 'Shared Queries/Probe/Deep', isFolder: true, hasChildren: true },
          ] },
        ];
        return send(res, 200, { count: 2, value: [
          { id: 'f-my', name: 'My Queries', path: 'My Queries', isFolder: true, hasChildren: false },
          { id: 'f-shared', name: 'Shared Queries', path: 'Shared Queries', isFolder: true, hasChildren: true, children: shared },
        ] });
      }
      if (p === `${C}/Falcon/_apis/wit/queries/f-probe-deep`) {
        return send(res, 200, { id: 'f-probe-deep', name: 'Deep', path: 'Shared Queries/Probe/Deep', isFolder: true, hasChildren: true, children: [
          { id: 'q-1', name: 'VCRM', path: 'Shared Queries/Probe/Deep/VCRM (probe)', isFolder: false, queryType: 'tree' },
        ] });
      }
      if (p === `${C}/Falcon/_apis/wit/fields`) {
        // Reference names are unique regardless of case in ADO: the fixture's field wins over a base one differing only in case.
        const fx = new Set(fixtures.flatMap((f) => Object.keys(f.fields)));
        const list = Object.values(fields).filter((f) => fx.has(f.referenceName) || ![...fx].some((r) => r.toLowerCase() === f.referenceName.toLowerCase()));
        return send(res, 200, { count: list.length, value: list });
      }
      if (p.startsWith(`${C}/Falcon/_apis/wit/queries/`)) {
        const path = p.slice(`${C}/Falcon/_apis/wit/queries/`.length);
        if (path === 'Shared Queries/VCRM') return send(res, 200, { id: 'q-1', name: 'VCRM', path: 'Shared Queries/VCRM', queryType: 'tree', columns });
        if (path === 'Shared Queries/VCRM edge') return send(res, 200, { id: 'q-2', name: 'VCRM edge', path, queryType: 'flat', columns });
        if (path === 'Shared Queries/VCRM capped') return send(res, 200, { id: 'q-3', name: 'VCRM capped', path, queryType: 'flat', columns });
        const fx = fixtures.find((f) => f.query.path === path || f.query.id === path);
        if (fx) return send(res, 200, fx.query);
        return send(res, 404, { message: 'TF401243: The query does not exist.' });
      }
      if (p === `${C}/Falcon/_apis/wit/wiql/q-1`)
        return send(res, 200, {
          queryType: 'tree',
          workItemRelations: [
            { rel: null, source: null, target: { id: 1 } },
            { rel: 'System.LinkTypes.Hierarchy-Forward', source: { id: 1 }, target: { id: 2 } },
            { rel: 'System.LinkTypes.Hierarchy-Forward', source: { id: 1 }, target: { id: 3 } },
          ],
        });
      const fxRun = fixtures.find((f) => p === `${C}/${f.project}/_apis/wit/wiql/${f.query.id}`);
      if (fxRun) {
        if (faults.queryFail > 0) {
          faults.queryFail--;
          return send(res, 502, 'Bad Gateway', 'text/plain');
        }
        const top = Number(url.searchParams.get('$top') ?? 20000);
        return send(res, 200, { queryType: 'flat', workItems: fxRun.items.slice(0, top).map((i) => ({ id: i.id })) });
      }
      if (p === `${C}/Falcon/_apis/wit/wiql/q-2`) return send(res, 200, { queryType: 'flat', workItems: [1, 2, 3, 4, 5].map((id) => ({ id })) });
      if (p === `${C}/Falcon/_apis/wit/wiql/q-3`) {
        const top = Number(url.searchParams.get('$top') ?? 20000);
        return send(res, 200, { queryType: 'flat', workItems: [1, 2, 3].slice(0, top).map((id) => ({ id })) });
      }
      if (p === `${C}/_apis/wit/workitemsbatch` && req.method === 'POST') {
        const ids = JSON.parse(body || '{}').ids ?? [];
        if (ids.includes(5) && !batchWithItem5Failed) {
          batchWithItem5Failed = true;
          return send(res, 500, { message: 'stub-ado: transient batch failure' });
        }
        // errorPolicy Omit: unreadable items come back as null.
        return send(res, 200, { value: ids.map((id) => (faults.unread.includes(id) ? null : readable.find((i) => i.id === id) ?? null)) });
      }
      if (p.startsWith(`${C}/_apis/wit/workitems/`) && req.method === 'GET') {
        const id = Number(p.slice(`${C}/_apis/wit/workitems/`.length));
        const hit = faults.unread.includes(id) ? undefined : readable.find((i) => i.id === id);
        return hit ? send(res, 200, withRev(hit)) : send(res, 404, { message: `TF401232: Work item ${id} does not exist, or you do not have permissions to read it.` });
      }
      // A JSON Patch update, as ADO applies it: "test /rev" first; a mismatch writes nothing.
      if (p.startsWith(`${C}/_apis/wit/workitems/`) && req.method === 'PATCH') {
        const id = Number(p.slice(`${C}/_apis/wit/workitems/`.length));
        patchLog.push({ id, validateOnly: url.searchParams.get('validateOnly') === 'true' });
        const hit = readable.find((i) => i.id === id);
        if (!hit) return send(res, 404, { message: `TF401232: Work item ${id} does not exist, or you do not have permissions to read it.` });
        if (!(req.headers['content-type'] ?? '').includes('application/json-patch+json')) return send(res, 415, { message: 'Use application/json-patch+json.' });
        const ops = JSON.parse(body || '[]');
        const test = ops.find((o) => o.op === 'test' && o.path === '/rev');
        if (test && test.value !== (hit.fields['System.Rev'] ?? 1)) return send(res, 409, { message: `VS403351: The work item ${id} has changed since revision ${test.value}.` });
        // The rules, on the item as the patch would leave it (DEC-100). validateOnly=true checks without saving.
        const after = { ...hit.fields };
        for (const o of ops) if (o.op === 'add' || o.op === 'replace') after[o.path.replace('/fields/', '')] = o.value;
        for (const o of ops) {
          const f = o.path.replace('/fields/', '');
          if ((o.op === 'add' || o.op === 'replace') && fieldFlags[f]?.readOnly) return send(res, 400, ruleError(f, fields[f]?.name ?? f, 'ReadOnly'));
        }
        for (const r of rules) {
          if (r.workItems && !r.workItems.includes(id)) continue;
          if (String(after[r.field] ?? '').trim() === '') return send(res, 400, ruleError(r.field, r.name ?? fields[r.field]?.name ?? r.field, 'Required, InvalidEmpty'));
        }
        if (url.searchParams.get('validateOnly') === 'true') {
          const answer = () => send(res, 200, withRev({ ...hit, fields: after }));
          return faults.checkDelay ? void setTimeout(answer, faults.checkDelay) : answer();
        }
        for (const o of ops) {
          if (o.op !== 'add' && o.op !== 'replace') continue;
          const f = o.path.replace('/fields/', '');
          if (f === 'System.History') history.set(id, [...(history.get(id) ?? []), o.value]);
          else hit.fields[f] = o.value;
        }
        hit.fields['System.Rev'] = (hit.fields['System.Rev'] ?? 1) + 1;
        hit.fields['System.ChangedDate'] = new Date().toISOString();
        if (faults.ackLost.includes(id)) {
          faults.ackLost = faults.ackLost.filter((x) => x !== id);
          return send(res, 504, 'Gateway Timeout', 'text/plain');
        }
        return send(res, 200, withRev(hit));
      }
      if (p.startsWith(`${C}/_apis/wit/fields/`)) {
        const f = fields[p.slice(`${C}/_apis/wit/fields/`.length)];
        return f ? send(res, 200, withFlags(f)) : send(res, 404, { message: 'TF51535: Cannot find field.' });
      }
      if (p === `${C}/Falcon/_apis/wit/workitemtypes/Requirement/fields`) {
        // With $expand=allowedValues, picklist fields carry their allowed values, as ADO returns them.
        const allowed = Object.assign({}, ...fixtures.map((f) => f.allowedValues ?? {}));
        const expand = url.searchParams.get('$expand') === 'allowedValues';
        return send(res, 200, { value: Object.values(fields).map((f) => ({ ...f, ...(expand && allowed[f.referenceName] ? { allowedValues: allowed[f.referenceName] } : {}), ...(fieldFlags[f.referenceName]?.alwaysRequired ? { alwaysRequired: true } : {}) })) });
      }
      if (p === `${C}/Falcon/_apis/wit/wiql` && req.method === 'POST') {
        const q = JSON.parse(body || '{}').query ?? '';
        // Filled-field queries ("[X] <> ''") match 2 of the 3 items; the plain type query matches all 3.
        const n = q.includes("<> ''") ? 2 : 3;
        return send(res, 200, { workItems: items.slice(0, n).map((i) => ({ id: i.id })) });
      }
      return send(res, 404, { message: `stub-ado: no route for ${req.method} ${p}` });
    });
  })
  .listen(PORT, function () {
    console.log(`stub-ado listening on :${this.address().port} (collection ${C}, project Falcon)`);
  });
