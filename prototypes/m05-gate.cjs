// Delivery Gate evidence for mockup M05 (G-019): the three update options on
// the fixtures. Each flow end to end (choose, confirm, progress, per-item
// results with the simulated revision conflict), axe with the dialog open,
// Escape, both themes and 1,024 px. Usage: node m05-gate.cjs <out-dir>  (build served on :5190)
const { chromium } = require('/Users/EdenZviSchwartz/Repos/Projects/elisradevops/node_modules/playwright');
const fs = require('fs');
const AXE = fs.readFileSync('/private/tmp/claude-503/-Users-EdenZviSchwartz-Repos-Projects-elisradevops/b547b21d-2a26-49bd-9c45-2e12a254226b/scratchpad/bench/node_modules/axe-core/axe.min.js', 'utf8');
const OUT = process.argv[2];
fs.mkdirSync(OUT, { recursive: true });
const log = [];
const ok = (name, pass, detail = '') => log.push(`${pass ? 'PASS' : 'FAIL'} ${name}${detail ? ': ' + detail : ''}`);

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  const open = async (o, { width = 1440, scheme = 'light' } = {}) => {
    const p = await (await browser.newContext({ viewport: { width, height: 900 }, colorScheme: scheme })).newPage();
    p.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    p.on('pageerror', (e) => errors.push(e.message));
    await p.goto(`http://localhost:5190/m05/index.html?o=${o}`);
    await p.waitForSelector('[data-key]');
    await p.waitForTimeout(400); // the inspector fades in over 180 ms; measure after it
    return p;
  };
  const axe = async (p, label) => {
    await p.addScriptTag({ content: AXE });
    const v = await p.evaluate(async () => (await window.axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa', 'best-practice'] })).violations.map((x) => `${x.id} (${x.nodes.length}): ${x.help}`));
    ok(`R-39/R-25 axe ${label}`, v.length === 0, v.length ? v.join(' | ') : '0 violations');
  };
  const results = async (p) => { await p.waitForSelector('.m05-outcomes'); return p.locator('.m05-outcomes').textContent(); };

  // A: one item from the inspector, then all Differs from the summary bar
  let p = await open('a');
  await p.screenshot({ path: `${OUT}/a-inspector.png` });
  await p.getByRole('button', { name: /^Update 1 field in TFS/ }).click();
  await p.waitForSelector('dialog[open]');
  ok('A: the confirmation names the work item and the field', (await p.locator('dialog').textContent()).includes('Update 1 work item in TFS?'));
  await axe(p, 'A with the confirmation open');
  await p.screenshot({ path: `${OUT}/a-confirm.png` });
  await p.keyboard.press('Escape');
  ok('A: Escape cancels the confirmation, nothing is written', (await p.locator('dialog[open]').count()) === 0 && (await p.locator('.m05-outcomes').count()) === 0);
  await p.getByRole('button', { name: /^Update all 5 Differs in TFS/ }).click();
  await p.getByRole('button', { name: 'Update 5 work items', exact: true }).click();
  const ra = await results(p);
  ok('A: update all reports per item, and the item changed after the comparison is refused', ra.includes('4 work items updated') && ra.includes('1 not updated') && ra.includes('51017'), ra.slice(0, 120));
  await p.locator('[data-key="FAL-2.4"]').click();
  ok('A: the refused item says why and that nothing was written', (await p.locator('#insp').textContent()).includes('changed in TFS after you compared'));
  await axe(p, 'A with results');
  await p.screenshot({ path: `${OUT}/a-results.png` });
  await p.context().close();

  // B: tick rows, review, update
  p = await open('b');
  for (const k of ['FAL-2.1', 'FAL-2.3', 'FAL-2.4']) await p.getByRole('checkbox', { name: `Update ${k} in TFS` }).check();
  ok('B: the basket counts the chosen items and fields', (await p.locator('.m05-basket').textContent()).includes('3 work items'));
  await p.screenshot({ path: `${OUT}/b-chosen.png` });
  await p.getByRole('button', { name: 'Review the update' }).click();
  const review = await p.locator('.m05-review').textContent();
  ok('B: the review shows TFS now and what it will be, with dictionary values', review.includes('Qualification; Acceptance') && review.includes('In TFS now'), review.slice(0, 120));
  await axe(p, 'B review');
  await p.screenshot({ path: `${OUT}/b-review.png` });
  await p.getByRole('button', { name: /^Update 3 work items in TFS/ }).click();
  await p.getByRole('button', { name: 'Update 3 work items', exact: true }).click();
  const rb = await results(p);
  ok('B: results per item after the update', rb.includes('2 work items updated') && rb.includes('1 not updated'), rb.slice(0, 120));
  await p.screenshot({ path: `${OUT}/b-results.png` });
  await p.context().close();

  // C: accept field by field
  p = await open('c');
  await p.getByRole('button', { name: 'Use the customer value' }).first().click();
  ok('C: an accepted field shows what TFS will get', (await p.locator('.m05-accept.on').textContent()).startsWith('TFS will get:'));
  await p.screenshot({ path: `${OUT}/c-accepted.png` });
  await p.getByRole('button', { name: /^Update 1 field in 1 work item/ }).click();
  await p.getByRole('button', { name: 'Update 1 work item', exact: true }).click();
  const rc = await results(p);
  ok('C: results after the update', rc.includes('1 work item updated'), rc.slice(0, 80));
  await axe(p, 'C with results');
  await p.context().close();

  // Themes and width
  for (const o of ['a', 'b', 'c']) for (const [scheme, width] of [['dark', 1440], ['light', 1024], ['dark', 1024]]) {
    const d = await open(o, { width, scheme });
    const of = await d.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    ok(`R-03 no page overflow ${o} ${scheme} ${width}`, of <= 0, `${of}px`);
    if (width === 1440) { await axe(d, `${o} dark`); await d.screenshot({ path: `${OUT}/${o}-dark-1440.png` }); }
    await d.context().close();
  }
  // Keyboard
  p = await open('a');
  await p.locator('[data-key] >> nth=0').click();
  await p.keyboard.press('ArrowDown');
  await p.waitForTimeout(100); // focus moves on the next frame
  ok('R-32 arrows move between rows', await p.evaluate(() => document.activeElement.getAttribute('data-key') === 'FAL-2.2'));
  await p.context().close();

  ok('No console or page errors', errors.length === 0, errors.slice(0, 3).join(' | ') || 'none');
  await browser.close();
  fs.writeFileSync(`${OUT}/click-through.txt`, log.join('\n') + '\n');
  console.log(log.join('\n'));
})().catch((e) => { console.error('RUN FAILED:', e); process.exit(1); });
