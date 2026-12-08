// Delivery Gate evidence for mockup M09 (G-036): help and AI made visible, three help directions, standalone and inside ADO.
// Usage: node m09-gate.cjs <out-dir> <axe.min.js>  (build served on :5190)
const { chromium } = require('playwright');
const fs = require('fs');
const OUT = process.argv[2]; const AXE = fs.readFileSync(process.argv[3], 'utf8');
fs.mkdirSync(OUT, { recursive: true });
const log = [];
const ok = (n, pass, d = '') => log.push(`${pass ? 'PASS' : 'FAIL'} ${n}${d ? ': ' + d : ''}`);
(async () => {
  const b = await chromium.launch();
  const errors = [];
  const open = async (q, { scheme = 'light', width = 1440, height = 900 } = {}) => {
    const p = await (await b.newContext({ viewport: { width, height }, colorScheme: scheme, reducedMotion: 'reduce' })).newPage();
    p.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    p.on('pageerror', (e) => errors.push(e.message));
    await p.goto(`http://localhost:5190/m09/index.html?${q}`);
    await p.waitForSelector('main');
    await p.waitForTimeout(200);
    return p;
  };
  const axe = async (p, label) => {
    await p.addScriptTag({ content: AXE });
    const v = await p.evaluate(async () => (await window.axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa', 'best-practice'] })).violations.map((x) => `${x.id} (${x.nodes.length}): ${x.help} [${x.nodes[0]?.target}]`));
    ok(`R-39/R-25 axe ${label}`, v.length === 0, v.length ? v.join(' | ') : '0 violations');
  };
  const overflow = (p) => p.evaluate(() => document.documentElement.scrollWidth - innerWidth);

  // Every direction, both hosts, both themes: the setup after reading and the results, with the guide open.
  for (const w of ['standalone', 'ado']) for (const scheme of ['light', 'dark']) for (const d of ['A', 'B', 'C']) {
    const tag = `${d}-${w}-${scheme}`;
    const p = await open(`d=${d}&w=${w}&s=after&tour=0`, { scheme });
    await axe(p, `setup ${tag}`);
    if (scheme === 'light' || d === 'B') await p.screenshot({ path: `${OUT}/setup-${tag}.png` });
    if (d === 'A') await p.getByRole('button', { name: 'Open the guide' }).click(); else await p.getByRole('button', { name: 'Help', exact: true }).click();
    await p.waitForSelector('#m9-guide');
    await axe(p, `guide open ${tag}`);
    if (scheme === 'light' || d === 'B') await p.screenshot({ path: `${OUT}/guide-${tag}.png` });
    await p.keyboard.press('Escape');
    ok(`Escape closes the guide (${tag})`, (await p.locator('#m9-guide').count()) === 0);
    await p.context().close();
    const r = await open(`d=${d}&w=${w}&s=results&tour=0`, { scheme });
    await axe(r, `results ${tag}`);
    if (scheme === 'light' || d === 'B') await r.screenshot({ path: `${OUT}/results-${tag}.png` });
    await r.context().close();
  }

  // Direction B: an info mark opens its own topic.
  let p = await open('d=B&s=results');
  await p.locator('#m9-counts .m9-info').click();
  ok('B: the info mark next to the counts opens "Why the numbers differ"', await p.locator('#topic-counts').evaluate((d) => d.open));
  await p.context().close();
  // Tooltips on keyboard focus, dismissible with Escape (WCAG 1.4.13).
  p = await open('d=B&s=results');
  await p.locator('.seg button.differs').focus(); await p.waitForTimeout(450);
  const tipShown = await p.locator('.seg .m9-tipwrap:has(button.differs) .m9-tip').evaluate((t) => getComputedStyle(t).visibility === 'visible');
  await p.keyboard.press('Escape'); await p.waitForTimeout(150);
  const tipGone = await p.locator('.seg .m9-tipwrap:has(button.differs) .m9-tip').evaluate((t) => getComputedStyle(t).visibility === 'hidden');
  ok('Status filters explain themselves on focus, and Escape hides the tip', tipShown && tipGone);
  await p.context().close();
  // Direction C: the tour walks four steps and ends.
  p = await open('d=C&s=before');
  const titles = [];
  for (let i = 0; i < 4; i++) { titles.push(await p.locator('#m9-tour-title').textContent()); if (i === 0) { await axe(p, 'tour step 1'); await p.screenshot({ path: `${OUT}/tour-1.png` }); } if (i === 2) await p.screenshot({ path: `${OUT}/tour-3-ai.png` }); await p.getByRole('button', { name: i < 3 ? 'Next' : 'Done' }).click(); }
  ok('C: the tour has four steps, the AI chip among them, and ends', titles.length === 4 && titles[2].includes('AI') && (await p.locator('.m9-tour').count()) === 0, titles.join(' | '));
  await p.context().close();
  // AI visible in every state.
  for (const [ai, s, check] of [
    ['on', 'before', async (q) => (await q.locator('#m9-aichip').textContent()).includes('claude-sonnet') && (await q.locator('.m9-ai-note').textContent()).includes('header rows and 10 sample rows')],
    ['on', 'reading', async (q) => (await q.locator('.m9-stages li').count()) === 3 && (await q.getByRole('button', { name: 'Cancel' }).count()) === 1],
    ['on', 'after', async (q) => (await q.locator('.m9-pairs .m9-src.ai').count()) === 5 && (await q.getByText('suggested by matching rules').count()) === 1 && (await q.getByText('What AI was sent').count()) === 1],
    ['off', 'after', async (q) => (await q.locator('#m9-aichip').textContent()).includes('not set up') && (await q.getByRole('button', { name: 'Set up AI' }).count()) === 1],
    ['none', 'after', async (q) => (await q.locator('#m9-aichip').count()) === 0 && (await q.getByText('AI is not set up on this server').count()) === 1],
  ]) {
    p = await open(`d=B&s=${s}&ai=${ai}`);
    ok(`AI ${ai}, ${s}: visible and says what it does`, await check(p));
    await p.screenshot({ path: `${OUT}/ai-${ai}-${s}.png` });
    await axe(p, `AI ${ai} ${s}`);
    await p.context().close();
  }
  p = await open('d=B&s=after');
  await p.locator('#m9-aichip').click(); await p.waitForSelector('dialog.ai-dialog[open]');
  ok('The AI chip opens AI settings with the model choice', (await p.locator('#m9-model').count()) === 1);
  await axe(p, 'AI settings'); await p.screenshot({ path: `${OUT}/ai-settings.png` });
  await p.context().close();
  // Widths.
  for (const w of ['standalone', 'ado']) for (const s of ['after', 'results']) {
    p = await open(`d=B&w=${w}&s=${s}`, { width: 1024, height: 768 });
    ok(`R-03 no page overflow at 1,024 px (${w}, ${s})`, (await overflow(p)) <= 0, `${await overflow(p)}px`);
    await p.screenshot({ path: `${OUT}/w1024-${w}-${s}.png` });
    await p.context().close();
  }
  ok('No console or page errors', errors.length === 0, errors.join(' | '));
  await b.close();
  fs.writeFileSync(`${OUT}/gate.txt`, log.join('\n') + '\n');
  console.log(log.filter((l) => l.startsWith('FAIL')).join('\n') || 'all PASS', `(${log.length} checks)`);
})().catch((e) => { console.error('GATE FAILED', e.message.split('\n')[0]); process.exit(1); });
