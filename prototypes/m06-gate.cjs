// Delivery Gate evidence for mockup M06 (G-025): marks, header, motion items.
// Usage: node m06-gate.cjs <out-dir>  (build served on :5190)
const { chromium } = require('/Users/EdenZviSchwartz/Repos/Projects/elisradevops/node_modules/playwright');
const fs = require('fs');
const AXE = fs.readFileSync('/private/tmp/claude-503/-Users-EdenZviSchwartz-Repos-Projects-elisradevops/b547b21d-2a26-49bd-9c45-2e12a254226b/scratchpad/bench/node_modules/axe-core/axe.min.js', 'utf8');
const OUT = process.argv[2];
fs.mkdirSync(OUT, { recursive: true });
const log = [];
const ok = (n, pass, d = '') => log.push(`${pass ? 'PASS' : 'FAIL'} ${n}${d ? ': ' + d : ''}`);
(async () => {
  const b = await chromium.launch();
  const errors = [];
  const open = async ({ scheme = 'light', width = 1440, motion = 'no-preference' } = {}) => {
    const p = await (await b.newContext({ viewport: { width, height: 900 }, colorScheme: scheme, reducedMotion: motion })).newPage();
    p.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    p.on('pageerror', (e) => errors.push(e.message));
    await p.goto('http://localhost:5190/m06/index.html');
    await p.waitForSelector('.m6-brandbar');
    await p.waitForTimeout(900);
    return p;
  };
  const axe = async (p, label) => {
    await p.addScriptTag({ content: AXE });
    const v = await p.evaluate(async () => (await window.axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa', 'best-practice'] })).violations.map((x) => `${x.id} (${x.nodes.length}): ${x.help}`));
    ok(`R-39/R-25 axe ${label}`, v.length === 0, v.length ? v.join(' | ') : '0 violations');
  };
  for (const scheme of ['light', 'dark']) {
    const p = await open({ scheme });
    await axe(p, scheme);
    await p.screenshot({ path: `${OUT}/m06-${scheme}-1440.png`, fullPage: true });
    for (const k of ['A · Two halves', 'B · Overlap', 'C · Ledger']) {
      await p.selectOption('#m-mark', { label: k });
      await p.locator('.m6-brandbar').screenshot({ path: `${OUT}/header-${scheme}-${k[0]}.png` });
    }
    await p.context().close();
  }
  const p = await open();
  const counts = await p.locator('.m6-sum .v').allTextContents();
  ok('Numbers run up to their values', counts.join(',') === '251,245', counts.join(','));
  await p.getByRole('button', { name: 'Open the confirmation' }).click();
  await p.waitForSelector('[role="dialog"]'); await p.waitForTimeout(300);
  await axe(p, 'dialog open');
  await p.screenshot({ path: `${OUT}/dialog.png` });
  await p.getByRole('button', { name: 'Cancel' }).click();
  // The dialog card's Replay opens a modal (its backdrop then covers the page), so it is checked above.
  for (const card of await p.locator('.m6-card').filter({ hasNotText: 'Dialogs rise in' }).all()) await card.getByRole('button', { name: 'Replay' }).click();
  await p.waitForTimeout(2200);
  ok('Every Replay runs; progress lists five outcomes', (await p.locator('.m6-progress li').count()) === 5);
  await p.getByRole('button', { name: 'Export to Excel' }).first().click();
  await p.waitForSelector('.m6-toast');
  ok('A toast rises after Export', (await p.locator('.m6-toast').textContent()).includes('Exported'));
  await p.locator('.m6-card').first().getByLabel('Use this').uncheck();
  ok('Picks update as items are switched off', !(await p.locator('#m6-picks-text').textContent()).includes('A setup step checks in'));
  const of = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  ok('R-03 no page overflow 1440', of <= 0, `${of}px`);
  await p.context().close();
  const r = await open({ motion: 'reduce' });
  ok('Reduced motion: numbers show their values at once', (await r.locator('.m6-sum .v').allTextContents()).join(',') === '251,245');
  await r.context().close();
  const n = await open({ width: 1024 });
  const of2 = await n.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  ok('R-03 no page overflow 1024', of2 <= 0, `${of2}px`);
  await n.screenshot({ path: `${OUT}/m06-light-1024.png` });
  await n.context().close();
  ok('No console or page errors', errors.length === 0, errors.slice(0, 3).join(' | ') || 'none');
  await b.close();
  fs.writeFileSync(`${OUT}/click-through.txt`, log.join('\n') + '\n');
  console.log(log.join('\n'));
})().catch((e) => { console.error(log.join('\n')); console.error('RUN FAILED', e.message.split('\n')[0]); process.exit(1); });
