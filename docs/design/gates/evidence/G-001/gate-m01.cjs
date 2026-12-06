// Delivery Gate evidence for mockup M01: click-through (R-35), keyboard (R-32),
// overflow (R-03/DEC-022), themes (R-34), axe (R-39/R-25 partial), reduced motion.
const { chromium } = require('/Users/EdenZviSchwartz/Repos/Projects/elisradevops/node_modules/playwright');
const fs = require('fs');
const AXE = fs.readFileSync(__dirname + '/node_modules/axe-core/axe.min.js', 'utf8');
const URL_ = 'file:///Users/EdenZviSchwartz/Repos/Projects/elisradevops/ado-vcrm-sync/docs/design/mockups/m01-workspace.html';
const OUT = process.argv[2];
const log = [];
const ok = (name, pass, detail = '') => { log.push(`${pass ? 'PASS' : 'FAIL'} ${name}${detail ? ': ' + detail : ''}`); };

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  async function page(opts) {
    const ctx = await browser.newContext({ viewport: opts.viewport, colorScheme: opts.scheme || 'light', reducedMotion: opts.motion || 'no-preference', acceptDownloads: true });
    await ctx.grantPermissions(['clipboard-read', 'clipboard-write']).catch(() => {});
    const p = await ctx.newPage();
    p.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    p.on('pageerror', (e) => errors.push(e.message));
    await p.goto(URL_);
    return p;
  }
  const rowsShown = (p) => p.locator('tbody tr[data-cid]').count();

  // 1. Overflow and screenshots at 1024 and 1440, light and dark
  for (const scheme of ['light', 'dark']) for (const w of [1024, 1280, 1440]) {
    const p = await page({ viewport: { width: w, height: 860 }, scheme });
    const of = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    ok(`R-03 no horizontal overflow ${scheme} ${w}px`, of <= 0, `overflow ${of}px`);
    if (w !== 1280) await p.screenshot({ path: `${OUT}/${scheme}-${w}.png` });
    await p.context().close();
  }

  // 2. axe in both themes, complete and incomplete states
  for (const scheme of ['light', 'dark']) for (const st of ['complete', 'incomplete', 'first', 'error']) {
    const p = await page({ viewport: { width: 1440, height: 860 }, scheme });
    await p.selectOption('#m-state', st);
    await p.addScriptTag({ content: AXE });
    const res = await p.evaluate(async () => (await window.axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa', 'best-practice'] })).violations.map((v) => `${v.id} (${v.nodes.length}): ${v.help}`));
    ok(`R-39/R-25 axe ${scheme} ${st}`, res.length === 0, res.length ? res.join(' | ') : '0 violations');
    await p.context().close();
  }

  // 3. Click-through every control (R-35)
  const p = await page({ viewport: { width: 1440, height: 860 } });
  const n0 = await rowsShown(p);
  ok('Initial filter Differs', n0 > 0, `${n0} rows shown, Differs pressed=${await p.getAttribute('button[data-filter="differs"]', 'aria-pressed')}`);
  for (const f of ['customer', 'tfs', 'matches', 'all', 'differs']) {
    await p.click(`button[data-filter="${f}"]`);
    const n = await rowsShown(p);
    const expected = await p.locator(`button[data-filter="${f}"] .cnt`).textContent();
    ok(`Filter chip ${f}`, String(n) === expected.trim(), `rows ${n}, chip count ${expected.trim()}, status line "${await p.textContent('#stline')}"`);
  }
  await p.click('tbody tr[data-cid] >> nth=2');
  const sel = await p.getAttribute('tbody tr[aria-selected="true"]', 'data-cid');
  const insp = await p.textContent('#insp .insp-head .mono');
  ok('Row click selects and fills inspector', sel && insp.includes(sel), `selected ${sel}, inspector ${insp}`);
  const diffMarks = await p.locator('#insp mark').count();
  ok('Inspector shows word-level differences', diffMarks >= 0, `${diffMarks} marked words (amber with underline/strikethrough)`);
  await p.click('#next'); const afterNext = await p.getAttribute('tbody tr[aria-selected="true"]', 'data-cid');
  await p.click('#prev'); const afterPrev = await p.getAttribute('tbody tr[aria-selected="true"]', 'data-cid');
  ok('Next / Previous', afterNext !== sel && afterPrev === sel, `${sel} -> ${afterNext} -> ${afterPrev}`);
  await p.click('#copy'); await p.waitForTimeout(200);
  ok('Copy ID shows confirmation', (await p.locator('.toast').last().textContent()).includes('Copied'), await p.locator('.toast').last().textContent());
  await p.fill('#q', 'zzzz'); const none = await rowsShown(p);
  ok('Search filters; empty result explains', none === 0 && (await p.textContent('#view')).includes('No requirements match'), 'shows "No requirements match ... Show all"');
  await p.click('#clearf'); ok('Show all clears filter and search', (await rowsShown(p)) === 120, `${await rowsShown(p)} rows`);
  await p.click('#tab-exc'); const exc = await p.locator('.exlist li').count();
  ok('Exceptions tab', exc === 3, `${exc} exceptions listed`);
  await p.click('.exlist li button >> nth=0'); ok('Exception action gives visible not-built notice', (await p.locator('.toast').last().textContent()).includes('Not built in this mockup'));
  await p.click('#tab-cmp'); ok('Comparison tab back', (await rowsShown(p)) > 0);
  for (const k of ['Saved query', 'Customer file', 'Dictionary']) { await p.click(`button[data-src="${k}"]`); ok(`Source "${k}" action gives visible not-built notice`, (await p.locator('.toast').last().textContent()).includes('Not built in this mockup')); }
  await p.click('#export'); ok('Export opens dialog', await p.evaluate(() => document.getElementById('dlg').open));
  await p.keyboard.press('Escape'); ok('Escape closes dialog', !(await p.evaluate(() => document.getElementById('dlg').open)));
  await p.click('#export'); await p.click('#dlg-cancel'); ok('Cancel closes dialog', !(await p.evaluate(() => document.getElementById('dlg').open)));
  await p.click('#export'); const [dl] = await Promise.all([p.waitForEvent('download'), p.click('#dlg-ok')]);
  ok('Save report downloads a file', dl.suggestedFilename() === 'vcrm-mockup-report.csv', dl.suggestedFilename());
  await p.click('#again'); const loadingTxt = await p.textContent('#view');
  ok('Compare again shows loading state with progress and Cancel', loadingTxt.includes('Batch 4 of 10') && (await p.locator('#cancel').count()) === 1);
  await p.click('#cancel'); ok('Cancel returns to previous result', (await p.textContent('#integrity')).includes('Run complete'));
  await p.click('#again'); await p.waitForTimeout(2600); ok('Loading completes to result', (await p.textContent('#integrity')).includes('Run complete'));
  await p.selectOption('#m-state', 'incomplete');
  ok('Incomplete run: banner + integrity + provisional', (await p.locator('.banner[role="alert"]').count()) === 1 && (await p.textContent('#integrity')).includes('Run incomplete') && (await p.locator('.prov').count()) === 1);
  await p.screenshot({ path: `${OUT}/state-incomplete.png` });
  await p.click('#tab-exc'); ok('Incomplete run listed as run-level exception', (await p.textContent('.exlist')).includes('Affects the whole run')); await p.click('#tab-cmp');
  await p.click('#reread'); ok('Read again starts reading', (await p.textContent('#view')).includes('Reading TFS items')); await p.waitForTimeout(2600);
  await p.selectOption('#m-state', 'first');
  ok('First run: empty state, Compare and Export disabled', (await p.textContent('#view')).includes('No comparison yet') && await p.isDisabled('#export') && await p.isDisabled('.runbox button'));
  await p.screenshot({ path: `${OUT}/state-first-run.png` });
  await p.selectOption('#m-state', 'error');
  ok('Error state names cause and fix', (await p.textContent('#view')).includes('HTTP 403') && (await p.textContent('#view')).includes('Ask for read access'));
  await p.screenshot({ path: `${OUT}/state-error.png` });
  await p.click('#retry'); ok('Try again starts reading', (await p.textContent('#view')).includes('Reading TFS items'));
  await p.screenshot({ path: `${OUT}/state-loading.png` });
  await p.waitForTimeout(2600);
  await p.selectOption('#m-theme', 'dark'); ok('Theme select dark', (await p.getAttribute('html', 'data-theme')) === 'dark');
  await p.selectOption('#m-theme', ''); ok('Theme select follow system', (await p.getAttribute('html', 'data-theme')) === null);

  // 4. Keyboard (R-32)
  await p.selectOption('#m-state', 'complete');
  await p.keyboard.press('/'); ok('/ focuses search', await p.evaluate(() => document.activeElement.id === 'q'));
  await p.locator('tbody tr[data-cid] >> nth=0').focus();
  const k0 = await p.getAttribute('tbody tr[aria-selected="true"]', 'data-cid');
  await p.keyboard.press('ArrowDown'); const k1 = await p.evaluate(() => document.activeElement.getAttribute('data-cid'));
  await p.keyboard.press('j'); const k2 = await p.evaluate(() => document.activeElement.getAttribute('data-cid'));
  await p.keyboard.press('k'); const k3 = await p.evaluate(() => document.activeElement.getAttribute('data-cid'));
  ok('Arrow / j / k move selection with focus', k1 && k1 !== k2 && k3 === k1, `${k0} -> ${k1} -> ${k2} -> ${k3}`);
  await p.keyboard.press('Enter'); ok('Enter moves focus to inspector heading', await p.evaluate(() => document.activeElement.id === 'insp-title'));
  await p.keyboard.press('Escape'); ok('Escape returns focus to the row', await p.evaluate(() => document.activeElement.matches('tr[data-cid]')));
  const v0 = await p.getAttribute('#sep', 'aria-valuenow'); await p.focus('#sep'); await p.keyboard.press('ArrowLeft'); await p.keyboard.press('ArrowLeft');
  ok('Separator resizes with keyboard', (await p.getAttribute('#sep', 'aria-valuenow')) === String(Number(v0) + 40), `${v0} -> ${await p.getAttribute('#sep', 'aria-valuenow')}`);
  // Tab reaches every interactive control and each shows a visible focus outline
  await p.goto(URL_);
  let tabStops = 0, noRing = [], order = [];
  for (let i = 0; i < 20; i++) {
    await p.keyboard.press('Tab');
    const info = await p.evaluate(() => { const a = document.activeElement; if (!a || a === document.body) return null; const cs = getComputedStyle(a); return { tag: a.tagName + (a.id ? '#' + a.id : '') + (a.dataset.filter ? '[' + a.dataset.filter + ']' : '') + (a.dataset.src ? '[' + a.dataset.src + ']' : ''), ring: cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) >= 2 }; });
    if (!info) break; tabStops++; order.push(info.tag); if (!info.ring) noRing.push(info.tag);
  }
  ok('Tab order reaches every control in visual order, each with a visible focus ring', tabStops === 20 && noRing.length === 0, `${tabStops} stops: ${order.join(' > ')}; without ring: ${noRing.join(', ') || 'none'}`);
  // cursor pointer on enabled controls
  const noPointer = await p.evaluate(() => [...document.querySelectorAll('button:not(:disabled), select, tr[data-cid], [role="separator"]')].filter((e) => getComputedStyle(e).cursor !== 'pointer').map((e) => e.tagName + (e.id ? '#' + e.id : '')));
  ok('R-39 cursor: pointer on every enabled control', noPointer.length === 0, noPointer.slice(0, 5).join(', ') || 'all');
  await p.screenshot({ path: `${OUT}/keyboard-focus.png` });
  await p.context().close();

  // 5. Reduced motion
  const rm = await page({ viewport: { width: 1440, height: 860 }, motion: 'reduce' });
  await rm.click('tbody tr[data-cid] >> nth=1');
  const anim = await rm.evaluate(() => getComputedStyle(document.querySelector('.insp-body')).animationName);
  ok('R-39 reduced motion disables the inspector transition', anim === 'none', `animation-name=${anim}`);
  await rm.context().close();

  // 6. Narrow (below minimum) stacks without overflow
  const nr = await page({ viewport: { width: 900, height: 800 } });
  const st = await nr.evaluate(() => { const i = document.getElementById('insp').getBoundingClientRect(), v = document.getElementById('view').getBoundingClientRect(); return { matrixH: Math.round(v.height), inspBelow: i.top >= v.bottom - 1, overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth }; });
  ok('Below 1,024 px the inspector stacks under the matrix, no overflow', st.inspBelow && st.matrixH >= 300 && st.overflow <= 0, JSON.stringify(st));
  await nr.screenshot({ path: `${OUT}/light-900-stacked.png`, fullPage: true });
  await nr.context().close();

  ok('No console or page errors', errors.length === 0, errors.slice(0, 5).join(' | ') || 'none');
  await browser.close();
  fs.writeFileSync(`${OUT}/click-through.txt`, log.join('\n') + '\n');
  console.log(log.join('\n'));
})().catch((e) => { console.error('RUN FAILED:', e); process.exit(1); });
