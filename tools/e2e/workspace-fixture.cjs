// End to end on the fixtures, in a real browser (standalone mode):
// sign in through the relay to the stub ADO, read the fixture query, upload
// the fixture workbook, pair the remaining column and the values, compare,
// and check the ledger against the intended statuses. Also takes the gate's
// screenshots, runs axe, and checks the keyboard model and narrow widths.
// Needs: stub ADO on :8090, relay on :8787, web on :5175 (see README).
// Usage: node tools/e2e/workspace-fixture.cjs <out-dir> <axe.min.js>
const { chromium } = require('/Users/EdenZviSchwartz/Repos/Projects/elisradevops/node_modules/playwright');
const fs = require('fs');
const path = require('path');
const XLSX = require('xlsx');

const [OUT, AXE_PATH] = process.argv.slice(2);
const AXE = fs.readFileSync(AXE_PATH, 'utf8');
const FIX = path.join(__dirname, '../../fixtures');
const expected = JSON.parse(fs.readFileSync(path.join(FIX, 'expected/falcon-rev-c.json'), 'utf8'));
fs.mkdirSync(OUT, { recursive: true });
const log = [];
const ok = (name, pass, detail = '') => log.push(`${pass ? 'PASS' : 'FAIL'} ${name}${detail ? ': ' + detail : ''}`);

async function setUp(browser, { scheme = 'light', width = 1440, height = 900 } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height }, colorScheme: scheme });
  const p = await ctx.newPage();
  p.errors = [];
  p.on('pageerror', (e) => p.errors.push(e.message));
  p.on('console', (m) => m.type() === 'error' && p.errors.push(m.text()));
  await p.goto('http://localhost:5175/');
  await p.getByLabel('Relay URL').fill('http://localhost:8787');
  await p.getByLabel('Collection URL').fill('http://localhost:8090/DefaultCollection');
  await p.getByLabel('Project').fill('Falcon');
  await p.getByLabel('Personal access token').fill('stub-pat');
  await p.getByRole('button', { name: /connect|sign in/i }).click();
  await p.waitForSelector('#query-ref');
  return p;
}

const QUERY_LINK = 'http://localhost:8090/DefaultCollection/Falcon/_queries/query/b7a1f0c2-3d4e-4f56-8a9b-0c1d2e3f4a5b/';

async function fillSetup(p, ref = 'Shared Queries/VCRM Falcon') {
  await p.fill('#query-ref', ref);
  await p.getByRole('button', { name: 'Read the query' }).click();
  await p.waitForSelector('#id-field');
  await p.setInputFiles('#vcrm-file', path.join(FIX, 'vcrm/falcon-rev-c.xlsx'));
  await p.waitForSelector('#header-row');
}

async function compare(p) {
  await p.selectOption('[id="pair-Requirement"]', 'System.Description');
  for (const [field, map] of Object.entries(expected.dictionary)) for (const [v, to] of Object.entries(map)) await p.selectOption(`[id="val-${field}-${v}"]`, to);
  await p.getByRole('button', { name: 'Compare' }).click();
  await p.waitForSelector('[data-key]');
}

// The stub's saved-setup documents (DEC-081): reset before the run; "someone else" saves through it.
const DOCS = 'http://localhost:8090/DefaultCollection/_apis/ExtensionManagement/InstalledExtensions/elisradevops/ado-vcrm-sync/Data/Scopes/Default/Current/Collections/setups/Documents';
const STUB_AUTH = { Authorization: `Basic ${Buffer.from(':stub-pat').toString('base64')}`, 'Content-Type': 'application/json' };
const SETUP_DOC = `${DOCS}/setup-proj-1`;

