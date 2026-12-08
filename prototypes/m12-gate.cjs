// Delivery Gate evidence for mockup M12 (G-047): the ALM marking, a field left out and the dry run (DEC-100), every screen and variant, standalone and inside ADO.
// Usage: node m12-gate.cjs <out-dir> <axe.min.js> [port]  (dev or preview server for prototypes/)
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
    await p.goto(`http://localhost:${PORT}/m12/index.html?${q}`);
    await p.waitForSelector('main');
    await p.waitForTimeout(200);
    return p;
  };
  const axe = async (p, label) => {
    await p.addScriptTag({ content: AXE });
    const v = await p.evaluate(async () => (await window.axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa', 'best-practice'] })).violations.map((x) => `${x.id} (${x.nodes.length}): ${x.help} [${x.nodes[0]?.target}]`));
    ok(`R-39/R-25 axe ${label}`, v.length === 0, v.length ? v.join(' | ') : '0 violations');
  };

  const STATES = [['results', 'a', 'stale'], ['results', 'b', 'stale'], ['results', 'a', 'cascade'], ['results', 'b', 'cascade'], ['results', 'a', 'unpaired'], ['results', 'a', 'skipped'], ['pairs', 'a'], ['pairs', 'b'], ['checking', 'a'], ['checked', 'a'], ['checked', 'b']];
  for (const w of ['standalone', 'ado']) for (const t of ['light', 'dark']) for (const [s, v, d = 'stale'] of STATES) {
    const tag = `${s}-${v}${s === 'results' ? '-' + d : ''}-${w}-${t}`;
    const p = await open(`s=${s}&v=${v}&d=${d}&w=${w}&t=${t}`, { scheme: t });
    await axe(p, tag);
    const c = await p.evaluate(ICON_CONTRAST);
    ok(`Icon contrast >= 3:1 (${tag}, ${c.n} icons)`, c.bad.length === 0, c.bad.slice(0, 4).join(' | '));
    const unnamed = await p.evaluate(() => [...document.querySelectorAll('.ic svg')].filter((x) => x.getAttribute('aria-hidden') !== 'true' && !x.getAttribute('aria-label')).length);
    ok(`Every icon is decorative or named (${tag})`, unnamed === 0, `${unnamed} unnamed`);
    await p.screenshot({ path: `${OUT}/${tag}.png` });
    await p.context().close();
  }

  // The ALM marking: words as well as colour; the stop shape on every one; the unpaired code stays amber, not red.
  let p = await open('s=results&v=a&d=stale');
  ok('A: each value TFS lacks says "Contact the ALM team" in the row', (await p.locator('.m12-table .m12-alm').allTextContents()).every((x) => x.includes('Contact the ALM team')) && (await p.locator('.m12-table .m12-alm').count()) === 2);
  ok('A: the stop shape on every ALM marking', (await p.locator('.m12-alm').count()) === (await p.locator('.m12-alm .m12-stop').count()));
  ok('Unpaired code: amber reason, no ALM marking in its row', (await p.locator('tr', { hasText: 'FAL-3.2' }).locator('.m12-alm, .m12-almchip').count()) === 0 && (await p.locator('tr', { hasText: 'FAL-3.2' }).locator('.reason').count()) === 1);
  ok('Details: the action for the ALM team is said in words', (await p.locator('.m12-almbox').innerText()).includes('Ask the ALM team'));
  await p.context().close();
  p = await open('s=results&v=a&d=unpaired');
  ok('Unpaired details: the two-way hint', (await p.locator('.m12-insp .callout.warn').innerText()).includes('Pair it in the dictionary; if TFS has no such value, contact the ALM team'));
  await p.context().close();
  p = await open('s=results&v=b&d=stale');
  const chip = p.locator('.m12-table .m12-almchip').first();
  ok('B: the chip has an accessible name carrying the note', (await chip.evaluate((e) => e.textContent)).includes('Contact the ALM team'));
  await chip.focus(); await p.waitForTimeout(450);
  ok('B: the note shows on keyboard focus (WCAG 1.4.13)', await p.evaluate(() => [...document.querySelectorAll('.tip')].some((t) => getComputedStyle(t).visibility === 'visible' && t.textContent.includes('Contact the ALM team'))));
  await p.keyboard.press('Escape'); await p.waitForTimeout(150);
  ok('B: Escape hides the note', await p.evaluate(() => ![...document.querySelectorAll('.tip')].some((t) => getComputedStyle(t).visibility === 'visible')));
  await p.context().close();
  p = await open('s=results&v=a&d=skipped');
  ok('A field left out says which and why', (await p.locator('#skipped-ref').innerText()).includes('Customer Ref is not written: TFS marks this field read-only'));
  await p.context().close();
  p = await open('s=checking');
  ok('Checking: a modal dialog, Update off until the check ends, Cancel focused', await p.evaluate(() => document.querySelector('dialog')?.open && document.activeElement?.textContent === 'Cancel') && await p.getByRole('button', { name: /Update work items/ }).isDisabled());
  ok('Checking: progress said in words', (await p.locator('dialog [role="status"]').innerText()).includes('3 of 5 checked'));
  await p.keyboard.press('Escape'); await p.waitForTimeout(100);
  ok('Checking: Escape closes it', await p.evaluate(() => !document.querySelector('dialog')?.open));
  await p.context().close();
  p = await open('s=checked&v=a');
  ok('Checked: the button counts only the items that pass', (await p.getByRole('button', { name: 'Update 3 work items' }).count()) === 1);
  ok('Checked: what would fail is listed with its reason, and the rule refusal names the ALM team', (await p.locator('.m12-faillist li').count()) === 2 && (await p.locator('.m12-faillist li').first().innerText()).includes('Contact the ALM team'));
  ok('Checked: a changed item is not sent to the ALM team', !(await p.locator('.m12-faillist li').nth(1).innerText()).includes('ALM'));
  await p.context().close();

  // R-03: 1,024 px.
  for (const w of ['standalone', 'ado']) for (const [s, v] of [['results', 'a'], ['results', 'b'], ['pairs', 'a'], ['checked', 'a'], ['checked', 'b']]) {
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
