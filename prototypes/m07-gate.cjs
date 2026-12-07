// Delivery Gate evidence for mockup M07 (G-029): the dictionary screen, options A, B and C.
// Usage: node m07-gate.cjs <out-dir>  (build served on :5190)
const { chromium } = require('playwright');
const fs = require('fs');
const AXE = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
const OUT = process.argv[2];
fs.mkdirSync(OUT, { recursive: true });
const log = [];
const ok = (n, pass, d = '') => log.push(`${pass ? 'PASS' : 'FAIL'} ${n}${d ? ': ' + d : ''}`);
(async () => {
  const b = await chromium.launch();
  const errors = [];
  const open = async (o, { scheme = 'light', width = 1440 } = {}) => {
    const p = await (await b.newContext({ viewport: { width, height: 900 }, colorScheme: scheme })).newPage();
    p.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    p.on('pageerror', (e) => errors.push(e.message));
    await p.goto(`http://localhost:5190/m07/index.html?o=${o}`);
    await p.waitForSelector('.brandbar');
    return p;
  };
  const settle = async (p) => {
    await p.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running' || a.effect?.getTiming().iterations === Infinity), null, { timeout: 5000 }).catch(() => undefined);
    await p.waitForTimeout(150);
  };
  const axe = async (p, label) => {
    await settle(p);
    await p.addScriptTag({ content: AXE });
    const v = await p.evaluate(async () => (await window.axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa', 'best-practice'] })).violations.map((x) => `${x.id} (${x.nodes.length}): ${x.help} [${x.nodes[0]?.target}]`));
    ok(`R-39/R-25 axe ${label}`, v.length === 0, v.length ? v.join(' | ') : '0 violations');
  };
  // Brings the dictionary editor on screen in each option.
  const reveal = async (p, o) => {
    if (o === 'a') await p.getByRole('button', { name: /^Dictionary · / }).click();
    if (o === 'b') await p.getByRole('button', { name: /All saved pairs/ }).click();
    if (o === 'c') await p.getByRole('button', { name: /^Dictionary/ }).first().click();
    await p.waitForSelector('.m7-dict');
  };
  const overflow = (p) => p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

  for (const o of ['a', 'b', 'c']) {
    for (const scheme of ['light', 'dark']) {
      const p = await open(o, { scheme });
      await reveal(p, o);
      await axe(p, `option ${o.toUpperCase()} ${scheme}`);
      await p.screenshot({ path: `${OUT}/m07-${o}-${scheme}-1440.png` });
      await p.context().close();
    }
    const n = await open(o, { width: 1024 });
    await reveal(n, o);
    await settle(n);
    ok(`R-03 option ${o.toUpperCase()} at 1,024 px: no horizontal overflow`, (await overflow(n)) <= 0, `${await overflow(n)} px`);
    await n.screenshot({ path: `${OUT}/m07-${o}-light-1024.png` });
    await n.context().close();
  }

  // The editor's behavior (the same component in every option), checked in C.
  const p = await open('c');
  await reveal(p, 'c');
  const rt = 'Microsoft.VSTS.CMMI.RequirementType';
  ok('Every saved pair is listed, also those the current file does not use', (await p.locator('.m7-field').first().locator('tbody tr').count()) === 8 && (await p.locator('.m7-field').first().textContent()).includes('not in this file'));
  ok('A code the file uses without a pair stands out first', (await p.locator('.m7-field').first().locator('tbody tr').first().textContent()).includes('2 rows, not paired'));
  await p.selectOption('[aria-label="TFS value for F in Requirement Type"]', 'Feature');
  ok('Changing a pair counts as an unsaved change', (await p.locator('.m7-save').textContent()).includes('1 change not saved'));
  await p.getByRole('button', { name: 'Remove I → Interface' }).click();
  ok('Remove marks the pair and offers Undo', await p.getByRole('button', { name: 'Undo removing I → Interface' }).isVisible() && (await p.locator('.m7-save').textContent()).includes('2 changes not saved'));
  await p.getByRole('button', { name: 'Undo removing I → Interface' }).click();
  ok('Undo brings it back', (await p.locator('.m7-save').textContent()).includes('1 change not saved'));
  const code = p.getByLabel('New customer code for Requirement Type');
  await code.fill('F');
  await p.getByLabel('Its TFS value').first().selectOption('Functional');
  await p.getByRole('button', { name: 'Add pair' }).first().click();
  ok('A code already paired is refused with where to change it', (await p.locator('.m7-add [role="alert"]').first().textContent()).startsWith('F is already paired with Feature'));
  await code.fill('Perf.');
  await p.getByLabel('Its TFS value').first().selectOption('Performance');
  await p.getByRole('button', { name: 'Add pair' }).first().click();
  ok('A new pair is added to the list', (await p.locator('.m7-field').first().textContent()).includes('Perf.'));
  await p.fill('#dict-q', 'qualif');
  ok('Search finds TFS values too', (await p.locator('.m7-field').count()) === 1 && (await p.locator('.m7-field').textContent()).includes('QT'));
  await p.fill('#dict-q', 'nothing like this');
  ok('No match has a way back', await p.getByRole('button', { name: 'Clear the search' }).isVisible());
  await p.getByRole('button', { name: 'Clear the search' }).click();
  await p.getByRole('button', { name: 'Save the dictionary' }).click();
  ok('Save confirms and clears the changes', (await p.locator('.fx-toast').textContent()).includes('Dictionary saved for Orion') && (await p.locator('.m7-save').textContent()).includes('All changes saved'));
  await p.context().close();

  // Option A: the drawer is a modal dialog; Escape closes it and returns focus.
  const a = await open('a');
  await reveal(a, 'a');
  ok('Option A: the drawer is a modal dialog', await a.locator('dialog.m7-drawer').evaluate((d) => d.open && d.matches(':modal')));
  await a.keyboard.press('Escape');
  await a.waitForTimeout(200);
  ok('Option A: Escape closes it and focus returns to the button', (await a.locator('dialog.m7-drawer').count()) === 0 && /^Dictionary · /.test(await a.evaluate(() => document.activeElement?.textContent ?? '')));
  await a.context().close();

  ok('No console or page errors', errors.length === 0, errors.slice(0, 3).join(' | '));
  await b.close();
  fs.writeFileSync(`${OUT}/click-through.txt`, log.join('\n') + '\n');
  console.log(log.join('\n'));
})().catch((e) => { console.error('GATE FAILED', e); process.exit(1); });