const axe = async (p, label) => {
  await p.addScriptTag({ content: AXE });
  const v = await p.evaluate(async () => (await window.axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa', 'best-practice'] })).violations.map((x) => `${x.id} (${x.nodes.length}): ${x.help}`));
  ok(`R-39/R-25 axe ${label}`, v.length === 0, v.length ? v.join(' | ') : '0 violations');
};

(async () => {
  const browser = await chromium.launch();
  await fetch(DOCS, { method: 'DELETE', headers: STUB_AUTH });
  await fetch('http://localhost:8090/_stub/reset', { method: 'POST', headers: STUB_AUTH }); // work items as in the fixture

  // The flow, with the suggestions checked on the way
  const p = await setUp(browser);
  await axe(p, 'setup, empty');
  await p.screenshot({ path: `${OUT}/setup-empty.png` });
  await p.fill('#query-ref', 'Shared Queries/No such query');
  await p.getByRole('button', { name: 'Read the query' }).click();
  const qerr = await p.locator('[role="alert"]').first().textContent();
  ok('A query that does not exist gets a plain cause and fix', qerr.startsWith('The query was not found in this project.') && qerr.includes('(404 TF401243)'), qerr);
  p.errors = p.errors.filter((e) => !e.includes('404')); // the browser logs the deliberate 404 above
  await p.setInputFiles('#vcrm-file', { name: 'empty.xlsx', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', buffer: Buffer.alloc(0) });
  const ferr = await p.locator('.step [role="alert"]').last().textContent();
  ok('An empty file is refused with a plain message', ferr === "empty.xlsx is empty. Choose the customer's VCRM file.", ferr);
  await fillSetup(p, QUERY_LINK);
  ok('The query can be given as a link copied from the browser', (await p.locator('#query-status').textContent()).startsWith('VCRM Falcon'));
  ok('Setup names query columns no customer column is paired with', (await p.locator('.step').filter({ has: p.locator('h2', { hasText: /^Columns$/ }) }).textContent()).includes('Not compared, no customer column paired: Description.'));
  ok('Query read: work items and the Customer ID field', (await p.locator('#id-field').inputValue()) === 'Custom.CustomerID', await p.locator('#query-status').textContent());
  ok('Header row suggested under the title banner', (await p.inputValue('#header-row')) === '3');
  ok('Customer ID column suggested', (await p.inputValue('#id-column')) === 'Req ID');
  const suggested = {};
  for (const h of ['Title', 'Verification Method', 'Test Phase', 'Verification Level', 'Requirement']) suggested[h] = await p.inputValue(`[id="pair-${h}"]`);
  ok('Column pairs suggested by name; Requirement left for the PM', suggested.Title === 'System.Title' && suggested['Verification Method'] === 'Custom.VerificationMethod' && suggested['Test Phase'] === 'Custom.TestPhase' && suggested['Verification Level'] === 'Custom.Level' && suggested.Requirement === '', JSON.stringify(suggested));
  const pending = await p.locator('.value-code').allTextContents();
  ok('Values card lists the codes that need a pair, with row counts', pending.some((t) => t.startsWith('T ·')) && pending.some((t) => t.startsWith('Sim ·')) && pending.some((t) => t.startsWith('QT ·')), pending.join(', '));
  await p.screenshot({ path: `${OUT}/setup-filled.png`, fullPage: true });
  await axe(p, 'setup, filled');
  await compare(p);

  // The ledger against the intended statuses
  const statuses = await p.evaluate(() => Object.fromEntries([...document.querySelectorAll('[data-key]')].map((r) => [r.getAttribute('data-key'), r.querySelector('.pill')?.textContent])));
  const label = { matches: 'Matches', differs: 'Differs', customer: 'Customer only', tfs: 'TFS only', exception: 'Exception' };
  const seen = Object.keys(statuses).length;
  await p.locator('#view').evaluate((el) => (el.scrollTop = 10000));
  await p.waitForTimeout(200);
  Object.assign(statuses, await p.evaluate(() => Object.fromEntries([...document.querySelectorAll('[data-key]')].map((r) => [r.getAttribute('data-key'), r.querySelector('.pill')?.textContent]))));
  await p.locator('#view').evaluate((el) => (el.scrollTop = 0));
  const wrong = Object.entries(expected.statuses).filter(([id, s]) => statuses[id] !== label[s]).map(([id, s]) => `${id}: ${statuses[id]} (want ${label[s]})`);
  ok('Every Customer ID shows its intended status in the ledger', wrong.length === 0, wrong.join('; ') || `${Object.keys(expected.statuses).length} checked (${seen} rows on first screen)`);
  const tab = async (f) => (await p.locator(`[data-filter="${f}"] .cnt`).textContent()).trim();
  ok('Tab counts', (await tab('matches')) === '16' && (await tab('differs')) === '5' && (await tab('customer')) === '3' && (await tab('tfs')) === '3' && (await tab('exception')) === '4', ['matches', 'differs', 'customer', 'tfs', 'exception'].map((f) => f).join(','));
  ok('Run note for the work item without a Customer ID (DEC-048)', (await p.locator('.callout.info').allTextContents()).join(' ').includes('no Customer ID'));
  await p.locator('[data-key="FAL-2.1"]').click();
  await p.waitForTimeout(300);
  ok('Inspector shows the word diff for a changed description', (await p.locator('#insp mark.del').count()) > 0 && (await p.locator('#insp mark.add').count()) > 0);
  ok('Inspector shows the revision the comparison read', /Revision \d+, 2026-11-\d{2} \d{2}:\d{2}/.test(await p.locator('#insp .meta').textContent()));
  ok('Inspector explains values equal through a value pair', (await p.locator('#insp').textContent()).includes('Equal through your value pairs: D = Demonstration.'));
  const layout = await p.evaluate(() => { const v = document.getElementById('view'); const i = document.getElementById('insp').getBoundingClientRect(); return { pageScroll: document.documentElement.scrollHeight - document.documentElement.clientHeight, ledgerScrolls: v.scrollHeight > v.clientHeight, inspFits: i.bottom <= innerHeight, firstRowTop: Math.round(v.getBoundingClientRect().top) }; });
  ok('The page stays put; the ledger scrolls inside its panel and the inspector fits the window', layout.pageScroll <= 0 && layout.ledgerScrolls && layout.inspFits, JSON.stringify(layout));
  await p.screenshot({ path: `${OUT}/ledger-light-1440.png` });
  const [dl] = await Promise.all([p.waitForEvent('download'), p.getByRole('button', { name: 'Export to Excel' }).click()]);
  const file = `${OUT}/${dl.suggestedFilename()}`;
  await dl.saveAs(file);
  const wb = XLSX.read(fs.readFileSync(file));
  const sum = XLSX.utils.sheet_to_json(wb.Sheets.Summary, { header: 1 });
  const cnt = (l) => sum.find((r) => r[0] === l)?.[1];
  ok('Export to Excel downloads the report with the four sheets and the screen counts (OUT-2, DEC-039)', /^vcrm-comparison-falcon-rev-c-\d{4}-\d{2}-\d{2}\.xlsx$/.test(dl.suggestedFilename()) && wb.SheetNames.join('|') === 'Summary|Differences|One side only|Exceptions' && cnt('≠ Differs') === 5 && cnt('Matches') === 16 && cnt('Total') === 31, `${dl.suggestedFilename()}: ${wb.SheetNames.join(', ')}`);
  await axe(p, 'ledger light');
  await p.fill('#q', 'FAL-2.3');
  await p.locator('[data-key="FAL-2.3"]').click();
  const tpDel = await p.locator('#insp section[aria-label="Test Phase"] mark.del').allTextContents();
  ok('Test Phase is diffed after the dictionary: only the lost value is marked', tpDel.length === 1 && tpDel[0].endsWith('(ATP)') && (await p.locator('#insp section[aria-label="Test Phase"]').textContent()).includes('Qualification (QT)'), tpDel.join(' | '));
  await p.fill('#q', 'FAL-5.1');
  await p.locator('[data-key="FAL-5.1"]').click();
  ok('Hidden row is compared and marked (DEC-049)', (await p.locator('[data-key="FAL-5.1"] .is-hidden').count()) === 1);
  await p.fill('#q', 'FAL-4.1');
  await p.locator('[data-key="FAL-4.1"]').click();
  ok('The exception names the field, not its reference name', (await p.locator('#insp .callout.warn').first().textContent()).includes('for Verification Method.'));
  await p.selectOption('[id="pair-from-Custom.VerificationMethod-Sim"]', 'Test');
  await p.getByRole('button', { name: 'Add pair and compare again' }).click();
  await p.waitForFunction(() => document.querySelector('[data-key="FAL-4.1"] .pill')?.textContent === 'Matches');
  ok('Pairing a value from the inspector compares again: FAL-4.1 now matches (task 9)', (await tab('exception')) === '3' && (await tab('matches')) === '17', `exceptions ${await tab('exception')}, matches ${await tab('matches')}`);
  await p.fill('#q', '');

  // Keyboard
  await p.locator('[data-key] >> nth=0').click();
  await p.keyboard.press('ArrowDown');
  const k1 = await p.evaluate(() => document.activeElement.closest('[data-key]')?.getAttribute('data-key'));
  await p.keyboard.press('j');
  const k2 = await p.evaluate(() => document.activeElement.closest('[data-key]')?.getAttribute('data-key'));
  await p.keyboard.press('k');
  const k3 = await p.evaluate(() => document.activeElement.closest('[data-key]')?.getAttribute('data-key'));
  ok('Arrows and j/k move between rows', !!k1 && k1 !== k2 && k3 === k1, `${k1} -> ${k2} -> ${k3}`);
  await p.keyboard.press('Enter');
  ok('Enter focuses the inspector heading', await p.evaluate(() => document.activeElement.id === 'insp-title'));
  await p.keyboard.press('Escape');
  await p.waitForTimeout(100);
  ok('Escape returns to the row', await p.evaluate(() => !!document.activeElement.closest('[data-key]')));
  await p.keyboard.press('/');
  ok('/ focuses search', await p.evaluate(() => document.activeElement.id === 'q'));
  await p.locator('[data-filter="differs"]').click();
  ok('Filter Differs shows only Differs rows', await p.evaluate(() => [...document.querySelectorAll('[data-key] .pill')].every((s) => s.textContent === 'Differs')));
  await p.locator('[data-filter="all"]').click();
  await p.selectOption('#field-filter', 'Custom.TestPhase');
  const fkeys = await p.$$eval('[data-key]', (es) => es.map((e) => e.dataset.key));
  const [fdl] = await Promise.all([p.waitForEvent('download'), p.getByRole('button', { name: /^Export 1 shown to Excel$/ }).click()]);
  const fwb = XLSX.read(fs.readFileSync(await fdl.path()));
  const fsum = XLSX.utils.sheet_to_json(fwb.Sheets.Summary, { header: 1 });
  const fdiff = XLSX.utils.sheet_to_json(fwb.Sheets.Differences, { header: 1 }).slice(1).map((r) => r[0]);
  ok('Filter by changed field; the export holds only the rows shown and names the filter', fkeys.join() === 'FAL-2.3' && fdiff.join() === 'FAL-2.3' && fsum.some((r) => r[0] === 'Filter' && r[1] === 'changed field Test Phase'), `${fkeys.join()} / ${fdiff.join()}`);
  await p.selectOption('#field-filter', '');
  await p.waitForSelector('#save-note');
  ok('Compare saves the setup for the ADO project (DEC-081, DEC-082)', (await p.locator('#save-note').textContent()).includes('Setup saved for Falcon'));

  // Updating TFS (DEC-084, DEC-085): one item from the inspector, then all Differs; FAL-2.4 changes behind our back.
  await p.fill('#q', 'FAL-2.1');
  await p.locator('[data-key="FAL-2.1"]').click();
  ok('The inspector offers the update with the value TFS will get', (await p.locator('.update-box').textContent()).includes('Description: The system shall store the last 200 events in memory within 5 seconds.'));
  await p.getByRole('button', { name: /^Update 1 field in TFS/ }).click();
  await p.waitForSelector('dialog[open]');
  await p.waitForTimeout(300);
  await axe(p, 'confirmation dialog');
  await p.screenshot({ path: `${OUT}/update-confirm.png` });
  await p.keyboard.press('Escape');
  ok('Escape cancels the update; nothing is written', (await p.locator('dialog[open]').count()) === 0 && (await (await fetch('http://localhost:8090/_stub/history/51014', { headers: STUB_AUTH })).json()).length === 0);
  await p.fill('#q', '');
  await fetch('http://localhost:8090/_stub/bump/51017', { method: 'POST', headers: STUB_AUTH }); // someone edits FAL-2.4's work item
  await p.getByRole('button', { name: /^Update all 5 Differs in TFS/ }).click();
  await p.getByRole('button', { name: 'Update 5 work items', exact: true }).click();
  await p.waitForSelector('#update-results');
  const upd = await p.locator('#update-results').textContent();
  ok('Update all writes four and refuses the one changed after the comparison, per item', upd.includes('4 work items updated') && upd.includes('1 not updated') && upd.includes('51017') && upd.includes('changed in TFS after you compared'), upd.slice(0, 140));
  const w14 = await (await fetch('http://localhost:8090/DefaultCollection/_apis/wit/workitems/51014', { headers: STUB_AUTH })).json();
  const h14 = await (await fetch('http://localhost:8090/_stub/history/51014', { headers: STUB_AUTH })).json();
  const w16 = await (await fetch('http://localhost:8090/DefaultCollection/_apis/wit/workitems/51016', { headers: STUB_AUTH })).json();
  ok('TFS got TFS values (HTML, dictionary, ";") and a history note naming the file', w14.fields['System.Description'] === '<p>The system shall store the last 200 events in memory within 5 seconds.</p>' && w16.fields['Custom.TestPhase'] === 'Qualification;Acceptance' && h14[0]?.includes('falcon-rev-c.xlsx'), `${w16.fields['Custom.TestPhase']} | ${h14[0]}`);
  await p.screenshot({ path: `${OUT}/update-results.png` });
  await axe(p, 'update results');
  await p.getByRole('button', { name: 'Compare again' }).click();
  // Matching rows sort to the bottom of the (virtualized) ledger, so read the counts and search for the rows.
  await p.waitForFunction(() => document.querySelector('[data-filter="differs"] .cnt')?.textContent.trim() === '1');
  await p.fill('#q', 'FAL-2.1');
  const after21 = await p.locator('[data-key="FAL-2.1"] .pill').textContent();
  await p.fill('#q', 'FAL-2.4');
  const after24 = await p.locator('[data-key="FAL-2.4"] .pill').textContent();
  await p.fill('#q', '');
  ok('Compare again reads TFS anew: updated items match, the refused one still differs', after21 === 'Matches' && after24 === 'Differs', `FAL-2.1 ${after21}, FAL-2.4 ${after24}`);
  await p.getByRole('button', { name: 'Change setup' }).click();
  ok('Change setup reopens the setup with its choices kept', (await p.inputValue('#query-ref')) === QUERY_LINK && (await p.inputValue('[id="pair-Requirement"]')) === 'System.Description');
  // Expected: the 409 from the update refused on purpose (FAL-2.4 changed behind our back).
  p.errors = p.errors.filter((e) => !e.includes('status of 409'));
  ok('No console or page errors (light flow)', p.errors.length === 0, p.errors.slice(0, 3).join(' | ') || 'none');

  // Someone else saves; this session's next save is refused, then saved knowingly.
  const theirs = await (await fetch(SETUP_DOC, { headers: STUB_AUTH })).json();
  await fetch(DOCS, { method: 'PATCH', headers: STUB_AUTH, body: JSON.stringify({ ...theirs, queryRef: 'Shared Queries/Theirs' }) });
  await p.getByRole('button', { name: /^Compare/ }).click();
  await p.waitForSelector('#save-note');
  ok('A save over someone else\'s newer save is refused, not overwritten', (await p.locator('#save-note').textContent()).includes('changed by someone else'));
  await p.getByRole('button', { name: 'Save mine anyway' }).click();
  await p.waitForFunction(() => document.getElementById('save-note')?.textContent.includes('Setup saved'));
  ok('"Save mine anyway" saves over it knowingly', (await (await fetch(SETUP_DOC, { headers: STUB_AUTH })).json()).queryRef === QUERY_LINK);
  await p.context().close();

  // A new session loads the saved setup: query, column pairs and value pairs come back without choosing them again.
  const n2 = await setUp(browser);
  await n2.waitForSelector('#saved-status');
  ok('A new session loads the saved setup', (await n2.locator('#saved-status').textContent()).startsWith('Loaded the saved setup for Falcon') && (await n2.inputValue('#query-ref')) === QUERY_LINK);
  await n2.getByRole('button', { name: 'Read the query' }).click();
  await n2.waitForSelector('#id-field');
  await n2.setInputFiles('#vcrm-file', path.join(FIX, 'vcrm/falcon-rev-c.xlsx'));
  await n2.waitForSelector('#header-row');
  const restored = { req: await n2.inputValue('[id="pair-Requirement"]'), t: await n2.inputValue('[id="val-Custom.VerificationMethod-T"]'), qt: await n2.inputValue('[id="val-Custom.TestPhase-QT"]') };
  ok('Saved column pairs and value pairs are applied to the file', restored.req === 'System.Description' && restored.t === expected.dictionary['Custom.VerificationMethod'].T && restored.qt === expected.dictionary['Custom.TestPhase'].QT, JSON.stringify(restored));
  await n2.context().close();

  // AI structure detection (task 5, DEC-083) against the stub's fake Open WebUI, on a clean saved setup.
  await fetch(DOCS, { method: 'DELETE', headers: STUB_AUTH });
  const ai = await setUp(browser);
  await fillSetup(ai);
  await ai.fill('#owui-key', 'wrong-key');
  await ai.getByRole('button', { name: 'Load models' }).click();
  await ai.waitForSelector('.ai-box [role="alert"]');
  ok('A rejected Open WebUI key gets a plain message', (await ai.locator('.ai-box [role="alert"]').textContent()).includes('did not accept the key'));
  await ai.fill('#owui-key', 'stub-owui-key');
  await ai.getByRole('button', { name: 'Load models' }).click();
  await ai.waitForSelector('#ai-model');
  await ai.selectOption('#ai-model', 'fixture-bad');
  await ai.getByRole('button', { name: 'Ask AI' }).click();
  await ai.waitForSelector('#ai-result');
  const bad = await ai.locator('#ai-result').textContent();
  ok('A bad answer is caught: wrong ID column, invented field and a field used twice are not used, nothing is applied', bad.includes('repeats too many values') && bad.includes('not a field in this query') && bad.includes('another column already has') && (await ai.inputValue('[id="pair-Requirement"]')) === '', bad.slice(0, 160));
  await ai.getByRole('button', { name: 'Dismiss' }).click();
  await ai.selectOption('#ai-model', 'fixture-good');
  await ai.getByRole('button', { name: 'Ask AI' }).click();
  await ai.waitForSelector('#ai-result');
  await axe(ai, 'setup with AI suggestions');
  await ai.getByRole('button', { name: 'Apply these suggestions' }).click();
  ok('Good suggestions apply: header row, ID column and the Requirement pair', (await ai.inputValue('#header-row')) === '3' && (await ai.inputValue('#id-column')) === 'Req ID' && (await ai.inputValue('[id="pair-Requirement"]')) === 'System.Description');
  const sent = await (await fetch('http://localhost:8090/api/_last', { headers: { Authorization: 'Bearer stub-owui-key' } })).json();
  const user = JSON.parse(sent.messages.find((m) => m.role === 'user').content);
  ok('Only the header rows and 10 sample rows are sent, never the whole file (DEC-083)', user.topRows.length === 13 && user.topRows.at(-1).row === 13 && !JSON.stringify(sent).includes('FAL-5.3.'), `${user.topRows.length} rows, last row ${user.topRows.at(-1).row}`);
  // Expected: 404 for "no setup saved yet" (the DELETE above) and 401 for the wrong key sent on purpose.
  ok('No console or page errors (AI)', ai.errors.filter((e) => !/status of (401|404)/.test(e)).length === 0, ai.errors.slice(0, 3).join(' | ') || 'none');
  await ai.context().close();

  // Dark, and the minimum width, on the fixture as generated (the update above changed some items).
  await fetch('http://localhost:8090/_stub/reset', { method: 'POST', headers: STUB_AUTH });
  for (const [scheme, width] of [['dark', 1440], ['light', 1024], ['dark', 1024]]) {
    const d = await setUp(browser, { scheme, width });
    await fillSetup(d);
    await compare(d);
    await d.locator('[data-key="FAL-2.1"]').click();
    await d.waitForTimeout(300);
    const of = await d.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    ok(`R-03 no page overflow ${scheme} ${width}`, of <= 0, `${of}px`);
    await d.screenshot({ path: `${OUT}/ledger-${scheme}-${width}.png` });
    if (width === 1440) await axe(d, `ledger ${scheme}`);
    await d.context().close();
  }
  const n = await setUp(browser, { width: 900 });
  await fillSetup(n);
  await compare(n);
  await n.locator('[data-key] >> nth=1').click();
  const st = await n.evaluate(() => { const i = document.getElementById('insp').getBoundingClientRect(); const v = document.getElementById('view').getBoundingClientRect(); return { inspBelow: i.top >= v.bottom - 1, overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth }; });
  ok('Below 1,024 px: inspector stacks, no page overflow', st.inspBelow && st.overflow <= 0, JSON.stringify(st));
  await n.context().close();

  await browser.close();
  fs.writeFileSync(`${OUT}/click-through.txt`, log.join('\n') + '\n');
  console.log(log.join('\n'));
})().catch((e) => {
  console.error(log.join('\n'));
  console.error('RUN FAILED:', e);
  process.exit(1);
});
