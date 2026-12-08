// Delivery Gate evidence for mockup M10 (G-038): iconography, levels A to C against today, standalone and inside ADO.
// Usage: node m10-gate.cjs <out-dir> <axe.min.js>  (build served on :5190)
const { chromium } = require('playwright');
const fs = require('fs');
const OUT = process.argv[2]; const AXE = fs.readFileSync(process.argv[3], 'utf8');
fs.mkdirSync(OUT, { recursive: true });
const log = [];
const ok = (n, pass, d = '') => log.push(`${pass ? 'PASS' : 'FAIL'} ${n}${d ? ': ' + d : ''}`);

// Every icon against the colour behind it: WCAG 1.4.11 non-text contrast, 3:1. Walks up to the first opaque background.
const ICON_CONTRAST = () => {
  const rgb = (s) => { const m = s.match(/[\d.]+/g)?.map(Number) ?? [0, 0, 0, 0]; return { r: m[0], g: m[1], b: m[2], a: m.length > 3 ? m[3] : 1 }; };
  const lum = ({ r, g, b }) => { const f = (c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
  const blend = (top, under) => ({ r: top.r * top.a + under.r * (1 - top.a), g: top.g * top.a + under.g * (1 - top.a), b: top.b * top.a + under.b * (1 - top.a), a: 1 });
  const bgOf = (el) => { const layers = []; for (let e = el; e; e = e.parentElement) { const c = rgb(getComputedStyle(e).backgroundColor); if (c.a > 0) { layers.push(c); if (c.a >= 1) break; } } let base = { r: 255, g: 255, b: 255, a: 1 }; if (layers.length && layers[layers.length - 1].a >= 1) base = layers.pop(); for (let i = layers.length - 1; i >= 0; i--) base = blend(layers[i], base); return base; };
  const bad = [];
  let n = 0;
  for (const ic of document.querySelectorAll('main .ic, header .ic')) {
    const r = ic.getBoundingClientRect(); if (!r.width) continue;
    const btn = ic.closest('button'); if (btn?.disabled) continue; // disabled controls are exempt (1.4.11)
    n++;
    const fg = rgb(getComputedStyle(ic).color); const bg = bgOf(ic);
    const L1 = lum(blend(fg, bg)); const L2 = lum(bg);
    const cr = (Math.max(L1, L2) + 0.05) / (Math.min(L1, L2) + 0.05);
    if (cr < 3) bad.push(`${ic.querySelector('svg')?.outerHTML.slice(0, 0) ?? ''}${ic.closest('[class]')?.className ?? ''} ${cr.toFixed(2)}`);
  }
  return { n, bad };
};

(async () => {
  const b = await chromium.launch();
  const errors = [];
  const open = async (q, { scheme = 'light', width = 1440, height = 900 } = {}) => {
    const p = await (await b.newContext({ viewport: { width, height }, colorScheme: scheme, reducedMotion: 'reduce' })).newPage();
    p.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    p.on('pageerror', (e) => errors.push(e.message));
    await p.goto(`http://localhost:5190/m10/index.html?${q}`);
    await p.waitForSelector('main');
    await p.waitForTimeout(200);
    return p;
  };
  const axe = async (p, label) => {
    await p.addScriptTag({ content: AXE });
    const v = await p.evaluate(async () => (await window.axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa', 'best-practice'] })).violations.map((x) => `${x.id} (${x.nodes.length}): ${x.help} [${x.nodes[0]?.target}]`));
    ok(`R-39/R-25 axe ${label}`, v.length === 0, v.length ? v.join(' | ') : '0 violations');
  };

  // Every level, screen, host and theme: axe, icon contrast, and every SVG hidden or named.
  for (const w of ['standalone', 'ado']) for (const t of ['light', 'dark']) for (const l of [0, 1, 2, 3]) for (const s of ['before', 'after', 'results']) {
    const tag = `${'0ABC'[l]}-${s}-${w}-${t}`;
    const p = await open(`l=${l}&s=${s}&w=${w}&t=${t}`, { scheme: t, height: s === 'after' ? 1250 : 900 });
    await axe(p, tag);
    if (l > 0) {
      const c = await p.evaluate(ICON_CONTRAST);
      ok(`Icon contrast >= 3:1 (${tag}, ${c.n} icons)`, c.bad.length === 0, c.bad.slice(0, 4).join(' | '));
      const unnamed = await p.evaluate(() => [...document.querySelectorAll('.ic svg')].filter((s) => s.getAttribute('aria-hidden') !== 'true' && !s.getAttribute('aria-label')).length);
      ok(`Every icon is decorative or named (${tag})`, unnamed === 0, `${unnamed} unnamed`);
    }
    if ((w === 'standalone' && (t === 'light' || l === 3)) || (w === 'ado' && l === 3)) await p.screenshot({ path: `${OUT}/${tag}.png` });
    await p.context().close();
  }

  // The icon sheet, both themes.
  for (const t of ['light', 'dark']) {
    const p = await open(`s=sheet&t=${t}`, { scheme: t, height: 2300 });
    await axe(p, `icon sheet ${t}`);
    const c = await p.evaluate(ICON_CONTRAST);
    ok(`Icon contrast >= 3:1 (icon sheet ${t}, ${c.n} icons)`, c.bad.length === 0, c.bad.slice(0, 4).join(' | '));
    await p.screenshot({ path: `${OUT}/sheet-${t}.png` });
    await p.context().close();
  }

  // Icon-only controls (DEC-095): named, with a tooltip, keyboard reachable.
  let p = await open('l=1&s=results');
  const iconly = await p.evaluate(() => [...document.querySelectorAll('.m10-iconly')].map((b) => ({ name: b.getAttribute('aria-label'), tip: b.parentElement.querySelector('[role=tooltip]')?.textContent })));
  ok('Icon-only buttons are only copy, open in TFS and close, each named with a matching tooltip', iconly.length === 3 && iconly.every((x) => x.name && x.name === x.tip), JSON.stringify(iconly));
  await p.locator('.m10-iconly').first().focus(); await p.waitForTimeout(450);
  ok('An icon-only button shows its tooltip on keyboard focus', await p.locator('.m10-iconly').first().evaluate((b) => getComputedStyle(b.parentElement.querySelector('[role=tooltip]')).visibility === 'visible'));
  await p.context().close();

  // C: each status has its own shape, in pills, filters and the legend.
  p = await open('l=3&s=results');
  const shapes = await p.evaluate(() => ['matches', 'differs', 'customer', 'tfs', 'exception'].map((s) => document.querySelector(`.seg button.${s} svg`)?.innerHTML));
  ok('C: five statuses, five different shapes (a status reads without colour)', new Set(shapes).size === 5 && shapes.every(Boolean));
  const grey = await p.evaluate(() => { document.documentElement.style.filter = 'grayscale(1)'; return true; });
  await p.screenshot({ path: `${OUT}/C-results-greyscale.png` });
  ok('C: greyscale screenshot taken for the colour-blind read', grey);
  await p.context().close();

  // Today (no icons) keeps no icon at all, so the comparison is fair.
  p = await open('l=0&s=results');
  ok('Today: no icons on the page', (await p.locator('main .ic').count()) === 0);
  await p.context().close();

  // 1,024 px.
  for (const w of ['standalone', 'ado']) for (const s of ['after', 'results']) {
    p = await open(`l=3&s=${s}&w=${w}`, { width: 1024, height: 768 });
    const of = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    ok(`R-03 no page overflow at 1,024 px (C, ${w}, ${s})`, of <= 0, `${of}px`);
    await p.screenshot({ path: `${OUT}/w1024-C-${w}-${s}.png` });
    await p.context().close();
  }
  ok('No console or page errors', errors.length === 0, errors.join(' | '));
  await b.close();
  fs.writeFileSync(`${OUT}/gate.txt`, log.join('\n') + '\n');
  console.log(log.filter((l) => l.startsWith('FAIL')).join('\n') || 'all PASS', `(${log.length} checks)`);
})().catch((e) => { console.error('GATE FAILED', e.message.split('\n')[0]); process.exit(1); });
