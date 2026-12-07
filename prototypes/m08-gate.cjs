// Delivery Gate evidence for mockup M08 (G-032): the calmer setup page, measured against today's page.
// Usage: node m08-gate.cjs <out-dir>  (build served on :5190)
const { chromium } = require('playwright');
const fs = require('fs');
const AXE = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
const OUT = process.argv[2];
fs.mkdirSync(OUT, { recursive: true });
const log = [];
const ok = (n, pass, d = '') => log.push(`${pass ? 'PASS' : 'FAIL'} ${n}${d ? ': ' + d : ''}`);
(async () => {
  const b = await chromium.launch();
  const errors = [];
  const open = async (who, { scheme = 'light', width = 1440 } = {}) => {
    const p = await (await b.newContext({ viewport: { width, height: 900 }, colorScheme: scheme })).newPage();
    p.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    p.on('pageerror', (e) => errors.push(e.message));
    await p.goto(`http://localhost:5190/m08/index.html?who=${who}`);
    await p.waitForSelector('.brandbar');
    return p;
  };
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
  // What a person has to look at: visible controls and words in the page (not the mockup bar or the header), and its height.
  const measure = (p) => p.evaluate(() => {
    const main = document.querySelector('main');
    const visible = (el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && !el.closest('details:not([open]) > :not(summary)'); };
    const controls = [...main.querySelectorAll('input, select, button, summary, a[href]')].filter(visible).length;
    const words = main.innerText.split(/\s+/).filter(Boolean).length;
    const s = document.querySelector('.scroll');
    return { controls, words, height: s.scrollHeight, screens: Math.round((s.scrollHeight / s.clientHeight) * 10) / 10 };
  });
  const readBoth = async (p) => {
    await p.fill('#m8-query', 'Shared Queries/VCRM Falcon');
    await p.getByRole('button', { name: 'Read the query' }).click();
    await p.getByRole('button', { name: /choose a file/ }).click();
    await p.waitForSelector('#read-title');
  };

  for (const scheme of ['light', 'dark']) {
    const p = await open('new', { scheme });
    await axe(p, `start, ${scheme}`);
    await p.screenshot({ path: `${OUT}/m08-start-${scheme}.png` });
    await readBoth(p);
    await axe(p, `after the query and file, ${scheme}`);
    await p.screenshot({ path: `${OUT}/m08-read-${scheme}.png` });
    await p.context().close();
  }

  const p = await open('new');
  const start = await measure(p);
  ok('Start: two inputs side by side and one next step', (await p.locator('.m8-inputs:not(.m8-stack) > .m8-card').count()) === 2 && (await p.locator('.actionbar .ready').textContent()) === 'Next: choose the TFS query.', JSON.stringify(start));
  await readBoth(p);
  const busy = await measure(p);
  // Today's page at the same point (measured 2026-12-07): 26 controls, 413 words, 2.2 screens. The aim: less than half on each.
  ok('After the query and file: less than half of today\'s controls, words and height (26, 413, 2.2 screens)', busy.controls < 13 && busy.words < 207 && busy.screens < 1.1 + 0.05, JSON.stringify(busy));
  ok('Finished inputs collapse to a summary with a named Change', (await p.locator('.m8-summary').count()) === 2 && (await p.getByRole('button', { name: 'Change the tfs query' }).count()) === 1);
  ok('What the app worked out is one sentence; only the unpaired column is asked', (await p.locator('#read-title + p').textContent()).includes('4 of 5') && (await p.locator('.m8-ask').first().textContent()).includes('looks like Description'));
  ok('The next step names the one thing to do', (await p.locator('.actionbar .ready').textContent()) === 'Next: pair the Requirement column, or leave it out.');
  await p.getByRole('button', { name: 'Pair with Description' }).click();
  ok('Likely value pairs are offered, not applied', (await p.getByRole('button', { name: 'Accept 6 suggestions' }).count()) === 1 && (await p.locator('.actionbar .ready').textContent()).includes('6 suggested value pairs'));
  await p.getByRole('button', { name: 'Accept 6 suggestions' }).click();
  ok('Then only the code with no likely value is left, and the bar says what it means', (await p.locator('.m8-ask').count()) === 1 && (await p.locator('.m8-ask').textContent()).includes('Sim') && (await p.locator('.actionbar .ready').textContent()).includes('1 value without a pair'));
  await p.screenshot({ path: `${OUT}/m08-ready-light.png` });
  await p.locator('summary', { hasText: 'Review every column' }).click();
  ok('Every column stays one click away', (await p.locator('.m8-details[open] table.pairs tbody tr').count()) === 5);
  await p.getByRole('button', { name: 'Change the customer file' }).click();
  ok('Change reopens that input and keeps the other done', (await p.locator('.m8-card', { hasText: 'Customer file' }).count()) === 1 && (await p.locator('.m8-summary').count()) === 1);
  await p.context().close();

  const r = await open('returning');
  ok('A returning user sees the last comparison first', (await r.locator('.m8-again').textContent()).includes('VCRM Falcon'));
  await axe(r, 'returning, light');
  await r.screenshot({ path: `${OUT}/m08-returning-light.png` });
  await r.getByRole('button', { name: 'Compare again with the latest file' }).click();
  ok('Compare again goes straight to the one remaining question', (await r.locator('.m8-summary').count()) === 2 && (await r.locator('.m8-ask').count()) >= 1);
  await r.context().close();

  const n = await open('new', { width: 1024 });
  await readBoth(n);
  const over = await n.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  ok('R-03 1,024 px: no horizontal overflow', over <= 0, `${over} px`);
  await n.screenshot({ path: `${OUT}/m08-read-light-1024.png` });
  await n.context().close();

  ok('No console or page errors', errors.length === 0, errors.slice(0, 3).join(' | '));
  await b.close();
  fs.writeFileSync(`${OUT}/click-through.txt`, log.join('\n') + '\n');
  console.log(log.join('\n'));
})().catch((e) => { console.error('GATE FAILED', e); process.exit(1); });
