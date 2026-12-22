// End to end on the fixtures, in a real browser (standalone mode):
// sign in through the relay to the stub ADO, read the fixture query, upload
// the fixture workbook, pair the remaining column and the values, compare,
// and check the ledger against the intended statuses. Also takes the gate's
// screenshots, runs axe, and checks the keyboard model and narrow widths.
// Needs: stub ADO on :8090, relay on :8787 (or E2E_RELAY), web on :5175 (see README).
// Usage: npm run e2e [-- <out-dir>]   (default out-dir: <tmp>/vcrm-sync-e2e)
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const XLSX = require('xlsx');

const OUT = process.argv[2] || path.join(require('os').tmpdir(), 'vcrm-sync-e2e');
const AXE = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
const FIX = path.join(__dirname, '../../fixtures');
const expected = JSON.parse(fs.readFileSync(path.join(FIX, 'expected/falcon-rev-c.json'), 'utf8'));
fs.mkdirSync(OUT, { recursive: true });
const log = [];
const ok = (name, pass, detail = '') => log.push(`${pass ? 'PASS' : 'FAIL'} ${name}${detail ? ': ' + detail : ''}`);
/** A workbook with several sheets waits for the person's choice (A1): the fixture's requirements are on the VCRM sheet. */
const chooseVcrmSheet = async (pg) => { await pg.waitForSelector('#sheet-choice'); await pg.locator('#sheet-choice label', { hasText: /^VCRM/ }).click(); };

// The setup keeps detail behind disclosures (DEC-091). Most checks work with the detail, so this opens each disclosure
// once as it appears; the calmer-setup section runs without it.
const OPEN_DETAILS = () => new MutationObserver(() => document.querySelectorAll('main details:not([open]):not([data-e2e])').forEach((d) => { d.dataset.e2e = '1'; d.open = true; })).observe(document, { subtree: true, childList: true });

// The first visit shows the tour (DEC-094); every section but the help one starts as a returning user.
const TOUR_SEEN = () => { try { localStorage.setItem('vcrm-sync:tour-seen', '1'); } catch { /* the app treats this as seen */ } };

// `start`: with a saved setup the steps wait for Continue or Start fresh (DEC-096); most sections start fresh and fill the setup.
// `config`: what config.js would hold (DEC-097: OPENWEBUI_URL, LLM_ALLOWED_MODELS, SHAREPOINT).
async function setUp(browser, { scheme = 'light', width = 1440, height = 900, ai = 'later', details = 'open', tour = 'seen', start = 'fresh', config = null } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height }, colorScheme: scheme });
  if (config) await ctx.addInitScript((c) => { window.APP_CONFIG = c; }, config);
  if (details === 'open') await ctx.addInitScript(OPEN_DETAILS);
  if (tour === 'seen') await ctx.addInitScript(TOUR_SEEN);
  const p = await ctx.newPage();
  p.errors = [];
  p.on('pageerror', (e) => p.errors.push(e.message));
  p.on('console', (m) => m.type() === 'error' && p.errors.push(m.text()));
  await p.goto('http://localhost:5175/');
  await p.getByLabel('Personal access token').waitFor(); // after the remembered-sign-in check
  if (await p.getByLabel('Relay URL').count()) await p.getByLabel('Relay URL').fill(process.env.E2E_RELAY ?? 'http://localhost:8787');
  await p.getByLabel('Collection or organization URL').fill('http://localhost:8090/DefaultCollection');
  await p.getByLabel('Personal access token').fill('stub-pat');
  await p.getByRole('button', { name: /connect/i }).click();
  // Then the project, from the ones the token can see (as in DocGen).
  await p.getByRole('combobox', { name: 'Project' }).fill('Falc');
  await p.getByRole('option', { name: 'Falcon' }).click();
  await p.getByRole('button', { name: 'Open project' }).click();
  await p.waitForSelector('#query-ref, .choose');
  if (ai === 'later') await aiLater(p);
  if (start === 'fresh') await chooseFresh(p);
  else await savedSettled(p);
  return p;
}

/** With a saved setup, choose "Start fresh" (DEC-096), so the section fills the setup itself. */
async function chooseFresh(p) {
  await savedSettled(p);
  if (await p.locator('#pickup-fresh').count()) await p.locator('#pickup-fresh').click();
  await p.waitForSelector('#query-ref');
}

/** The saved setup has loaded, or there is none: only then is it known whether the returning user's choice shows. */
async function savedSettled(p) {
  await p.waitForSelector('main.steps[data-saved]:not([data-saved="loading"])', { timeout: 15000 });
}

// The relay has AI, so the first sign-in asks to set it up (DEC-090); most sections answer "Not now".
async function aiLater(p) {
  // Wait until the app knows whether AI is set up (the chip leaves "checking"); the first-time dialog opens in that
  // same update. A fixed wait was too short on the slower CI runner, and the late dialog then blocked the page.
  await p.waitForSelector('#ai-chip:not(.checking)', { timeout: 15000 }).catch(() => undefined);
  const setup = p.locator('dialog.ai-dialog[open]');
  if (await setup.count()) await setup.getByRole('button', { name: 'Not now' }).click();
}

const QUERY_LINK = 'http://localhost:8090/DefaultCollection/Falcon/_queries/query/b7a1f0c2-3d4e-4f56-8a9b-0c1d2e3f4a5b/';

