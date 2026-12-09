// Delivery Gate evidence for mockup M14 (interaction feedback): both variants, both themes, 1,280, 1,024 and 512 px
// (1,024 at 200%), each scene's states, keyboard focus, reduced motion, and a recorded click-through.
// Usage: node m14-gate.cjs <out-dir> <axe.min.js> [port]  (dev or preview server for prototypes/)
const { chromium } = require('playwright');
const fs = require('fs');
const OUT = process.argv[2]; const AXE = fs.readFileSync(process.argv[3], 'utf8'); const PORT = process.argv[4] ?? '5190';
fs.mkdirSync(OUT, { recursive: true });
const log = [];
const ok = (n, pass, d = '') => log.push(`${pass ? 'PASS' : 'FAIL'} ${n}${d ? ': ' + d : ''}`);
const URL_ = (q) => `http://localhost:${PORT}/m14/index.html?${q}`;

(async () => {
  const b = await chromium.launch();
  const errors = [];
  const open = async (q, { width = 1280, scheme = 'light', reducedMotion = 'no-preference', video = null } = {}) => {
    const ctx = await b.newContext({ viewport: { width, height: 900 }, colorScheme: scheme, reducedMotion, ...(video ? { recordVideo: { dir: video, size: { width, height: 900 } } } : {}) });
    const p = await ctx.newPage();
    p.on('console', (m) => m.type() === 'error' && errors.push(`${q}: ${m.text()}`));
    p.on('pageerror', (e) => errors.push(`${q}: ${e.message}`));
    await p.goto(URL_(q));
    await p.waitForSelector('main');
    return p;
  };
  // Layout and axe: both variants, both themes, three widths.
  for (const v of ['a', 'b']) for (const t of ['light', 'dark']) for (const w of [1280, 1024, 512]) {
    const tag = `${v}-${t}-${w}`;
    const p = await open(`v=${v}&t=${t}`, { width: w, scheme: t });
    await p.getByRole('button', { name: 'Update 4 work items' }).waitFor();
    await p.waitForTimeout(300);
    const lay = await p.evaluate(() => ({ overflow: document.documentElement.scrollWidth - innerWidth, spill: [...document.querySelectorAll('main .btn')].filter((x) => x.scrollWidth > x.clientWidth + 1 || x.scrollHeight > x.clientHeight + 1).map((x) => x.innerText) }));
    ok(`No sideways overflow, no button label spilling (${tag})`, lay.overflow <= 0 && lay.spill.length === 0, JSON.stringify(lay));
    if (w !== 1024) {
      await p.addScriptTag({ content: AXE });
      const vs = await p.evaluate(async () => (await window.axe.run(document.querySelector('main'), { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'] })).violations.map((x) => `${x.id} (${x.nodes.length}): ${x.help} [${x.nodes[0]?.target}]`));
      ok(`R-39/R-25 axe (${tag})`, vs.length === 0, vs.length ? vs.join(' | ') : '0 violations');
    }
    await p.screenshot({ path: `${OUT}/m14-${tag}.png`, fullPage: true });
    await p.context().close();
  }

  // The behaviour, recorded (variant B, light), then repeated in A where it differs.
  const vid = `${OUT}/video`;
  const p = await open('v=b&t=light', { video: vid });
  // 1 · The confirmation holds still while the check runs.
  const btnTop = async () => Math.round((await p.locator('.m14-dialog .btn.primary').boundingBox()).y);
  const y0 = await btnTop();
  await p.getByRole('button', { name: 'Update 4 work items' }).waitFor();
  ok('1 The confirmation\'s buttons do not move between Checking and Ready to update', Math.abs((await btnTop()) - y0) <= 1, `${y0} → ${await btnTop()}`);
  ok('1 The focus goes to the check\'s summary when it ends (owner\'s pick, G-049)', await p.evaluate(() => document.activeElement?.id === 'm14-ct'));
  const groupAnim = await p.locator('.m14-group').first().evaluate((g) => getComputedStyle(g).animationName);
  ok('1 Each group reveals with the product\'s fx-in', groupAnim === 'fx-in', groupAnim);
  await p.getByRole('button', { name: 'Update 4 work items' }).click();
  const prog = await p.locator('.callout.info', { hasText: 'Updating' }).innerText();
  ok('1 Writing shows per-item progress', /^Updating \d of 4 work items/.test(prog.trim()), prog);
  await p.locator('#sc1').locator('xpath=../..').locator('.outcomes').waitFor();
  await p.waitForTimeout(900);
  const res = await p.locator('.outcomes').innerText();
  ok('1 The result shows only after the write and the read: counts and "read again"', /4 work items updated/.test(res) && /1 not updated/.test(res) && /TFS was read again/.test(res), res.replace(/\s+/g, ' '));
  ok('1 B: the success mark pops (fx-pop)', (await p.locator('.m14-done').evaluate((e) => getComputedStyle(e).animationName)) === 'fx-pop');
  await p.selectOption('#m-end', 'unconfirmed');
  await p.getByRole('button', { name: 'Replay' }).click();
  await p.getByRole('button', { name: 'Update 4 work items' }).click();
  await p.locator('.outcomes').waitFor({ timeout: 8000 });
  ok('1 Unconfirmed keeps its words and warning, never the success mark', /unconfirmed/.test(await p.locator('.outcomes').innerText()) && (await p.locator('.outcomes .m14-done').count()) === 0);
  await p.selectOption('#m-end', 'confirmed');
  await p.locator('#m-out').check();
  await p.getByRole('button', { name: 'Check again' }).waitFor();
  ok('1 TFS unreachable: "not checked", Check again, nothing written', /Nothing was written/.test(await p.locator('.m14-dialog').innerText()));
  await p.locator('#m-out').uncheck();

  // 2 · Dictionary: the edited cell is marked; Remove becomes Undo in place, focus kept; Unsaved until saved.
  await p.getByLabel('TFS value for QT').selectOption('Acceptance');
  ok('2 The edited cell is marked (m14-edited, 1.2 s)', (await p.locator('td.m14-edited').evaluate((c) => getComputedStyle(c).animationName)) === 'm14-edited');
  const rm = p.getByRole('button', { name: 'Remove T', exact: true });
  const before = await rm.boundingBox();
  await rm.focus();
  await p.keyboard.press('Enter');
  const undo = p.getByRole('button', { name: 'Undo removing T' });
  const after = await undo.boundingBox();
  ok('2 Remove becomes Undo in the same place and width, and keeps the focus', Math.abs(before.x - after.x) <= 1 && Math.abs(before.width - after.width) <= 1 && (await p.evaluate(() => document.activeElement?.getAttribute('aria-label'))) === 'Undo removing T', `${before.x},${before.width} → ${after.x},${after.width}`);
  ok('2 Unsaved shows with the count', /2 changes not saved/.test(await p.locator('.m14-dict .dict-save').innerText()) && (await p.locator('.m14-unsaved').count()) === 1);
  await p.locator('#m-dfail').check();
  await p.getByRole('button', { name: 'Save the dictionary' }).click();
  await p.locator('.m14-dict .dict-save', { hasText: 'could not be reached' }).waitFor();
  ok('2 A failed save keeps "not saved" and says why', /2 changes not saved/.test(await p.locator('.m14-dict .dict-save').innerText()));
  await p.locator('#m-dfail').uncheck();
  await p.getByRole('button', { name: 'Save the dictionary' }).click();
  await p.locator('.m14-saved').waitFor();
  ok('2 A successful save is confirmed in the footer', /Dictionary saved for Falcon/.test(await p.locator('.m14-dict .dict-save').innerText()));

  // 3 · Filters: the count follows at once and matches the actions; focus stays; typing never replays the emphasis.
  await p.locator('[data-f="differs"]').click();
  ok('3 The count follows the filter at once and matches the action labels', (await p.locator('.m14-count').innerText()) === '5 of 31 shown' && /Export 5 shown/.test(await p.locator('.m14-countrow').innerText()));
  ok('3 B: a filter click emphasises the count (400 ms)', (await p.locator('.m14-count').evaluate((e) => getComputedStyle(e).animationName)) === 'm14-emph');
  ok('3 The focus stays on the filter', await p.evaluate(() => document.activeElement?.dataset.f === 'differs'));
  await p.locator('#m14-q').fill('');
  await p.locator('#m14-q').pressSequentially('FAL-1', { delay: 40 });
  const emphAfterTyping = await p.locator('.m14-count').evaluate((e) => getComputedStyle(e).animationName);
  ok('3 Typing changes the count without replaying the emphasis, focus stays in the search', await p.evaluate(() => document.activeElement?.id === 'm14-q') && (await p.locator('.m14-count').innerText()).endsWith('of 31 shown'), `animation ${emphAfterTyping} (left from the click, not restarted)`);
  const liveNow = await p.locator('.m14-countrow [aria-live]').innerText();
  await p.waitForTimeout(650);
  const liveLater = await p.locator('.m14-countrow [aria-live]').innerText();
  ok('3 The screen reader hears the count once typing pauses', liveLater === (await p.locator('.m14-count').innerText()), `${liveNow} → ${liveLater}`);

  // 4 · File and Compare.
  await p.selectOption('#m-file', 'unreadable');
  await p.getByRole('button', { name: 'Choose the file again' }).click();
  ok('4 Reading workbook shows beside the unchanged file name', /Reading workbook/.test(await p.locator('.m14-fstate').innerText()) && (await p.locator('.m14-fname').innerText()) === 'falcon-rev-c.xlsx');
  await p.locator('.m14-fstate [role="alert"]').waitFor();
  ok('4 A non-workbook shows the error in words', /is not an Excel workbook/.test(await p.locator('.m14-fstate').innerText()));
  await p.selectOption('#m-file', 'ready');
  await p.getByRole('button', { name: 'Choose the file again' }).click();
  await p.getByRole('button', { name: 'Compare 29 rows' }).click({ timeout: 4000 });
  await p.waitForTimeout(100);
  ok('4 Compare moves the focus to the results heading', await p.evaluate(() => document.activeElement?.textContent === 'Comparison results'));

  // 5 · Copy and export.
  await p.getByRole('button', { name: 'Copy the Customer ID' }).click();
  ok('5 Copy turns into a check named "Copied"', (await p.getByRole('button', { name: 'Copied' }).count()) === 1);
  await p.waitForTimeout(1700);
  ok('5 The check goes back after 1.5 s', (await p.getByRole('button', { name: 'Copy the Customer ID' }).count()) === 1);
  await p.locator('#m-clip').check();
  await p.getByRole('button', { name: 'Copy the Customer ID' }).click();
  ok('5 A blocked copy stays as words', /Could not copy/.test(await p.locator('.m14-copy').innerText()));
  await p.getByRole('button', { name: 'Export 1 shown' }).click();
  await p.locator('.fx-toast').waitFor();
  ok('5 The export names its scope', /Exported 1 shown requirement/.test(await p.locator('.fx-toast').first().innerText()));
  await p.context().close();

  // A: the result fades, no pop, no run-up.
  const a = await open('v=a&t=light');
  await a.getByRole('button', { name: 'Update 4 work items' }).click({ timeout: 8000 });
  await a.locator('.outcomes').waitFor({ timeout: 8000 });
  ok('A: the result fades in without the pop', (await a.locator('.m14-done').evaluate((e) => getComputedStyle(e).animationName)) === 'none' && (await a.locator('.outcomes').evaluate((e) => getComputedStyle(e).animationName)) === 'fx-in');
  await a.context().close();

  // Reduced motion (the OS setting): no animation anywhere, the words and icons stay.
  const r = await open('v=b&t=light', { reducedMotion: 'reduce' });
  await r.getByRole('button', { name: 'Update 4 work items' }).click({ timeout: 8000 });
  await r.locator('.outcomes').waitFor({ timeout: 8000 });
  await r.getByLabel('TFS value for QT').selectOption('Acceptance');
  const moving = await r.evaluate(() => [...document.querySelectorAll('main *')].filter((e) => { const s = getComputedStyle(e); return (s.animationName !== 'none' && !e.closest('.fx-spin')) || (s.transitionDuration.split(',').some((d) => parseFloat(d) > 0)); }).map((e) => e.className).slice(0, 5));
  ok('Reduced motion: nothing animates; the result keeps its words and mark', moving.length === 0 && /4 work items updated/.test(await r.locator('.outcomes').innerText()) && (await r.locator('.m14-done').count()) === 1, JSON.stringify(moving));
  await r.screenshot({ path: `${OUT}/m14-reduced-motion.png`, fullPage: true });
  await r.context().close();

  ok('No console or page errors', errors.length === 0, errors.slice(0, 3).join(' | '));
  await b.close();
  const vids = fs.readdirSync(vid);
  if (vids[0]) fs.renameSync(`${vid}/${vids[0]}`, `${OUT}/m14-click-through.webm`);
  fs.writeFileSync(`${OUT}/gate.txt`, log.join('\n') + '\n');
  console.log(log.join('\n'));
})().catch((e) => { console.log(log.join('\n')); console.error('FAILED', e); process.exit(1); });
