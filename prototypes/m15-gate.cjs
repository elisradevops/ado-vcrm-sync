// Delivery Gate evidence for mockup M15 (the visual part of the fix spec on 0.1.1): Now, A and B, both themes, at
// 1,600 and 1,250 px, 1,250 px at 125% zoom (1,000 CSS px), and the stacked 512 px; each scene's behaviour, keyboard,
// and a recorded click-through. Usage: node m15-gate.cjs <out-dir> <axe.min.js> [port]  (dev or preview server)
const { chromium } = require('playwright');
const fs = require('fs');
const OUT = process.argv[2]; const AXE = fs.readFileSync(process.argv[3], 'utf8'); const PORT = process.argv[4] ?? '5190';
fs.mkdirSync(OUT, { recursive: true });
const log = [];
const ok = (n, pass, d = '') => log.push(`${pass ? 'PASS' : 'FAIL'} ${n}${d ? ': ' + d : ''}`);
const URL_ = (q) => `http://localhost:${PORT}/m15/index.html?${q}`;
const WIDTHS = [['1600', 1600, 1], ['1250', 1250, 1], ['1250at125', 1000, 1.25], ['512', 512, 1]];

(async () => {
  const b = await chromium.launch();
  const errors = [];
  const open = async (q, { width = 1250, scale = 1, scheme = 'light', video = null } = {}) => {
    const ctx = await b.newContext({ viewport: { width, height: 900 }, deviceScaleFactor: scale, colorScheme: scheme, ...(video ? { recordVideo: { dir: video, size: { width, height: 900 } } } : {}) });
    const p = await ctx.newPage();
    p.on('console', (m) => m.type() === 'error' && errors.push(`${q}: ${m.text()}`));
    p.on('pageerror', (e) => errors.push(`${q}: ${e.message}`));
    await p.goto(URL_(q));
    await p.waitForSelector('main');
    return p;
  };

  // Layout and axe: Now, A and B; both themes; four widths.
  for (const v of ['now', 'a', 'b']) for (const t of ['light', 'dark']) for (const [tag0, w, scale] of WIDTHS) {
    const tag = `${v}-${t}-${tag0}`;
    const p = await open(`v=${v}&t=${t}`, { width: w, scale, scheme: t });
    await p.waitForTimeout(250);
    const lay = await p.evaluate(() => ({ overflow: document.documentElement.scrollWidth - innerWidth, spill: [...document.querySelectorAll('main .btn')].filter((x) => x.offsetParent && (x.scrollWidth > x.clientWidth + 1)).map((x) => x.innerText) }));
    if (v !== 'now') ok(`No sideways page overflow, no button label spilling (${tag})`, lay.overflow <= 0 && lay.spill.length === 0, JSON.stringify(lay));
    if (v !== 'now' && tag0 !== '1600') {
      await p.addScriptTag({ content: AXE });
      const vs = await p.evaluate(async () => (await window.axe.run(document.querySelector('main'), { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'] })).violations.map((x) => `${x.id} (${x.nodes.length}): ${x.help} [${x.nodes[0]?.target}]`));
      ok(`R-39/R-25 axe (${tag})`, vs.length === 0, vs.length ? vs.join(' | ') : '0 violations');
    }
    await p.screenshot({ path: `${OUT}/m15-${tag}.png`, fullPage: true });
    await p.context().close();
  }

  // 1 · The query list at each width: as wide as it needs, inside the window, names whole; keyboard intact.
  for (const [tag0, w, scale] of WIDTHS) {
    for (const v of ['now', 'a']) {
      const p = await open(`v=${v}&t=light`, { width: w, scale });
      await p.locator('#scene-1 #query-ref').click();
      await p.waitForSelector('#scene-1 .qp-list li');
      await p.waitForTimeout(300);
      const m = await p.evaluate(() => {
        const list = document.querySelector('#scene-1 .qp-list'); const r = list.getBoundingClientRect();
        const cut = [...list.querySelectorAll('.qp-name, .qp-folder')].filter((e) => e.scrollWidth > e.clientWidth + 1).length;
        return { width: Math.round(r.width), left: Math.round(r.left), right: Math.round(r.right), vw: innerWidth, cut, placeholder: document.querySelector('#scene-1 #query-ref').placeholder, phCut: (() => { const i = document.querySelector('#scene-1 #query-ref'); const c = document.createElement('canvas').getContext('2d'); c.font = getComputedStyle(i).font; return c.measureText(i.placeholder).width > i.clientWidth - 40; })() };
      });
      if (v === 'a') {
        ok(`1 The list stays inside the window and shows every name and folder whole (${tag0})`, m.left >= 0 && m.right <= m.vw && m.cut === 0, JSON.stringify(m));
        ok(`1 The placeholder shows whole (${tag0})`, !m.phCut, m.placeholder);
        await p.screenshot({ path: `${OUT}/m15-query-list-${tag0}.png` });
        if (tag0 === '1250') {
          await p.keyboard.press('ArrowDown'); await p.keyboard.press('ArrowDown'); await p.keyboard.press('Enter');
          ok('1 Arrows and Enter still choose a query (the real picker)', (await p.inputValue('#scene-1 #query-ref')).endsWith('rev C, open items'));
        }
      } else { await p.screenshot({ path: `${OUT}/m15-query-list-now-${tag0}.png` }); log.push(`INFO 1 Now (${tag0}): list ${m.width} px, ${m.cut} names or folders cut`); }
      await p.context().close();
    }
  }

  // The behaviour, recorded (light, 1,250 px).
  const vid = `${OUT}/video`;
  const p = await open('v=a&t=light', { video: vid });
  // 2 · Cards: one column, equal heights.
  for (const v of ['a', 'b']) {
    await p.locator('#scene-2 .m15-views button', { hasText: v === 'a' ? 'A ·' : 'B ·' }).click();
    const c = await p.evaluate(() => {
      const cards = [...document.querySelectorAll('#scene-2 .step')].map((s) => s.getBoundingClientRect().height);
      const x = (sel) => Math.round(document.querySelector(`#scene-2 ${sel}`).getBoundingClientRect().left);
      return { heights: cards.map(Math.round), seg: x('.seg[aria-label="Where the customer file comes from"]'), drop: x('.drop'), note: x('.ai-before'), title: x('.step:nth-child(2) .step-title h2'), icon: x('.step:nth-child(2) .step-title .step-icon') };
    });
    ok(`2${v.toUpperCase()} The tabs, the drop zone and the note share one left edge`, c.seg === c.drop && c.drop === c.note, JSON.stringify(c));
    ok(`2${v.toUpperCase()} The column is at the ${v === 'a' ? 'heading icon' : 'heading text'}`, v === 'a' ? c.drop === c.icon : Math.abs(c.drop - c.title) <= 1, JSON.stringify(c));
    ok(`2${v.toUpperCase()} The two cards have the same height`, c.heights[0] === c.heights[1], JSON.stringify(c.heights));
  }
  await p.locator('#scene-2 .seg button', { hasText: 'SharePoint' }).click();
  ok('2 The source tabs still switch the body', (await p.locator('#m15-sp').count()) === 1);
  // 3 · The worksheet: none chosen; choosing names it; Change asks again.
  for (const v of ['a', 'b']) {
    await p.locator('#scene-3 .m15-views button', { hasText: v === 'a' ? 'A ·' : 'B ·' }).click();
    if (v === 'a') {
      ok('3A No worksheet is chosen at first', (await p.inputValue('#m15-sheet-a')) === '' && (await p.locator('#m15-sheet-a option').allTextContents()).join('|') === 'Choose a worksheet|Sample cover|Sample requirements|Sample legend (hidden)');
      await p.selectOption('#m15-sheet-a', 'Sample requirements');
    } else {
      ok('3B No sheet is checked at first; hidden is a tag; sizes shown', (await p.locator('#scene-3 input[type=radio]:checked').count()) === 0 && (await p.locator('#scene-3 .m15-sheet').nth(2).textContent()).includes('Hidden'));
      await p.locator('#scene-3 .m15-sheet').nth(1).click();
    }
    ok(`3${v.toUpperCase()} The chosen sheet is named beside the file, with Change sheet`, (await p.locator('#scene-3 .m15-fileline').textContent()).includes('sheet Sample requirements') && (await p.locator('#scene-3').getByRole('button', { name: 'Change sheet' }).count()) === 1);
    await p.locator('#scene-3').getByRole('button', { name: 'Change sheet' }).click();
  }
  // 4 · The AI panel: counts match the rows; amber only on what needs review; reasons folded, checks visible.
  for (const v of ['a', 'b']) {
    await p.locator('#scene-4 .m15-views button', { hasText: v === 'a' ? 'A ·' : 'B ·' }).click();
    const a = await p.evaluate(() => {
      const rows = [...document.querySelectorAll('#scene-4 tbody tr')];
      const stateText = rows.map((r) => r.querySelector('.m15-state').textContent);
      const warnRows = rows.filter((r) => r.classList.contains('m15-attn')).map((r) => r.querySelector('.m15-state').textContent);
      return { sum: document.querySelector('#scene-4 .m15-ai-line p').textContent, applied: stateText.filter((t) => t === 'Applied').length, review: stateText.filter((t) => t === 'Needs your review').length, warnRows, first: stateText[0], foldedReasons: rows.every((r) => !r.querySelector('details').open), checksShown: rows.filter((r) => r.querySelector('.m15-check')).length };
    });
    ok(`4${v.toUpperCase()} The summary's counts are the table's`, a.sum.includes(`${a.applied} pairs applied`) && a.sum.includes(`${a.review} need your review`), JSON.stringify(a));
    ok(`4${v.toUpperCase()} Warning styling only on rows that need review; they come first`, a.warnRows.every((t) => t === 'Needs your review') && a.warnRows.length === a.review && a.first === 'Needs your review');
    ok(`4${v.toUpperCase()} AI's reasons are folded, the app's checks are visible`, a.foldedReasons && a.checksShown === 3);
  }
  ok('4B "Needs your review" is never folded: a plain section, not a details', (await p.locator('#scene-4 section.m15-group.review').count()) === 1 && (await p.locator('#scene-4 details.m15-group.review').count()) === 0);
  // 5 · Codes: counts add up to the rows; accept, reject; accept all only the proposed.
  for (const v of ['a', 'b']) {
    await p.locator('#scene-5 .m15-views button', { hasText: v === 'a' ? 'A ·' : 'B ·' }).click();
    const sum = async () => (await p.locator('#scene-5 .m15-codes-sum p').first().textContent()).replace(/\s+/g, ' ');
    ok(`5${v.toUpperCase()} The counts add up to the values listed`, (await sum()).includes('7 values') && (await sum()).includes('2 accepted') && (await sum()).includes('3 proposed') && (await sum()).includes('2 unresolved'), await sum());
    if (v === 'a') {
      await p.locator('#scene-5 tr', { hasText: 'STG-A' }).getByRole('button', { name: 'Reject' }).click();
      ok('5A Reject leaves the code Unresolved with a value to choose', (await p.locator('#scene-5 tr', { hasText: 'STG-A' }).locator('select').count()) === 1 && (await sum()).includes('3 unresolved'), await sum());
      await p.locator('#scene-5').getByRole('button', { name: /Accept all 2 proposed/ }).click();
      ok('5A Accept all takes only the proposed rows', (await sum()).includes('4 accepted') && (await sum()).includes('0 proposed') && (await sum()).includes('3 unresolved'), await sum());
      await p.locator('#scene-5 tr', { hasText: 'T-X' }).locator('select').selectOption('METHOD-A');
      ok('5A Choosing a value resolves the code', (await sum()).includes('5 accepted') && (await sum()).includes('2 unresolved'), await sum());
    } else {
      await p.locator('#scene-5').getByRole('tab', { name: /Cells to read/ }).click();
      ok('5B The cells tab shows the whole cell and its note', (await p.locator('#scene-5 .m15-cell').textContent()) === 'M-B\nSample design review' && (await p.locator('#scene-5 tbody').textContent()).includes('note not compared'));
    }
  }
  // 6 · Counts: units and the sum.
  for (const v of ['a', 'b']) {
    await p.locator('#scene-6 .m15-views button', { hasText: v === 'a' ? 'A ·' : 'B ·' }).click();
    const t = await p.locator('#scene-6').textContent();
    ok(`6${v.toUpperCase()} Each count names its unit and the sum is written out`, t.includes('62 rows') || t.includes('62 file rows') ? t.includes('50 + 8 + 7 + 3') && t.includes('Not in the selected query') : false);
  }
  // Keyboard: every scene switch is reachable and shows focus.
  await p.locator('#scene-1 .m15-views button').first().focus();
  await p.keyboard.press('Tab');
  const ring = await p.evaluate(() => { const s = getComputedStyle(document.activeElement); return s.outlineStyle !== 'none' || s.boxShadow !== 'none'; });
  ok('R-32 Controls are reachable by Tab with a visible focus ring', ring);
  await p.context().close();
  const files = fs.readdirSync(vid);
  if (files[0]) fs.renameSync(`${vid}/${files[0]}`, `${OUT}/m15-click-through.webm`);
  fs.rmSync(vid, { recursive: true, force: true });

  ok('No console or page errors', errors.length === 0, errors.slice(0, 3).join(' | '));
  await b.close();
  fs.writeFileSync(`${OUT}/gate.txt`, log.join('\n') + '\n');
  console.log(log.join('\n'));
})();