async function fillSetup(p, ref = 'Shared Queries/VCRM Falcon') {
  await p.fill('#query-ref', ref);
  await p.getByRole('button', { name: 'Read the query' }).click();
  await p.waitForSelector('#id-field');
  await p.setInputFiles('#vcrm-file', path.join(FIX, 'vcrm/falcon-rev-c.xlsx'));
  await chooseVcrmSheet(p);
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

// Every visible icon against the colour behind it: WCAG 1.4.11 non-text contrast, 3:1 (DEC-095). Walks up to the first
// opaque background and blends translucent layers on the way; icons in disabled controls are exempt.
const ICON_CONTRAST = () => {
  const rgb = (s) => { const m = s.match(/[\d.]+/g)?.map(Number) ?? [0, 0, 0, 0]; return { r: m[0], g: m[1], b: m[2], a: m.length > 3 ? m[3] : 1 }; };
  const lum = ({ r, g, b }) => { const f = (c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
  const blend = (top, under) => ({ r: top.r * top.a + under.r * (1 - top.a), g: top.g * top.a + under.g * (1 - top.a), b: top.b * top.a + under.b * (1 - top.a), a: 1 });
  const bgOf = (el) => { const layers = []; for (let e = el; e; e = e.parentElement) { const c = rgb(getComputedStyle(e).backgroundColor); if (c.a > 0) { layers.push(c); if (c.a >= 1) break; } } let base = { r: 255, g: 255, b: 255, a: 1 }; if (layers.length && layers[layers.length - 1].a >= 1) base = layers.pop(); for (let i = layers.length - 1; i >= 0; i--) base = blend(layers[i], base); return base; };
  const bad = [];
  let n = 0;
  for (const ic of document.querySelectorAll('.vcrm .ic')) {
    const r = ic.getBoundingClientRect();
    if (!r.width || getComputedStyle(ic).visibility === 'hidden' || ic.closest('[aria-hidden="true"].tip')) continue;
    if (ic.closest('button:disabled')) continue;
    n++;
    const fg = rgb(getComputedStyle(ic).color); const bg = bgOf(ic);
    const L1 = lum(blend(fg, bg)); const L2 = lum(bg);
    const cr = (Math.max(L1, L2) + 0.05) / (Math.min(L1, L2) + 0.05);
    if (cr < 3) bad.push(`${ic.parentElement?.className || ic.parentElement?.tagName} ${cr.toFixed(2)}`);
  }
  return { n, bad };
};

// Entrances fade in: axe measures contrast on the settled page, not mid-fade (endless loaders excepted).
const settle = async (p) => {
  await p.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running' || a.effect?.getTiming().iterations === Infinity), null, { timeout: 5000 }).catch(() => undefined);
  await p.waitForTimeout(150);
};
const axe = async (p, label) => {
  await settle(p);
  await p.addScriptTag({ content: AXE });
  const v = await p.evaluate(async () => (await window.axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa', 'best-practice'] })).violations.map((x) => `${x.id} (${x.nodes.length}): ${x.help} [${x.nodes[0]?.target}]`));
  ok(`R-39/R-25 axe ${label}`, v.length === 0, v.length ? v.join(' | ') : '0 violations');
};

// The browser, kept here so a failed run can photograph every page still open (CI has no screen to look at).
let openBrowser = null;

(async () => {
  const browser = await chromium.launch();
  openBrowser = browser;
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
  // A Hebrew CSV saved by Excel on Hebrew Windows is Windows-1255: Hebrew letters are the bytes 0xE0-0xFA (task 4).
  const cp1255 = (text) => Buffer.from([...text].map((ch) => { const c = ch.codePointAt(0); return c >= 0x5d0 && c <= 0x5ea ? 0xe0 + (c - 0x5d0) : c; }));
  await p.setInputFiles('#vcrm-file', { name: 'hebrew.csv', mimeType: 'text/csv', buffer: cp1255('מזהה דרישה,כותרת\nSYS-1,המערכת תציג את המצב\n') });
  await p.locator('#file-status', { hasText: 'hebrew.csv' }).waitFor({ timeout: 5000 }).catch(() => undefined);
  const drop = await p.locator('.step').filter({ has: p.locator('h2', { hasText: /^Customer file$/ }) }).textContent();
  ok('A Windows-1255 CSV is read as Hebrew and says so', drop.includes('Read as Hebrew text (Windows-1255).') && (await p.locator('#id-column').evaluate((el) => [...el.options].map((o) => o.value).join('|'))).includes('מזהה דרישה'), drop);
  await fillSetup(p, QUERY_LINK);
  ok('The query can be given as a link copied from the browser', (await p.locator('#query-status').textContent()).startsWith('VCRM Falcon'));
  ok('Unpaired customer columns explain that only the query\'s columns can be paired', (await p.locator('#add-columns').textContent()).includes("Only the query's columns can be paired"));
  ok('Setup names query columns no customer column is paired with', (await p.locator('.step').filter({ has: p.locator('h2', { hasText: /^How we read the file$/ }) }).textContent()).includes('Not compared, no customer column paired: Description.'));
  ok('Query read: work items and the Customer ID field', (await p.locator('#id-field').inputValue()) === 'Custom.CustomerID', await p.locator('#query-status').textContent());
  ok('Header row suggested under the title banner', (await p.inputValue('#header-row')) === '3');
  ok('Customer ID column suggested', (await p.inputValue('#id-column')) === 'Req ID');
  const suggested = {};
  for (const h of ['Title', 'Verification Method', 'Test Phase', 'Verification Level', 'Requirement']) suggested[h] = await p.inputValue(`[id="pair-${h}"]`);
  ok('Column pairs suggested by name; Requirement left for the PM', suggested.Title === 'System.Title' && suggested['Verification Method'] === 'Custom.VerificationMethod' && suggested['Test Phase'] === 'Custom.TestPhase' && suggested['Verification Level'] === 'Custom.Level' && suggested.Requirement === '', JSON.stringify(suggested));
  // DEC-104: one row per value, with the rows it covers.
  const pending = await p.locator('#code-review tbody tr').evaluateAll((trs) => trs.map((tr) => `${tr.querySelector('th').textContent} · ${tr.querySelector('.num').textContent}`));
  ok('Values card lists the codes that need a pair, with row counts', pending.some((t) => /^T · \d+$/.test(t)) && pending.some((t) => /^Sim · \d+$/.test(t)) && pending.some((t) => /^QT · \d+$/.test(t)), pending.join(', '));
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
  ok('The run note names that work item on screen (task 7)', /no Customer ID.*Work item 51027\./.test((await p.locator('.callout.info').allTextContents()).join(' ')));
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
  ok('Export to Excel downloads the report with the four sheets, the ALM appendix and the screen counts (OUT-2, DEC-039, DEC-100)', /^vcrm-comparison-falcon-rev-c-\d{4}-\d{2}-\d{2}\.xlsx$/.test(dl.suggestedFilename()) && wb.SheetNames.join('|') === 'Summary|Differences|One side only|Exceptions|Values to fix (ALM)' && cnt('≠ Differs') === 5 && cnt('= Matches') === 16 && cnt('Total') === 31, `${dl.suggestedFilename()}: ${wb.SheetNames.join(', ')}`);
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
  await p.locator('.tb-chips button[aria-pressed="true"]').click();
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
  await p.getByRole('button', { name: 'Cancel' }).click();
  await p.waitForTimeout(100);
  ok('Cancelling the update confirmation returns focus to the button that opened it', /^Update all 5 Differs in TFS/.test(await p.evaluate(() => document.activeElement?.getAttribute('aria-label') ?? '')));
  await p.getByRole('button', { name: /^Update all 5 Differs in TFS/ }).click();
  // DEC-100: TFS's dry run finds the item changed behind our back before anything is sent; only four are offered.
  await p.getByRole('button', { name: 'Update 4 work items', exact: true }).waitFor();
  ok('The confirmation\'s check lists the changed item under "Would fail", and offers to update the other four', (await p.locator('#check-fail').innerText()).includes('51017') && (await p.locator('#check-fail').innerText()).includes('changed in TFS after you compared'));
  await p.getByRole('button', { name: 'Update 4 work items', exact: true }).click();
  await p.waitForSelector('#update-results');
  const upd = await p.locator('#update-results').textContent();
  ok('Update all writes four and refuses the one changed after the comparison, per item', upd.includes('4 work items updated') && upd.includes('1 not updated') && upd.includes('51017') && upd.includes('changed in TFS after you compared'), upd.slice(0, 140));
  const w14 = await (await fetch('http://localhost:8090/DefaultCollection/_apis/wit/workitems/51014', { headers: STUB_AUTH })).json();
  const h14 = await (await fetch('http://localhost:8090/_stub/history/51014', { headers: STUB_AUTH })).json();
  const w16 = await (await fetch('http://localhost:8090/DefaultCollection/_apis/wit/workitems/51016', { headers: STUB_AUTH })).json();
  ok('TFS got TFS values (HTML, dictionary, ";") and a history note naming the file', w14.fields['System.Description'] === '<p>The system shall store the last 200 events in memory within 5 seconds.</p>' && w16.fields['Custom.TestPhase'] === 'Qualification;Acceptance' && h14[0]?.includes('falcon-rev-c.xlsx'), `${w16.fields['Custom.TestPhase']} | ${h14[0]}`);
  await p.screenshot({ path: `${OUT}/update-results.png` });
  await axe(p, 'update results');
  // U6: no "Compare again" click: the app reads TFS again by itself after the update.
  // Matching rows sort to the bottom of the (virtualized) ledger, so read the counts and search for the rows.
  await p.waitForFunction(() => document.querySelector('[data-filter="differs"] .cnt')?.textContent.trim() === '1');
  await p.fill('#q', 'FAL-2.1');
  const after21 = await p.locator('[data-key="FAL-2.1"] .pill').textContent();
  await p.fill('#q', 'FAL-2.4');
  const after24 = await p.locator('[data-key="FAL-2.4"] .pill').textContent();
  const tag24 = await p.locator('[data-key="FAL-2.4"] .warn-tag').count();
  await p.fill('#q', '');
  ok('After the update TFS is read again by itself: updated items match, the refused one still differs and keeps "Not updated"', after21 === 'Matches' && after24 === 'Differs' && tag24 === 1, `FAL-2.1 ${after21}, FAL-2.4 ${after24}, tag ${tag24}`);
  await p.getByRole('button', { name: 'Change setup' }).click();
  ok('Change setup reopens the setup with its choices kept', (await p.locator('#query-status').textContent()).includes('VCRM Falcon') && (await p.inputValue('[id="pair-Requirement"]')) === 'System.Description');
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
  ok('"Save mine anyway" saves over it knowingly', (await (await fetch(SETUP_DOC, { headers: STUB_AUTH })).json()).queryRef === 'Shared Queries/VCRM Falcon');
  await p.context().close();

  // A new session loads the saved setup: query, column pairs and value pairs come back without choosing them again.
  const n2 = await setUp(browser, { start: 'ask' });
  await n2.waitForSelector('.choose');
  ok('A new session offers the saved setup first: Continue or Start fresh, the steps after the choice (DEC-096)', (await n2.locator('#pickup-continue').textContent()).includes('Continue with VCRM Falcon') && (await n2.locator('#pickup-continue').textContent()).includes('Last setup in Falcon') && (await n2.locator('#pickup-fresh').count()) === 1 && (await n2.locator('.step').count()) === 0);
  ok('Continue names what it brings back', /The query.*column pair.*Dictionary, \d+ pair/.test(await n2.locator('#pickup-continue').textContent()));
  await n2.locator('#pickup-continue').click();
  await n2.waitForSelector('#id-field');
  await n2.setInputFiles('#vcrm-file', path.join(FIX, 'vcrm/falcon-rev-c.xlsx'));
  await chooseVcrmSheet(n2);
  await n2.waitForSelector('#header-row');
  const restored = { req: await n2.inputValue('[id="pair-Requirement"]'), t: await n2.inputValue('[id="val-Custom.VerificationMethod-T"]'), qt: await n2.inputValue('[id="val-Custom.TestPhase-QT"]') };
  ok('Saved column pairs and value pairs are applied to the file', restored.req === 'System.Description' && restored.t === expected.dictionary['Custom.VerificationMethod'].T && restored.qt === expected.dictionary['Custom.TestPhase'].QT, JSON.stringify(restored));
  await n2.context().close();

  // Sign-in as in DocGen: URL and token first, then the project; the project can be switched later.
  const spCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await spCtx.addInitScript(TOUR_SEEN);
  await spCtx.addInitScript(OPEN_DETAILS);
  const sp = await spCtx.newPage();
  await sp.goto('http://localhost:5175/');
  await sp.getByLabel('Personal access token').waitFor();
  if (await sp.getByLabel('Relay URL').count()) await sp.getByLabel('Relay URL').fill(process.env.E2E_RELAY ?? 'http://localhost:8787');
  await sp.getByLabel('Collection or organization URL').fill('http://localhost:8090/DefaultCollection');
  await sp.getByLabel('Personal access token').fill('stub-pat');
  await sp.getByRole('button', { name: /connect/i }).click();
  await sp.getByRole('combobox', { name: 'Project' }).waitFor();
  ok('After URL and token, the projects the token can see are offered', (await sp.textContent('main, body')).includes('2 projects available'));
  await axe(sp, 'project step');
  await sp.getByRole('combobox', { name: 'Project' }).fill('Falc');
  await sp.getByRole('option', { name: 'Falcon' }).click();
  await sp.getByRole('button', { name: 'Open project' }).click();
  await sp.waitForSelector('#query-ref, .choose');
  await aiLater(sp);
  await chooseFresh(sp);
  // As in DocGen: the project's fields are checked and its queries offered in a searchable list.
  // The stub's Falcon project also holds the sample fixture (ado/sample.json), so it has three candidate fields.
  await sp.waitForFunction(() => /can hold the Customer ID/.test(document.getElementById('project-fields')?.textContent ?? ''));
  {
    // The sentence says how many; the names are one click away (DEC-111).
    const pf = `${await sp.locator('#project-fields').textContent()} | ${await sp.locator('#project-fields-list').textContent()}`;
    ok('The project\'s Customer ID fields are found before any query is read: counted in a sentence, named under "Which fields?"', /3 fields in .* can hold the Customer ID/.test(pf) && ['Customer ID', 'Custom.CustomerID', 'Customer legacy ref', 'Sample.LegacyRef', 'Customer ref', 'Sample.CustomerRef'].every((f) => pf.includes(f)), pf);
  }
  await sp.fill('#query-ref', ''); // the saved setup may have filled it
  await sp.locator('#query-ref').click();
  await sp.waitForSelector('#query-list [role="option"]');
  const listed = await sp.locator('#query-list [role="option"]').allTextContents();
  ok('The picker lists the project\'s queries, deep folders included, with their type', listed.some((t) => t.includes('Shared Queries') && t.includes('VCRM Falcon') && t.includes('Flat list')) && listed.some((t) => t.includes('Probe / Deep') && t.includes('Tree')), listed.join(' | '));
  await axe(sp, 'query picker open');
  await sp.screenshot({ path: `${OUT}/query-picker.png` });
  await sp.keyboard.type('falcon');
  await sp.keyboard.press('Enter');
  await sp.waitForSelector('#query-status');
  ok('Choosing a query reads it at once and marks the Customer ID among its columns', (await sp.locator('#query-status').textContent()).includes('VCRM Falcon') && (await sp.locator('.col-check li.key').textContent()).startsWith('Customer ID') && (await sp.locator('.col-check li.key .ic svg').count()) === 1);
  // DEC-086: the sign-in is remembered (encrypted, 30 days), with the last project per organization.
  await sp.reload();
  await sp.waitForSelector('#query-ref, .choose'); // a saved setup exists: the returning user's choice may come first (DEC-096)
  ok('A reload goes straight back to the last project, signed in', (await sp.inputValue('#project-choice')) === 'Falcon');
  const stored = await sp.evaluate(() => JSON.stringify({ ...localStorage }));
  ok('The token is not stored readable', stored.includes('vcrm-sync:session') && !stored.includes('stub-pat'));
  await sp.evaluate(() => { const k = 'vcrm-sync:session'; const e = JSON.parse(localStorage.getItem(k)); e.expiresAt = Date.now() - 1; localStorage.setItem(k, JSON.stringify(e)); });
  await sp.reload();
  await sp.waitForSelector('text=has expired');
  ok('An expired sign-in lands on sign-in with the reason, the URL filled in', (await sp.getByLabel('Collection or organization URL').inputValue()) === 'http://localhost:8090/DefaultCollection');
  if (await sp.getByLabel('Relay URL').count()) await sp.getByLabel('Relay URL').fill(process.env.E2E_RELAY ?? 'http://localhost:8787'); // dev only: deployments configure it
  await sp.getByLabel('Personal access token').fill('stub-pat');
  await sp.getByRole('button', { name: /connect/i }).click();
  await sp.getByRole('combobox', { name: 'Project' }).fill('Falc');
  await sp.getByRole('option', { name: 'Falcon' }).click();
  await sp.getByRole('button', { name: 'Open project' }).click();
  await sp.waitForSelector('#query-ref, .choose');
  await aiLater(sp);
  await chooseFresh(sp);
  await sp.fill('#query-ref', 'typed in Falcon');
  await sp.selectOption('#project-choice', 'Empty example');
  await sp.waitForFunction(() => document.querySelector('#query-ref')?.value === '');
  ok('Switching the project opens a fresh workspace without signing in again', (await sp.inputValue('#project-choice')) === 'Empty example');
  await sp.reload();
  await sp.waitForSelector('#project-choice');
  ok('The switched project is the one remembered', (await sp.inputValue('#project-choice')) === 'Empty example');
  await sp.getByRole('button', { name: /account menu/ }).click();
  ok('The account menu opens from the header', await sp.locator('#account-menu').evaluate((e) => e.matches(':popover-open')));
  await sp.getByRole('button', { name: 'Sign out' }).click();
  await sp.waitForSelector('text=Signed out');
  ok('Sign out removes the saved sign-in', await sp.evaluate(() => localStorage.getItem('vcrm-sync:session') === null));
  await sp.reload();
  await sp.getByLabel('Personal access token').waitFor({ timeout: 10000 }).catch(() => undefined);
  ok('After sign out, a reload asks to sign in', (await sp.getByLabel('Personal access token').count()) === 1);
  await sp.context().close();

  // "Remember me" off: the sign-in lasts for this tab only, and nothing is kept (DEC-086).
  const rmCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await rmCtx.addInitScript(TOUR_SEEN);
  const rm = await rmCtx.newPage();
  await rm.goto('http://localhost:5175/');
  await rm.getByLabel('Personal access token').waitFor();
  ok('Sign-in fields show what to type', (await rm.getAttribute('#collectionUri', 'placeholder')) === 'https://dev.azure.com/your-org' && (await rm.locator('#pat').getAttribute('placeholder')).startsWith('Paste the token') && await rm.getByText('User settings › Personal access tokens', { exact: false }).isVisible());
  ok('Remember me is offered, on by default', await rm.getByLabel('Remember me on this browser').isChecked());
  if (await rm.getByLabel('Relay URL').count()) await rm.getByLabel('Relay URL').fill(process.env.E2E_RELAY ?? 'http://localhost:8787');
  await rm.getByLabel('Collection or organization URL').fill('http://localhost:8090/DefaultCollection');
  await rm.getByLabel('Personal access token').fill('stub-pat');
  await rm.getByLabel('Remember me on this browser').uncheck();
  ok('Turning it off says the sign-in is for this tab only', await rm.getByText('Signed in for this tab only', { exact: false }).isVisible());
  await rm.getByRole('button', { name: /connect/i }).click();
  await rm.getByRole('combobox', { name: 'Project' }).fill('Falc');
  await rm.getByRole('option', { name: 'Falcon' }).click();
  await rm.getByRole('button', { name: 'Open project' }).click();
  await rm.waitForSelector('#query-ref, .choose');
  await aiLater(rm);
  await chooseFresh(rm);
  ok('With Remember me off, the header says so and nothing is stored', (await rm.locator('.brandbar .signed').textContent()) === 'Signed in for this tab' && (await rm.evaluate(() => localStorage.getItem('vcrm-sync:session'))) === null);
  await rm.reload();
  await rm.getByLabel('Personal access token').waitFor({ timeout: 10000 }).catch(() => undefined);
  ok('With Remember me off, a reload asks to sign in again', (await rm.getByLabel('Personal access token').count()) === 1);
  await rm.context().close();

  // The customer file from SharePoint or OneDrive (task 13, DEC-089), with a Graph Explorer token. The relay's
  // /spp routes are answered here in the browser (Microsoft Graph is not reachable from the test); the relay's own
  // handling of the token is covered by its unit tests.
  const RELAY = process.env.E2E_RELAY ?? 'http://localhost:8787';
  const b64url = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const graphToken = `${b64url({ typ: 'JWT' })}.${b64url({ upn: 'dana@contoso.com', exp: Math.floor(Date.now() / 1000) + 3600 })}.sig`;
  const expiredToken = `${b64url({ typ: 'JWT' })}.${b64url({ upn: 'dana@contoso.com', exp: Math.floor(Date.now() / 1000) - 60 })}.sig`;
  const spLink = 'https://contoso.sharepoint.com/:x:/s/Programs/EaFalconRevC?e=x1';
  await fetch(DOCS, { method: 'DELETE', headers: STUB_AUTH });
  const spp = await setUp(browser);
  const spSent = [];
  let expire = false;
  // DEC-097: a pasted token goes from the page straight to Microsoft Graph, then to SharePoint's download address.
  const viaRelay = [];
  spp.on('request', (r) => { if (r.url().startsWith(`${RELAY}/sp/`)) viaRelay.push(r.url()); });
  const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Authorization' };
  await spp.route('https://graph.microsoft.com/**', async (route) => {
    const req = route.request();
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    spSent.push({ path: new URL(req.url()).pathname, token: req.headers().authorization });
    if (expire) return route.fulfill({ status: 401, headers: cors, json: { error: { code: 'InvalidAuthenticationToken', message: 'Lifetime validation failed' } } });
    if (req.url().includes('/shares/')) return route.fulfill({ headers: cors, json: { id: 'i-falcon', parentReference: { driveId: 'd-programs' }, name: 'falcon-rev-c.xlsx', size: 20000, file: {}, lastModifiedDateTime: '2026-12-01T10:05:00Z', lastModifiedBy: { user: { displayName: 'Dana Levi' } }, webUrl: 'https://contoso.sharepoint.com/sites/Programs/falcon-rev-c.xlsx' } });
    return route.fulfill({ headers: cors, json: { id: 'i-falcon', name: 'falcon-rev-c.xlsx', size: 20000, '@microsoft.graph.downloadUrl': 'https://contoso.sharepoint.com/_layouts/15/download.aspx?UniqueId=falcon&tempauth=t' } });
  });
  await spp.route('https://contoso.sharepoint.com/_layouts/**', async (route) => {
    spSent.push({ path: 'download', token: route.request().headers().authorization });
    return route.fulfill({ headers: { 'Access-Control-Allow-Origin': '*' }, body: fs.readFileSync(path.join(FIX, 'vcrm/falcon-rev-c.xlsx')), contentType: 'application/octet-stream' });
  });
  await spp.fill('#query-ref', 'Shared Queries/VCRM Falcon');
  await spp.getByRole('button', { name: 'Read the query' }).click();
  await spp.waitForSelector('#id-field');
  await spp.getByRole('button', { name: 'SharePoint / OneDrive' }).click();
  ok('Graph Explorer is one click away, in a new tab', (await spp.getByRole('link', { name: /Open Graph Explorer/ }).getAttribute('href')) === 'https://developer.microsoft.com/en-us/graph/graph-explorer' && (await spp.getByRole('link', { name: /Open Graph Explorer/ }).getAttribute('target')) === '_blank');
  await spp.fill('#sp-link', spLink);
  await spp.fill('#sp-token', expiredToken);
  ok('An expired token is caught before it is used', (await spp.locator('#sp-token-status').textContent()).includes('expired') && (await spp.getByRole('button', { name: 'Read the file' }).isDisabled()));
  await spp.fill('#sp-token', `Bearer ${graphToken}`);
  ok('A pasted token shows who it is for and until when', /Token for dana@contoso\.com, valid until \d\d:\d\d\./.test(await spp.locator('#sp-token-status').textContent()));
  await axe(spp, 'SharePoint source');
  await spp.getByRole('button', { name: 'Read the file' }).click();
  await chooseVcrmSheet(spp);
  await spp.waitForSelector('#file-status');
  const spInfo = await spp.locator('.step').filter({ has: spp.locator('h2', { hasText: /^Customer file$/ }) }).textContent();
  ok('The latest version is read from the link and named with who changed it', spInfo.includes('falcon-rev-c.xlsx') && spInfo.includes('from SharePoint') && spInfo.includes('Latest version from SharePoint') && spInfo.includes('by Dana Levi') && (await spp.inputValue('#header-row')) === '3', spInfo.slice(0, 200));
  ok('The file can be opened in SharePoint', (await spp.getByRole('link', { name: /Open in SharePoint/ }).getAttribute('href')) === 'https://contoso.sharepoint.com/sites/Programs/falcon-rev-c.xlsx');
  ok('The token goes straight to Graph, cleaned of "Bearer"; the download address gets no token; nothing goes through the relay (DEC-097)', spSent.length === 3 && spSent.slice(0, 2).every((x) => x.token === `Bearer ${graphToken}`) && spSent[2].path === 'download' && !spSent[2].token && viaRelay.length === 0, JSON.stringify(spSent.map((x) => x.path)));
  await compare(spp);
  ok('A SharePoint file compares like an upload', (await spp.locator('[data-key]').count()) > 0);
  const linkDoc = await (await fetch(SETUP_DOC, { headers: STUB_AUTH })).json();
  ok('The link (never the token) is saved with the setup', linkDoc.sourceLink === spLink && !JSON.stringify(linkDoc).includes(graphToken.slice(-20)));
  await spp.getByRole('button', { name: 'Change setup' }).click();
  await spp.getByRole('button', { name: 'Change the customer file' }).click();
  ok('Back in setup, the token is still there for this tab', (await spp.inputValue('#sp-token')) === graphToken);
  expire = true;
  await spp.getByRole('button', { name: 'Read the file' }).click();
  ok('A token refused by Microsoft says to copy a new one', (await spp.locator('.sp-source [role="alert"]').textContent()).includes('Copy a new token from Graph Explorer'));
  spp.errors = spp.errors.filter((e) => !e.includes('401') && !e.includes('404')); // the deliberate 401 above; 404 is "no saved setup yet" after the reset
  ok('No console or page errors (SharePoint)', spp.errors.length === 0, spp.errors.join(' | '));
  await spp.context().close();
  const spq = await setUp(browser, { start: 'ask' });
  await spq.waitForSelector('#pickup-continue');
  ok('Next time Continue names the SharePoint link it brings back', (await spq.locator('#pickup-continue').textContent()).includes('The SharePoint link'));
  await spq.locator('#pickup-continue').click();
  await spq.locator('#sp-link').waitFor({ timeout: 10000 }).catch(() => undefined);
  ok('Next time the saved link is filled in, and the token is not', (await spq.inputValue('#sp-link')) === spLink && (await spq.inputValue('#sp-token')) === '');
  await spq.context().close();
  await fetch(DOCS, { method: 'DELETE', headers: STUB_AUTH }); // the next sections start from an upload

  // The calmer setup (DEC-091, mockup M08), with its disclosures as a person sees them.
  await fetch(DOCS, { method: 'DELETE', headers: STUB_AUTH });
  const cs = await setUp(browser, { details: 'as-is' });
  ok('Calm: the page opens with what you get and one next step', (await cs.locator('main h1').textContent()) === 'Compare a customer VCRM with TFS' && (await cs.locator('.actionbar .ready').textContent()) === 'Next: choose the TFS query.');
  await cs.fill('#query-ref', 'Shared Queries/VCRM Falcon');
  await cs.getByRole('button', { name: 'Read the query' }).click();
  await cs.waitForSelector('#query-status');
  ok('Calm: a read query becomes one summary line with Change', (await cs.locator('#query-status').textContent()).includes('VCRM Falcon · 28 work items · matched on Customer ID') && (await cs.locator('#query-ref').count()) === 0 && (await cs.getByRole('button', { name: 'Change the tfs query' }).count()) === 1);
  await cs.setInputFiles('#vcrm-file', path.join(FIX, 'vcrm/falcon-rev-c.xlsx'));
  await cs.waitForSelector('#sheet-choice');
  {
    const opts = (await cs.locator('#sheet-choice .sheet-name').allTextContents()).join('|');
    ok('A1/DEC-104: a workbook with several sheets lists them for a choice, none chosen; nothing is read before it',
      opts === 'VCRM|Revision history' && (await cs.locator('#sheet-choice input:checked').count()) === 0 && (await cs.locator('#header-row').count()) === 0 && (await cs.locator('#step-read').count()) === 0, opts);
  }
  await chooseVcrmSheet(cs);
  await cs.waitForSelector('#file-status');
  await settle(cs);
  const calm = await cs.evaluate(() => {
    const main = document.querySelector('main');
    // Info marks (DEC-094) are optional help beside each step, not choices to make; they are not counted.
    const visible = (el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && !el.closest('details:not([open]) > :not(summary)'); };
    const sc = document.querySelector('.scroll');
    // DEC-104 (5A): the code review table puts Accept and Reject on every proposed code, as the spec asks; the calm
    // budget counts the rest of the page, and the table has its own checks below.
    const table = document.querySelector('#code-review')?.getBoundingClientRect().height ?? 0;
    return { controls: [...main.querySelectorAll('input:not(.sr), select, button:not(.info-mark), summary, a[href]')].filter((el) => !el.closest('#code-review')).filter(visible).length, screens: Math.round(((sc.scrollHeight - table) / sc.clientHeight) * 10) / 10, table: Math.round(table) };
  });
  // A2: ATP is no longer guessed from its first letter, so it is one more question (one select) than before.
  ok('Calm: after the query and file, about half of the old page (26 controls, 2.2 screens)', calm.controls <= 14 && calm.screens <= 1.4, JSON.stringify(calm));
  ok('Calm: what was worked out is one sentence; only the unpaired column is asked', (await cs.locator('#read-sentence').textContent()).includes('Headers on row 3, Customer ID in Req ID, 4 of 5 columns') && (await cs.locator('.ask').first().textContent()).includes('Requirement isn\'t paired yet. Its text looks like Description'));
  ok('Calm: the bar names that question', (await cs.locator('.actionbar .ready').textContent()) === 'Next: pair the Requirement column, or leave it out.');
  await axe(cs, 'calm setup with questions');
  await cs.screenshot({ path: `${OUT}/calm-setup.png` });
  await cs.getByRole('button', { name: 'Pair with Description' }).click();
  const codeCounts = async () => (await cs.locator('#code-counts').textContent()).replace(/\s+/g, ' ');
  const firstOpt = async (id) => (await cs.locator(`[id="${id}"] option`).first().textContent());
  ok('DEC-104: likely value pairs are proposed, not applied; the counts add up (ATP: no first-letter guess)', (await codeCounts()).includes('10 values in paired choice columns: 3 accepted 5 proposed 2 unresolved') && (await firstOpt('val-Custom.VerificationMethod-A')) === 'Suggested: Analysis' && (await firstOpt('val-Custom.TestPhase-QT')) === 'Suggested: Qualification' && (await firstOpt('val-Custom.TestPhase-ATP')) === 'Not paired' && (await cs.locator('.actionbar .ready').textContent()).includes('5 suggested value pairs'), await codeCounts());
  ok('DEC-104: each value says where its TFS value comes from', (await cs.locator('#code-review tr', { has: cs.locator('[id="val-Custom.VerificationMethod-A"]') }).textContent()).includes('Matching rule') && (await cs.locator('#code-review tr', { has: cs.locator('[id="val-Custom.VerificationMethod-Sim"]') }).textContent()).includes('No match'));
  await axe(cs, 'code review table');
  await cs.locator('#accept-proposed').click();
  ok('DEC-104: Accept all takes the proposed pairs; the unmatched stay unresolved', (await codeCounts()).includes('8 accepted 0 proposed 2 unresolved') && (await cs.inputValue('[id="val-Custom.VerificationMethod-A"]')) === 'Analysis', await codeCounts());
  // Owner, 2026-12-21: a code that is already a TFS value is a default, not a lock: it has a select and can be reassigned.
  const exactSelects = cs.locator('#code-review tr', { hasText: 'Already a TFS value' }).locator('select');
  ok('Owner 2026-12-21: a code that is already a TFS value keeps a select whose default is "Same as TFS"', (await exactSelects.count()) === 3 && (await exactSelects.first().locator('option').first().textContent()).startsWith('Same as TFS: '), String(await exactSelects.count()));
  await cs.selectOption('[id="val-Custom.VerificationMethod-Sim"]', 'Test');
  await cs.selectOption('[id="val-Custom.TestPhase-ATP"]', 'Acceptance');
  ok('Calm: with nothing left to decide, Compare is the one primary action', (await codeCounts()).includes('0 unresolved') && (await cs.locator('.actionbar .btn.primary').textContent()).startsWith('Compare'));
  await cs.getByRole('button', { name: /^Compare \d+ rows/ }).click();
  await cs.waitForSelector('[data-key]');
  ok('Calm: with the suggestions accepted, no row is an exception for a value without a pair', (await cs.locator('[data-key] .reason', { hasText: 'Value not in the dictionary' }).count()) === 0 && (await cs.locator('[data-key]').count()) > 0);
  cs.errors = cs.errors.filter((e) => !e.includes('404')); // "no saved setup yet" after the reset above
  ok('No console or page errors (calm setup)', cs.errors.length === 0, cs.errors.join(' | '));
  // The next session depends on this setup being saved: wait for it, or a slow machine closes the page first.
  await cs.waitForFunction(() => document.getElementById('save-note')?.textContent.includes('Setup saved'), null, { timeout: 15000 });
  await cs.context().close();
  const back = await setUp(browser, { details: 'as-is', start: 'ask' });
  await back.locator('.choose').waitFor({ timeout: 8000 }).catch(() => undefined);
  ok('Calm: a returning user is offered the last setup first', (await back.locator('.choose').count()) === 1 && (await back.locator('#pickup-continue').textContent()).includes('VCRM Falcon'));
  await back.locator('#pickup-continue').click();
  await back.waitForSelector('#query-status');
  ok('Calm: Continue reads that query at once', (await back.locator('#query-status').textContent()).includes('VCRM Falcon'));
  await back.context().close();

  // The dictionary drawer (task 6, DEC-087): every saved pair, edited and saved at once.
  const dp = await setUp(browser);
  await fillSetup(dp);
  await dp.selectOption('[id="val-Custom.TestPhase-QT"]', 'Qualification'); // its own pair, whatever earlier sections saved
  await dp.locator('#open-dictionary').click();
  await dp.waitForSelector('dialog.dict-drawer[open]');
  await axe(dp, 'dictionary drawer');
  const vmT = '[aria-label="TFS value for T in Verification Method"]';
  ok('The dictionary lists the saved pairs by field, with their use in the file', (await dp.locator('.dict-field').filter({ hasText: 'Verification Method' }).count()) === 1 && /\d+ rows?/.test(await dp.locator('.dict-field').filter({ hasText: 'Verification Method' }).textContent()));
  await dp.selectOption(vmT, 'Analysis');
  await dp.getByLabel('New customer code for Verification Method').fill('Insp.');
  await dp.getByLabel('TFS value for the new code in Verification Method').selectOption('Inspection');
  await dp.locator('.dict-field').filter({ hasText: 'Verification Method' }).getByRole('button', { name: 'Add pair' }).click();
  await dp.getByLabel('New customer code for Verification Method').fill('t');
  await dp.locator('.dict-field').filter({ hasText: 'Verification Method' }).getByRole('button', { name: 'Add pair' }).click();
  ok('A code already paired is refused, whatever its case', (await dp.locator('.dict-add [role="alert"]').first().textContent()).startsWith('T is already paired with Analysis'));
  const qtRemove = dp.getByRole('button', { name: /^Remove QT → / });
  await qtRemove.click();
  ok('The drawer counts the unsaved changes', (await dp.locator('.dict-save').textContent()).includes('3 changes not saved'));
  await dp.getByRole('button', { name: 'Close (changes kept)' }).click();
  await dp.waitForTimeout(100);
  ok('Closing the drawer returns focus to its button', (await dp.evaluate(() => document.activeElement?.id)) === 'open-dictionary');
  await dp.locator('#open-dictionary').click();
  ok('Reopened, the drawer still has the unsaved changes', (await dp.locator('.dict-save').textContent()).includes('3 changes not saved'));
  await dp.getByRole('button', { name: 'Save the dictionary' }).click();
  await dp.locator('.dict-save').filter({ hasText: 'Dictionary saved for Falcon.' }).waitFor({ timeout: 10000 }).catch(() => undefined);
  const savedDoc = await (await fetch(SETUP_DOC, { headers: STUB_AUTH })).json();
  ok('Save writes the dictionary into the project\'s setup at once', savedDoc.valuePairs?.['Custom.VerificationMethod']?.T === 'Analysis' && savedDoc.valuePairs['Custom.VerificationMethod']['Insp.'] === 'Inspection' && !('QT' in (savedDoc.valuePairs['Custom.TestPhase'] ?? {})), JSON.stringify(savedDoc.valuePairs));
  await dp.keyboard.press('Escape');
  await dp.waitForTimeout(100);
  ok('Escape closes the drawer and focus returns to its button', (await dp.locator('dialog.dict-drawer').count()) === 0 && (await dp.evaluate(() => document.activeElement?.id)) === 'open-dictionary');
  ok('The Values step says where pairs are saved', (await dp.locator('.step').filter({ has: dp.locator('h2', { hasText: /^Customer codes$/ }) }).textContent()).includes("Pairs are saved with Falcon's setup when you compare"));
  dp.errors = dp.errors.filter((e) => !e.includes('404')); // "no saved setup yet" after the reset above
  ok('No console or page errors (dictionary)', dp.errors.length === 0, dp.errors.join(' | '));
  await dp.context().close();
  const dp2 = await setUp(browser);
  await fillSetup(dp2);
  await dp2.locator('#open-dictionary').click();
  ok('After a reload the saved dictionary is back', (await dp2.inputValue(vmT)) === 'Analysis' && (await dp2.locator('.dict-field').filter({ hasText: 'Verification Method' }).textContent()).includes('Insp.'));
  await dp2.context().close();

  // AI (task 5, DEC-083; set up on the first sign-in, stored and used automatically since DEC-090) against the stub's
  // fake Open WebUI, on a clean saved setup.
  await fetch(DOCS, { method: 'DELETE', headers: STUB_AUTH });
  const ai = await setUp(browser, { ai: 'keep' });
  const setupDialog = ai.locator('dialog.ai-dialog[open]');
  await setupDialog.waitFor({ timeout: 5000 }).catch(() => undefined);
  ok('The first sign-in asks to set up AI', (await setupDialog.count()) === 1 && (await setupDialog.locator('h2').textContent()) === 'Set up AI');
  ok('Open WebUI is one click away, from the relay\'s address, in a new tab', (await ai.locator('#open-webui-link').getAttribute('href')) === 'http://localhost:8090' && (await ai.locator('#open-webui-link').getAttribute('target')) === '_blank');
  await axe(ai, 'Set up AI');
  await ai.fill('#ai-key', 'wrong-key');
  await ai.getByRole('button', { name: 'Check the key and load models' }).click();
  await setupDialog.locator('[role="alert"]').waitFor();
  ok('A rejected Open WebUI key gets a plain message', (await setupDialog.locator('[role="alert"]').textContent()).includes('did not accept the key'));
  await ai.fill('#ai-key', 'stub-owui-key');
  await ai.getByRole('button', { name: 'Check the key and load models' }).click();
  await ai.waitForSelector('#ai-model');
  await ai.selectOption('#ai-model', 'fixture-bad');
  await setupDialog.getByRole('button', { name: 'Save' }).click();
  await ai.locator('dialog.ai-dialog').waitFor({ state: 'detached' });
  await ai.locator('#ai-chip').hover();
  ok('AI visibility (2026-12-22): the chip says what AI does in a tooltip', await ai.locator('.tip-wrap:has(#ai-chip) [role=tooltip]').evaluate((t) => /reads new file layouts/.test(t.textContent)));
  await ai.mouse.move(700, 600);
  ok('The AI chip at the top names the model in use (DEC-094)', (await ai.locator('#ai-chip').textContent()).includes('AI · fixture-bad'));
  ok('The key is stored encrypted in this browser, never as text', await ai.evaluate(() => { const all = Object.entries(localStorage).filter(([k]) => k.startsWith('vcrm-sync:ai:')); return all.length === 1 && !all[0][1].includes('stub-owui-key') && !all[0][1].includes('fixture-bad'); }));
  await fillSetup(ai);
  await ai.waitForSelector('#ai-result', { timeout: 20000 });
  const bad = await ai.locator('#ai-result').textContent();
  ok('A new layout is read by AI on its own; what fails the checks is listed and not used (wrong ID column, invented field, a field used twice)', bad.includes('repeats too many values') && bad.includes('not a field in this query') && bad.includes('another column already has') && (await ai.inputValue('#id-column')) === 'Req ID' && (await ai.inputValue('[id="pair-Test Phase"]')) !== 'System.Description', bad.slice(0, 160));
  await ai.getByRole('button', { name: /account menu/ }).click();
  await ai.getByRole('button', { name: 'AI settings', exact: true }).click();
  ok('AI settings say the key works and name the model', (await ai.locator('dialog.ai-dialog .ai-state').textContent()).includes('Working. Default model: fixture-bad'));
  await ai.selectOption('#ai-model', 'fixture-good');
  await ai.locator('dialog.ai-dialog').getByRole('button', { name: 'Save' }).click();
  await ai.locator('dialog.ai-dialog').waitFor({ state: 'detached' });
  // Make the starting point differ from what AI will suggest, so Undo has something to put back.
  await ai.selectOption('[id="pair-Requirement"]', '');
  // Hold the model's answer a moment, to see the reading stages.
  await ai.route('**/llm/chat', async (r) => { await new Promise((res) => setTimeout(res, 1500)); await r.continue(); });
  await ai.getByRole('button', { name: 'Read again' }).click();
  await ai.locator('.ai-stages').waitFor({ timeout: 5000 }).catch(() => undefined);
  const stages = (await ai.locator('.ai-stages').count()) ? (await ai.locator('.ai-stages').textContent()).replace(/\s+/g, ' ') : '';
  ok('While AI reads, its stages say what was sent and to which model, with Cancel (DEC-094)', stages.includes('Read the sheet: 33 rows') && stages.includes('Sent rows 1 to 13 to fixture-good') && stages.includes('Check the answer against all 33 rows') && (await ai.locator('.ai-busy').getByRole('button', { name: 'Cancel' }).count()) === 1, stages);
  await ai.locator('#ai-result', { hasText: 'AI read the layout.' }).waitFor({ timeout: 20000 });
  await ai.unroute('**/llm/chat');
  await axe(ai, 'setup with AI suggestions');
  ok('The result says it was checked against the whole sheet', (await ai.locator('#ai-result').textContent()).includes('checked against all 33 rows'));
  ok('"What AI was sent" names the rows, the sheet and the model', await ai.locator('.ai-sent').innerText().then((t) => t.includes('Rows 1 to 13 of sheet VCRM') && t.includes('fixture-good')));
  ok('Pairs made by AI are marked AI in "Paired by", with the reason on hover', (await ai.locator('.pairs .src-tag.ai').count()) >= 1 && (await ai.locator('.pairs .tip-wrap:has(.src-tag.ai) .tip').first().textContent()).length > 0);
  ok('Code suggestions say they come from matching rules, not AI', (await ai.locator('#code-review').textContent()).includes('Matching rule') && !(await ai.locator('#code-review').textContent()).includes('AI draft'));
  ok('A good answer is applied as the starting point: header row and ID column', (await ai.inputValue('#header-row')) === '3' && (await ai.inputValue('#id-column')) === 'Req ID');
  // A7: the Requirement pair was cleared by hand above, so a new reading keeps that choice and says so.
  ok('A7: a new reading never overwrites a column the person paired; it says it kept their choice', (await ai.inputValue('[id="pair-Requirement"]')) === '' && (await ai.locator('#ai-kept tr', { hasText: 'Requirement' }).textContent()).includes('Description') && (await ai.locator('#ai-kept').textContent()).includes('Kept your choice'));
  ok('DEC-104: the AI panel says what happened in one sentence, with Undo and Read again beside it', /AI read the layout\. \d+ pairs? applied/.test(await ai.locator('.ai-sum p').textContent()) && (await ai.locator('.ai-sum .ai-actions').getByRole('button', { name: 'Undo' }).count()) === 1 && (await ai.locator('.ai-sum .ai-actions').getByRole('button', { name: 'Read again' }).count()) === 1);
  ok('A7: the result names the checks it ran', (await ai.locator('#ai-checks').textContent()).includes('"Req ID" is filled and unique'));
  ok('AI visibility (2026-12-22): the file summary says AI read the layout, with the model and the pairs applied', /read by AI \(fixture-good\) · \d+ pairs? applied/.test(await ai.locator('#ai-read-tag').textContent()), await ai.locator('#ai-read-tag').count() ? await ai.locator('#ai-read-tag').textContent() : 'no tag');
  await ai.locator('#step-file').screenshot({ path: `${OUT}/ai-file-summary-tag.png` });
  await ai.getByRole('button', { name: 'Undo' }).click();
  ok('AI visibility (2026-12-22): Undo takes the tag out of the file summary', (await ai.locator('#ai-read-tag').count()) === 0);
  ok('Undo puts the earlier choices back', (await ai.inputValue('[id="pair-Requirement"]')) === '' && (await ai.locator('#ai-result').textContent()).includes('Undone'));
  const sent = await (await fetch('http://localhost:8090/api/_last', { headers: { Authorization: 'Bearer stub-owui-key' } })).json();
  const user = JSON.parse(sent.messages.find((m) => m.role === 'user').content);
  ok('Only the header rows and 10 sample rows are sent, never the whole file (DEC-083)', user.topRows.length === 13 && user.topRows.at(-1).row === 13 && !JSON.stringify(sent).includes('FAL-5.3.'), `${user.topRows.length} rows, last row ${user.topRows.at(-1).row}`);
  // Expected: 404 for "no setup saved yet" (the DELETE above) and 401 for the wrong key sent on purpose.
  ok('No console or page errors (AI)', ai.errors.filter((e) => !/status of (401|404)/.test(e)).length === 0, ai.errors.slice(0, 3).join(' | ') || 'none');
  // Next time: no setup question, the stored key is used by itself.
  await ai.reload();
  await ai.waitForSelector('#query-ref, .choose');
  await ai.waitForTimeout(1500);
  ok('After a reload the stored key is used: no setup question', (await ai.locator('dialog.ai-dialog[open]').count()) === 0 && (await ai.locator('.ai-problem').count()) === 0);
  // A key Open WebUI no longer accepts (rotated): the app says so and asks for a new one.
  await fetch('http://localhost:8090/_stub/owui-key', { method: 'POST', headers: STUB_AUTH, body: JSON.stringify({ key: 'rotated-key' }) });
  await ai.reload();
  await ai.locator('.ai-problem').waitFor({ timeout: 8000 }).catch(() => undefined);
  ok('A rotated key is caught when the workspace opens, with a way to paste a new one', (await ai.locator('.ai-problem').count()) === 1 && (await ai.locator('.ai-problem').textContent()).includes('no longer accepts your key'));
  await fetch('http://localhost:8090/_stub/owui-key', { method: 'POST', headers: STUB_AUTH, body: JSON.stringify({ key: 'stub-owui-key' }) });
  await ai.locator('.ai-problem').getByRole('button', { name: 'AI settings' }).click();
  await ai.getByRole('button', { name: 'Remove the key' }).click();
  ok('Remove the key clears it from this browser', await ai.evaluate(() => !Object.keys(localStorage).some((k) => k.startsWith('vcrm-sync:ai:'))));
  await ai.context().close();

  // DEC-097: inside ADO there is no server; the page calls Open WebUI directly (its CORS allows the page), with only
  // the allowed models offered. The stub's Open WebUI answers CORS like Open WebUI with CORS_ALLOW_ORIGIN set.
  await fetch(DOCS, { method: 'DELETE', headers: STUB_AUTH });
  const dai = await setUp(browser, { ai: 'keep', config: { OPENWEBUI_URL: 'http://localhost:8090', LLM_ALLOWED_MODELS: 'fixture-good' } });
  const daiCalls = { direct: [], relay: [] };
  dai.on('request', (r) => { if (r.url().startsWith('http://localhost:8090/api/')) daiCalls.direct.push(r.url()); if (r.url().includes('/llm/')) daiCalls.relay.push(r.url()); });
  const daiDialog = dai.locator('dialog.ai-dialog[open]');
  await daiDialog.waitFor({ timeout: 5000 }).catch(() => undefined);
  ok('Direct: with an Open WebUI address set, AI is offered without asking the relay, linking to that address', (await daiDialog.count()) === 1 && (await dai.locator('#open-webui-link').getAttribute('href')) === 'http://localhost:8090');
  await dai.fill('#ai-key', 'stub-owui-key');
  await dai.getByRole('button', { name: 'Check the key and load models' }).click();
  await dai.waitForSelector('#ai-model');
  ok('Direct: only the allowed models are offered', JSON.stringify(await dai.locator('#ai-model option').allTextContents()) === JSON.stringify(['fixture-good']));
  await daiDialog.getByRole('button', { name: 'Save' }).click();
  await dai.locator('dialog.ai-dialog').waitFor({ state: 'detached' });
  await fillSetup(dai);
  await dai.locator('#ai-result', { hasText: 'AI read the layout.' }).waitFor({ timeout: 20000 });
  ok('Direct: the layout is read by Open WebUI called from the page, never through the relay', daiCalls.direct.some((u) => u.endsWith('/api/chat/completions')) && daiCalls.relay.length === 0, JSON.stringify(daiCalls));
  dai.errors = dai.errors.filter((e) => !e.includes('404'));
  ok('No console or page errors (AI direct)', dai.errors.length === 0, dai.errors.slice(0, 3).join(' | '));
  await dai.context().close();
  const nai = await setUp(browser, { ai: 'keep', config: { OPENWEBUI_URL: 'http://localhost:8099' } });
  const naiDialog = nai.locator('dialog.ai-dialog[open]');
  await naiDialog.waitFor({ timeout: 5000 }).catch(() => undefined);
  await nai.fill('#ai-key', 'stub-owui-key');
  await nai.getByRole('button', { name: 'Check the key and load models' }).click();
  await naiDialog.locator('[role="alert"]').waitFor();
  ok('Direct: an Open WebUI the page cannot reach says so, naming CORS and HTTPS for the administrator', (await naiDialog.locator('[role="alert"]').textContent()).includes('could not be reached from this page') && (await naiDialog.locator('[role="alert"]').textContent()).includes('CORS'));
  await nai.context().close();

  // Dark, and the minimum width, on the fixture as generated (the update above changed some items).
  await fetch('http://localhost:8090/_stub/reset', { method: 'POST', headers: STUB_AUTH });

  // Help (DEC-094): the first-visit tour, the guide, info marks, tooltips, the AI chip and the counts line.
  const h = await setUp(browser, { tour: 'show' });
  await h.locator('.tour-card').waitFor({ timeout: 8000 }).catch(() => undefined);
  const t1 = (await h.locator('.tour-card').count()) ? await h.locator('#tour-title').textContent() : '';
  ok('The first visit starts a short tour, on the TFS query', t1.startsWith('1 of 5 · The TFS query'), t1);
  await axe(h, 'tour');
  await h.locator('.tour-card').getByRole('button', { name: 'Next' }).click();
  await h.locator('.tour-card').getByRole('button', { name: 'Next' }).click();
  ok('The tour shows where AI is set up', (await h.locator('#tour-title').textContent()) === '3 of 5 · AI');
  await h.keyboard.press('Escape');
  ok('Escape ends the tour, and it is remembered', (await h.locator('.tour-card').count()) === 0 && await h.evaluate(() => localStorage.getItem('vcrm-sync:tour-seen') === '1'));
  await h.reload();
  await h.waitForSelector('#query-ref, .choose');
  await aiLater(h);
  await h.waitForTimeout(800);
  ok('After a reload the tour does not come back', (await h.locator('.tour-card').count()) === 0);
  ok('The AI chip says when AI is not set up', (await h.locator('#ai-chip').textContent()).includes('AI: not set up'));
  ok('Before a file, the page says what AI would do, with a way to set it up', (await h.locator('#ai-before').textContent()).includes('Set up AI'));
  await h.locator('#ai-chip').click();
  ok('The AI chip opens AI settings', (await h.locator('dialog.ai-dialog[open]').count()) === 1);
  await h.keyboard.press('Escape');
  await h.locator('dialog.ai-dialog[open]').waitFor({ state: 'detached', timeout: 3000 }).catch(() => undefined);
  await h.getByRole('button', { name: 'Help', exact: true }).click();
  await h.waitForSelector('#guide');
  ok('Help opens the guide for this screen, on its first topic', (await h.locator('#guide-title').textContent()) === 'Guide: setting up a comparison' && await h.locator('#topic-what').evaluate((d) => d.open) && (await h.getAttribute('#help-button', 'aria-expanded')) === 'true');
  await axe(h, 'setup guide');
  await h.keyboard.press('Escape');
  ok('Escape closes the guide and focus returns to Help', (await h.locator('#guide').count()) === 0 && (await h.evaluate(() => document.activeElement?.id)) === 'help-button');
  await h.locator('#step-query .info-mark').click();
  ok('An info mark opens its own topic', await h.locator('#topic-query').evaluate((d) => d.open));
  await h.locator('#guide').getByRole('button', { name: 'Close' }).click();
  await h.locator('#step-file .info-mark').focus();
  await h.waitForTimeout(500);
  const tipOn = await h.locator('#step-file .tip').evaluate((t) => getComputedStyle(t).visibility === 'visible');
  await h.keyboard.press('Escape');
  await h.waitForTimeout(50);
  const tipOff = await h.locator('#step-file .tip').evaluate((t) => getComputedStyle(t).visibility === 'hidden');
  ok('A tooltip shows on keyboard focus and Escape hides it (WCAG 1.4.13)', tipOn && tipOff);
  await fillSetup(h);
  await compare(h);
  await h.waitForTimeout(400);
  {
    await h.locator('#counts-info').click();
    const acct = (await h.locator('#counts-line').innerText()).replace(/\s+/g, ' ');
    await h.keyboard.press('Escape');
    ok('DEC-104: the counts are explained with their units, and the list adds up', acct.includes('Matched 24 IDs on both sides') && acct.includes('3 Customer only (not in the selected query), 3 TFS only') && acct.includes('In the list 31 rows = 24 + 3 + 3 + 1'), acct);
  }
  ok('No "Setup saved" toast: the summary says it once', (await h.locator('.fx-toast').allInnerTexts()).every((t) => !t.includes('Setup saved')));
  ok('Each status filter explains itself in a tooltip', (await h.locator('.seg button.differs').evaluate((b) => document.getElementById(b.getAttribute('aria-describedby') ?? '')?.textContent ?? '')).includes('at least one field different'));
  await h.getByRole('button', { name: 'Help', exact: true }).click();
  await h.waitForSelector('#guide');
  ok('On the results, Help opens the results guide', (await h.locator('#guide-title').textContent()) === 'Guide: reading the results');
  await axe(h, 'results guide');
  await h.keyboard.press('Escape');
  // Inside ADO the page takes ADO's blue, font and flat panels (DEC-094). Approximation: the same page with the in-ADO
  // class, since the stand-alone app always has its own bar.
  await h.evaluate(() => document.querySelectorAll('.vcrm').forEach((v) => v.classList.add('in-ado'))); // the shell and the workspace
  await settle(h); // the class arrives mid-page here, so the panels' shadow transition runs once
  const inAdo = await h.evaluate(() => { const v = [...document.querySelectorAll('.vcrm')].at(-1); return { font: getComputedStyle(v).fontFamily, shadow: getComputedStyle(document.querySelector('.panel')).boxShadow }; });
  ok('Inside ADO: ADO\'s font and flat panels', inAdo.font.startsWith('"Segoe UI"') && inAdo.shadow === 'none', JSON.stringify(inAdo));
  await axe(h, 'results inside ADO (approximation) light');
  await h.emulateMedia({ colorScheme: 'dark' });
  await axe(h, 'results inside ADO (approximation) dark');
  h.errors = h.errors.filter((e) => !e.includes('404'));
  ok('No console or page errors (help)', h.errors.length === 0, h.errors.slice(0, 3).join(' | '));
  await h.context().close();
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

  // Navigation (DEC-096, mockup M11): Setup › Results, a new comparison, out-of-date results, browser Back, leaving.
  const navSaved = await (await fetch(SETUP_DOC, { headers: STUB_AUTH })).json(); // put back after: this section leaves Test Phase out
  const nv = await setUp(browser);
  await fillSetup(nv);
  ok('Trail before the first comparison: Setup is current, Results is not offered', (await nv.locator('.trail [aria-current="page"]').textContent()) === 'Setup' && (await nv.locator('.trail button', { hasText: 'Results' }).count()) === 0);
  await compare(nv);
  ok('Trail on the results: Results is current, Setup is the way back', (await nv.locator('.trail [aria-current="page"]').textContent()) === 'Results' && (await nv.locator('.trail button', { hasText: 'Setup' }).count()) === 1);
  ok('Standalone: the address says where you are', (await nv.evaluate(() => location.hash)) === '#results');
  await nv.goBack();
  await nv.waitForSelector('#step-query');
  ok('Browser Back goes from the results to the setup, inside the app', (await nv.evaluate(() => location.hash)) === '#setup' && (await nv.locator('#back-to-results').count()) === 1);
  await nv.goForward();
  await nv.waitForSelector('[data-key]');
  ok('Browser Forward returns to the results', (await nv.evaluate(() => location.hash)) === '#results');
  await nv.locator('#new-comparison').click();
  await nv.waitForSelector('#kept');
  const kept = (await nv.locator('#kept').innerText()).replace(/\s+/g, ' ');
  ok('New comparison says what it keeps: the query, the column pairs and the dictionary', kept.includes('Kept from the last one') && kept.includes('VCRM Falcon') && /\d+ column pairs?/.test(kept) && kept.includes('dictionary'), kept);
  ok('New comparison asks for the next file and names the last one; the old results are not offered as current', (await nv.locator('#last-file').innerText()).includes('falcon-rev-c.xlsx') && (await nv.locator('#back-to-results').count()) === 0 && (await nv.locator('#step-file .drop-empty').count()) === 1);
  await axe(nv, 'new comparison');
  await nv.getByRole('button', { name: 'Keep the current results' }).click();
  await nv.waitForSelector('[data-key]');
  ok('"Keep the current results" returns to them as they were', (await nv.locator('.trail [aria-current="page"]').textContent()) === 'Results' && (await nv.locator('#stale-note').count()) === 0);
  await nv.getByRole('button', { name: 'Change setup' }).click();
  await nv.selectOption('[id="pair-Test Phase"]', '');
  if (await nv.getByRole('button', { name: 'Leave it out' }).count()) await nv.getByRole('button', { name: 'Leave it out' }).first().click(); // the column question, answered
  ok('The step that changed says so; the others do not', (await nv.locator('#step-read .changed-tag').innerText()).includes('Changed: the column pairs') && (await nv.locator('#step-query .changed-tag, #step-codes .changed-tag').count()) === 0);
  // The change marks and notes in both themes, standalone and inside ADO (G-042).
  for (const [scheme, host] of [['light', 'standalone'], ['dark', 'standalone'], ['light', 'ado'], ['dark', 'ado']]) {
    await nv.emulateMedia({ colorScheme: scheme });
    await nv.evaluate((ado) => document.querySelectorAll('.vcrm').forEach((v) => v.classList.toggle('in-ado', ado)), host === 'ado');
    await settle(nv);
    await axe(nv, `setup with a change mark, ${host} ${scheme}`);
    const mk = await nv.evaluate(ICON_CONTRAST);
    ok(`Icons stand out 3:1 (setup with a change mark, ${host}, ${scheme}, ${mk.n} icons)`, mk.bad.length === 0, mk.bad.slice(0, 4).join(' | '));
    if (scheme === 'dark' && host === 'ado') await nv.screenshot({ path: `${OUT}/nav-change-mark-ado-dark.png` });
  }
  await nv.emulateMedia({ colorScheme: 'light' });
  await nv.evaluate(() => document.querySelectorAll('.vcrm').forEach((v) => v.classList.remove('in-ado')));
  await settle(nv);
  await nv.locator('#step-read').screenshot({ path: `${OUT}/nav-change-mark.png` });
  ok('After a setup change: "Back to the earlier results", out of date in the trail, Compare primary', (await nv.locator('#back-to-results').innerText()).includes('Back to the earlier results') && (await nv.locator('.trail').innerText()).includes('out of date') && (await nv.locator('#compare-bar .btn.primary').innerText()).startsWith('Compare'));
  await nv.locator('#back-to-results').click();
  await nv.waitForSelector('#stale-note');
  ok('Out-of-date results name what changed, with Compare again', (await nv.locator('#stale-note').innerText()).includes('the column pairs changed') && (await nv.locator('#stale-note').getByRole('button', { name: 'Compare again' }).count()) === 1);
  ok('Out of date: Compare again is the one primary action; Export stays; Update in TFS is off', (await nv.locator('main .btn.primary').allInnerTexts()).map((t) => t.trim()).join('|') === 'Compare again' && await nv.getByRole('button', { name: /Export/ }).isEnabled() && await nv.getByRole('button', { name: 'Compare again to update TFS' }).isDisabled());
  await nv.locator('[data-key="FAL-2.1"]').click();
  ok('Out of date: the details panel does not update TFS either, and says why', await nv.locator('.update-box .btn.primary').isDisabled() && (await nv.locator('#update-blocked').innerText()).includes('Compare again first'));
  await axe(nv, 'results out of date');
  const navIcons = await nv.evaluate(ICON_CONTRAST);
  ok(`Icons stand out 3:1 (results out of date, ${navIcons.n} icons)`, navIcons.bad.length === 0, navIcons.bad.slice(0, 4).join(' | '));
  await nv.screenshot({ path: `${OUT}/nav-results-out-of-date.png` });
  await nv.locator('#stale-note').getByRole('button', { name: 'Compare again' }).click();
  await nv.waitForFunction(() => !document.getElementById('stale-note'));
  await nv.locator('.trail').getByRole('button', { name: 'Setup' }).click();
  ok('After Compare again no step is marked as changed', (await nv.locator('.changed-tag').count()) === 0);
  await nv.locator('#back-to-results').click();
  await nv.waitForSelector('[data-key]');
  ok('Compare again clears the mark; Test Phase is no longer compared', !(await nv.locator('.trail').innerText()).includes('out of date') && !(await nv.locator('#field-filter').innerText()).includes('Test Phase'));
  await nv.locator('#new-comparison').click();
  await nv.setInputFiles('#vcrm-file', path.join(FIX, 'vcrm/falcon-rev-c-moved.xlsx'));
  await nv.waitForFunction(() => !document.getElementById('kept'));
  ok('Another file clears the results: no way back to them, Results not offered', (await nv.locator('#back-to-results').count()) === 0 && (await nv.locator('.trail button', { hasText: 'Results' }).count()) === 0);
  nv.errors = nv.errors.filter((e) => !e.includes('404'));
  const navAfter = await (await fetch(SETUP_DOC, { headers: STUB_AUTH })).json();
  await fetch(DOCS, { method: 'PATCH', headers: STUB_AUTH, body: JSON.stringify({ ...navAfter, columnPairs: navSaved.columnPairs, layouts: navSaved.layouts, valuePairs: navSaved.valuePairs }) });
  ok('No console or page errors (navigation)', nv.errors.length === 0, nv.errors.slice(0, 3).join(' | '));
  await nv.context().close();
  // Leaving with results on screen asks first: closing or reloading, and switching project.
  const lv = await setUp(browser);
  await fillSetup(lv);
  await compare(lv);
  await lv.reload();
  await lv.waitForSelector('#restored-note');
  ok('A reload brings the results back for this tab, saying the file is not kept', (await lv.locator('[data-key]').count()) > 0 && (await lv.evaluate(() => location.hash)) === '#results' && (await lv.locator('#restored-note').innerText()).includes("customer file isn't kept"));
  ok('Restored results: Export works; TFS is not updated until the file is added again', await lv.getByRole('button', { name: /Export/ }).isEnabled() && await lv.getByRole('button', { name: 'Add the file again to update TFS' }).isDisabled());
  await lv.locator('[data-key="FAL-2.1"]').click();
  ok('Restored results: the details panel says why it does not update', (await lv.locator('#update-blocked').innerText()).includes("file isn't kept after a reload"));
  ok('Restored results are kept sealed: no requirement text in this tab\'s storage', await lv.evaluate(() => Object.keys(sessionStorage).filter((k) => k.startsWith('vcrm-sync:results:')).every((k) => !sessionStorage.getItem(k).includes('FAL-2.1'))));
  await axe(lv, 'results restored after a reload');
  await lv.emulateMedia({ colorScheme: 'dark' });
  await settle(lv);
  await axe(lv, 'results restored after a reload, dark');
  const rs = await lv.evaluate(ICON_CONTRAST);
  ok(`Icons stand out 3:1 (restored results with the details reason, dark, ${rs.n} icons)`, rs.bad.length === 0, rs.bad.slice(0, 4).join(' | '));
  await lv.screenshot({ path: `${OUT}/nav-restored-dark.png` });
  await lv.emulateMedia({ colorScheme: 'light' });
  const otherTab = await lv.context().newPage();
  await otherTab.goto('http://localhost:5175/');
  await otherTab.waitForSelector('#query-ref, .choose');
  await savedSettled(otherTab);
  ok('Another tab (or the tab closed and opened again) starts without them', (await otherTab.locator('[data-key]').count()) === 0);
  await otherTab.close();
  await lv.selectOption('#project-choice', 'Empty example');
  await lv.waitForSelector('#switch-dialog[open]');
  ok('Switching project with results asks first; "Stay" has focus', (await lv.evaluate(() => document.activeElement?.textContent)) === 'Stay in Falcon' && (await lv.locator('#switch-title').textContent()) === 'Switch to Empty example?');
  await axe(lv, 'switch project');
  await lv.screenshot({ path: `${OUT}/nav-switch-project.png` });
  await lv.keyboard.press('Escape');
  await lv.waitForFunction(() => !document.getElementById('switch-dialog'));
  ok('Escape stays: the project and the results are kept', (await lv.inputValue('#project-choice')) === 'Falcon' && (await lv.locator('[data-key]').count()) > 0);
  await lv.selectOption('#project-choice', 'Empty example');
  await lv.getByRole('button', { name: 'Switch project' }).click();
  await lv.waitForSelector('#query-ref, .choose');
  ok('"Switch project" opens the other project', (await lv.inputValue('#project-choice')) === 'Empty example' && (await lv.locator('[data-key]').count()) === 0);
  await lv.selectOption('#project-choice', 'Falcon');
  await lv.waitForSelector('#query-ref, .choose');
  await savedSettled(lv);
  ok('Back in the first project, its results were cleared as the question said', (await lv.locator('[data-key]').count()) === 0);
  await lv.context().close();
  // The returning user's choice, in both themes (axe), and Start fresh.
  for (const scheme of ['light', 'dark']) {
    const rc = await setUp(browser, { scheme, start: 'ask' });
    await rc.waitForSelector('.choose');
    await axe(rc, `returning user ${scheme}`);
    const rIcons = await rc.evaluate(ICON_CONTRAST);
    ok(`Icons stand out 3:1 (returning user, ${scheme}, ${rIcons.n} icons)`, rIcons.n > 0 && rIcons.bad.length === 0, rIcons.bad.slice(0, 4).join(' | '));
    await rc.screenshot({ path: `${OUT}/nav-returning-user-${scheme}.png` });
    if (scheme === 'light') {
      const before = await (await fetch(SETUP_DOC, { headers: STUB_AUTH })).json();
      await rc.locator('#pickup-fresh').click();
      await rc.waitForSelector('#query-ref');
      const after = await (await fetch(SETUP_DOC, { headers: STUB_AUTH })).json();
      ok('Start fresh: nothing prefilled, the saved setup kept, the dictionary still applies', (await rc.inputValue('#query-ref')) === '' && (await rc.locator('#saved-status').textContent()).includes('Starting fresh') && JSON.stringify(after) === JSON.stringify(before));
    }
    await rc.context().close();
  }

  // DEC-098: a customer value with no valid mapping is an exception in every choice field, Test Phase (a multivalue
  // control, a suggested list) included; the form's own list and the project's cascade rules are read and applied.
  {
    const XLSX = require('xlsx');
    const wb = XLSX.read(fs.readFileSync(path.join(FIX, 'vcrm/falcon-rev-c.xlsx')));
    const sh = wb.Sheets.VCRM;
    sh.E5 = { t: 's', v: 'QT; Burn-in' }; // FAL-1.2: Burn-in has no pair and is not a Test Phase value
    sh.E8 = { t: 's', v: 'QT; ATP' }; // FAL-1.5, Level Unit: Acceptance, which the cascade below rules out for Unit
    const file = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
    await fetch('http://localhost:8090/_stub/manifest', { method: 'POST', headers: STUB_AUTH, body: JSON.stringify({ cascades: { 'Custom.Level': { Unit: { 'Custom.TestPhase': ['Qualification'] } } } }) });
    const st = await setUp(browser);
    const asked = [];
    st.on('request', (r) => { if (/\/layout\?|\/properties\?/.test(r.url())) asked.push(new URL(r.url()).pathname.split('/').pop()); });
    await st.fill('#query-ref', 'Shared Queries/VCRM Falcon');
    await st.getByRole('button', { name: 'Read the query' }).click();
    await st.waitForSelector('#id-field');
    ok('Reading the query also reads the form layout and the project properties (the multivalue control, the cascade rules)', asked.includes('layout') && asked.includes('properties'), JSON.stringify(asked));
    await st.setInputFiles('#vcrm-file', { name: 'falcon-rev-c-burn-in.xlsx', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', buffer: file });
    await chooseVcrmSheet(st);
    await st.waitForSelector('#header-row');
    ok('Setup asks for a pair for the unknown Test Phase code', await st.locator('[id="val-Custom.TestPhase-Burn-in"]').count().then((n) => n === 1));
    const tpOptions = await st.locator('[id="val-Custom.TestPhase-Burn-in"] option').allTextContents();
    ok('The Test Phase picker offers the acceptable values ADO gives: the picklist and the multivalue control\'s own Values (EMC is only in the control)', ['Qualification', 'Acceptance', 'Factory acceptance', 'EMC'].every((v) => tpOptions.includes(v)), JSON.stringify(tpOptions));
    await compare(st);
    const reason = (k) => st.locator(`[data-key="${k}"]`).innerText();
    ok('A Test Phase code with no valid mapping makes its row an Exception (DEC-098)', (await st.locator('[data-key="FAL-1.2"] .pill.exception').count()) === 1 && (await reason('FAL-1.2')).includes('Test Phase'), (await reason('FAL-1.2')).replace(/\s+/g, ' ').slice(0, 200));
    await st.locator('[data-key="FAL-1.2"]').click();
    ok('Its details name the code and the field, and offer no update to TFS', (await st.locator('#insp').innerText()).includes('Burn-in has no pair in the dictionary for Test Phase') && (await st.locator('#insp .update-box').count()) === 0);
    ok('A value a cascade rule rules out for this item is an Exception, naming the cascade', (await st.locator('[data-key="FAL-1.5"] .pill.exception').count()) === 1 && await st.locator('[data-key="FAL-1.5"]').click().then(() => st.locator('#insp').innerText()).then((t) => t.includes('Acceptance is on Test Phase\'s list, but a cascade rule does not allow it for this requirement.') && t.includes('A cascade rule rules it out · Contact the ALM team')));
    ok('Values that pair as sets still match: "QT; ATP" against Qualification;Acceptance (FAL-1.3)', (await st.locator('[data-key="FAL-1.3"] .pill.exception').count()) === 0);
    await axe(st, 'exceptions for unmapped and cascade values');
    await st.screenshot({ path: `${OUT}/dec098-exceptions.png` });
    st.errors = st.errors.filter((e) => !e.includes('404'));
    ok('No console or page errors (DEC-098)', st.errors.length === 0, st.errors.slice(0, 3).join(' | '));
    await st.context().close();
    await fetch('http://localhost:8090/_stub/manifest', { method: 'POST', headers: STUB_AUTH, body: 'null' });

    // A saved pair to a value ADO no longer accepts is asked again, naming it; it is not used to compare or write.
    const savedNow = await (await fetch(SETUP_DOC, { headers: STUB_AUTH })).json();
    await fetch(DOCS, { method: 'PATCH', headers: STUB_AUTH, body: JSON.stringify({ ...savedNow, valuePairs: { ...savedNow.valuePairs, 'Custom.TestPhase': { ...(savedNow.valuePairs?.['Custom.TestPhase'] ?? {}), QT: 'Burn-in phase' } } }) });
    const sp2 = await setUp(browser, { start: 'ask' });
    await sp2.locator('#pickup-continue').click();
    await sp2.waitForSelector('#id-field');
    await sp2.setInputFiles('#vcrm-file', path.join(FIX, 'vcrm/falcon-rev-c.xlsx'));
    await chooseVcrmSheet(sp2);
    await sp2.waitForSelector('#header-row');
    const qtRow = sp2.locator('#code-review tr', { has: sp2.locator('[id="val-Custom.TestPhase-QT"]') });
    ok('A saved pair ADO no longer accepts is unresolved again, naming the old value', (await qtRow.innerText()).includes('No longer in TFS') && (await qtRow.innerText()).includes('Unresolved'));
    ok('Its row shows it unpaired, saying why', (await sp2.locator('[id="val-Custom.TestPhase-QT"]').inputValue()) === '' && (await sp2.locator('[id="val-Custom.TestPhase-QT"] option').first().textContent()).includes('Burn-in phase is no longer accepted'));
    await axe(sp2, 'setup with a pair ADO no longer accepts');
    await qtRow.screenshot({ path: `${OUT}/dec098-stale-pair.png` });
    await sp2.context().close();
    const after = await (await fetch(SETUP_DOC, { headers: STUB_AUTH })).json();
    await fetch(DOCS, { method: 'PATCH', headers: STUB_AUTH, body: JSON.stringify({ ...after, valuePairs: savedNow.valuePairs }) });
  }

  // DEC-100: values TFS lacks are marked for the ALM team (the red "ALM" chip, mockup M12 B); fields TFS would refuse
  // are left out; ADO's dry run runs in the confirmation; and what was sent is counted: nothing for exception rows or
  // for an item the dry run refused.
  {
    const XLSX = require('xlsx');
    await fetch('http://localhost:8090/_stub/reset', { method: 'POST', headers: STUB_AUTH });
    // A saved pair to a value TFS no longer has, compared as it stands.
    const savedNow = await (await fetch(SETUP_DOC, { headers: STUB_AUTH })).json();
    await fetch(DOCS, { method: 'PATCH', headers: STUB_AUTH, body: JSON.stringify({ ...savedNow, valuePairs: { ...savedNow.valuePairs, 'Custom.TestPhase': { ...(savedNow.valuePairs?.['Custom.TestPhase'] ?? {}), QT: 'Burn-in phase' } } }) });
    const al = await setUp(browser, { start: 'ask' });
    await al.locator('#pickup-continue').click();
    await al.waitForSelector('#id-field');
    await al.setInputFiles('#vcrm-file', path.join(FIX, 'vcrm/falcon-rev-c.xlsx'));
    await chooseVcrmSheet(al);
    await al.waitForSelector('#header-row');
    ok('Setup: the pair TFS no longer accepts carries the ALM chip', (await al.locator('tr', { has: al.locator('[id="val-Custom.TestPhase-QT"]') }).locator('.alm-chip').count()) === 1);
    await al.getByRole('button', { name: 'Compare' }).click();
    await al.waitForSelector('[data-key]');
    const almRow = al.locator('[data-key]', { has: al.locator('.alm-chip') }).first();
    ok('Rows whose value TFS lacks are Exceptions with the red ALM chip, its note in words for screen readers', (await almRow.count()) === 1 && (await almRow.locator('.pill.exception').count()) === 1 && (await almRow.locator('.alm-chip').innerText()).includes('TFS lacks this value · Contact the ALM team'));
    await almRow.click();
    const block = await al.locator('#insp .alm-block').innerText();
    ok('Its details say it in words: the chip\'s note, the stale pair, and what to ask the ALM team', block.includes('TFS lacks this value · Contact the ALM team') && block.includes('The dictionary pairs QT with Burn-in phase') && block.includes('Ask the ALM team to add Burn-in phase'), block.replace(/\s+/g, ' ').slice(0, 200));
    await settle(al);
    await axe(al, 'results with values TFS lacks (ALM)');
    await al.screenshot({ path: `${OUT}/alm-results.png` });
    await al.locator('#insp').screenshot({ path: `${OUT}/alm-details.png` });
    const [adl] = await Promise.all([al.waitForEvent('download'), al.getByRole('button', { name: 'Export to Excel' }).click()]);
    const awb = XLSX.read(fs.readFileSync(await adl.path()));
    const fix = XLSX.utils.sheet_to_json(awb.Sheets['Values to fix (ALM)'], { header: 1, defval: '' });
    const qt = fix.find((r) => r[0] === 'Test Phase' && r[1] === 'QT');
    ok('The report\'s "Values to fix (ALM)" sheet lists QT with its reason, rows and the ALM action', !!qt && qt[3] === "The dictionary pairs it with Burn-in phase, which TFS's list no longer has" && /^\d+: /.test(qt[2]) && qt[4].includes('ALM'), JSON.stringify(qt));
    const asum = XLSX.utils.sheet_to_json(awb.Sheets.Summary, { header: 1 });
    ok('The report\'s Summary counts the values to fix and the ALM ones', /^\d+ \(ALM: [1-9]\d*\)$/.test(String(asum.find((r) => r[0] === 'Values to fix')?.[1])), String(asum.find((r) => r[0] === 'Values to fix')?.[1]));
    al.errors = al.errors.filter((e) => !e.includes('404'));
    ok('No console or page errors (ALM marking)', al.errors.length === 0, al.errors.slice(0, 3).join(' | '));
    await al.context().close();
    // G-048: the ALM chip and its details in both themes, at 1,024 px and inside ADO (its colours and font).
    for (const [scheme, width, host] of [['dark', 1440, 'standalone'], ['light', 1024, 'ado'], ['dark', 1024, 'ado']]) {
      const g = await setUp(browser, { start: 'ask', scheme, width });
      if (host === 'ado') await g.evaluate(() => document.querySelectorAll('.vcrm').forEach((v) => v.classList.add('in-ado')));
      await g.locator('#pickup-continue').click();
      await g.waitForSelector('#id-field');
      await g.setInputFiles('#vcrm-file', path.join(FIX, 'vcrm/falcon-rev-c.xlsx'));
      await chooseVcrmSheet(g);
      await g.waitForSelector('#header-row');
      await g.getByRole('button', { name: 'Compare' }).click();
      await g.waitForSelector('[data-key]');
      await g.locator('[data-key]', { has: g.locator('.alm-chip') }).first().click();
      await settle(g);
      const tag = `${host}, ${scheme}, ${width} px`;
      await axe(g, `ALM chip and details (${tag})`);
      const ic = await g.evaluate(ICON_CONTRAST);
      ok(`Icon contrast >= 3:1 with the ALM chip (${tag})`, ic.bad.length === 0, ic.bad.slice(0, 4).join(' | '));
      const of = await g.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      ok(`No page overflow with the ALM chip (${tag})`, of <= 0, `${of}px`);
      await g.screenshot({ path: `${OUT}/alm-${host}-${scheme}-${width}.png` });
      await g.context().close();
    }
    const after = await (await fetch(SETUP_DOC, { headers: STUB_AUTH })).json();
    await fetch(DOCS, { method: 'PATCH', headers: STUB_AUTH, body: JSON.stringify({ ...after, valuePairs: savedNow.valuePairs }) });

    // TFS's rules, as the stub plays them: State is required on FAL-2.2's work item, and Verification Level is read-only.
    await fetch('http://localhost:8090/_stub/rules', { method: 'POST', headers: STUB_AUTH, body: JSON.stringify([{ field: 'System.State', name: 'State', workItems: [51015] }]) });
    await fetch('http://localhost:8090/_stub/field-flags', { method: 'POST', headers: STUB_AUTH, body: JSON.stringify({ 'Custom.Level': { readOnly: true } }) });
    const dr = await setUp(browser);
    await fillSetup(dr);
    await compare(dr);
    await dr.fill('#q', 'FAL-2.4');
    await dr.locator('[data-key="FAL-2.4"]').click();
    const insp24 = await dr.locator('#insp').innerText();
    ok('A field TFS marks read-only is left out of the update, saying which and why', insp24.includes('Verification Level is not written: TFS marks this field read-only.') && (await dr.locator('#insp .update-box').count()) === 0, insp24.replace(/\s+/g, ' ').slice(0, 200));
    await dr.fill('#q', '');
    await fetch('http://localhost:8090/_stub/patches', { method: 'DELETE', headers: STUB_AUTH });
    await dr.getByRole('button', { name: /^Update all 4 Differs in TFS/ }).click();
    await dr.getByRole('button', { name: 'Update 3 work items', exact: true }).waitFor();
    const failList = await dr.locator('#check-fail').innerText();
    ok('The dry run finds the rule refusal before anything is sent: "Would fail" names it, with the ALM chip', failList.includes('51015') && failList.includes("TFS's rules refuse the value of State.") && (await dr.locator('#check-fail .alm-chip').count()) === 1, failList.replace(/\s+/g, ' ').slice(0, 200));
    ok('When the check ends, the focus is on its summary, so the lists are read before Update (owner, 2026-12-09)', await dr.evaluate(() => document.activeElement?.id === 'confirm-title' && document.activeElement.textContent === 'Update 3 work items in TFS?'));
    await axe(dr, 'confirmation after the dry run');
    await dr.locator('dialog[open]').screenshot({ path: `${OUT}/dry-run-confirm.png` });
    const dry = await (await fetch('http://localhost:8090/_stub/patches', { headers: STUB_AUTH })).json();
    // The dev server's React StrictMode starts the check twice on open (the first is cancelled); the build checks once.
    ok('Before confirming, only dry runs were sent, for exactly the items offered', dry.every((x) => x.validateOnly) && JSON.stringify([...new Set(dry.map((x) => x.id))].sort()) === '[51014,51015,51016,51018]', JSON.stringify(dry));
    await dr.getByRole('button', { name: 'Update 3 work items', exact: true }).click();
    await dr.waitForSelector('#update-results');
    const sent = await (await fetch('http://localhost:8090/_stub/patches', { headers: STUB_AUTH })).json();
    const writes = sent.filter((x) => !x.validateOnly).map((x) => x.id).sort();
    ok('Only the items that passed are written: none for exception rows, the refused item or the read-only field', JSON.stringify(writes) === '[51014,51016,51018]' && sent.every((x) => [51014, 51015, 51016, 51018].includes(x.id)), JSON.stringify(sent));
    const res = await dr.locator('#update-results').innerText();
    ok('The update\'s results list the refusal as not updated, by TFS\'s check', res.includes('3 work items updated') && res.includes('51015') && res.includes("TFS's check refused it"), res.replace(/\s+/g, ' ').slice(0, 200));
    await dr.waitForFunction(() => !document.querySelector('.callout [role="status"] .spinner, .callout .spinner'));
    const [ddl] = await Promise.all([dr.waitForEvent('download'), dr.getByRole('button', { name: 'Export to Excel' }).click()]);
    const dfix = XLSX.utils.sheet_to_json(XLSX.read(fs.readFileSync(await ddl.path())).Sheets['Values to fix (ALM)'], { header: 1, defval: '' });
    const at = dfix.findIndex((r) => r[0] === "Refused by TFS's rules");
    ok('The report lists the rule refusal under "Refused by TFS\'s rules"', at > 0 && dfix.slice(at + 2).some((r) => r[0] === 'FAL-2.2' && String(r[3]).includes('the value of State.')), JSON.stringify(dfix.slice(at, at + 3)));
    // Expected: the dry run's 400 (the rule refusal on purpose).
    dr.errors = dr.errors.filter((e) => !e.includes('status of 400') && !e.includes('404'));
    ok('No console or page errors (dry run)', dr.errors.length === 0, dr.errors.slice(0, 3).join(' | '));
    await dr.context().close();
    await fetch('http://localhost:8090/_stub/reset', { method: 'POST', headers: STUB_AUTH });
  }

  // The UX review (Codex, 2026-12-09, G-049): its findings VCRM-01 to VCRM-08, fixed.
  {
    await fetch('http://localhost:8090/_stub/reset', { method: 'POST', headers: STUB_AUTH });
    const ux = await setUp(browser, { width: 1024, height: 768 });
    await fillSetup(ux);
    await compare(ux);
    // VCRM-05: the Customer ID stays in view when the ledger scrolls sideways (DEC-034).
    await ux.fill('#q', 'FAL-2.1');
    await ux.locator('[data-key="FAL-2.1"]').click();
    await ux.locator('.scroller').evaluate((s) => { s.scrollLeft = s.scrollWidth; });
    await ux.waitForTimeout(100);
    const pin = await ux.evaluate(() => { const sc = document.querySelector('.scroller'); const s = sc.getBoundingClientRect(); const c = document.querySelector('[data-key="FAL-2.1"] .c.id').getBoundingClientRect(); return { scrolled: sc.scrollLeft > 0, visible: c.left >= s.left - 1 && c.right <= s.right + 1 }; });
    ok('VCRM-05 The Customer ID stays in view when the ledger is scrolled to its right edge (1,024 px, details open)', pin.scrolled && pin.visible, JSON.stringify(pin));
    await ux.screenshot({ path: `${OUT}/ux-pinned-id.png` });
    await ux.locator('.scroller').evaluate((s) => { s.scrollLeft = 0; });
    await ux.fill('#q', '');

    // VCRM-01: ADO unreachable during the check is "not checked", with Check again; nothing is sent.
    await fetch('http://localhost:8090/_stub/patches', { method: 'DELETE', headers: STUB_AUTH });
    await fetch('http://localhost:8090/_stub/outage', { method: 'POST', headers: STUB_AUTH, body: JSON.stringify({ on: true }) });
    await ux.getByRole('button', { name: /^Update (all )?5 (Differs )?in TFS/ }).click(); // the short label at 1,024 px
    await ux.waitForSelector('#check-unreached');
    const down = await ux.locator('dialog[open]').innerText();
    ok('VCRM-01 TFS unreachable: the dialog says it could not be reached and nothing was written, not "would refuse"', down.includes('TFS could not be reached') && down.includes('Nothing was written to TFS.') && down.includes('so the 5 work items could not be checked') && !down.includes('would refuse') && !down.includes('Would fail'), down.replace(/\s+/g, ' ').slice(0, 220));
    const dlg = ux.locator('dialog[open]');
    ok('VCRM-01 It offers Check again, not Update', (await dlg.getByRole('button', { name: 'Check again' }).count()) === 1 && (await dlg.getByRole('button', { name: /^Update/ }).count()) === 0);
    ok('VCRM-01 The focus is on its summary', await ux.evaluate(() => document.activeElement?.id === 'confirm-title'), await ux.evaluate(() => `${document.activeElement?.tagName}#${document.activeElement?.id}`));
    await axe(ux, 'confirmation with TFS unreachable');
    await ux.locator('dialog[open]').screenshot({ path: `${OUT}/ux-tfs-unreachable.png` });
    await fetch('http://localhost:8090/_stub/outage', { method: 'POST', headers: STUB_AUTH, body: JSON.stringify({ on: false }) });
    await ux.getByRole('button', { name: 'Check again' }).click();
    await ux.getByRole('button', { name: 'Update 5 work items', exact: true }).waitFor();
    ok('VCRM-01 Once TFS answers, Check again checks them and offers the update', (await ux.locator('dialog[open]').innerText()).includes('Will be updated (5)'));
    await ux.keyboard.press('Escape');
    const sentDown = await (await fetch('http://localhost:8090/_stub/patches', { headers: STUB_AUTH })).json();
    ok('VCRM-01 Nothing was written: only dry runs reached TFS', sentDown.length > 0 && sentDown.every((x) => x.validateOnly), JSON.stringify(sentDown));
    ux.errors = ux.errors.filter((e) => !e.includes('status of 502'));

    // VCRM-04: at 200% zoom (1,024 px is 512 CSS px) every summary action stays on screen, each label on one line.
    await ux.evaluate(() => document.activeElement?.blur()); // a tooltip placed at the wide window is re-placed on the next hover or focus
    await ux.mouse.move(0, 0);
    await ux.setViewportSize({ width: 512, height: 384 });
    await ux.waitForTimeout(300);
    const zoom = await ux.evaluate(() => {
      const off = [...document.querySelectorAll('.vcrm *')].filter((el) => !el.closest('.scroller') && getComputedStyle(el).visibility !== 'hidden').filter((el) => { const r = el.getBoundingClientRect(); return r.width && (r.right > innerWidth + 1 || r.left < -1); }).map((el) => `${el.className} ${Math.round(el.getBoundingClientRect().left)}..${Math.round(el.getBoundingClientRect().right)} ${el.closest('.tip-wrap')?.querySelector('button')?.getAttribute('aria-label') ?? ''} ${el.textContent.slice(0, 30)}`);
      const wrapped = [...document.querySelectorAll('.tb-actions .icon-btn')].filter((b) => b.getBoundingClientRect().height > 44 || b.getBoundingClientRect().right > innerWidth).length;
      return { overflow: document.documentElement.scrollWidth - innerWidth, off: off.slice(0, 5), wrapped };
    });
    ok('VCRM-04 At 200% zoom no element crosses the window, and no action label wraps inside its button', zoom.overflow <= 0 && zoom.off.length === 0 && zoom.wrapped === 0, JSON.stringify(zoom));
    await ux.screenshot({ path: `${OUT}/ux-zoom-200.png` });
    await ux.setViewportSize({ width: 1024, height: 768 });

    // VCRM-08: the duplicate ID's details name every row and the fix.
    await ux.locator('[data-filter="exception"]').click();
    await ux.locator('[data-key="FAL-4.3"]').click();
    const dup = await ux.locator('#insp').innerText();
    ok('VCRM-08 Duplicate ID details name every row and what to do', dup.includes('in rows 29 and 30 of the customer file') && dup.includes('then compare again'), dup.replace(/\s+/g, ' ').slice(0, 220));
    await ux.locator('.tb-chips button[aria-pressed="true"]').click();

    // VCRM-07: Escape closes Help when the focus is outside it, and gives the focus back to Help.
    await ux.locator('#help-button').click();
    await ux.waitForSelector('#guide');
    await ux.locator('#q').focus();
    await ux.keyboard.press('Escape');
    await ux.waitForTimeout(150);
    ok('VCRM-07 Escape closes Help with the focus outside it, and the focus returns to Help', (await ux.locator('#guide').count()) === 0 && await ux.evaluate(() => document.activeElement?.id === 'help-button'));

    // VCRM-06: "Take the tour again" from the results opens the setup and starts at the first step.
    await ux.locator('#help-button').click();
    await ux.waitForSelector('#guide');
    await ux.locator('#tour-again').click();
    await ux.waitForSelector('.tour-card');
    const tourTitle = await ux.locator('#tour-title').innerText();
    ok('VCRM-06 The tour from the results opens the setup and starts at step 1, the query', (await ux.locator('main.steps').count()) === 1 && /^1 of \d · The TFS query$/.test(tourTitle), tourTitle);
    await ux.keyboard.press('Escape');

    // VCRM-03: a text file named .xlsx is refused, and the current results stay.
    await ux.getByRole('navigation', { name: 'Where you are' }).getByRole('button', { name: 'Results' }).click();
    await ux.waitForSelector('[data-key]');
    await ux.locator('#new-comparison').click();
    await ux.setInputFiles('#vcrm-file', { name: 'broken.xlsx', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', buffer: Buffer.from('This is not a spreadsheet') });
    const err = ux.locator('.error[role="alert"]', { hasText: 'broken.xlsx' });
    await err.waitFor();
    ok('VCRM-03 A text file named .xlsx is refused with the cause', (await err.innerText()).includes('broken.xlsx is not an Excel workbook'));
    ok('VCRM-03 The current results stay: the trail still offers them', (await ux.getByRole('navigation', { name: 'Where you are' }).getByRole('button', { name: 'Results' }).count()) === 1);
    await ux.getByRole('button', { name: 'Keep the current results' }).click();
    await ux.waitForSelector('[data-key]');
    ok('VCRM-03 Keep the current results brings back the same comparison', (await ux.locator('#shown-count').innerText()).trim() === '31 of 31 shown');
    ok('No console or page errors (UX review fixes)', ux.errors.length === 0, ux.errors.slice(0, 3).join(' | '));
    await ux.context().close();
    await fetch('http://localhost:8090/_stub/reset', { method: 'POST', headers: STUB_AUTH });
  }

  // The error review (2026-12-09): VCRM-E01 to VCRM-E04. Each case checks the screen, the browser's response, what the
  // stub stored and the work item PATCHes separately. The stub's faults (POST /_stub/faults) play the failures.
  {
    const STUB = 'http://localhost:8090';
    const fault = (f) => fetch(`${STUB}/_stub/faults`, { method: 'POST', headers: STUB_AUTH, body: JSON.stringify(f) });
    const realPatches = async (id) => (await (await fetch(`${STUB}/_stub/patches`, { headers: STUB_AUTH })).json()).filter((x) => x.id === id && !x.validateOnly).length;
    const item = async (id) => (await fetch(`${STUB}/DefaultCollection/_apis/wit/workitems/${id}`, { headers: STUB_AUTH })).json();
    const historyOf = async (id) => (await fetch(`${STUB}/_stub/history/${id}`, { headers: STUB_AUTH })).json();
    const flat = (s) => s.replace(/\s+/g, ' ').trim();
    // A fresh page on the pristine fixture, compared, with the ADO answers the browser saw.
    const fresh = async (f = null) => {
      await fetch(`${STUB}/_stub/reset`, { method: 'POST', headers: STUB_AUTH });
      if (f) await fault(f);
      const pg = await setUp(browser, { width: 1440, height: 900 });
      pg.seen = [];
      pg.on('response', (r) => { const u = r.url(); if (/_apis\/(wit|ExtensionManagement)/.test(u)) pg.seen.push({ method: r.request().method(), url: u.replace(/^.*?\/_apis\//, ''), status: r.status() }); });
      await fillSetup(pg);
      await compare(pg);
      await fetch(`${STUB}/_stub/patches`, { method: 'DELETE', headers: STUB_AUTH });
      return pg;
    };
    const updateOne = async (pg, key) => {
      await pg.fill('#q', key);
      await pg.locator(`[data-key="${key}"]`).click();
      await pg.getByRole('button', { name: /^Update 1 field in TFS/ }).click();
      await pg.locator('dialog[open]').getByRole('button', { name: 'Update 1 work item', exact: true }).click();
      await pg.waitForSelector('#update-results', { timeout: 15000 });
    };

    // VCRM-E01: TFS saves the write, then the answer is lost (504). The outcome is "Unconfirmed", never "Not updated".
    {
      const pg = await fresh();
      const rev0 = (await item(51014)).rev;
      await fault({ ackLost: [51014] });
      await updateOne(pg, 'FAL-2.1');
      const banner = flat(await pg.locator('#update-results').innerText());
      const seam = flat(await pg.locator('[data-key="FAL-2.1"] .c.seam').innerText());
      const insp = flat(await pg.locator('#insp').innerText());
      const resp = pg.seen.filter((r) => r.method === 'PATCH' && r.url.startsWith('wit/workitems/51014') && !r.url.includes('validateOnly'));
      const now = await item(51014);
      const hist = await historyOf(51014);
      ok('VCRM-E01 Screen: the summary counts it as unconfirmed, not as not updated', /0 work items updated/.test(banner) && /1 unconfirmed/.test(banner) && !/not updated/i.test(banner), banner.slice(0, 300));
      ok('VCRM-E01 Screen: the row badge says Unconfirmed', /Unconfirmed/.test(seam) && !/Not updated/.test(seam), seam);
      ok('VCRM-E01 Screen: the inspector says Unconfirmed and shows what TFS has now, separately', /Unconfirmed/.test(insp) && !/Not updated/.test(insp) && insp.includes(`revision ${rev0 + 1}`), insp.slice(0, 400));
      ok('VCRM-E01 Browser: the real write was answered 504', resp.length === 1 && resp[0].status === 504, JSON.stringify(resp));
      ok('VCRM-E01 Stub: TFS saved it once (new revision, one history note)', now.rev === rev0 + 1 && hist.length === 1, `rev ${rev0} → ${now.rev}, history ${hist.length}`);
      await pg.waitForTimeout(1000);
      const n = await realPatches(51014);
      ok('VCRM-E01 PATCHes: one real write, not repeated', n === 1, String(n));
      ok('VCRM-E01 The row offers no update until the next comparison', (await pg.getByRole('button', { name: /^Update 1 field in TFS/ }).count()) === 0);
      await pg.screenshot({ path: `${OUT}/err-e01-unconfirmed.png` });
      await axe(pg, 'update unconfirmed');
      pg.errors = pg.errors.filter((e) => !e.includes('status of 504') && !e.includes('status of 404'));
      ok('No console or page errors (VCRM-E01)', pg.errors.length === 0, pg.errors.slice(0, 3).join(' | '));
      await pg.context().close();
    }

    // VCRM-E02: the write is confirmed, then reading the query again fails (502). The results say they are from before
    // the update; Read TFS again only reads; nothing can be updated from the old results until it succeeds.
    {
      const pg = await fresh();
      const rev0 = (await item(51014)).rev;
      await fault({ queryFail: 1 });
      await updateOne(pg, 'FAL-2.1');
      const banner = flat(await pg.locator('#update-results').innerText());
      const page = flat(await pg.locator('main.results').innerText());
      const wiql = pg.seen.filter((r) => r.url.startsWith('wit/wiql'));
      ok('VCRM-E02 Screen: the update is confirmed and the results say they could not be refreshed', /1 work item updated/.test(banner) && /could not be read again, so the results show it from before the update/.test(banner) && !/TFS was read again/.test(page), banner.slice(0, 300));
      ok('VCRM-E02 Screen: no second message contradicts it', !/The query could not be read again/.test(page), page.slice(0, 200));
      ok('VCRM-E02 Browser: the reread was answered 502', wiql.at(-1)?.status === 502, JSON.stringify(wiql.slice(-2)));
      await pg.fill('#q', '');
      const bulk = pg.getByRole('button', { name: /^Update (all )?\d+ (Differs )?in TFS|^Read TFS again to update/ }).first();
      ok('VCRM-E02 Updating from the old results is turned off', await bulk.isDisabled(), await bulk.innerText());
      const now = await item(51014);
      ok('VCRM-E02 Stub: the write was saved once', now.rev === rev0 + 1 && (await historyOf(51014)).length === 1 && (await realPatches(51014)) === 1, `rev ${now.rev}, real PATCHes ${await realPatches(51014)}`);
      await pg.screenshot({ path: `${OUT}/err-e02-refresh-failed.png` });
      await axe(pg, 'update confirmed, refresh failed');
      const reads = pg.seen.filter((r) => r.url.startsWith('wit/wiql')).length;
      await pg.locator('#update-results').getByRole('button', { name: 'Read TFS again' }).click();
      await pg.waitForFunction(() => /TFS was read again/.test(document.querySelector('#update-results')?.textContent ?? ''), null, { timeout: 15000 });
      ok('VCRM-E02 After the read the banner says TFS was read again, and the focus is on the results heading', await pg.evaluate(() => document.activeElement?.id === 'results-title'), await pg.evaluate(() => document.activeElement?.id || document.activeElement?.tagName));
      await pg.fill('#q', 'FAL-2.1');
      const pill = await pg.locator('[data-key="FAL-2.1"] .pill').innerText();
      ok('VCRM-E02 Read TFS again reads (one new query read) and shows TFS as it is now', pg.seen.filter((r) => r.url.startsWith('wit/wiql')).length === reads + 1 && pill === 'Matches', `${pill}`);
      ok('VCRM-E02 PATCHes: still one real write after the read', (await realPatches(51014)) === 1);
      await pg.fill('#q', '');
      ok('VCRM-E02 After a fresh read the other Differs can be updated again', await pg.getByRole('button', { name: /^Update (all )?\d+ (Differs )?in TFS/ }).first().isEnabled());
      pg.errors = pg.errors.filter((e) => !e.includes('status of 502') && !e.includes('status of 404'));
      ok('No console or page errors (VCRM-E02)', pg.errors.length === 0, pg.errors.slice(0, 3).join(' | '));
      await pg.context().close();
    }

    // VCRM-E03: a dictionary save that fails (502) stays unsaved, also after closing and reopening; then it is saved.
    {
      const pg = await fresh();
      await pg.getByRole('button', { name: 'Change setup' }).click();
      await pg.locator('#open-dictionary').click();
      await pg.waitForSelector('dialog.dict-drawer[open]');
      const qt = '[aria-label="TFS value for QT in Test Phase"]';
      await pg.selectOption(qt, 'Acceptance');
      await fault({ docSaveFail: 1 });
      await pg.getByRole('button', { name: 'Save the dictionary' }).click();
      await pg.locator('.dict-save').filter({ hasText: /not saved/i }).waitFor({ timeout: 10000 }).catch(() => undefined);
      const failed = flat(await pg.locator('.dict-save').innerText());
      const doc = async () => (await (await fetch(SETUP_DOC, { headers: STUB_AUTH })).json()).valuePairs?.['Custom.TestPhase']?.QT;
      ok('VCRM-E03 Screen: the failed save says not saved, with no address in the message', /not saved/i.test(failed) && !/https?:/.test(failed.replace(/Details.*$/, '')), failed.slice(0, 240));
      ok('VCRM-E03 Screen: Save (to retry) and Discard stay available', await pg.getByRole('button', { name: 'Save the dictionary' }).isEnabled() && await pg.locator('.dict-save').getByRole('button', { name: 'Discard' }).isEnabled());
      ok('VCRM-E03 Browser: the save was answered 502', pg.seen.filter((r) => r.url.includes('Documents') && r.method !== 'GET').at(-1)?.status === 502);
      ok('VCRM-E03 Stub: the project still has QT → Qualification', (await doc()) === 'Qualification', String(await doc()));
      await pg.getByRole('button', { name: 'Close (changes kept)' }).click();
      await pg.waitForTimeout(150);
      await pg.locator('#open-dictionary').click();
      await pg.waitForSelector('dialog.dict-drawer[open]');
      const reopened = flat(await pg.locator('.dict-save').innerText());
      ok('VCRM-E03 Reopened, it still says not saved, never "All changes saved"', /not saved/i.test(reopened) && !/All changes saved/.test(reopened) && (await pg.inputValue(qt)) === 'Acceptance', reopened.slice(0, 200));
      await pg.locator('dialog.dict-drawer[open]').screenshot({ path: `${OUT}/err-e03-reopened.png` });
      await axe(pg, 'dictionary, save failed');
      await pg.getByRole('button', { name: 'Save the dictionary' }).click();
      await pg.locator('.dict-save').filter({ hasText: 'Dictionary saved for Falcon.' }).waitFor({ timeout: 10000 }).catch(() => undefined);
      ok('VCRM-E03 Retried, it is saved: the project now has QT → Acceptance', (await doc()) === 'Acceptance' && /Dictionary saved for Falcon/.test(await pg.locator('.dict-save').innerText()), String(await doc()));
      ok('VCRM-E03 PATCHes: no work item was written', (await (await fetch(`${STUB}/_stub/patches`, { headers: STUB_AUTH })).json()).length === 0);
      pg.errors = pg.errors.filter((e) => !e.includes('status of 502') && !e.includes('status of 404'));
      ok('No console or page errors (VCRM-E03)', pg.errors.length === 0, pg.errors.slice(0, 3).join(' | '));
      await pg.context().close();
    }

    // VCRM-E04: work item 51014 can't be read. Its row says its presence in TFS is unverified; Retry TFS read reads the
    // query again and compares with the same file and setup; provisional rows can't be updated.
    {
      const pg = await fresh({ unread: [51014] });
      await pg.fill('#q', 'FAL-2.1');
      const tfsCell = flat(await pg.locator('[data-key="FAL-2.1"] .c.tfs').innerText());
      ok('VCRM-E04 Screen: the provisional row says its presence in the query is unverified, not "Not in the selected query" (A6)', /Not verified in the selected query/.test(tfsCell) && !/^Not in the selected query$/.test(tfsCell), tfsCell);
      await pg.locator('[data-key="FAL-2.1"]').click();
      ok('VCRM-E04 The provisional row offers no update', (await pg.getByRole('button', { name: /^Update 1 field in TFS/ }).count()) === 0);
      await pg.fill('#q', '');
      const dl = pg.waitForEvent('download');
      await pg.getByRole('button', { name: /^Export/ }).first().click();
      const wb = XLSX.readFile(await (await dl).path());
      const sum = JSON.stringify(XLSX.utils.sheet_to_json(wb.Sheets.Summary, { header: 1 }));
      ok('VCRM-E04 The Excel report still says the run is incomplete', sum.includes('Incomplete: 1 work item could not be read'), sum.slice(0, 160));
      const warn = pg.locator('.callout', { hasText: 'could not be read' }).first();
      ok('VCRM-E04 The incomplete-run warning offers Retry TFS read', (await warn.getByRole('button', { name: 'Retry TFS read' }).count()) === 1);
      await pg.screenshot({ path: `${OUT}/err-e04-partial.png` });
      await axe(pg, 'incomplete run');
      const customerTotal = (await pg.locator('.tb-side.cust b').first().innerText()).trim();
      const batches = pg.seen.filter((r) => r.url.startsWith('wit/workitemsbatch')).length;
      await fault({});
      await warn.getByRole('button', { name: 'Retry TFS read' }).click();
      await pg.waitForFunction(() => ![...document.querySelectorAll('.callout')].some((c) => /could not be read/.test(c.textContent)), null, { timeout: 15000 });
      await pg.waitForTimeout(100);
      const focusAfter = await pg.evaluate(() => document.activeElement?.id || document.activeElement?.tagName);
      await pg.fill('#q', 'FAL-2.1');
      const after = flat(await pg.locator('[data-key="FAL-2.1"] .c.tfs').innerText());
      ok('VCRM-E04 Retry reads TFS again (a new batch read) and the comparison is complete', pg.seen.filter((r) => r.url.startsWith('wit/workitemsbatch')).length > batches && after.includes('51014'), after);
      ok('VCRM-E04 Retry keeps the file: the customer total is unchanged', (await pg.locator('.tb-side.cust b').first().innerText()).trim() === customerTotal, customerTotal);
      ok('VCRM-E04 The focus goes to the results heading after the retry', focusAfter === 'results-title', focusAfter);
      ok('VCRM-E04 PATCHes: none', (await (await fetch(`${STUB}/_stub/patches`, { headers: STUB_AUTH })).json()).length === 0);
      pg.errors = pg.errors.filter((e) => !e.includes('status of 404'));
      ok('No console or page errors (VCRM-E04)', pg.errors.length === 0, pg.errors.slice(0, 3).join(' | '));
      await pg.context().close();
    }
    await fetch(`${STUB}/_stub/reset`, { method: 'POST', headers: STUB_AUTH });
  }

  // The component review (2026-12-09): VCD-01 to VCD-06 and VCD-08, and the ledger's selected row at the far right.
  // 200% zoom is a window of half the size (1,024 px is 512 CSS px), as in the UX review checks above.
  {
    await fetch('http://localhost:8090/_stub/reset', { method: 'POST', headers: STUB_AUTH });
    for (const scheme of ['light', 'dark']) {
      const cp = await setUp(browser, { width: 1024, height: 768, scheme });
      await fillSetup(cp);
      await compare(cp);
      const at = `1,024 px, ${scheme}`;

      // VCD-04: a filtered comparison keeps its scope in the action names (icon buttons since 2026-12-21), shown in their tooltips.
      await cp.selectOption('#field-filter', 'Custom.TestPhase');
      const exportName = await cp.getByRole('button', { name: /^Export 1 shown to Excel$/ }).count();
      const updateName = await cp.getByRole('button', { name: /^Update 1 shown requirement in TFS…$/ }).count();
      ok(`VCD-04 Filtered, the actions keep the scope in their names: "Export 1 shown to Excel", "Update 1 shown requirement in TFS…" (${at})`, exportName === 1 && updateName === 1, `${exportName} ${updateName}`);
      const dl = cp.waitForEvent('download');
      await cp.getByRole('button', { name: /^Export 1 shown to Excel$/ }).click();
      const wb = XLSX.readFile(await (await dl).path());
      ok(`VCD-04 "Export 1 shown" exports the one shown requirement (${at})`, XLSX.utils.sheet_to_json(wb.Sheets.Differences).length === 1, String(XLSX.utils.sheet_to_json(wb.Sheets.Differences).length));
      await cp.selectOption('#field-filter', '');

      // VCD-05: the file name and the query path are on screen in full (now in the counts popover, not behind a hover hint).
      await cp.locator('#counts-info').click();
      const src = await cp.evaluate(() => [...document.querySelectorAll('#tb-facts .tb-src span[dir]')].map((e) => ({ text: e.innerText, cut: e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 1 })));
      ok(`VCD-05 The file name and query path show in full (${at})`, src.length === 2 && src.every((x) => !x.cut) && src[0].text.includes('falcon-rev-c.xlsx') && src[1].text.includes('Shared Queries/VCRM Falcon'), JSON.stringify(src));
      await cp.keyboard.press('Escape');

      // VCD-06: the search says what it takes, visibly and in its name; hint text measures 4.5:1 or more.
      const search = await cp.evaluate(() => {
        const lum = (c) => { const [r, g, b] = c.match(/\d+(\.\d+)?/g).slice(0, 3).map(Number).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
        const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
        const q = document.querySelector('#q');
        const what = document.querySelector('.search-what');
        let bg = null;
        for (let e = q; e && !bg; e = e.parentElement) { const c = getComputedStyle(e).backgroundColor; if (c !== 'rgba(0, 0, 0, 0)') bg = c; }
        let wbg = null;
        for (let e = what; e && !wbg; e = e.parentElement) { const c = getComputedStyle(e).backgroundColor; if (c !== 'rgba(0, 0, 0, 0)') wbg = c; }
        return { visible: what?.innerText, cut: what ? what.scrollWidth > what.clientWidth + 1 : true, label: ratio(getComputedStyle(what).color, wbg).toFixed(2), hint: ratio(getComputedStyle(q, '::placeholder').color, bg).toFixed(2) };
      });
      const qName = await cp.locator('#q').evaluate((q) => q.labels[0].textContent.replace(/\s+/g, ' ').trim());
      ok(`VCD-06 Search shows "ID or title" beside the box and is named "Search ID or title" (${at})`, search.visible === 'ID or title' && !search.cut && qName === 'Search ID or title', `${qName}; ${JSON.stringify(search)}`);
      ok(`VCD-06 Search label and hint text measure 4.5:1 or more (${at})`, Number(search.label) >= 4.5 && Number(search.hint) >= 4.5, `label ${search.label}:1, hint ${search.hint}:1`);
      await cp.fill('#q', 'FAL');
      ok(`VCD-06 After typing, "ID or title" is still on screen (${at})`, await cp.locator('.search-what').isVisible());
      await cp.fill('#q', '');

      // The PR #4 residual: the selected row's highlight reaches the last column at the far-right scroll position.
      await cp.fill('#q', 'FAL-2.1');
      await cp.locator('[data-key="FAL-2.1"]').click();
      await cp.locator('.scroller').evaluate((s) => { s.scrollLeft = s.scrollWidth; });
      await cp.waitForTimeout(100);
      const sel = await cp.evaluate(() => { const r = document.querySelector('[data-key="FAL-2.1"]'); const last = r.querySelector('.c.tfs').getBoundingClientRect(); const row = r.getBoundingClientRect(); const id = r.querySelector('.c.id').getBoundingClientRect(); const s = document.querySelector('.scroller').getBoundingClientRect(); return { short: Math.round(last.right - row.right), scrolled: document.querySelector('.scroller').scrollLeft, pinned: id.left >= s.left - 1 }; });
      ok(`Ledger residual: the selected row's highlight reaches the last column, the Customer ID stays pinned (${at})`, sel.scrolled > 0 && sel.short <= 0 && sel.pinned, JSON.stringify(sel));
      await cp.locator('[data-key="FAL-2.1"]').focus();
      await cp.keyboard.press('ArrowDown');
      await cp.keyboard.press('ArrowUp');
      const ring = await cp.evaluate(() => { const r = document.activeElement; const cs = getComputedStyle(r); return { key: r.dataset.key, outline: cs.outlineStyle, w: cs.outlineWidth }; });
      ok(`Ledger residual: the focused row keeps its full focus outline (${at})`, ring.key === 'FAL-2.1' && ring.outline === 'solid' && ring.w === '2px', JSON.stringify(ring));
      await cp.locator('.scroller').evaluate((s) => { s.scrollLeft = 0; });
      await cp.fill('#q', '');

      // VCD-08: the Help legend uses the workspace's status shapes and names.
      await cp.locator('#help-button').click();
      await cp.waitForSelector('#guide');
      await cp.evaluate(() => { document.querySelector('#topic-status').open = true; });
      const legend = await cp.evaluate(() => [...document.querySelectorAll('#topic-status .pill')].map((p) => ({ text: p.innerText.trim(), shape: !!p.querySelector('svg') })));
      ok(`VCD-08 The Help legend shows each status with its shape and name (${at})`, legend.length === 5 && legend.every((l) => l.shape) && legend.map((l) => l.text).join('|') === 'Matches|Differs|Customer only|TFS only|Exception', JSON.stringify(legend));
      await cp.keyboard.press('Escape');

      // At 200% zoom (512 CSS px).
      await cp.setViewportSize({ width: 512, height: 450 });
      await cp.waitForTimeout(250);
      // VCD-03: the tooltip stays inside the window, stays open under the pointer, and Escape hides it.
      await cp.locator('[data-filter="tfs"]').hover();
      await cp.waitForTimeout(500);
      const tipBox = () => cp.evaluate(() => { const t = document.querySelector('[data-filter="tfs"]').closest('.tip-wrap').querySelector('.tip'); const r = t.getBoundingClientRect(); return { left: Math.round(r.left), right: Math.round(r.right), top: Math.round(r.top), bottom: Math.round(r.bottom), shown: getComputedStyle(t).visibility === 'visible' }; });
      const tip = await tipBox();
      ok(`VCD-03 At 200% the TFS only tooltip fits the window (${at})`, tip.shown && tip.left >= 0 && tip.right <= 512, JSON.stringify(tip));
      await cp.mouse.move((tip.left + tip.right) / 2, tip.top + 2, { steps: 5 });
      await cp.waitForTimeout(300);
      ok(`VCD-03 Moving the pointer onto the tooltip keeps it open (${at})`, (await tipBox()).shown);
      await cp.keyboard.press('Escape');
      await cp.waitForTimeout(150);
      ok(`VCD-03 Escape hides the tooltip (${at})`, !(await tipBox()).shown);
      await cp.mouse.move(2, 440);
      await cp.locator('[data-filter="tfs"]').focus();
      await cp.waitForTimeout(450);
      ok(`VCD-03 The tooltip shows on keyboard focus too (${at})`, (await tipBox()).shown);
      await cp.keyboard.press('Escape');

      // VCD-01 and VCD-02: Change setup with every column shown.
      await cp.getByRole('button', { name: 'Change setup' }).click();
      await cp.waitForSelector('table.pairs');
      await cp.waitForTimeout(250);
      const setup = await cp.evaluate(() => {
        const sel = [...document.querySelectorAll('table.pairs:not(.values) select')].map((s) => s.getBoundingClientRect().width);
        const t = document.querySelector('table.pairs:not(.values)');
        const box = t.parentElement.getBoundingClientRect();
        const meta = [...document.querySelectorAll('table.pairs .pair-meta')].filter((m) => m.offsetParent).length;
        const bar = [...document.querySelectorAll('#compare-bar .btn')].map((b) => ({ text: b.innerText.trim(), spill: b.scrollHeight > b.clientHeight + 1 || b.scrollWidth > b.clientWidth + 1, off: b.getBoundingClientRect().right > innerWidth + 1 }));
        return { minSelect: Math.round(Math.min(...sel)), tableFits: t.getBoundingClientRect().right <= box.right + 1, overflow: document.documentElement.scrollWidth - innerWidth, meta, bar };
      });
      ok(`VCD-01 At 200% the TFS field selects stay readable (160 px or more), with example and provenance under them (${at})`, setup.minSelect >= 160 && setup.meta > 0 && setup.tableFits && setup.overflow <= 0, JSON.stringify(setup));
      ok(`VCD-02 At 200% the Setup bar's buttons keep their labels on one line, inside the window (${at})`, setup.bar.length === 2 && setup.bar.every((b) => !b.spill && !b.off), JSON.stringify(setup.bar));
      await cp.screenshot({ path: `${OUT}/vcd-setup-200-${scheme}.png` });
      await axe(cp, `setup at 200%, ${scheme}`);
      cp.errors = cp.errors.filter((e) => !e.includes('status of 404'));
      ok(`No console or page errors (component review, ${scheme})`, cp.errors.length === 0, cp.errors.slice(0, 3).join(' | '));
      await cp.context().close();
    }
  }

  // DEC-101: the sign-in in the workspace's look (mockup M13 B); DEC-102: the interaction feedback (mockup M14 B).
  {
    const STUB = 'http://localhost:8090';
    const fault = (f) => fetch(`${STUB}/_stub/faults`, { method: 'POST', headers: STUB_AUTH, body: JSON.stringify(f) });
    await fetch(`${STUB}/_stub/reset`, { method: 'POST', headers: STUB_AUTH });

    // Sign-in, both themes: the product bar, the trail, Manrope, the theme's surface; a refused token names the field.
    for (const scheme of ['light', 'dark']) {
      const ctx = await browser.newContext({ viewport: { width: 1024, height: 768 }, colorScheme: scheme });
      const sp = await ctx.newPage();
      const errs = [];
      sp.on('pageerror', (e) => errs.push(e.message));
      await sp.goto('http://localhost:5175/');
      await sp.getByLabel('Personal access token').waitFor();
      const look = await sp.evaluate(() => ({ bar: !!document.querySelector('header.brandbar'), font: getComputedStyle(document.querySelector('#signin-title')).fontFamily.split(',')[0], card: getComputedStyle(document.querySelector('.signin-card')).backgroundColor, step: document.querySelector('.signin-trail [aria-current="step"]')?.textContent }));
      ok(`DEC-101 Sign-in has the product bar, Manrope and the ${scheme} surface, and names its step`, look.bar && look.font.includes('Manrope') && look.card === (scheme === 'dark' ? 'rgb(17, 17, 19)' : 'rgb(252, 252, 253)') && look.step === 'Connect', JSON.stringify(look));
      if (await sp.getByLabel('Relay URL').count()) await sp.getByLabel('Relay URL').fill(process.env.E2E_RELAY ?? 'http://localhost:8787');
      await sp.getByLabel('Collection or organization URL').fill('http://localhost:8090/DefaultCollection');
      await sp.getByLabel('Personal access token').fill('not-the-token');
      await sp.getByRole('button', { name: /connect/i }).click();
      await sp.locator('#signin-error').waitFor();
      ok(`DEC-101 A refused token: the error near the fields, the token field marked and described by it (${scheme})`, (await sp.locator('#pat').getAttribute('aria-invalid')) === 'true' && (await sp.locator('#pat').getAttribute('aria-describedby')).includes('signin-error') && /rejected the personal access token/.test(await sp.locator('#signin-error').innerText()));
      ok(`DEC-101 The field hints are read with their fields (${scheme})`, (await sp.locator('#collectionUri').getAttribute('aria-describedby')) === 'collectionUri-hint' && (await sp.getByLabel('Collection or organization URL').count()) === 1);
      await axe(sp, `sign-in, token refused, ${scheme}`);
      await sp.screenshot({ path: `${OUT}/signin-refused-${scheme}.png` });
      await sp.getByLabel('Personal access token').fill('stub-pat');
      await sp.getByRole('button', { name: /connect/i }).click();
      await sp.getByRole('combobox', { name: 'Project' }).waitFor();
      ok(`DEC-101 The project step marks Connect done and Project current (${scheme})`, (await sp.locator('.signin-trail .done').innerText()).includes('Connect') && (await sp.locator('.signin-trail [aria-current="step"]').innerText()) === 'Project');
      await sp.getByRole('combobox', { name: 'Project' }).press('ArrowDown');
      await sp.getByRole('combobox', { name: 'Project' }).fill('Falc');
      await sp.getByRole('combobox', { name: 'Project' }).press('Enter');
      ok(`DEC-101 The project picker works by keyboard: type, Enter (${scheme})`, (await sp.getByRole('combobox', { name: 'Project' }).inputValue()) === 'Falcon' && await sp.getByRole('button', { name: 'Open project' }).isEnabled());
      await axe(sp, `sign-in, project step, ${scheme}`);
      ok(`No page errors (sign-in, ${scheme})`, errs.length === 0, errs.join(' | '));
      await ctx.close();
    }

    const fb = await setUp(browser, { width: 1440, height: 900 });
    // The file's state beside its name.
    await fillSetup(fb);
    ok('DEC-102 The file shows its state beside its name', /falcon-rev-c\.xlsx\s*(Layout ready|Needs review)/.test(await fb.locator('#file-status').innerText()), await fb.locator('#file-status').innerText());
    await compare(fb);
    await fb.waitForTimeout(150);
    ok('DEC-102 After Compare the focus is on the results heading', await fb.evaluate(() => document.activeElement?.id === 'results-title'));

    // Filters: "N of M shown" at once, the same count the actions use; focus stays; typing does not replay the emphasis.
    await fb.locator('[data-filter="differs"]').click();
    ok('DEC-102 A filter click updates "5 of 31 shown" at once, with the emphasis, focus on the filter', (await fb.locator('#shown-count').innerText()) === '5 of 31 shown' && (await fb.locator('#shown-count').evaluate((e) => getComputedStyle(e).animationName)) === 'shown-emph' && await fb.evaluate(() => document.activeElement?.dataset.filter === 'differs'));
    const countEl = await fb.locator('#shown-count').elementHandle();
    await fb.locator('#q').pressSequentially('FAL-2.1', { delay: 30 });
    ok('DEC-102 Typing changes the count without replaying the emphasis; the focus stays in the search', (await fb.locator('#shown-count').innerText()) === '1 of 31 shown' && await countEl.evaluate((e) => e.isConnected) && await fb.evaluate(() => document.activeElement?.id === 'q'));
    const saidNow = await fb.locator('.topbar [aria-live="polite"]').innerText();
    await fb.waitForTimeout(650);
    ok('DEC-102 The screen reader hears the count once typing pauses', saidNow !== '1 of 31 shown' && (await fb.locator('.topbar [aria-live="polite"]').innerText()) === '1 of 31 shown', `${saidNow} → 1 of 31 shown`);

    // Copy: a check named "Copied" for 1.5 s; a refused copy in words. Export names its scope.
    await fb.locator('[data-key="FAL-2.1"]').click();
    await fb.context().grantPermissions(['clipboard-read', 'clipboard-write']);
    await fb.getByRole('button', { name: 'Copy the Customer ID' }).click();
    await fb.waitForTimeout(100);
    ok('DEC-102 Copy turns into a check named "Copied"', (await fb.locator('#insp').getByRole('button', { name: 'Copied' }).count()) === 1);
    await fb.waitForTimeout(1600);
    ok('DEC-102 The check goes back after 1.5 s', (await fb.getByRole('button', { name: 'Copy the Customer ID' }).count()) === 1);
    await fb.evaluate(() => { navigator.clipboard.writeText = () => Promise.reject(new Error('blocked')); });
    await fb.getByRole('button', { name: 'Copy the Customer ID' }).click();
    await fb.locator('.copy-failed').waitFor();
    ok('DEC-102 A refused copy says so in words', /Could not copy/.test(await fb.locator('.copy-failed').innerText()));
    await fb.getByRole('button', { name: /^Export 1 shown/ }).click();
    await fb.locator('.fx-toast', { hasText: 'Exported' }).waitFor();
    ok('DEC-102 The export names its scope', /Exported 1 shown requirement · vcrm-comparison-/.test(await fb.locator('.fx-toast', { hasText: 'Exported' }).innerText()));
    await fb.fill('#q', '');
    await fb.locator('.tb-chips button[aria-pressed="true"]').click();

    // The confirmation holds still while TFS checks; groups reveal; a confirmed result pops and counts up.
    await fault({ checkDelay: 400 });
    await fb.getByRole('button', { name: /^Update all 5 Differs in TFS/ }).click();
    await fb.waitForSelector('dialog[open] .check-progress');
    await fb.waitForTimeout(400); // after the dialog's entrance (340 ms)
    const y0 = (await fb.locator('dialog[open] .confirm-actions .btn.primary').boundingBox()).y;
    await fb.getByRole('button', { name: 'Update 5 work items', exact: true }).waitFor();
    const y1 = (await fb.locator('dialog[open] .confirm-actions .btn.primary').boundingBox()).y;
    ok('DEC-102 The confirmation\'s buttons hold still between Checking and Ready to update', Math.abs(y1 - y0) <= 1, `${Math.round(y0)} → ${Math.round(y1)}`);
    ok('DEC-102 The result group reveals (fx-in)', (await fb.locator('dialog[open] .check-group').first().evaluate((e) => getComputedStyle(e).animationName)) === 'fx-in');
    await fault({});
    await fb.getByRole('button', { name: 'Update 5 work items', exact: true }).click();
    await fb.waitForSelector('#update-results .fx-done');
    const mark = await fb.locator('#update-results .fx-done').evaluate((e) => getComputedStyle(e).animationName);
    const spoken = await fb.locator('#update-results p.sr').innerText();
    ok('DEC-102 A confirmed result: the mark pops, the sentence is read once with the final count', mark === 'fx-pop' && /^5 work items updated\. TFS was read again/.test(spoken) && (await fb.locator('#update-results .outcome-line').getAttribute('aria-hidden')) === 'true', `${mark}; ${spoken}`);
    await fb.waitForTimeout(900);
    ok('DEC-102 The counts run up to the real number', /5 work items updated/.test(await fb.locator('#update-results .outcome-line').innerText()));
    await axe(fb, 'update confirmed (lively)');
    fb.errors = fb.errors.filter((e) => !e.includes('status of 404'));
    ok('No console or page errors (feedback)', fb.errors.length === 0, fb.errors.slice(0, 3).join(' | '));
    await fb.context().close();

    // The dictionary: the edited cell is marked, focus stays; Undo in Remove's place; Unsaved until saved; saved confirmed.
    await fetch(`${STUB}/_stub/reset`, { method: 'POST', headers: STUB_AUTH });
    const dp3 = await setUp(browser);
    await fillSetup(dp3);
    await dp3.selectOption('[id="val-Custom.TestPhase-QT"]', 'Qualification');
    await dp3.locator('#open-dictionary').click();
    await dp3.waitForSelector('dialog.dict-drawer[open]');
    await dp3.waitForTimeout(400); // after the drawer's entrance (340 ms)
    const qt = dp3.getByLabel('TFS value for QT in Test Phase');
    await qt.focus();
    await qt.selectOption('Acceptance');
    ok('DEC-102 The edited cell is marked (1.2 s) and its select keeps the focus', (await dp3.locator('.dict-flash').evaluate((e) => getComputedStyle(e).animationName)) === 'dict-flash' && await dp3.evaluate(() => document.activeElement?.getAttribute('aria-label') === 'TFS value for QT in Test Phase'));
    ok('DEC-102 "Unsaved" shows with the count', (await dp3.locator('.dict-unsaved').count()) === 1 && /1 change not saved/.test(await dp3.locator('.dict-save').innerText()));
    const rmT = dp3.getByRole('button', { name: /^Remove T → / });
    const b0 = await rmT.boundingBox();
    await rmT.focus();
    await dp3.keyboard.press('Enter');
    const undoT = dp3.getByRole('button', { name: /^Undo removing T → / });
    const b1 = await undoT.boundingBox();
    ok('DEC-102 Remove becomes Undo in the same place and width, and keeps the focus', Math.abs(b0.x - b1.x) <= 1 && Math.abs(b0.width - b1.width) <= 1 && await dp3.evaluate(() => /^Undo removing T/.test(document.activeElement?.getAttribute('aria-label') ?? '')), `${Math.round(b0.x)},${Math.round(b0.width)} → ${Math.round(b1.x)},${Math.round(b1.width)}`);
    await dp3.keyboard.press('Enter');
    await dp3.getByRole('button', { name: 'Save the dictionary' }).click();
    await dp3.locator('.dict-saved').waitFor({ timeout: 10000 });
    ok('DEC-102 A successful save is confirmed in the footer, its mark popping', /Dictionary saved for Falcon/.test(await dp3.locator('.dict-saved').innerText()) && (await dp3.locator('.dict-saved .fx-done').evaluate((e) => getComputedStyle(e).animationName)) === 'fx-pop');
    await axe(dp3, 'dictionary, saved (lively)');
    await dp3.context().close();

    // Reduced motion: no movement; the words and icons stay.
    const rm = await setUp(browser, { width: 1440, height: 900 });
    await rm.emulateMedia({ reducedMotion: 'reduce' });
    await fillSetup(rm);
    await compare(rm);
    await rm.locator('[data-filter="differs"]').click();
    const moving = await rm.evaluate(() => [...document.querySelectorAll('.vcrm *')].filter((e) => { const s = getComputedStyle(e); return (s.animationName !== 'none' && !e.closest('.fx-spin')) || s.transitionDuration.split(',').some((d) => parseFloat(d) > 0); }).map((e) => e.className).slice(0, 5));
    ok('DEC-102 Reduced motion: nothing moves; the count and its words stay', moving.length === 0 && (await rm.locator('#shown-count').innerText()) === '5 of 31 shown', JSON.stringify(moving));
    await rm.context().close();
    await fetch(`${STUB}/_stub/reset`, { method: 'POST', headers: STUB_AUTH });
  }

  // Closing the follow-up's gaps: a failed file beside its name in both views, the beam on every run, the focus ring
  // after a keyboard Compare, and the new elements in the in-ADO look (DEC-094 approximation), light and dark.
  {
    const STUB = 'http://localhost:8090';
    const fault = (f) => fetch(`${STUB}/_stub/faults`, { method: 'POST', headers: STUB_AUTH, body: JSON.stringify(f) });
    const broken = { name: 'broken.xlsx', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', buffer: Buffer.from('This is not a spreadsheet') };
    // Text contrast against the first opaque background behind it.
    const CONTRAST = (sel) => {
      const rgb = (c) => c.match(/[\d.]+/g).map(Number);
      const lum = (c) => { const [r, g, b] = rgb(c).slice(0, 3).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
      return [...document.querySelectorAll(sel)].filter((e) => e.getBoundingClientRect().width > 0).map((e) => {
        let bg = null;
        for (let x = e; x && !bg; x = x.parentElement) { const c = getComputedStyle(x).backgroundColor; if (c !== 'rgba(0, 0, 0, 0)' && (rgb(c)[3] ?? 1) >= 1) bg = c; }
        const [a, b] = [lum(getComputedStyle(e).color), lum(bg ?? 'rgb(255,255,255)')].sort((m, n) => n - m);
        return { sel, text: e.textContent.trim().slice(0, 24), ratio: +((a + 0.05) / (b + 0.05)).toFixed(2) };
      });
    };
    await fetch(`${STUB}/_stub/reset`, { method: 'POST', headers: STUB_AUTH });

    // Gap 5: a keyboard Compare rings the summary; a mouse Compare does not.
    const g = await setUp(browser, { width: 1440, height: 900 });
    await fillSetup(g);
    await g.selectOption('[id="pair-Requirement"]', 'System.Description');
    for (const [field, map] of Object.entries(expected.dictionary)) for (const [v, to] of Object.entries(map)) await g.selectOption(`[id="val-${field}-${v}"]`, to);
    await g.getByRole('button', { name: /^Compare/ }).last().focus();
    await g.keyboard.press('Enter');
    await g.waitForSelector('[data-key]');
    await g.waitForTimeout(150);
    const ringKey = await g.locator('.results > .topbar').evaluate((e) => getComputedStyle(e).outlineStyle);
    ok('Gap 5: after a keyboard Compare the focus is on the results heading and the summary shows the focus ring', await g.evaluate(() => document.activeElement?.id === 'results-title') && ringKey === 'solid', ringKey);
    await g.getByRole('button', { name: 'Change setup' }).click();
    await g.getByRole('button', { name: /^Compare/ }).last().click();
    await g.waitForSelector('[data-key]');
    await g.waitForTimeout(150);
    ok('Gap 5: after a mouse Compare there is no ring on the summary', (await g.locator('.results > .topbar').evaluate((e) => getComputedStyle(e).outlineStyle)) === 'none');

    // Gap 3: a file that cannot be read shows its name and "Not read" in the collapsed step too; the results stay.
    await g.getByRole('button', { name: 'Change setup' }).click();
    await g.setInputFiles('#vcrm-file', broken);
    await g.locator('#file-failed').waitFor();
    ok('Gap 3: in the collapsed file step, the failed file shows its name, "Not read" and the error', /broken\.xlsx\s*Not read/.test(await g.locator('#file-failed').innerText()) && (await g.locator('.error[role="alert"]', { hasText: 'broken.xlsx' }).count()) === 1);
    ok('Gap 3: the loaded file and the results stay', /falcon-rev-c\.xlsx/.test(await g.locator('#file-status').innerText()) && (await g.locator('#back-to-results').count()) === 1);
    await g.locator('#back-to-results').click();
    await g.locator('#new-comparison').click();
    await g.setInputFiles('#vcrm-file', broken);
    await g.locator('.drop .file-state.bad').waitFor();
    ok('Gap 3: in the drop area, the failed file shows its name and "Not read"', /broken\.xlsx\s*Not read/.test(await g.locator('.drop .file-reading').innerText()));
    await g.getByRole('button', { name: 'Keep the current results' }).click();
    await g.waitForSelector('[data-key]');
    g.errors = g.errors.filter((e) => !e.includes('status of 404'));
    ok('No console or page errors (gaps 3 and 5)', g.errors.length === 0, g.errors.slice(0, 3).join(' | '));
    await g.context().close();

    // Gap 4 and gap 6: an incomplete run, retried (the beam plays again), then the new states in the in-ADO look.
    for (const scheme of ['light', 'dark']) {
      await fetch(`${STUB}/_stub/reset`, { method: 'POST', headers: STUB_AUTH });
      await fault({ unread: [51014] });
      const a = await setUp(browser, { width: 1440, height: 900, scheme });
      await a.evaluate(() => document.querySelectorAll('.vcrm').forEach((v) => v.classList.add('in-ado')));
      await fillSetup(a);
      await a.evaluate(() => document.querySelectorAll('.vcrm').forEach((v) => v.classList.add('in-ado')));
      const setupText = await a.evaluate(CONTRAST, '#file-status .file-state');
      await compare(a);
      await a.evaluate(() => document.querySelectorAll('.vcrm').forEach((v) => v.classList.add('in-ado')));
      await a.waitForTimeout(300);
      const font = await a.evaluate(() => getComputedStyle([...document.querySelectorAll('.vcrm')].at(-1)).fontFamily);
      await axe(a, `incomplete run with Retry, inside ADO (approximation) ${scheme}`);
      const beam = await a.locator('.beam').elementHandle();
      await fault({});
      await a.getByRole('button', { name: 'Retry TFS read' }).click();
      await a.waitForFunction(() => ![...document.querySelectorAll('.callout')].some((c) => /could not be read/.test(c.textContent)));
      if (scheme === 'light') ok('Gap 4: a new run (here a retry) replays the beam: a new beam element grows in', !(await beam.evaluate((e) => e.isConnected)));
      await a.locator('[data-filter="differs"]').click();
      await a.fill('#q', 'FAL-2.1');
      await a.locator('[data-key="FAL-2.1"]').click();
      await fault({ ackLost: [51014] });
      await a.getByRole('button', { name: /^Update 1 field in TFS/ }).click();
      await a.locator('dialog[open]').getByRole('button', { name: 'Update 1 work item', exact: true }).click();
      await a.waitForSelector('#update-results');
      await a.evaluate(() => document.querySelectorAll('.vcrm').forEach((v) => v.classList.add('in-ado')));
      await axe(a, `unconfirmed update, inside ADO (approximation) ${scheme}`);
      const resultsText = await a.evaluate((C) => [...C.map((s) => eval(`(${s.fn})`)(s.sel))].flat(), [
        { fn: CONTRAST.toString(), sel: '#shown-count' }, { fn: CONTRAST.toString(), sel: '.search-what' },
        { fn: CONTRAST.toString(), sel: '[data-key="FAL-2.1"] .warn-tag' }, { fn: CONTRAST.toString(), sel: '#update-results p' },
      ]);
      await a.screenshot({ path: `${OUT}/gaps-in-ado-${scheme}.png` });
      await fault({});
      await a.getByRole('button', { name: 'Change setup' }).click();
      await a.locator('#open-dictionary').click();
      await a.waitForSelector('dialog.dict-drawer[open]');
      await a.evaluate(() => document.querySelectorAll('.vcrm').forEach((v) => v.classList.add('in-ado')));
      await a.getByLabel('TFS value for QT in Test Phase').selectOption('Acceptance');
      await fault({ docSaveFail: 1 });
      await a.getByRole('button', { name: 'Save the dictionary' }).click();
      await a.locator('.dict-failed').waitFor();
      await axe(a, `dictionary save failed, inside ADO (approximation) ${scheme}`);
      const dictText = await a.evaluate(CONTRAST, '.dict-failed .warn-text');
      await a.getByRole('button', { name: 'Save the dictionary' }).click();
      await a.locator('.dict-saved').waitFor();
      const savedText = await a.evaluate(CONTRAST, '.dict-saved');
      const all = [...setupText, ...resultsText, ...dictText, ...savedText];
      ok(`Gap 6: inside ADO (${scheme}) the new texts use ADO's font and measure 4.5:1 or more`, font.startsWith('"Segoe UI"') && all.length >= 6 && all.every((x) => x.ratio >= 4.5), all.map((x) => `${x.sel} ${x.ratio}`).join(', '));
      a.errors = a.errors.filter((e) => !/status of (404|504|502)/.test(e));
      ok(`No console or page errors (in-ADO, ${scheme})`, a.errors.length === 0, a.errors.slice(0, 3).join(' | '));
      await a.context().close();
    }
    await fetch(`${STUB}/_stub/reset`, { method: 'POST', headers: STUB_AUTH });
  }

  // The small fixes before release: one notice for an incomplete run, a short reread error, a visible label on the
  // dictionary search, and MUI kept out of the app (only the probe page loads it).
  {
    const STUB = 'http://localhost:8090';
    const fault = (f) => fetch(`${STUB}/_stub/faults`, { method: 'POST', headers: STUB_AUTH, body: JSON.stringify(f) });
    await fetch(`${STUB}/_stub/reset`, { method: 'POST', headers: STUB_AUTH });
    await fault({ unread: [51014] });
    const sm = await setUp(browser, { width: 1440, height: 900 });
    const scripts = [];
    sm.on('request', (r) => { if (r.resourceType() === 'script') scripts.push(r.url()); });
    await fillSetup(sm);
    await compare(sm);
    const notices = await sm.evaluate(() => [...document.querySelectorAll('.results > .callout')].map((c) => c.textContent).filter((t) => /could not be read/.test(t)));
    ok('One notice for an incomplete run, naming the work item', notices.length === 1 && /Work item 51014\./.test(notices[0]), JSON.stringify(notices));
    ok('MUI stays out of the app: no MUI styles and no probe chunk loaded', (await sm.evaluate(() => document.querySelectorAll('style[data-emotion]').length)) === 0 && !scripts.some((u) => /ProbePage/.test(u)), scripts.filter((u) => /ProbePage|mui/i.test(u)).join(', ') || 'none');
    await fault({ queryFail: 1 });
    await sm.getByRole('button', { name: 'Retry TFS read' }).click();
    await sm.locator('.callout', { hasText: 'Reading again failed' }).waitFor();
    const retryText = await sm.locator('.callout', { hasText: 'Reading again failed' }).innerText();
    ok('A failed reread says it in a few words', /Reading again failed: Azure DevOps did not answer \(502\)\./.test(retryText) && !/administrator/.test(retryText), retryText.replace(/\s+/g, ' ').slice(0, 220));
    await fault({});
    await sm.getByRole('button', { name: 'Change setup' }).click();
    await sm.locator('#open-dictionary').click();
    await sm.waitForSelector('dialog.dict-drawer[open]');
    const ds = await sm.evaluate(() => { const q = document.querySelector('#dict-q'); return { visible: document.querySelector('.dict-tools .search-what')?.innerText, name: q.labels[0].textContent.replace(/\s+/g, ' ').trim(), placeholder: q.placeholder }; });
    ok('The dictionary search has a visible label, named in full', ds.visible === 'Code or TFS value' && ds.name === 'Search Code or TFS value' && ds.placeholder === '', JSON.stringify(ds));
    await sm.setViewportSize({ width: 512, height: 450 });
    await sm.waitForTimeout(200);
    const fit = await sm.evaluate(() => { const r = document.querySelector('.dict-tools .search').getBoundingClientRect(); return { right: Math.round(r.right), vw: innerWidth, overflow: document.documentElement.scrollWidth - innerWidth }; });
    ok('At 200% the dictionary search fits the drawer', fit.right <= fit.vw && fit.overflow <= 0, JSON.stringify(fit));
    await sm.keyboard.press('Escape');
    await sm.setViewportSize({ width: 1440, height: 900 });
    await sm.evaluate(() => { location.hash = '#probe'; });
    await sm.locator('button.MuiButton-root').first().waitFor({ timeout: 15000 });
    ok('The probe page still opens, loading MUI only then', (await sm.locator('text=Platform probe').count()) === 1 && scripts.some((u) => /ProbePage/.test(u)));
    sm.errors = sm.errors.filter((e) => !/status of (404|502)/.test(e));
    ok('No console or page errors (small fixes)', sm.errors.length === 0, sm.errors.slice(0, 3).join(' | '));
    await sm.context().close();
    await fetch(`${STUB}/_stub/reset`, { method: 'POST', headers: STUB_AUTH });
  }

  // The footer names the build in use (G-046): version, build and date, on every page, never over the content.
  {
    const version = JSON.parse(fs.readFileSync(path.join(__dirname, '../../package.json'), 'utf8')).version;
    const line = new RegExp(`^VCRM Sync ${version.replace(/\./g, '\\.')} · build ([0-9a-f]{7}|dev)( · \\d{4}-\\d\\d-\\d\\d)?$`);
    const signCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const sign = await signCtx.newPage();
    await sign.goto('http://localhost:5175/');
    await sign.getByLabel('Personal access token').waitFor();
    ok('Footer on the sign-in page names this version and build', line.test((await sign.locator('footer[aria-label="Version"]').innerText()).trim()), await sign.locator('footer[aria-label="Version"]').innerText());
    await signCtx.close();
    for (const [scheme, width, host] of [['light', 1440, 'standalone'], ['dark', 1024, 'standalone'], ['light', 1024, 'ado'], ['dark', 1440, 'ado']]) {
      const fp = await setUp(browser, { scheme, width });
      if (host === 'ado') await fp.evaluate(() => document.querySelectorAll('.vcrm').forEach((v) => v.classList.add('in-ado')));
      const foot = fp.locator('footer.appfoot');
      // The query row stays on one line in any font: the button beside the picker, never under its list.
      await fp.fill('#query-ref', 'Shared Queries/VCRM Falcon');
      const row = await fp.evaluate(() => { const i = document.querySelector('#query-ref').getBoundingClientRect(); const b = [...document.querySelectorAll('button')].find((x) => x.textContent.includes('Read the query')).getBoundingClientRect(); return { beside: b.left >= i.right - 1 && Math.abs(b.top + b.height / 2 - (i.top + i.height / 2)) < 12 }; });
      ok(`"Read the query" stays beside the picker (${host}, ${scheme}, ${width} px)`, row.beside, JSON.stringify(row));
      if (scheme === 'light' && width === 1440) ok('Footer on setup names this version and build', line.test((await foot.innerText()).trim()), await foot.innerText());
      await fillSetup(fp);
      await compare(fp);
      await settle(fp);
      const geo = await fp.evaluate(() => { const f = document.querySelector('footer.appfoot').getBoundingClientRect(); const s = document.querySelector('.vcrm .scroll').getBoundingClientRect(); return { below: f.top >= s.bottom - 1, onScreen: f.bottom <= innerHeight + 1, overflow: document.documentElement.scrollWidth - innerWidth }; });
      ok(`Footer on the results sits below the content, on screen, no overflow (${host}, ${scheme}, ${width} px)`, geo.below && geo.onScreen && geo.overflow <= 0, JSON.stringify(geo));
      await axe(fp, `results with the footer, ${host} ${scheme} ${width}`);
      if (scheme === 'light' && width === 1440) await foot.screenshot({ path: `${OUT}/footer.png` });
      await fp.context().close();
    }
  }

  // Icons (DEC-095, level C): every icon is decorative or named and stands out 3:1 from what is behind it (WCAG 1.4.11),
  // in light and dark, standalone and inside ADO, on setup before and after the file and on the results.
  for (const scheme of ['light', 'dark']) for (const host of ['standalone', 'ado']) {
    const ic = await setUp(browser, { scheme });
    const checkIcons = async (screen) => {
      if (host === 'ado') { await ic.evaluate(() => document.querySelectorAll('.vcrm').forEach((v) => v.classList.add('in-ado'))); await settle(ic); }
      const c = await ic.evaluate(ICON_CONTRAST);
      ok(`Icons stand out 3:1 (${screen}, ${host}, ${scheme}, ${c.n} icons)`, c.n > 0 && c.bad.length === 0, c.bad.slice(0, 4).join(' | '));
      const unnamed = await ic.evaluate(() => [...document.querySelectorAll('.ic svg')].filter((s) => s.getAttribute('aria-hidden') !== 'true' && !s.getAttribute('aria-label')).length);
      ok(`Every icon is decorative or named (${screen}, ${host}, ${scheme})`, unnamed === 0, `${unnamed} unnamed`);
    };
    await checkIcons('setup, empty');
    await fillSetup(ic);
    await checkIcons('setup, filled');
    if (scheme === 'light' && host === 'standalone') await ic.screenshot({ path: `${OUT}/icons-setup-filled.png`, fullPage: true });
    await compare(ic);
    await ic.locator('[data-key="FAL-2.1"]').click();
    await ic.waitForTimeout(300);
    await checkIcons('results with details');
    await ic.screenshot({ path: `${OUT}/icons-results-${host}-${scheme}.png` });
    if (host === 'ado') await axe(ic, `results with icons inside ADO (approximation) ${scheme}`);
    ic.errors = ic.errors.filter((e) => !e.includes('404'));
    ok(`No console or page errors (icons, ${host}, ${scheme})`, ic.errors.length === 0, ic.errors.slice(0, 3).join(' | '));
    await ic.context().close();
  }
  {
    const ic = await setUp(browser);
    await ic.context().grantPermissions(['clipboard-read', 'clipboard-write']);
    const marks = await ic.evaluate(() => [...document.querySelectorAll('.step-mark')].map((m) => (m.querySelector('svg') ? 'icon' : m.textContent)));
    ok('A step not started shows its number', marks.join(',') === '1,2', marks.join(','));
    ok('AI is shown reading the sheet, no sparkles (R-04)', (await ic.locator('#ai-chip .ic svg').count()) === 1);
    ok('Each step has its own icon', (await ic.locator('.step-title .step-icon svg').count()) === 2);
    await fillSetup(ic);
    ok('A done step shows Fluent\'s filled checkmark', (await ic.locator('#step-query .step-mark svg').count()) === 1 && (await ic.locator('#step-query .step-mark').textContent()) === '');
    await compare(ic);
    const shapes = await ic.evaluate(() => ['matches', 'differs', 'customer', 'tfs', 'exception'].map((s) => document.querySelector(`.seg button.${s} svg`)?.innerHTML));
    ok('Five statuses, five different shapes in the filters (a status reads without colour)', new Set(shapes).size === 5 && shapes.every(Boolean));
    const before = shapes[1];
    await ic.locator('.seg button.differs').click();
    ok('The pressed filter\'s shape is filled', (await ic.locator('.seg button.differs svg').innerHTML()) !== before);
    ok('Pills and legend carry the shapes', (await ic.locator('[data-key] .pill svg').count()) > 0 && (await ic.locator('.tb-chips button svg').count()) === 5);
    await ic.locator('.tb-chips button[aria-pressed="true"]').click();
    await ic.locator('[data-key="FAL-2.1"]').click();
    await ic.waitForTimeout(300);
    const tools = await ic.evaluate(() => [...document.querySelectorAll('#insp .icon-btn')].map((b) => ({ name: b.getAttribute('aria-label'), tip: document.getElementById(b.getAttribute('aria-describedby') ?? '')?.textContent, text: b.textContent })));
    ok('Icon-only controls (DEC-095, and the expand button of 2026-12-21) are only copy, open in TFS, open the details in a window and close, each named, its tooltip in the same words', tools.length === 4 && tools.map((t) => t.name).join('|') === `Copy the Customer ID|${tools[1].name}|Open the details in a window|Close the details` && tools.every((t) => t.name && t.name === t.tip && t.text === ''), JSON.stringify(tools));
    ok('Open in TFS links to the work item', (await ic.locator('#insp a.icon-btn').getAttribute('href')) === 'http://localhost:8090/DefaultCollection/Falcon/_workitems/edit/51014');
    await ic.getByRole('button', { name: 'Copy the Customer ID' }).click();
    await ic.waitForTimeout(200);
    ok('Copy puts the Customer ID on the clipboard', (await ic.evaluate(() => navigator.clipboard.readText())) === 'FAL-2.1');
    await ic.waitForTimeout(1600); // "Copied" turns back into Copy after 1.5 s (DEC-102)
    await ic.getByRole('button', { name: 'Copy the Customer ID' }).focus();
    await ic.waitForTimeout(450);
    ok('An icon-only control shows its tooltip on keyboard focus', await ic.locator('#insp .insp-tools .tip').first().evaluate((t) => getComputedStyle(t).visibility === 'visible'));
    await ic.getByRole('button', { name: 'Close the details' }).click();
    await ic.waitForTimeout(150);
    ok('Close empties the details and returns focus to the row', (await ic.locator('#insp-title').count()) === 0 && (await ic.evaluate(() => document.activeElement?.getAttribute('data-key'))) === 'FAL-2.1');
    await ic.evaluate(() => { document.documentElement.style.filter = 'grayscale(1)'; });
    await ic.screenshot({ path: `${OUT}/icons-results-greyscale.png` });
    await ic.context().close();
  }

  // DEC-104 (spec #1, #2): the query list and the setup cards at 1,600 and 1,250 px, 1,250 px at 125% zoom (1,000 CSS
  // px) and the stacked 760 px: the list inside the window with every name and folder whole; one body column; equal cards.
  for (const [tag, width] of [['1600', 1600], ['1250', 1250], ['1250-at-125', 1000], ['760', 760]]) {
    const lz = await setUp(browser, { width });
    await lz.locator('#query-ref').click();
    await lz.waitForSelector('.qp-list li');
    await lz.waitForTimeout(250);
    const list = await lz.evaluate(() => {
      const l = document.querySelector('.qp-list'); const r = l.getBoundingClientRect();
      return { left: Math.round(r.left), right: Math.round(r.right), vw: innerWidth, width: Math.round(r.width), input: Math.round(document.querySelector('#query-ref').getBoundingClientRect().width), cut: [...l.querySelectorAll('.qp-name, .qp-folder')].filter((e) => e.scrollWidth > e.clientWidth + 1).length };
    });
    ok(`DEC-104 The query list stays inside the window, every name and folder whole (${tag})`, list.left >= 0 && list.right <= list.vw && list.cut === 0, JSON.stringify(list));
    await lz.screenshot({ path: `${OUT}/dec104-query-list-${tag}.png` });
    await lz.keyboard.press('Escape');
    const cards = await lz.evaluate(() => {
      const file = document.querySelector('#step-file');
      const x = (sel) => Math.round(file.querySelector(sel).getBoundingClientRect().left);
      const steps = [...document.querySelectorAll('.step-list > .step')].map((st) => st.getBoundingClientRect());
      return { seg: file.querySelector('.seg') ? x('.seg') : null, drop: x('.drop'), icon: x('.step-title .step-icon'), stacked: steps.length === 2 && steps[1].top >= steps[0].bottom - 1 && Math.abs(steps[0].left - steps[1].left) < 2 && Math.abs(steps[0].width - steps[1].width) < 2, heights: steps.map((r) => Math.round(r.height)) };
    });
    ok(`DEC-104 The file card's body is one column at the heading icon (${tag})`, cards.drop === cards.icon && (cards.seg === null || cards.seg === cards.drop), JSON.stringify(cards));
    ok(`DEC-111 The two setup cards are one above the other, as wide as each other, at every width (${tag})`, cards.stacked, JSON.stringify(cards));
    await lz.screenshot({ path: `${OUT}/dec104-setup-${tag}.png` });
    await lz.context().close();
  }

  // Mapping integrity (fix spec 2026-12-09, A1-A7) on the synthetic sample (fixtures/vcrm/sample-multi.xlsx,
  // ado/sample.json): a workbook with several sheets, cells holding notes, a misleading Customer ID candidate, and AI
  // drafting the reading of a cell no rule can read. Runs last: it shares the Falcon project's saved setup.
  {
    await fetch(DOCS, { method: 'DELETE', headers: STUB_AUTH });
    const sr = await setUp(browser, { ai: 'keep' });
    const dlg = sr.locator('dialog.ai-dialog[open]');
    await dlg.waitFor({ timeout: 5000 });
    await sr.fill('#ai-key', 'stub-owui-key');
    await sr.getByRole('button', { name: 'Check the key and load models' }).click();
    await sr.waitForSelector('#ai-model');
    await sr.selectOption('#ai-model', 'fixture-good');
    await dlg.getByRole('button', { name: 'Save' }).click();
    await sr.locator('dialog.ai-dialog').waitFor({ state: 'detached' });
    const lastChat = async () => JSON.stringify(await (await fetch('http://localhost:8090/api/_last', { headers: { Authorization: 'Bearer stub-owui-key' } })).json());

    await sr.fill('#query-ref', 'Shared Queries/VCRM Sample');
    await sr.getByRole('button', { name: 'Read the query' }).click();
    await sr.waitForSelector('#id-field');
    ok('A4: with two candidate fields and no file yet, the Customer ID field is asked, not taken from the first listed', (await sr.inputValue('#id-field')) === '' && (await sr.locator('#id-why').textContent()).includes('Choose the field that holds the Customer ID'));
    const stepQuery = await sr.locator('#step-query').textContent();
    ok('A3: each choice field says where its values come from and how many', stepQuery.includes('Sample method · values from its picklist, 2 values') && stepQuery.includes('Sample stage · values from its suggested picklist, 2 values'), stepQuery.slice(0, 400));

    const chatBefore = await lastChat();
    await sr.setInputFiles('#vcrm-file', path.join(FIX, 'vcrm/sample-multi.xlsx'));
    await sr.waitForSelector('#sheet-choice');
    const sheets = (await sr.locator('#sheet-choice .sheet-name').allTextContents()).join('|');
    const rowsOf = await sr.locator('#sheet-choice .sheet-rows').allTextContents();
    ok('A1/DEC-104: the worksheets are listed in workbook order with their sizes, the hidden one tagged, none chosen; nothing is read or sent to AI before', sheets === 'Sample cover|Sample requirements|Sample legend' && rowsOf.join('|') === '3 rows|8 rows|3 rows' && (await sr.locator('#sheet-choice label').nth(2).textContent()).includes('Hidden') && (await sr.locator('#sheet-choice input:checked').count()) === 0 && (await sr.locator('#step-read').count()) === 0 && (await lastChat()) === chatBefore, `${sheets} / ${rowsOf.join('|')}`);
    await sr.locator('#sheet-choice label', { hasText: 'Sample requirements' }).click();
    await sr.locator('#ai-result', { hasText: 'AI read the layout' }).waitFor({ timeout: 20000 });
    ok('A1: the chosen sheet is the one read and named beside the file, and AI reads it', (await sr.inputValue('#header-row')) === '1' && (await sr.inputValue('#id-column')) === 'Req No.' && (await sr.inputValue('[id="pair-Verification code"]')) === 'Sample.Method');
    ok('A7/DEC-104: a low-confidence AI pair is listed under Needs your review, with the check, and not applied', (await sr.locator('#ai-review tr', { hasText: 'Comments' }).textContent()).includes('AI was not sure of this pair.') && (await sr.inputValue('[id="pair-Comments"]')) === '');
    await sr.locator('#ai-result').screenshot({ path: `${OUT}/dec104-ai-panel.png` });
    await sr.waitForFunction(() => document.querySelector('#id-field')?.value === 'Sample.CustomerRef');
    ok('A4: once the file is read, the field holding its IDs is chosen, and why is said', (await sr.locator('#id-why').textContent()).includes('Customer ref holds 6 IDs of the file; Customer legacy ref holds 0.'));

    const review = sr.locator('#code-review');
    const values = (await review.locator('tbody th').allTextContents()).join('|');
    ok('A2/DEC-104: only code-shaped values and the unread cell are listed; notes and sentences never appear as codes', values === 'M-B\nSample design review|M-A|M-B|METHOD-B|STAGE-A|STAGE-B' && !/See|Sample review|Example note/.test(values), values);
    const counts = async () => (await sr.locator('#code-counts').textContent()).replace(/\s+/g, ' ');
    ok('DEC-104: the counts add up to the rows', (await counts()).includes('6 values in paired choice columns: 3 accepted 2 proposed 1 unresolved'), await counts());
    await axe(sr, 'code review with a cell to read');
    await review.screenshot({ path: `${OUT}/dec104-code-review.png` });
    await sr.locator('#accept-proposed').click();
    await sr.locator('#ask-ai-cells').click();
    await review.locator('.code-src.ai').waitFor({ timeout: 20000 });
    const cellRow = review.locator('tr[data-cell]');
    ok('A2b: AI drafts the reading with its reason, as proposed; nothing is applied until accepted', (await cellRow.textContent()).includes('METHOD-B + note not compared: Sample design review') && (await cellRow.textContent()).includes("AI's reason") && (await counts()).includes('1 proposed'), await cellRow.textContent());
    await cellRow.getByRole('button', { name: "Accept AI's reading" }).click();
    ok('A2b: once accepted, the cell is read and leaves the table', (await review.locator('tr[data-cell]').count()) === 0);

    await sr.getByRole('button', { name: /^Compare \d+ rows/ }).click();
    await sr.waitForSelector('[data-key]');
    await sr.locator('#counts-info').click();
    await sr.locator('#counts-line').screenshot({ path: `${OUT}/dec104-counts.png` });
    await sr.keyboard.press('Escape');
    const s6 = sr.locator('[data-key="S-6"]');
    ok('A5/A6: a Customer only row shows its requirement text (the Description column) and says it is not in the selected query', (await s6.locator('.ctitle').textContent()).includes('The unit shall limit the output rate.') && (await s6.locator('.tfs').textContent()).includes('Not in the selected query'));
    await sr.locator('[data-key="S-3"]').click();
    ok('A2b: two values in a one-value field are an Exception that says so', (await sr.locator('[data-key="S-3"] .pill.exception').count()) === 1 && (await sr.locator('#insp').textContent()).includes('Sample method holds 2 values (M-A, M-B), but the TFS field takes one'), await sr.locator('#insp').textContent());
    ok('A5: with no Title column, the empty customer title is not reported as a Title difference', (await sr.locator('[data-key="S-5"]').textContent()).includes('Title') === false, await sr.locator('[data-key="S-5"]').textContent());
    ok('A2b: a value with a note, and a read cell, compare as their values', (await sr.locator('[data-key="S-2"] .pill.matches').count()) === 1 && (await sr.locator('[data-key="S-5"] .pill.matches').count()) === 1, await sr.locator('[data-key="S-5"]').textContent());
    await sr.locator('[data-key="S-2"]').click();
    ok('A2b: the details show the note that was not compared', (await sr.locator('#insp').textContent()).includes('Not compared, read as a note') && (await sr.locator('#insp').textContent()).includes('(See sample section)'));
    let doc = {};
    for (let i = 0; i < 40 && !doc.cellReadings; i++) { await sr.waitForTimeout(100); doc = await (await fetch(SETUP_DOC, { headers: STUB_AUTH })).json(); }
    ok('A2b: the confirmed reading is saved with the setup, per field and cell text', JSON.stringify(doc.cellReadings?.['Sample.Method']?.['M-B\nSample design review']?.values) === '["METHOD-B"]', JSON.stringify(doc.cellReadings ?? null));
    sr.errors = sr.errors.filter((e) => !e.includes('404')); // "no saved setup yet" after the reset above
    ok('No console or page errors (mapping integrity)', sr.errors.length === 0, sr.errors.join(' | '));
    await sr.context().close();
    await fetch(DOCS, { method: 'DELETE', headers: STUB_AUTH });
  }

  // DEC-111 (UX review of the setup page, 2026-12-22): the cards are stacked at every width, the "Read the query" button keeps its size
  // while a query is read, and the progress is a status line under the row; nothing leaves its card in any of these states.
  {
    const crossing = () => document.querySelectorAll('.step *').length && [...document.querySelectorAll('.step *')].filter((el) => { const c = el.closest('.step').getBoundingClientRect(); const r = el.getBoundingClientRect(); return r.width > 0 && getComputedStyle(el).visibility !== 'hidden' && !el.closest('.tip, dialog, .qp-list') /* the open query list is an overlay kept inside the window (DEC-104), not inside its card */ &&  (r.right > c.right + 1 || r.left < c.left - 1); }).map((el) => `${el.tagName}.${String(el.className).slice(0, 24)}`).slice(0, 5);
    for (const [tag, width, host] of [['1600', 1600, 'standalone'], ['1250', 1250, 'standalone'], ['1150-ado', 1150, 'ado'], ['1024', 1024, 'standalone'], ['512', 512, 'standalone']]) {
      const rd = await setUp(browser, { width, height: 800 });
      if (host === 'ado') await rd.evaluate(() => document.querySelectorAll('.vcrm').forEach((v) => v.classList.add('in-ado')));
      await rd.route('**/workitemsbatch*', async (r) => { await new Promise((x) => setTimeout(x, 3500)); await r.continue(); });
      await rd.fill('#query-ref', 'Shared Queries/VCRM Falcon');
      const btn = rd.locator('.qp-row > .btn');
      const before = await btn.evaluate((b) => Math.round(b.getBoundingClientRect().width));
      ok(`Setup (${tag}): before a query, nothing leaves its card`, (await rd.evaluate(crossing)).length === 0, JSON.stringify(await rd.evaluate(crossing)));
      await btn.click();
      await rd.locator('.read-status').waitFor({ timeout: 4000 });
      const during = await rd.evaluate(() => { const b = document.querySelector('.qp-row > .btn'); const q = document.querySelector('.qp-row .qp-wrap'); return { label: b.textContent.trim(), w: Math.round(b.getBoundingClientRect().width), beside: b.getBoundingClientRect().left >= q.getBoundingClientRect().right - 1, status: document.querySelector('.read-status').innerText.replace(/\s+/g, ' '), live: document.querySelector('.read-status [role="status"]')?.textContent ?? '' }; });
      ok(`Setup (${tag}): while a query is read the button keeps its place and does not grow, and the progress is a line under the row`, during.label === 'Reading…' && during.w <= before + 1 && during.beside && /Reading (\d+ of \d+ work items|the query)…/.test(during.status) && during.live === 'Reading the query…', JSON.stringify({ before, ...during }));
      const out = await rd.evaluate(crossing);
      ok(`Setup (${tag}): while a query is read, nothing leaves its card`, out.length === 0, JSON.stringify(out));
      await rd.screenshot({ path: `${OUT}/setup-reading-${tag}.png` });
      await rd.context().close();
    }
  }

  // AI visibility (2026-12-22): the Help link in the AI settings, and the offer where cells need reading while AI is not set up.
  {
    const hv = await setUp(browser, { ai: 'keep' });
    await hv.locator('dialog.ai-dialog[open]').waitFor({ timeout: 5000 });
    await hv.locator('#ai-help-link').click();
    await hv.locator('#guide').waitFor();
    ok('AI visibility (2026-12-22): "How AI helps" in the AI dialog closes it and opens the guide at the AI topic', (await hv.locator('dialog.ai-dialog[open]').count()) === 0 && (await hv.locator('#guide').textContent()).includes('How AI helps, and what it sees'));
    await hv.context().close();

    await fetch(DOCS, { method: 'DELETE', headers: STUB_AUTH });
    const na = await setUp(browser); // "Not now": AI stays unset
    await na.fill('#query-ref', 'Shared Queries/VCRM Sample');
    await na.getByRole('button', { name: 'Read the query' }).click();
    await na.waitForSelector('#id-field', { state: 'attached' });
    await na.setInputFiles('#vcrm-file', path.join(FIX, 'vcrm/sample-multi.xlsx'));
    await na.waitForSelector('#sheet-choice');
    await na.locator('#sheet-choice label', { hasText: 'Sample requirements' }).click();
    await na.waitForSelector('#header-row');
    await na.waitForTimeout(500);
    const pairSel = na.locator('[id="pair-Verification code"]');
    if (await pairSel.count()) await pairSel.selectOption('Sample.Method');
    await na.waitForSelector('#code-review', { timeout: 10000 });
    ok('AI visibility (2026-12-22): without AI, the cells to read say AI could draft them, with a way to set it up', (await na.locator('#ai-cells-offer').textContent()).includes('AI can draft these readings') && (await na.locator('#ask-ai-cells').count()) === 0);
    await na.locator('#ai-cells-offer').scrollIntoViewIfNeeded();
    await na.waitForTimeout(300);
    await na.screenshot({ path: `${OUT}/ai-cells-offer.png` });
    await na.locator('#ai-cells-offer').getByRole('button', { name: 'Set up AI' }).click();
    ok('AI visibility (2026-12-22): that button opens the Set up AI dialog', (await na.locator('dialog.ai-dialog[open] h2').textContent()) === 'Set up AI');
    await na.context().close();
    await fetch(DOCS, { method: 'DELETE', headers: STUB_AUTH });
  }

  // Owner findings, 2026-12-21: a row listing several Customer IDs is an Exception, a row with no ID and no paired data is
  // left out and counted once, and a TFS only row shows the work item's own text instead of "Not in the customer file".
  {
    await fetch(DOCS, { method: 'DELETE', headers: STUB_AUTH });
    const wb = XLSX.read(fs.readFileSync(path.join(FIX, 'vcrm/falcon-rev-c.xlsx')));
    const sheet = wb.Sheets.VCRM;
    const grid = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' });
    grid[2][6] = 'Notes';
    grid.push(['FAL-9.1\nFAL-9.2', 'See Requirements', 'See Requirements: FAL-9.1, FAL-9.2', '', '', '', '']);
    grid.push(['', '', '', '', '', '', '—']);
    wb.Sheets.VCRM = XLSX.utils.aoa_to_sheet(grid);
    const file = path.join(OUT, 'falcon-owner-findings.xlsx');
    XLSX.writeFile(wb, file);
    const of = await setUp(browser);
    await of.fill('#query-ref', 'Shared Queries/VCRM Falcon');
    await of.getByRole('button', { name: 'Read the query' }).click();
    await of.waitForSelector('#id-field');
    await of.setInputFiles('#vcrm-file', file);
    await chooseVcrmSheet(of);
    await of.waitForSelector('#header-row');
    await compare(of);
    const several = of.locator('[data-key="row:34"]');
    ok('Owner 2026-12-21: a row that lists several Customer IDs is an Exception, named as such', (await several.count()) === 1 && (await several.textContent()).includes('Several Customer IDs') && (await several.textContent()).includes('Exception'), await several.count() ? await several.textContent() : 'no row');
    await of.locator('#counts-info').click();
    const acct = (await of.locator('#counts-line').textContent()).replace(/\s+/g, ' ');
    await of.keyboard.press('Escape');
    ok('Owner 2026-12-21: the row with no ID and no paired data is left out, counted once, with its row number', acct.includes('Left out') && acct.includes('1 row with no Customer ID and no data in any paired column') && acct.includes('Row numbers35') && acct.includes('1 row listing several IDs'), acct);
    ok('Owner 2026-12-21: the left-out row is not a ledger row and not an Exception', (await of.locator('[data-key="row:35"]').count()) === 0 && (await of.locator('[data-key^="row:"]').count()) === 2); // the section row without an ID, and the several-ID row
    await of.getByRole('button', { name: /TFS only/ }).click();
    const tfsOnly = await of.locator('#view [role="row"].tfs, #view .drow.tfs').allTextContents();
    ok('Owner 2026-12-21: TFS only rows show the work item\'s text, tagged from TFS, never "Not in the customer file"', tfsOnly.length > 0 && tfsOnly.every((t) => t.includes('from TFS') && !t.includes('Not in the customer file')), tfsOnly.join(' | ').slice(0, 300));
    await of.screenshot({ path: `${OUT}/owner-findings-results.png` });
    // Owner finding 2 (mockup M16, direction A, DEC-109): one bar over the table, icon actions, the counts behind an info
    // button, and column borders that move and are kept.
    await of.locator('.tb-chips button[aria-pressed="true"]').click(); // the TFS only filter of the check above
    const bar = await of.evaluate(() => ({ top: Math.round(document.querySelector('.topbar').getBoundingClientRect().height), table: Math.round(document.querySelector('.matrix').getBoundingClientRect().top) }));
    ok('Owner finding 2: the top of the results is one short bar, and the table starts high on the screen (1,440 x 900)', bar.top <= 120 && bar.table <= 260, JSON.stringify(bar));
    const names = await of.locator('.tb-actions button').evaluateAll((els) => els.map((e) => e.getAttribute('aria-label')));
    ok('Owner finding 2: the actions are icon buttons, each with its name', names.length === 5 && names.every(Boolean) && names.includes('Export to Excel') && names.includes('New comparison') && names.includes('Change setup'), names.join(' | '));
    await of.getByRole('button', { name: 'Export to Excel' }).hover();
    await of.locator('[role=tooltip]', { hasText: 'Export to Excel' }).first().waitFor({ state: 'visible', timeout: 2000 }).catch(() => undefined);
    ok('Owner finding 2: an action shows its name in a tooltip', await of.locator('[role=tooltip]', { hasText: 'Export to Excel' }).first().isVisible());
    await of.mouse.move(700, 600);
    await of.locator('#counts-info').click();
    ok('Owner finding 2: the info button holds the accounting, the file and the query in full', (await of.locator('#tb-facts').innerText()).includes('In the list') && (await of.locator('#tb-facts').innerText()).includes('falcon-owner-findings.xlsx'));
    await of.keyboard.press('Escape');
    ok('Owner finding 2: one Escape closes the counts and returns the focus to the info button', !(await of.locator('#tb-facts').count()) && (await of.evaluate(() => document.activeElement?.id)) === 'counts-info');
    const handle = of.getByRole('separator', { name: 'Resize the Requirement column' });
    const widthNow = async () => Number(await handle.getAttribute('aria-valuenow'));
    const w0 = await widthNow();
    const hb = await handle.boundingBox();
    await of.mouse.move(hb.x + hb.width / 2, hb.y + hb.height / 2); await of.mouse.down(); await of.mouse.move(hb.x + hb.width / 2 + 100, hb.y + 8, { steps: 6 }); await of.mouse.up();
    ok('Owner finding 2: dragging a column border by 100 px widens the column by 100 px, header and rows alike', Math.abs((await widthNow()) - w0 - 100) <= 3 && await of.evaluate(() => Math.abs(document.querySelector('.hrow .c.ctitle').getBoundingClientRect().width - document.querySelector('.drow .c.ctitle').getBoundingClientRect().width) < 1), `${w0} -> ${await widthNow()}`);
    await handle.focus(); await of.keyboard.press('ArrowRight');
    ok('Owner finding 2: the arrow keys move a focused border by 16 px', Math.abs((await widthNow()) - w0 - 116) <= 3, String(await widthNow()));
    ok('Owner finding 2: the new width is kept in this browser', (await of.evaluate(() => JSON.parse(localStorage.getItem('vcrm-sync:ledger-columns')).req)) === (await widthNow()));
    await of.getByRole('button', { name: 'Reset column widths' }).click();
    ok('Owner finding 2: Reset gives every column its default width back', (await widthNow()) === w0 && await of.getByRole('button', { name: 'Column widths are the default' }).isDisabled());
    // The details window (owner request 2026-12-21; mockup M17, direction A, DEC-110).
    {
      const dd = of.locator('dialog.details-dialog[open]');
      const ddId = async () => (await dd.locator('.dd-id').textContent()).trim();
      await of.locator('[data-key="FAL-2.1"]').click();
      await of.getByRole('button', { name: 'Open the details in a window' }).click();
      await dd.waitFor();
      ok('Details window: the expand button opens it on the selected requirement', (await ddId()) === 'FAL-2.1' && (await dd.locator('.dd-head h2').textContent()).length > 10);
      const pane = dd.locator('.dd-pane');
      ok('Details window: the first differing field is compared, Customer left and TFS right, line by line', (await dd.locator('.dd-main h3').textContent()).trim() !== '' && (await pane.locator('.dd-row').count()) >= 1 && (await pane.locator('.dd-colhead').textContent()).includes('Customer file') && (await pane.locator('.dd-colhead').textContent()).includes('TFS'));
      ok('Details window: the changed words are marked on each side', (await pane.locator('del').count()) >= 1 && (await pane.locator('ins').count()) >= 1, `${await pane.locator('del').count()} / ${await pane.locator('ins').count()}`);
      await of.keyboard.press('Escape');
      await of.waitForTimeout(150); // the focus is given back one frame after the window closes
      ok('Details window: Escape closes it and the focus returns to the expand button', !(await dd.count()) && (await of.evaluate(() => document.activeElement?.id)) === 'expand-details');
      await of.locator('[data-key="FAL-2.1"]').dblclick();
      await dd.waitFor();
      ok('Details window: double-clicking a row opens it', (await ddId()) === 'FAL-2.1');
      await of.keyboard.press('Escape');
      await of.waitForTimeout(150); // the focus is given back one frame after the window closes
      ok('Details window: after a double-click, Escape returns the focus to the row', await of.evaluate(() => document.activeElement?.getAttribute('data-key') === 'FAL-2.1'));
      await of.locator('[data-key="FAL-2.1"]').focus();
      await of.keyboard.press('e');
      await dd.waitFor();
      ok('Details window: E on a focused row opens it', (await ddId()) === 'FAL-2.1');
      // The window and the ledger say the same: for each of the first six (Differs) rows, the fields marked as differing are the changed-field chips.
      const seen = [];
      for (let i = 0; i < 6; i++) {
        const id = await ddId();
        const marks = (await dd.locator('.dd-frow:has(.fm.differs, .fm.unpaired) .dd-fname').allTextContents()).map((t) => t.trim()).sort();
        const chips = ((await of.locator(`[data-key="${id}"] .chips`).first().getAttribute('title').catch(() => null)) ?? '').split(', ').filter(Boolean).sort();
        seen.push(marks.join(',') === chips.join(',') ? null : `${id}: window ${marks} / ledger ${chips}`);
        await of.keyboard.press(']');
        await of.waitForTimeout(80);
      }
      ok('Details window: for each Differs row, the fields it marks as differing are the ledger\'s changed-field chips', seen.every((x) => x === null), seen.filter(Boolean).join(' | '));
      const pos = await dd.locator('.dd-pos').textContent();
      ok('Details window: [ and ] step through the ledger\'s own list, with the position shown', /^7 of 32$/.test(pos.trim()), pos);
      await of.keyboard.press('[');
      ok('Details window: [ steps back', /^6 of 32$/.test((await dd.locator('.dd-pos').textContent()).trim()));
      await of.keyboard.press('Escape');
      await of.waitForTimeout(150); // the focus is given back one frame after the window closes
      ok('Details window: after stepping, Escape puts the focus on the row now selected', await of.evaluate((k) => document.activeElement?.getAttribute('data-key') === k, await of.locator('[data-key][aria-selected="true"]').first().getAttribute('data-key')));
      // N and P, the fold, hidden characters.
      await of.locator('[data-key="FAL-2.1"]').click();
      await of.keyboard.press('e');
      await dd.waitFor();
      const count = async () => (await dd.locator('.dd-count').textContent()).trim();
      const first = await count();
      const total = Number(first.replace(/^Difference 1 of /, ''));
      await dd.locator('.dd-frow').first().focus();
      await of.keyboard.press('n');
      ok('Details window: N goes to the next difference and P back', total < 2 || ((await count()) === `Difference 2 of ${total}` && (await (async () => { await of.keyboard.press('p'); return count(); })()) === first), first);
      await dd.getByLabel('Show hidden characters').check();
      ok('Details window: hidden characters show spaces and line ends', (await dd.locator('.dd-eol').count()) > 0 && (await dd.locator('.dd-tx').first().textContent()).includes('·'));
      await dd.getByLabel('Show hidden characters').uncheck();
      // Update: the same button as the panel; the confirmation opens over the window and gives the focus back to it.
      await of.keyboard.press('Escape');
      await of.locator('[data-key="FAL-2.3"]').click();
      await of.keyboard.press('e');
      await dd.waitFor();
      await dd.getByRole('button', { name: /^Update 1 field in TFS/ }).click();
      const confirmDlg = of.locator('dialog.confirm-dialog[open]');
      await confirmDlg.waitFor();
      ok('Details window: Update opens the confirmation over the window, which stays open', (await dd.count()) === 1 && (await confirmDlg.count()) === 1);
      await confirmDlg.getByRole('button', { name: 'Cancel' }).click();
      await of.waitForTimeout(150);
      ok('Details window: cancelling the confirmation returns the focus to the window\'s Update button', (await of.evaluate(() => document.activeElement?.textContent ?? '')).startsWith('Update 1 field in TFS') && (await dd.count()) === 1);
      await of.keyboard.press('Escape');
      // A TFS only row (Hebrew text) keeps its data and reads right to left.
      await of.locator('[data-key="FAL-3.3"]').click();
      await of.keyboard.press('e');
      await dd.waitFor();
      ok('Details window: a TFS only requirement shows the work item\'s text against nothing, right to left for Hebrew', (await dd.locator('.dd-row.right').count()) >= 1 && (await dd.locator('.dd-row.left').count()) === 0 && (await dd.locator('.dd-row.right .dd-tx:not(.hatch)').first().evaluate((e) => getComputedStyle(e).direction)) === 'rtl' && (await dd.getByRole('button', { name: 'Next difference' }).count()) === 0);
      await of.keyboard.press('Escape');
    }
    // The gate's evidence: the results at four widths, light and dark, each with axe and no sideways page scroll.
    for (const [tag, w, h, scheme] of [['1600', 1600, 900, 'light'], ['1250', 1250, 900, 'light'], ['1000', 1000, 800, 'light'], ['512', 512, 800, 'light'], ['1600-dark', 1600, 900, 'dark'], ['1250-dark', 1250, 900, 'dark']]) {
      await of.emulateMedia({ colorScheme: scheme });
      await of.setViewportSize({ width: w, height: h });
      await of.waitForTimeout(350);
      const lay = await of.evaluate(() => ({ overflow: document.documentElement.scrollWidth - innerWidth }));
      ok(`Owner finding 2: no sideways page scroll (${tag})`, lay.overflow <= 0, JSON.stringify(lay));
      await axe(of, `results top bar ${tag}`);
      await of.screenshot({ path: `${OUT}/owner-b-${tag}.png`, fullPage: true });
    }
    await of.emulateMedia({ colorScheme: 'light' });
    // The window at the same widths and themes: axe, no sideways scroll, no clipped controls, and a screenshot each.
    {
      const dd = of.locator('dialog.details-dialog[open]');
      await of.locator('[data-key="FAL-2.1"]').click();
      for (const [tag, w, h, scheme] of [['1600', 1600, 900, 'light'], ['1250', 1250, 900, 'light'], ['1000', 1000, 800, 'light'], ['512', 512, 800, 'light'], ['1600-dark', 1600, 900, 'dark'], ['1250-dark', 1250, 900, 'dark']]) {
        await of.emulateMedia({ colorScheme: scheme });
        await of.setViewportSize({ width: w, height: h });
        await of.waitForTimeout(250);
        await of.keyboard.press('e').catch(() => undefined);
        if (!(await dd.count())) { await of.locator('[data-key="FAL-2.1"]').focus(); await of.keyboard.press('e'); }
        await dd.waitFor();
        await of.waitForTimeout(250);
        const lay = await of.evaluate(() => { const d = document.querySelector('dialog.details-dialog[open]'); const r = d.getBoundingClientRect(); const body = d.querySelector('.dd-body'); return { overflow: document.documentElement.scrollWidth - innerWidth, inside: r.left >= -1 && r.right <= innerWidth + 1 && r.top >= -1 && r.bottom <= innerHeight + 1, footer: !!d.querySelector('.dd-update') && d.querySelector('.dd-update').getBoundingClientRect().bottom <= innerHeight + 1, bodyH: Math.round(body.getBoundingClientRect().height) }; });
        ok(`Details window: it fits the window, with its update bar in view, and no sideways page scroll (${tag})`, lay.overflow <= 0 && lay.inside && lay.footer && lay.bodyH > 150, JSON.stringify(lay));
        await axe(of, `details window ${tag}`);
        await of.screenshot({ path: `${OUT}/dd-${tag}.png` });
        await of.keyboard.press('Escape');
        await dd.waitFor({ state: 'detached' });
      }
      await of.emulateMedia({ colorScheme: 'light' });
      await of.setViewportSize({ width: 1440, height: 900 });
    }
    of.errors = of.errors.filter((e) => !e.includes('404')); // "no saved setup yet" after the reset above
    ok('No console or page errors (owner findings 2026-12-21)', of.errors.length === 0, of.errors.join(' | '));
    await of.context().close();
    await fetch(DOCS, { method: 'DELETE', headers: STUB_AUTH });
  }

  await browser.close();
  fs.writeFileSync(`${OUT}/click-through.txt`, log.join('\n') + '\n');
  console.log(log.join('\n'));
})().catch(async (e) => {
  console.error(log.join('\n'));
  console.error('RUN FAILED:', e);
  // What each open page showed when the run stopped: a screenshot and the setup's state, to the output folder.
  try {
    let n = 0;
    for (const ctx of openBrowser?.contexts() ?? []) {
      for (const page of ctx.pages()) {
        n += 1;
        await page.screenshot({ path: `${OUT}/failure-${n}.png`, fullPage: true }).catch(() => undefined);
        const state = await page.evaluate(() => ({
          url: location.href,
          saved: document.querySelector('main.steps')?.getAttribute('data-saved') ?? null,
          choose: !!document.querySelector('.choose'),
          queryRef: document.querySelector('#query-ref')?.value ?? null,
          readButtons: [...document.querySelectorAll('button')].filter((b) => /Read the query|Read again/.test(b.textContent)).map((b) => ({ text: b.textContent, disabled: b.disabled, shown: !!b.offsetParent })),
          dialogs: [...document.querySelectorAll('dialog[open]')].map((d) => d.className),
          status: document.querySelector('#saved-status, #query-status, #project-fields')?.textContent ?? null,
        })).catch((err) => ({ error: String(err) }));
        console.error(`PAGE ${n}: ${JSON.stringify(state)}`);
      }
    }
  } catch {
    /* the report above is what matters */
  }
  process.exit(1);
});
