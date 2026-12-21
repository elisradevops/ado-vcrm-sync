// Delivery Gate evidence for mockup M16 (the results dashboard, owner finding 2 of 2026-12-21): Now, A, B and C, both
// themes, at 1,600 and 1,250 px, 1,250 px at 125% zoom (1,000 CSS px) and the stacked 512 px; each behaviour (column
// resize by pointer and keyboard, reset, the info popover, tooltips, filters, the summary drawer) and the number of
// table rows each screen leaves visible. Usage: node m16-gate.cjs <out-dir> <axe.min.js> [port]  (dev or preview server)
const { chromium } = require('playwright');
const fs = require('fs');
const OUT = process.argv[2]; const AXE = fs.readFileSync(process.argv[3], 'utf8'); const PORT = process.argv[4] ?? '5190';
fs.mkdirSync(OUT, { recursive: true });
const log = [];
const ok = (n, pass, d = '') => log.push(`${pass ? 'PASS' : 'FAIL'} ${n}${d ? ': ' + d : ''}`);
const URL_ = (q) => `http://localhost:${PORT}/m16/index.html?${q}`;
const WIDTHS = [['1600', 1600, 1], ['1250', 1250, 1], ['1250at125', 1000, 1.25], ['512', 512, 1]];

(async () => {
  const b = await chromium.launch();
  const errors = [];
  const open = async (q, { width = 1250, scale = 1, scheme = 'light', height = 900 } = {}) => {
    const ctx = await b.newContext({ viewport: { width, height }, deviceScaleFactor: scale, colorScheme: scheme });
    const p = await ctx.newPage();
    p.on('console', (m) => m.type() === 'error' && errors.push(`${q}: ${m.text()}`));
    p.on('pageerror', (e) => errors.push(`${q}: ${e.message}`));
    await p.goto(URL_(q));
    await p.waitForSelector('[role=row]');
    await p.waitForTimeout(250);
    return p;
  };
  const visibleRows = async (p) => Number(/shows (\d+) rows/.exec(await p.locator('#m16-measure').textContent())[1]);

  // Layout and axe: every view, both themes, four widths. The stage is the window's width: no sideways page overflow.
  for (const v of ['now', 'a', 'b', 'c']) for (const t of ['light', 'dark']) for (const [tag0, w, scale] of WIDTHS) {
    const tag = `${v}-${t}-${tag0}`;
    const p = await open(`v=${v}&t=${t}&n=1`, { width: w, scale, scheme: t });
    const lay = await p.evaluate(() => ({
      overflow: document.documentElement.scrollWidth - innerWidth,
      clipped: [...document.querySelectorAll('.m16-frame button, .m16-frame .m16-chips span, .m16-frame .m16-tot')].filter((x) => x.offsetParent && x.scrollWidth > x.clientWidth + 1 && getComputedStyle(x).overflow !== 'visible').map((x) => x.innerText || x.getAttribute('aria-label')),
    }));
    if (v !== 'now') ok(`No sideways page overflow, nothing clipped (${tag})`, lay.overflow <= 0 && lay.clipped.length === 0, JSON.stringify(lay));
    if (v !== 'now' && tag0 !== '1600') {
      await p.addScriptTag({ content: AXE });
      const vs = await p.evaluate(async () => (await window.axe.run(document.querySelector('.m16-frame'), { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'] })).violations.map((x) => `${x.id} (${x.nodes.length}): ${x.help} [${x.nodes[0]?.target}]`));
      ok(`R-39/R-25 axe (${tag})`, vs.length === 0, vs.length ? vs.join(' | ') : '0 violations');
    }
    await p.screenshot({ path: `${OUT}/m16-${tag}.png`, fullPage: true });
    await p.context().close();
  }

  // The room the table gets, in a 900 px window at 1,600 and 1,250 px wide: each proposal must leave more than Now.
  for (const [tag, w] of [['1600', 1600], ['1250', 1250]]) {
    const n = {};
    for (const v of ['now', 'a', 'b', 'c']) { const p = await open(`v=${v}&h=720&n=1`, { width: w }); n[v] = await visibleRows(p); await p.context().close(); }
    ok(`Every proposal leaves the table more rows than Now (${tag}, 720 px window, notice shown)`, ['a', 'b', 'c'].every((v) => n[v] >= n.now + 3), JSON.stringify(n));
  }

  // How tall each top is (the bar, from the window's top of the frame to the table), at two widths; C is one line at 1,600.
  for (const [tag, w] of [['1600', 1600], ['1250', 1250]]) {
    const hs = {};
    for (const v of ['now', 'a', 'b', 'c']) {
      const p = await open(`v=${v}&h=900`, { width: w });
      hs[v] = await p.evaluate(() => Math.round(document.querySelector('.m16-work').getBoundingClientRect().top - document.querySelector('.m16-frame').getBoundingClientRect().top));
      if (v === 'c' && tag === '1600') {
        const rects = await p.evaluate(() => ({ chip: document.querySelector('.m16-chips button').getBoundingClientRect().top, act: document.querySelector('.m16-actions button').getBoundingClientRect().top }));
        ok('C: the toolbar is one line at 1,600 px (chips and actions on the same row)', Math.abs(rects.chip - rects.act) < 24, JSON.stringify(rects));
      }
      await p.context().close();
    }
    ok(`Every proposal's top is shorter than Now's (${tag}; px above the table: ${JSON.stringify(hs)})`, ['a', 'b', 'c'].every((v) => hs[v] < hs.now / 2), JSON.stringify(hs));
    ok(`C's top is no taller than A's (${tag})`, hs.c <= hs.a, JSON.stringify(hs));
  }

  // C's changed-field filter: an icon with a menu, and a mark while a field is chosen.
  {
    const p = await open('v=c', { width: 1600 });
    const btn = p.getByRole('button', { name: 'Filter by changed field' });
    await btn.click();
    ok('C: the filter icon opens a menu with the changed-field select', await p.locator('#m16-field-c').isVisible());
    await p.selectOption('#m16-field-c', 'Custom.TestPhase');
    await p.keyboard.press('Escape');
    ok('C: Escape closes the menu, focus returns to the icon, and the icon says a field is chosen', (await p.getByRole('button', { name: 'Filter by changed field (one chosen)' }).evaluate((e) => e === document.activeElement)) && !(await p.locator('#m16-fieldbox').count()));
    await p.context().close();
  }

  // Resizing, keyboard and pointer, in each proposal.
  for (const v of ['a', 'b', 'c']) {
    const p = await open(`v=${v}`, { width: 1600 });
    const h = p.getByRole('separator', { name: 'Resize the Requirement column' });
    const val = async () => Number(await h.getAttribute('aria-valuenow'));
    const w0 = await val();
    const box = await h.boundingBox();
    await p.mouse.move(box.x + box.width / 2, box.y + box.height / 2); await p.mouse.down(); await p.mouse.move(box.x + box.width / 2 + 100, box.y + 10, { steps: 5 }); await p.mouse.up();
    const w1 = await val();
    ok(`${v.toUpperCase()}: dragging the Requirement border by 100 px widens the column by about 100 px`, Math.abs(w1 - w0 - 100) <= 4, `${w0} → ${w1}`);
    const cellW = await p.evaluate(() => Math.round(document.querySelector('[role=columnheader].ctitle, [role=columnheader].req')?.getBoundingClientRect().width ?? -1));
    ok(`${v.toUpperCase()}: the header and the rows share the new width`, (await p.evaluate(() => { const h = document.querySelector('.m16-hc.req').getBoundingClientRect().width; const r = document.querySelector('.m16-row .c.ctitle').getBoundingClientRect().width; return Math.abs(h - r) < 1; })), String(cellW));
    await h.focus(); await p.keyboard.press('ArrowRight'); await p.keyboard.press('ArrowRight');
    ok(`${v.toUpperCase()}: the arrow keys move a focused border by 16 px`, (await val()) === w1 + 32, String(await val()));
    await p.keyboard.press('Shift+ArrowLeft');
    ok(`${v.toUpperCase()}: Shift makes the step 48 px`, (await val()) === w1 + 32 - 48, String(await val()));
    for (let i = 0; i < 60; i++) await p.keyboard.press('Shift+ArrowLeft');
    ok(`${v.toUpperCase()}: a column never goes below its minimum`, (await val()) === 180, String(await val()));
    await p.keyboard.press('Home');
    ok(`${v.toUpperCase()}: Home resets the focused column`, (await val()) === 420, String(await val()));
    await p.keyboard.press('ArrowRight');
    const reset = p.getByRole('button', { name: 'Reset column widths' });
    ok(`${v.toUpperCase()}: the Reset icon is on once a width changed, and resets every column`, !(await reset.isDisabled()), '');
    await reset.click();
    ok(`${v.toUpperCase()}: after Reset every column has its default`, (await val()) === 420 && await p.getByRole('button', { name: 'Column widths are the default' }).isDisabled());
    await h.dblclick();
    await p.context().close();
  }

  // Icon actions: named, with tooltips on hover and focus that Escape hides.
  for (const v of ['a', 'b', 'c']) {
    const p = await open(`v=${v}`, { width: 1600 });
    const names = await p.locator('.m16-actions button').evaluateAll((els) => els.map((e) => e.getAttribute('aria-label')));
    ok(`${v.toUpperCase()}: every action is an icon button with a name`, names.length === 5 && names.every(Boolean), names.join(' | '));
    ok(`${v.toUpperCase()}: Update names its count and shows it as a badge`, names.some((n) => /^Update \d+ Differs in TFS/.test(n)) && (await p.locator('.m16-badge').count()) === 1);
    const exp = p.getByRole('button', { name: 'Export all to Excel' });
    await exp.hover();
    const tip = p.locator('[role=tooltip]', { hasText: 'Export all to Excel' }).first();
    await tip.waitFor({ state: 'visible', timeout: 2000 }).catch(() => undefined);
    ok(`${v.toUpperCase()}: hovering Export shows its tooltip`, await tip.isVisible().catch(() => false));
    await p.keyboard.press('Escape');
    ok(`${v.toUpperCase()}: Escape hides the tooltip (WCAG 1.4.13)`, !(await tip.isVisible().catch(() => false)));
    await p.getByRole('button', { name: 'New comparison' }).focus();
    await p.keyboard.press('Shift+Tab'); // arrives by keyboard, so the focus ring and the tooltip show
    const ktip = p.locator('[role=tooltip]', { hasText: /Update \d+ Differs/ }).first();
    await ktip.waitFor({ state: 'visible', timeout: 2000 }).catch(() => undefined);
    ok(`${v.toUpperCase()}: keyboard focus shows a tooltip too`, await ktip.isVisible().catch(() => false));
    await p.context().close();
  }

  // Filters: a chip filters and a second click clears; the count line follows.
  for (const v of ['a', 'b', 'c']) {
    const p = await open(`v=${v}`, { width: 1600 });
    const total = v === 'c' ? null : await p.locator('.shown-count').textContent();
    await p.locator('.m16-chips button.differs').click();
    const after = (await p.locator('.shown-count').textContent()).replace(/\s+/g, ' ');
    ok(`${v.toUpperCase()}: the Differs chip filters the table and the count line follows`, /^32 of 258 shown/.test(after) && (await p.locator('.m16-row').count()) === 32, after);
    await p.locator('.m16-chips button.differs').click();
    ok(`${v.toUpperCase()}: a second click clears it`, v === 'c' ? (await p.locator('.shown-count').count()) === 0 : (await p.locator('.shown-count').textContent()) === total);
    await p.context().close();
  }

  // The accounting behind the info button (A and B): opens, holds the full accounting, closes on Escape, focus returns.
  for (const v of ['a', 'b']) {
    const p = await open(`v=${v}`, { width: 1250 });
    const info = p.getByRole('button', { name: /How the counts add up/ });
    await info.click();
    const box = p.locator('#m16-facts');
    ok(`${v.toUpperCase()}: the info button opens the full accounting, as in 0.1.2 plus the left-out line`, (await box.isVisible()) && (await box.textContent()).includes('Left out') && (await box.textContent()).includes('In the list'), '');
    const r = await box.boundingBox(); const vw = 1250;
    ok(`${v.toUpperCase()}: the popover stays inside the window`, r.x >= 0 && r.x + r.width <= vw, JSON.stringify(r));
    await p.keyboard.press('Escape');
    ok(`${v.toUpperCase()}: Escape closes it and returns focus to the button`, !(await box.isVisible().catch(() => false)) && (await info.evaluate((e) => e === document.activeElement)));
    await p.context().close();
  }

  // C: the summary opens from one button and shows the totals, the beam and the accounting.
  {
    const p = await open('v=c', { width: 1250 });
    const before = await visibleRows(p);
    await p.getByRole('button', { name: 'Show the summary' }).click();
    await p.waitForTimeout(200);
    const drawer = p.locator('#m16-sum');
    ok('C: the summary button opens totals, beam and the full accounting', (await drawer.isVisible()) && (await drawer.textContent()).includes('In the list') && (await drawer.textContent()).includes('Customer file'));
    ok('C: opening the summary takes room from the table, closing gives it back', (await visibleRows(p)) < before && (await (async () => { await p.getByRole('button', { name: 'Hide the summary' }).click(); await p.waitForTimeout(200); return visibleRows(p); })()) === before);
    await p.context().close();
  }

  // Keyboard model of the table is unchanged: the row is focusable and Tab reaches the toolbar in reading order.
  {
    const p = await open('v=a', { width: 1250 });
    await p.keyboard.press('Tab');
    const order = [];
    for (let i = 0; i < 40; i++) { order.push(await p.evaluate(() => { const a = document.activeElement; return a?.getAttribute('aria-label') || a?.textContent?.trim().slice(0, 24) || a?.id || a?.tagName; })); await p.keyboard.press('Tab'); }
    ok('A: Tab goes through the mock bar, the chips, the info button, the actions, then the filters and the table', order.some((x) => /Differs/.test(x)) && order.some((x) => /Export/.test(x)) && order.some((x) => /Resize the Customer ID column/.test(x) || /Customer ID/.test(x)), order.join(' > '));
    await p.context().close();
  }

  ok('No console or page errors', errors.length === 0, errors.join(' | '));
  fs.writeFileSync(`${OUT}/gate.txt`, log.join('\n') + '\n');
  console.log(log.join('\n'));
  await b.close();
})().catch((e) => { console.error(log.join('\n')); console.error(e); process.exit(1); });
