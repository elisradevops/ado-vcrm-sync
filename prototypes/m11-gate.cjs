// Delivery Gate evidence for mockup M11 (G-040): navigation (DEC-096), every screen and variant, standalone and inside ADO.
// Usage: node m11-gate.cjs <out-dir> <axe.min.js> [port]  (dev or preview server for prototypes/)
const { chromium } = require('playwright');
const fs = require('fs');
const OUT = process.argv[2]; const AXE = fs.readFileSync(process.argv[3], 'utf8'); const PORT = process.argv[4] ?? '5190';
fs.mkdirSync(OUT, { recursive: true });
const log = [];
const ok = (n, pass, d = '') => log.push(`${pass ? 'PASS' : 'FAIL'} ${n}${d ? ': ' + d : ''}`);

// Every icon against the colour behind it: WCAG 1.4.11 non-text contrast, 3:1 (as in M10's gate).
const ICON_CONTRAST = () => {
  const rgb = (s) => { const m = s.match(/[\d.]+/g)?.map(Number) ?? [0, 0, 0, 0]; return { r: m[0], g: m[1], b: m[2], a: m.length > 3 ? m[3] : 1 }; };
  const lum = ({ r, g, b }) => { const f = (c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
  const blend = (top, under) => ({ r: top.r * top.a + under.r * (1 - top.a), g: top.g * top.a + under.g * (1 - top.a), b: top.b * top.a + under.b * (1 - top.a), a: 1 });
  const bgOf = (el) => { const layers = []; for (let e = el; e; e = e.parentElement) { const c = rgb(getComputedStyle(e).backgroundColor); if (c.a > 0) { layers.push(c); if (c.a >= 1) break; } } let base = { r: 255, g: 255, b: 255, a: 1 }; if (layers.length && layers[layers.length - 1].a >= 1) base = layers.pop(); for (let i = layers.length - 1; i >= 0; i--) base = blend(layers[i], base); return base; };
  const bad = []; let n = 0;
  for (const ic of document.querySelectorAll('main .ic, header .ic, dialog .ic')) {
    const r = ic.getBoundingClientRect(); if (!r.width) continue;
    if (ic.closest('button')?.disabled) continue; // disabled controls are exempt (1.4.11)
    n++;
    const fg = rgb(getComputedStyle(ic).color); const bg = bgOf(ic);
    const L1 = lum(blend(fg, bg)); const L2 = lum(bg);
    const cr = (Math.max(L1, L2) + 0.05) / (Math.min(L1, L2) + 0.05);
    if (cr < 3) bad.push(`${ic.parentElement?.className ?? ''} ${cr.toFixed(2)}`);
  }
  return { n, bad };
};

(async () => {
  const b = await chromium.launch();
  const errors = [];
  const open = async (q, { scheme = 'light', width = 1440, height = 900 } = {}) => {
    const p = await (await b.newContext({ viewport: { width, height }, colorScheme: scheme, reducedMotion: 'reduce' })).newPage();
    p.on('console', (m) => m.type() === 'error' && errors.push(`${q}: ${m.text()}`));
    p.on('pageerror', (e) => errors.push(`${q}: ${e.message}`));
    await p.goto(`http://localhost:${PORT}/m11/index.html?${q}`);
    await p.waitForSelector('main');
    await p.waitForTimeout(200);
    return p;
  };
  const axe = async (p, label) => {
    await p.addScriptTag({ content: AXE });
    const v = await p.evaluate(async () => (await window.axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa', 'best-practice'] })).violations.map((x) => `${x.id} (${x.nodes.length}): ${x.help} [${x.nodes[0]?.target}]`));
    ok(`R-39/R-25 axe ${label}`, v.length === 0, v.length ? v.join(' | ') : '0 violations');
  };

  const SCREENS = [['results', 'a'], ['results', 'b'], ['newfile', 'a'], ['stale', 'a'], ['stale', 'b'], ['setup-stale', 'a'], ['pickup', 'a'], ['pickup', 'b'], ['switch', 'a']];
  for (const w of ['standalone', 'ado']) for (const t of ['light', 'dark']) for (const [s, v] of SCREENS) {
    if (s === 'switch' && w === 'ado') continue; // inside ADO the project is ADO's own menu (DEC-096)
    const tag = `${s}-${v}-${w}-${t}`;
    const p = await open(`s=${s}&v=${v}&w=${w}&t=${t}`, { scheme: t });
    await axe(p, tag);
    const c = await p.evaluate(ICON_CONTRAST);
    ok(`Icon contrast >= 3:1 (${tag}, ${c.n} icons)`, c.bad.length === 0, c.bad.slice(0, 4).join(' | '));
    const unnamed = await p.evaluate(() => [...document.querySelectorAll('.ic svg')].filter((x) => x.getAttribute('aria-hidden') !== 'true' && !x.getAttribute('aria-label')).length);
    ok(`Every icon is decorative or named (${tag})`, unnamed === 0, `${unnamed} unnamed`);
    await p.screenshot({ path: `${OUT}/${tag}.png` });
    await p.context().close();
  }

  // The trail: exactly one current page; Results not offered before the first comparison; "out of date" in words.
  let p = await open('s=pickup&v=a');
  ok('Trail: one current page, Setup', (await p.locator('.m11-trail [aria-current="page"]').allTextContents()).join() === 'Setup');
  ok('Trail: Results is not a control before the first comparison', (await p.locator('.m11-trail button', { hasText: 'Results' }).count()) === 0);
  ok('Returning user: the setup steps wait for a choice', (await p.locator('.step').count()) === 0);
  ok('Returning user: both choices are named buttons', (await p.getByRole('button', { name: 'Continue with VCRM Falcon' }).count()) === 1 && (await p.getByRole('button', { name: 'Start fresh' }).count()) === 1);
  await p.context().close();
  p = await open('s=pickup&v=b');
  ok('Returning user B: both choices are buttons whose names start with the choice', (await p.getByRole('button', { name: /^Continue with VCRM Falcon/ }).count()) === 1 && (await p.getByRole('button', { name: /^Start fresh/ }).count()) === 1);
  await p.context().close();
  p = await open('s=stale&v=a');
  ok('Out of date: said in words in the trail and in a callout', (await p.locator('.m11-trail').innerText()).includes('out of date') && (await p.locator('#stale-note').count()) === 1);
  ok('Out of date: one primary action, Compare again', (await p.locator('main .btn.primary').allTextContents()).join('|') === 'Compare again');
  ok('Out of date: no update to TFS from the earlier setup', await p.getByRole('button', { name: /update TFS/i }).isDisabled());
  await p.context().close();
  p = await open('s=setup-stale');
  ok('Setup after a change: "Back to the earlier results", Compare primary', (await p.getByRole('button', { name: 'Back to the earlier results' }).count()) === 1 && (await p.locator('.actionbar .btn.primary').innerText()).startsWith('Compare'));
  await p.context().close();
  p = await open('s=newfile');
  ok('New comparison: says what is kept, with a way back', (await p.locator('.m11-kept').innerText()).includes('Kept from the last one') && (await p.getByRole('button', { name: 'Keep the current results' }).count()) === 1);
  await p.context().close();
  p = await open('s=switch');
  ok('Switch project: a modal dialog whose safe choice has focus', await p.evaluate(() => document.querySelector('dialog')?.open && document.activeElement?.textContent === 'Stay in Falcon'));
  await p.keyboard.press('Escape'); await p.waitForTimeout(100);
  ok('Switch project: Escape closes it', await p.evaluate(() => !document.querySelector('dialog')?.open));
  await p.context().close();

  // R-03: 1,024 px.
  for (const w of ['standalone', 'ado']) for (const [s, v] of [['results', 'a'], ['results', 'b'], ['stale', 'a'], ['pickup', 'a'], ['pickup', 'b'], ['newfile', 'a']]) {
    p = await open(`s=${s}&v=${v}&w=${w}`, { width: 1024, height: 768 });
    const of = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    ok(`R-03 no page overflow at 1,024 px (${s}-${v}, ${w})`, of <= 0, `${of}px`);
    await p.screenshot({ path: `${OUT}/w1024-${s}-${v}-${w}.png` });
    await p.context().close();
  }
  ok('No console or page errors', errors.length === 0, errors.slice(0, 5).join(' | '));
  await b.close();
  fs.writeFileSync(`${OUT}/gate.txt`, log.join('\n') + '\n');
  console.log(log.filter((l) => l.startsWith('FAIL')).join('\n') || 'all PASS', `(${log.length} checks)`);
})().catch((e) => { console.error('GATE FAILED', e.message.split('\n')[0]); process.exit(1); });
