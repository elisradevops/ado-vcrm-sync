// Delivery Gate evidence for the library prototypes (G-004: A, G-005: B).
// The same checks run on both, so the comparison is fair: themes and widths
// (R-03, R-34), axe (R-25/R-39), states (R-27), keyboard and focus (R-32),
// pinned columns, kept state, the stack below 1,024 px, and two measurements:
// first rows on screen and scroll smoothness over 2,000 rows.
// Usage: node gate.cjs <a|b|m03> <out-dir> [?d=<direction>]   (the build must be served on :5190)
const { chromium } = require('/Users/EdenZviSchwartz/Repos/Projects/elisradevops/node_modules/playwright');
const fs = require('fs');
const AXE = fs.readFileSync('/private/tmp/claude-503/-Users-EdenZviSchwartz-Repos-Projects-elisradevops/b547b21d-2a26-49bd-9c45-2e12a254226b/scratchpad/bench/node_modules/axe-core/axe.min.js', 'utf8');
const [which, OUT, query = ''] = process.argv.slice(2);
const URL_ = `http://localhost:5190/${which}/index.html${query}`;
fs.mkdirSync(OUT, { recursive: true });
const log = [];
const ok = (name, pass, detail = '') => log.push(`${pass ? 'PASS' : 'FAIL'} ${name}${detail ? ': ' + detail : ''}`);
const info = (name, detail) => log.push(`INFO ${name}: ${detail}`);

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  async function page(o = {}) {
    const ctx = await browser.newContext({ viewport: o.viewport || { width: 1440, height: 860 }, colorScheme: o.scheme || 'light', reducedMotion: o.motion || 'no-preference' });
    const p = await ctx.newPage();
    p.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    p.on('pageerror', (e) => errors.push(e.message));
    await p.goto(URL_);
    await p.waitForSelector('[data-key]');
    return p;
  }
  const axe = async (p, label) => {
    await p.addScriptTag({ content: AXE });
    const v = await p.evaluate(async () => (await window.axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa', 'best-practice'] })).violations.map((x) => `${x.id} (${x.nodes.length}): ${x.help}`));
    ok(`R-39/R-25 axe ${label}`, v.length === 0, v.length ? v.join(' | ') : '0 violations');
  };
  const overflow = (p) => p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  const scrollerOf = (p) => p.evaluateHandle(() => { let e = document.querySelector('[data-key]'); while (e && !(e.scrollHeight > e.clientHeight + 4 && /auto|scroll/.test(getComputedStyle(e).overflowY))) e = e.parentElement; return e; });

  // Themes and widths
  for (const scheme of ['light', 'dark']) for (const w of [1024, 1440]) {
    const p = await page({ viewport: { width: w, height: 860 }, scheme });
    await p.locator('[data-key] >> nth=3').click();
    await p.waitForTimeout(400); // let the inspector and summary motion settle (MOTION 3)
    const of = await overflow(p);
    ok(`R-03 no page overflow ${scheme} ${w}`, of <= 0, `${of}px`);
    await p.screenshot({ path: `${OUT}/${scheme}-${w}.png` });
    if (w === 1440) await axe(p, `${scheme} workspace`);
    await p.context().close();
  }

  // States
  const s = await page();
  for (const [state, file] of [['incomplete', 'state-incomplete'], ['loading', 'state-loading'], ['error', 'state-error']]) {
    await s.selectOption('#m-state', state);
    await s.waitForTimeout(300);
    await s.screenshot({ path: `${OUT}/${file}.png` });
    await axe(s, state);
  }
  await s.selectOption('#m-state', 'error');
  await s.getByRole('button', { name: 'Try again' }).click();
  ok('Error state: Try again returns to the comparison', (await s.locator('[data-key]').count()) > 0);
  await s.locator('#q').fill('no such requirement');
  await s.waitForTimeout(200);
  await s.screenshot({ path: `${OUT}/state-empty.png` });
  ok('Empty state is shown with a way back', await s.getByRole('button', { name: 'Show all requirements' }).isVisible());
  await s.getByRole('button', { name: 'Show all requirements' }).click();
  ok('Show all requirements clears filter and search', (await s.locator('[data-key]').count()) > 0 && (await s.inputValue('#q')) === '');
  await s.selectOption('#m-state', 'incomplete');
  await s.waitForTimeout(200);
  await s.locator('[data-filter="customer"]').click();
  await s.waitForTimeout(200);
  const prov = await s.locator('.prov').count();
  const custRows = await s.locator('[data-key]').count();
  ok('PF-04 incomplete run: banner shown and every Customer only row marked provisional', (await s.getByRole('alert').count()) > 0 && prov > 0 && prov === custRows, `${prov} of ${custRows} rows on screen marked provisional`);
  await s.context().close();

  // Filters keep the selection
  const f = await page();
  const firstDiffers = f.locator('[data-key]', { hasText: 'Differs' }).first();
  const key = await firstDiffers.getAttribute('data-key');
  await firstDiffers.click();
  await f.locator('[data-filter="differs"]').click();
  await f.waitForTimeout(200);
  const onlyDiffers = await f.evaluate(() => [...document.querySelectorAll('[data-key]')].every((r) => r.textContent.includes('Differs')));
  const inspKept = (await f.locator('#insp-title').textContent()).includes(key);
  ok('Filter Differs shows only Differs rows and keeps the selection', onlyDiffers && inspKept, `selected ${key}`);
  const pressed = await f.locator('[data-filter="differs"]').getAttribute('aria-pressed');
  ok('Filter chip exposes its state (aria-pressed)', pressed === 'true', `aria-pressed=${pressed}`);
  await f.locator('[data-filter="all"]').click();
  await f.context().close();

  // Keyboard
  const k = await page();
  await k.keyboard.press('/');
  ok('/ focuses search', await k.evaluate(() => document.activeElement.id === 'q' || document.activeElement.closest('#q') !== null || document.activeElement === document.querySelector('#q input')));
  await k.locator('[data-key] >> nth=0').click();
  await k.keyboard.press('ArrowDown');
  const k1 = await k.evaluate(() => document.activeElement.closest('[data-key]')?.getAttribute('data-key'));
  await k.keyboard.press('j');
  const k2 = await k.evaluate(() => document.activeElement.closest('[data-key]')?.getAttribute('data-key'));
  await k.keyboard.press('k');
  const k3 = await k.evaluate(() => document.activeElement.closest('[data-key]')?.getAttribute('data-key'));
  ok('Arrow / j / k move focus between rows', k1 && k1 !== k2 && k3 === k1, `${k1} -> ${k2} -> ${k3}`);
  const selOk = (await k.locator('#insp-title').textContent()).includes(k3);
  ok('Selection follows focus (the inspector shows the focused row)', selOk);
  await k.keyboard.press('Enter');
  ok('Enter focuses the inspector heading', await k.evaluate(() => document.activeElement.id === 'insp-title'));
  await k.keyboard.press('Escape');
  await k.waitForTimeout(100); // focus returns on the next frame
  ok('Escape returns to the row', await k.evaluate(() => !!document.activeElement.closest('[data-key]')));
  for (let i = 0; i < 40; i++) await k.keyboard.press('ArrowDown');
  await k.waitForTimeout(100);
  const deep = await k.evaluate(() => document.activeElement.closest('[data-key]')?.getAttribute('data-key'));
  ok('Arrow keys keep working past the rendered rows (virtualized)', !!deep, `after 40 steps: ${deep}`);
  const v0 = await k.getAttribute('#sep', 'aria-valuenow');
  await k.focus('#sep');
  await k.keyboard.press('ArrowLeft');
  ok('Separator resizes with the keyboard', (await k.getAttribute('#sep', 'aria-valuenow')) === String(Number(v0) + 20));
  await k.context().close();

  // Tab order and focus ring
  const t = await page();
  const stops = [];
  const noRing = [];
  for (let i = 0; i < 30; i++) {
    await t.keyboard.press('Tab');
    const a = await t.evaluate(() => {
      const e = document.activeElement;
      if (!e || e === document.body) return null;
      const cs = getComputedStyle(e);
      const tag = e.id ? `#${e.id}` : e.dataset.filter ? `[filter=${e.dataset.filter}]` : e.closest('[data-key]') ? 'row' : e.getAttribute('role') || e.tagName.toLowerCase();
      return { tag, ring: (cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) >= 2) || cs.boxShadow !== 'none' || !!e.matches(':focus-visible') && getComputedStyle(e, '::after').content !== 'none' };
    });
    if (!a) break;
    stops.push(a.tag);
    if (!a.ring) noRing.push(a.tag);
  }
  const need = ['#m-state', '#m-theme', '[filter=all]', '[filter=differs]', '#q', 'row', '#sep'];
  const reached = need.filter((n) => stops.includes(n));
  ok('Tab reaches filters, search, the grid and the separator', reached.length === need.length, `${stops.length} stops: ${stops.join(' > ')}`);
  ok('Visible focus indicator on every Tab stop', noRing.length === 0, noRing.length ? `without a detectable ring: ${[...new Set(noRing)].join(', ')}` : 'all');
  const noPointer = await t.evaluate(() => [...document.querySelectorAll('button:not(:disabled), select, [data-key], [role="separator"]')].filter((e) => !['pointer', 'col-resize'].includes(getComputedStyle(e).cursor)).map((e) => e.getAttribute('data-filter') || e.id || e.tagName));
  ok('R-39 pointer cursor on every enabled control', noPointer.length === 0, noPointer.slice(0, 8).join(', ') || 'all');
  await t.context().close();

  // Pinned columns at the minimum width
  const pn = await page({ viewport: { width: 1024, height: 800 } });
  const pin = await pn.evaluate(() => {
    const row = document.querySelector('[data-key]');
    const cell = row.querySelector('[role="gridcell"] .mono, [role="gridcell"] bdi');
    let sc = row;
    while (sc && !(sc.scrollWidth > sc.clientWidth + 4 && /auto|scroll/.test(getComputedStyle(sc).overflowX))) sc = sc.parentElement;
    if (!sc) return { wide: false };
    const x0 = cell.getBoundingClientRect().left;
    sc.scrollLeft = 300;
    const x1 = cell.getBoundingClientRect().left;
    sc.scrollLeft = 0;
    return { wide: true, x0: Math.round(x0), x1: Math.round(x1) };
  });
  if (pin.wide) ok('Pinned Customer ID column stays in place under horizontal scroll', Math.abs(pin.x0 - pin.x1) <= 1, JSON.stringify(pin));
  else info('Pinned columns', 'the matrix fits without horizontal scroll at 1,024 px (columns shrink), so pinning is not exercised');
  await pn.context().close();

  // Below 1,024 px the inspector stacks under the matrix (DEC-029)
  const nr = await page({ viewport: { width: 900, height: 800 } });
  await nr.locator('[data-key] >> nth=2').click();
  const st = await nr.evaluate(() => { const i = document.getElementById('insp').getBoundingClientRect(); const v = document.getElementById('view').getBoundingClientRect(); return { inspBelow: i.top >= v.bottom - 1, matrixH: Math.round(v.height), overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth }; });
  ok('Below 1,024 px: inspector stacks, no page overflow', st.inspBelow && st.matrixH >= 300 && st.overflow <= 0, JSON.stringify(st));
  await nr.context().close();

  // Measurements (Chromium, this machine; relative between A and B, not absolute claims)
  const firsts = [];
  const scrolls = [];
  for (let run = 0; run < 3; run++) {
    const m = await page();
    firsts.push(await m.evaluate(() => Math.round(window.__firstRowsAt)));
    const sc = await scrollerOf(m);
    scrolls.push(await m.evaluate(async (el) => {
      const frames = [];
      let last = performance.now();
      const total = el.scrollHeight - el.clientHeight;
      await new Promise((done) => {
        let i = 0;
        const step = () => {
          const now = performance.now();
          frames.push(now - last);
          last = now;
          el.scrollTop = (total * ++i) / 180;
          if (i < 180) requestAnimationFrame(step);
          else done();
        };
        requestAnimationFrame(step);
      });
      frames.shift();
      frames.sort((a, b) => a - b);
      return { median: +frames[Math.floor(frames.length / 2)].toFixed(1), p95: +frames[Math.floor(frames.length * 0.95)].toFixed(1), over50: frames.filter((x) => x > 50).length };
    }, sc));
    await m.context().close();
  }
  firsts.sort((a, b) => a - b);
  info('First rows on screen (ms after navigation start, median of 3)', String(firsts[1]));
  info('Scrolling all 2,000 rows in 180 frames (frame ms)', scrolls.map((x) => `median ${x.median}, p95 ${x.p95}, frames over 50 ms ${x.over50}`).join(' | '));

  ok('No console or page errors', errors.length === 0, errors.slice(0, 5).join(' | ') || 'none');
  await browser.close();
  fs.writeFileSync(`${OUT}/click-through.txt`, log.join('\n') + '\n');
  console.log(log.join('\n'));
})().catch((e) => {
  console.error('RUN FAILED:', e);
  process.exit(1);
});
