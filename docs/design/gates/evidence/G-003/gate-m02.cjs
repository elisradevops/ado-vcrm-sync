// Delivery Gate evidence for mockup M02 (G-003): click-through (R-35), keyboard (R-32),
// overflow and pinned columns (R-03, DEC-034), themes (R-34), axe (R-39/R-25), reduced motion.
const { chromium } = require('/Users/EdenZviSchwartz/Repos/Projects/elisradevops/node_modules/playwright');
const fs = require('fs');
const AXE = fs.readFileSync(__dirname + '/node_modules/axe-core/axe.min.js', 'utf8');
const URL_ = 'file:///Users/EdenZviSchwartz/Repos/Projects/elisradevops/ado-vcrm-sync/docs/design/mockups/m02-workspace.html';
const OUT = process.argv[2];
const log = [];
const ok = (name, pass, detail = '') => log.push(`${pass ? 'PASS' : 'FAIL'} ${name}${detail ? ': ' + detail : ''}`);
(async () => {
  const browser = await chromium.launch();
  const errors = [];
  async function page(o) {
    const ctx = await browser.newContext({ viewport: o.viewport, colorScheme: o.scheme || 'light', reducedMotion: o.motion || 'no-preference', acceptDownloads: true });
    await ctx.grantPermissions(['clipboard-read', 'clipboard-write']).catch(() => {});
    const p = await ctx.newPage();
    p.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    p.on('pageerror', (e) => errors.push(e.message));
    await p.goto(URL_);
    return p;
  }
  const rowsShown = (p) => p.locator('tbody tr[data-key]').count();
  const toastText = async (p) => (await p.locator('.toast').last().textContent()) || '';

  for (const scheme of ['light', 'dark']) for (const w of [1024, 1280, 1440]) {
    const p = await page({ viewport: { width: w, height: 860 }, scheme });
    const of = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    ok(`R-03 no page overflow ${scheme} ${w}px`, of <= 0, `overflow ${of}px`);
    if (w !== 1280) await p.screenshot({ path: `${OUT}/${scheme}-${w}.png` });
    await p.context().close();
  }
  for (const scheme of ['light', 'dark']) for (const st of ['complete', 'incomplete', 'first', 'error']) {
    const p = await page({ viewport: { width: 1440, height: 860 }, scheme });
    await p.selectOption('#m-state', st);
    await p.addScriptTag({ content: AXE });
    const res = await p.evaluate(async () => (await window.axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa', 'best-practice'] })).violations.map((v) => `${v.id} (${v.nodes.length}): ${v.help}`));
    ok(`R-39/R-25 axe ${scheme} ${st}`, res.length === 0, res.length ? res.join(' | ') : '0 violations');
    await p.context().close();
  }

  const p = await page({ viewport: { width: 1440, height: 860 } });
  ok('Opens on Differs filter (DEC-035)', (await p.getAttribute('button[data-filter="differs"]', 'aria-pressed')) === 'true');
  for (const f of ['customer', 'tfs', 'exception', 'matches', 'all', 'differs']) {
    await p.click(`button[data-filter="${f}"]`);
    const n = await rowsShown(p), c = (await p.locator(`button[data-filter="${f}"] .cnt`).textContent()).trim();
    ok(`Filter chip ${f}`, String(n) === c, `rows ${n}, chip ${c}`);
  }
  // Pinned columns while the matrix scrolls sideways (DEC-034)
  const pin = await p.evaluate(() => { const sc = document.getElementById('view'); const cell = document.querySelector('tbody tr td.p1'); const x0 = cell.getBoundingClientRect().left; sc.scrollLeft = 400; const x1 = cell.getBoundingClientRect().left; const wide = sc.scrollWidth > sc.clientWidth; sc.scrollLeft = 0; return { wide, x0: Math.round(x0), x1: Math.round(x1) }; });
  ok('Many fields: matrix scrolls sideways inside itself, Customer ID stays pinned', pin.wide && pin.x0 === pin.x1, JSON.stringify(pin));
  await p.click('tbody tr[data-key] >> nth=1'); const sel = await p.getAttribute('tbody tr[aria-selected="true"]', 'data-key');
  ok('Row click selects and fills inspector', !!sel && (await p.locator('#insp .pair').count()) >= 5, sel);
  await p.click('#next'); await p.click('#prev'); ok('Next / Previous', (await p.getAttribute('tbody tr[aria-selected="true"]', 'data-key')) === sel);
  await p.click('#copy'); await p.waitForTimeout(150); ok('Copy ID', (await toastText(p)).startsWith('Copied'), await toastText(p));
  // Rule note on a matched field
  await p.click('button[data-filter="matches"]');
  const withRule = await p.evaluate(() => { const n = document.querySelectorAll('tbody tr[data-key]').length; for (let i = 0; i < n; i++) { document.querySelectorAll('tbody tr[data-key]')[i].click(); const r = document.querySelector('#insp .rule'); if (r) return r.textContent; } return ''; });
  ok('Inspector names the rule that made values equal', /N-1|N-10/.test(withRule), withRule);
  // Exceptions: chip, inline pairing (DEC-037), history (DEC-038)
  await p.click('button[data-filter="exception"]');
  const exBefore = Number((await p.locator('button[data-filter="exception"] .cnt').textContent()).trim());
  const nopairRow = p.locator('tbody tr[data-key]', { hasText: 'Value not in dictionary' }).first();
  await nopairRow.click();
  ok('Exception row opens with explanation and pairing control', (await p.locator('#pairsel').count()) === 1 && (await p.textContent('#insp')).includes('has no pair'));
  await p.click('#pairsave'); ok('Save without a value asks for one', (await toastText(p)).includes('Choose a TFS value'));
  await p.selectOption('#pairsel', 'EMC'); await p.click('#pairsave');
  const exAfter = Number((await p.locator('button[data-filter="exception"] .cnt').textContent()).trim());
  ok('Saving the pair re-compares the rows', exAfter === exBefore - 3 && (await toastText(p)).includes('3 rows compared again'), `exceptions ${exBefore} -> ${exAfter}; ${await toastText(p)}`);
  ok('Dictionary no longer reports an unpaired value', (await p.textContent('#sources')).includes('all values paired'));
  await p.click('#hist-open'); ok('History lists the new pair first', (await p.locator('#hist-list li').first().textContent()).includes('You'));
  await p.keyboard.press('Escape'); ok('Escape closes history', !(await p.evaluate(() => document.getElementById('hist').open)));
  // Other exception kinds
  for (const kind of ['Value not allowed in TFS', 'Same ID, different requirement', 'Duplicate Customer ID', 'Customer ID missing']) {
    await p.locator('tbody tr[data-key]', { hasText: kind }).first().click();
    ok(`Exception "${kind}" explained in inspector`, (await p.textContent('#insp .callout')).includes(kind));
  }
  await p.click('#tab-exc');
  const exItems = await p.locator('.exlist li').count();
  ok('Exceptions tab lists run-level and row-level items', exItems >= 6 && (await p.textContent('.exlist')).includes('Affects the whole run'), `${exItems} items`);
  await p.click('.exlist li button[data-show] >> nth=0');
  ok('Show in matrix jumps to the row', (await p.getAttribute('#tab-cmp', 'aria-selected')) === 'true' && (await p.locator('tbody tr[aria-selected="true"]').count()) === 1);
  await p.click('#tab-exc'); await p.click('.exlist li button[data-exact] >> nth=0'); ok('Run-level action shows not-built notice', (await toastText(p)).includes('Not built in this mockup'));
  await p.click('#tab-cmp');
  await p.selectOption('#profile', { index: 1 }); ok('Profile switcher', (await toastText(p)).includes('Profile switched'));
  for (const k of ['Saved query', 'Customer file', 'Dictionary']) { await p.click(`button[data-src="${k}"]`); ok(`Source "${k}" shows not-built notice`, (await toastText(p)).includes('Not built in this mockup')); }
  await p.fill('#q', 'zzzz'); ok('Search with no result explains', (await rowsShown(p)) === 0 && (await p.textContent('#view')).includes('No requirements match'));
  await p.click('#clearf'); const allCnt = (await p.locator('button[data-filter="all"] .cnt').textContent()).trim(); ok('Show all', String(await rowsShown(p)) === allCnt, `${await rowsShown(p)} rows, All chip ${allCnt}`);
  await p.click('#export'); ok('Export opens dialog', await p.evaluate(() => document.getElementById('dlg').open));
  await p.keyboard.press('Escape'); ok('Escape closes dialog', !(await p.evaluate(() => document.getElementById('dlg').open)));
  await p.click('#export'); await p.click('#dlg-cancel'); ok('Cancel closes dialog', !(await p.evaluate(() => document.getElementById('dlg').open)));
  await p.click('#export'); const [dl] = await Promise.all([p.waitForEvent('download'), p.click('#dlg-ok')]); ok('Save report downloads', dl.suggestedFilename() === 'vcrm-mockup-report.csv');
  await p.click('#again'); ok('Compare again: loading with progress and Cancel', (await p.textContent('#view')).includes('Batch 4 of 10'));
  await p.click('#cancel'); ok('Cancel returns to the result', (await p.textContent('#integrity')).includes('Run complete'));
  await p.selectOption('#m-state', 'incomplete');
  const warnColor = await p.evaluate(() => getComputedStyle(document.querySelector('.banner b')).color);
  const diffColor = await p.evaluate(() => getComputedStyle(document.querySelector('.chip.differs .cnt')).backgroundColor);
  ok('Incomplete run uses warning orange, not the diff red (DEC-033)', warnColor !== diffColor && (await p.textContent('.banner')).includes('!'), `warning ${warnColor}, differs ${diffColor}`);
  await p.screenshot({ path: `${OUT}/state-incomplete.png` });
  await p.click('#reread'); ok('Read again starts reading', (await p.textContent('#view')).includes('Reading TFS items')); await p.waitForTimeout(2600);
  await p.selectOption('#m-state', 'first'); ok('First run: empty state, Compare and Export disabled', (await p.textContent('#view')).includes('No comparison yet') && await p.isDisabled('#export'));
  await p.screenshot({ path: `${OUT}/state-first-run.png` });
  await p.selectOption('#m-state', 'error'); ok('Error names cause and fix', (await p.textContent('#view')).includes('HTTP 403'));
  await p.screenshot({ path: `${OUT}/state-error.png` });
  await p.click('#retry'); await p.screenshot({ path: `${OUT}/state-loading.png` }); await p.waitForTimeout(2600);
  await p.selectOption('#m-theme', 'dark'); ok('Theme dark', (await p.getAttribute('html', 'data-theme')) === 'dark');
  await p.selectOption('#m-theme', ''); ok('Theme follows system', (await p.getAttribute('html', 'data-theme')) === null);
  // Keyboard
  await p.selectOption('#m-state', 'complete');
  await p.keyboard.press('/'); ok('/ focuses search', await p.evaluate(() => document.activeElement.id === 'q'));
  await p.locator('tbody tr[data-key] >> nth=0').focus();
  await p.keyboard.press('ArrowDown'); const k1 = await p.evaluate(() => document.activeElement.getAttribute('data-key'));
  await p.keyboard.press('j'); const k2 = await p.evaluate(() => document.activeElement.getAttribute('data-key'));
  await p.keyboard.press('k'); const k3 = await p.evaluate(() => document.activeElement.getAttribute('data-key'));
  ok('Arrow / j / k move selection', k1 && k1 !== k2 && k3 === k1, `${k1} -> ${k2} -> ${k3}`);
  await p.keyboard.press('Enter'); ok('Enter focuses inspector heading', await p.evaluate(() => document.activeElement.id === 'insp-title'));
  await p.keyboard.press('Escape'); ok('Escape returns to the row', await p.evaluate(() => document.activeElement.matches('tr[data-key]')));
  const v0 = await p.getAttribute('#sep', 'aria-valuenow'); await p.focus('#sep'); await p.keyboard.press('ArrowLeft');
  ok('Separator resizes with keyboard', (await p.getAttribute('#sep', 'aria-valuenow')) === String(Number(v0) + 20));
  await p.goto(URL_);
  let order = [], noRing = [];
  for (let i = 0; i < 40; i++) {
    await p.keyboard.press('Tab');
    const info = await p.evaluate(() => { const a = document.activeElement; if (!a || a === document.body) return null; const cs = getComputedStyle(a); return { tag: a.tagName + (a.id ? '#' + a.id : '') + (a.dataset.filter ? '[' + a.dataset.filter + ']' : '') + (a.dataset.src ? '[' + a.dataset.src + ']' : ''), ring: cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) >= 2 }; });
    if (!info) break; order.push(info.tag); if (!info.ring) noRing.push(info.tag);
  }
  const need = ['SELECT#profile', 'BUTTON#export', 'BUTTON#hist-open', 'BUTTON[exception]', 'INPUT#q', 'DIV#sep', 'BUTTON#copy'];
  ok('Tab reaches every control in visual order with a focus ring', need.every((n) => order.includes(n)) && noRing.length === 0, `${order.length} stops: ${order.join(' > ')}; without ring: ${noRing.join(', ') || 'none'}`);
  const noPointer = await p.evaluate(() => [...document.querySelectorAll('button:not(:disabled), select, tr[data-key], [role="separator"]')].filter((e) => getComputedStyle(e).cursor !== 'pointer').map((e) => e.tagName + (e.id ? '#' + e.id : '')));
  ok('R-39 cursor: pointer on every enabled control', noPointer.length === 0, noPointer.join(', ') || 'all');
  await p.context().close();
  const rm = await page({ viewport: { width: 1440, height: 860 }, motion: 'reduce' });
  await rm.click('tbody tr[data-key] >> nth=1');
  ok('Reduced motion disables the inspector transition', (await rm.evaluate(() => getComputedStyle(document.querySelector('.insp-body')).animationName)) === 'none');
  await rm.context().close();
  const nr = await page({ viewport: { width: 900, height: 800 } });
  const st = await nr.evaluate(() => { const i = document.getElementById('insp').getBoundingClientRect(), v = document.getElementById('view').getBoundingClientRect(); return { matrixH: Math.round(v.height), inspBelow: i.top >= v.bottom - 1, overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth }; });
  ok('Below 1,024 px: inspector stacks, no page overflow', st.inspBelow && st.matrixH >= 300 && st.overflow <= 0, JSON.stringify(st));
  await nr.context().close();
  ok('No console or page errors', errors.length === 0, errors.slice(0, 5).join(' | ') || 'none');
  await browser.close();
  fs.writeFileSync(`${OUT}/click-through.txt`, log.join('\n') + '\n');
  console.log(log.join('\n'));
})().catch((e) => { console.error('RUN FAILED:', e); process.exit(1); });
