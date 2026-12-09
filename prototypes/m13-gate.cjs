// Delivery Gate evidence for mockup M13 (VCD-07): the sign-in in the workspace's look, three directions, every state,
// both themes, at 1,440 and 1,024 px and at 200% zoom (512 CSS px).
// Usage: node m13-gate.cjs <out-dir> <axe.min.js> [port]  (dev or preview server for prototypes/)
const { chromium } = require('playwright');
const fs = require('fs');
const OUT = process.argv[2]; const AXE = fs.readFileSync(process.argv[3], 'utf8'); const PORT = process.argv[4] ?? '5190';
fs.mkdirSync(OUT, { recursive: true });
const log = [];
const ok = (n, pass, d = '') => log.push(`${pass ? 'PASS' : 'FAIL'} ${n}${d ? ': ' + d : ''}`);

(async () => {
  const b = await chromium.launch();
  const errors = [];
  for (const t of ['light', 'dark']) for (const d of ['a', 'b', 'c']) for (const s of ['empty', 'error', 'connecting', 'project']) for (const w of [1440, 1024, 512]) {
    const tag = `${d}-${s}-${t}-${w}`;
    const p = await (await b.newContext({ viewport: { width: w, height: 900 }, colorScheme: t, reducedMotion: 'reduce' })).newPage();
    p.on('console', (m) => m.type() === 'error' && errors.push(`${tag}: ${m.text()}`));
    p.on('pageerror', (e) => errors.push(`${tag}: ${e.message}`));
    await p.goto(`http://localhost:${PORT}/m13/index.html?d=${d}&s=${s}&t=${t}`);
    await p.waitForSelector('main');
    await p.waitForTimeout(150);
    const lay = await p.evaluate(() => ({
      overflow: document.documentElement.scrollWidth - innerWidth,
      spill: [...document.querySelectorAll('main .btn')].filter((x) => x.scrollWidth > x.clientWidth + 1 || x.scrollHeight > x.clientHeight + 1).map((x) => x.innerText),
      font: getComputedStyle(document.querySelector('main h1')).fontFamily.split(',')[0],
      bg: getComputedStyle(document.querySelector('.m13-card')).backgroundColor,
    }));
    ok(`No sideways overflow, no button label spilling (${tag})`, lay.overflow <= 0 && lay.spill.length === 0, JSON.stringify(lay));
    if (w === 1440) {
      ok(`Manrope and the theme's surface (${tag})`, lay.font.includes('Manrope') && (t === 'dark' ? lay.bg === 'rgb(17, 17, 19)' : lay.bg === 'rgb(252, 252, 253)'), `${lay.font} ${lay.bg}`);
      await p.addScriptTag({ content: AXE });
      const v = await p.evaluate(async () => (await window.axe.run(document.querySelector('main'), { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'] })).violations.map((x) => `${x.id} (${x.nodes.length}): ${x.help} [${x.nodes[0]?.target}]`));
      ok(`R-39/R-25 axe (${tag})`, v.length === 0, v.length ? v.join(' | ') : '0 violations');
    }
    if (s === 'error' || s === 'empty') await p.screenshot({ path: `${OUT}/${tag}.png`, fullPage: true });
    await p.context().close();
  }
  // Keyboard: Tab order follows the fields, and the focus ring is the workspace's.
  const p = await (await b.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
  await p.goto(`http://localhost:${PORT}/m13/index.html?d=a&s=error&t=light`);
  await p.locator('#a-org').focus();
  const order = [];
  for (let i = 0; i < 4; i++) { order.push(await p.evaluate(() => document.activeElement.id)); await p.keyboard.press('Tab'); }
  ok('Tab goes URL, token, relay, Remember me', order.join(',') === 'a-org,a-pat,a-relay,a-rem', order.join(','));
  await p.keyboard.press('Shift+Tab');
  const ring = await p.evaluate(() => getComputedStyle(document.activeElement).outlineStyle + ' ' + getComputedStyle(document.activeElement).outlineWidth);
  ok('The focus ring is the workspace\'s (2 px solid)', ring === 'solid 2px', ring);
  ok('The refused token names the field: aria-invalid and the error read with it', (await p.getAttribute('#a-pat', 'aria-invalid')) === 'true' && (await p.getAttribute('#a-pat', 'aria-describedby')).includes('a-err'));
  await p.goto(`http://localhost:${PORT}/m13/index.html?d=all&s=empty&t=light`);
  await p.screenshot({ path: `${OUT}/all-empty-light.png`, fullPage: true });
  await p.goto(`http://localhost:${PORT}/m13/index.html?d=all&s=error&t=dark`);
  await p.screenshot({ path: `${OUT}/all-error-dark.png`, fullPage: true });
  await p.goto(`http://localhost:${PORT}/m13/index.html?d=all&s=project&t=light`);
  await p.screenshot({ path: `${OUT}/all-project-light.png`, fullPage: true });
  ok('No console or page errors', errors.length === 0, errors.slice(0, 3).join(' | '));
  await b.close();
  fs.writeFileSync(`${OUT}/gate.txt`, log.join('\n') + '\n');
  console.log(log.join('\n'));
})();
