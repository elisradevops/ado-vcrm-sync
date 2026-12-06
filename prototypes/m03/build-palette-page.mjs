// Builds the palette chooser page (screenshots + swatches) for review. Usage:
// node m03/build-palette-page.mjs <shots-dir> <out.html>
import { readFileSync, writeFileSync } from 'node:fs';
import { PALETTES, tokens } from './make-palettes.mjs';

const [shots, out] = process.argv.slice(2);
const img = (f) => `data:image/png;base64,${readFileSync(`${shots}/${f}`).toString('base64')}`;
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const SW = [['--surface', 'Surface'], ['--ink', 'Text'], ['--brand', 'Product'], ['--differs', 'Differs'], ['--add-ink', 'Added'], ['--warn', 'Exception']];
const NOTE = {
  p1: 'Cool slate greys with an indigo product color. Crisp, the kind of palette modern engineering tools use.',
  p2: 'Neutral greys with a clear blue. The closest to Azure DevOps itself, so it blends in most.',
  p3: 'Grey with a hint of purple and a violet product color. Distinctive while staying calm; differences in crimson.',
  p4: 'Grey with a hint of green and a teal product color. The softest of the four; differences in tomato red.',
};
let sections = '';
for (const [id, p] of Object.entries(PALETTES)) {
  const t = tokens(p, false);
  const sw = SW.map(([k, n]) => `<span class="sw"><i style="background:${t[k]}"></i>${n}<code>${t[k]}</code></span>`).join('');
  const fig = (f, cap) => `<figure><img src="${img(f)}" alt="${esc(p.name)}: ${cap}" width="1440" height="860" loading="lazy"><figcaption>${cap}</figcaption></figure>`;
  sections += `<section class="pal" id="${id}" aria-labelledby="h-${id}">
  <div class="head"><h2 id="h-${id}">${id.toUpperCase()} · ${esc(p.name)}</h2><div class="sws">${sw}</div></div>
  <p class="note">${NOTE[id]}</p>
  <div class="main">${fig(`${id}-triage-light.png`, 'Triage board, light')}${fig(`${id}-triage-dark.png`, 'Triage board, dark')}</div>
  <div class="minor">${fig(`${id}-instrument-light.png`, 'Instrument panel, light')}${fig(`${id}-ledger-light.png`, 'Two-sided ledger, light')}</div>
</section>`;
}
const page = `<title>M03 Palette Choice</title>
<style>
/* A plain review page: the screenshots and swatches are the content. */
:root { --bg:#f4f5f7; --surface:#ffffff; --ink:#1c2024; --muted:#5d6370; --line:#d9dce2; }
@media (prefers-color-scheme: dark) { :root:not([data-theme="light"]) { --bg:#111214; --surface:#1a1c1f; --ink:#eceef0; --muted:#a6acb6; --line:#2e3238; color-scheme:dark; } }
:root[data-theme="dark"] { --bg:#111214; --surface:#1a1c1f; --ink:#eceef0; --muted:#a6acb6; --line:#2e3238; color-scheme:dark; }
* { box-sizing:border-box; }
body { background:var(--bg); color:var(--ink); font:15px/1.5 "Segoe UI", system-ui, sans-serif; }
.wrap { max-width:1240px; margin:0 auto; padding-inline:16px; padding-block:24px 48px; display:grid; gap:28px; }
h1 { margin:0; font-size:1.8rem; text-wrap:balance; } h2 { margin:0; font-size:1.2rem; }
p { margin:0; max-width:72ch; } .lede, .note { color:var(--muted); }
nav { display:flex; flex-wrap:wrap; gap:8px; }
nav a { color:var(--ink); text-decoration:none; border:1px solid var(--line); background:var(--surface); border-radius:999px; padding:4px 12px; font-size:.9rem; }
nav a:hover, nav a:focus-visible { border-color:var(--ink); outline:none; }
.pal { background:var(--surface); border:1px solid var(--line); border-radius:10px; padding:16px; display:grid; gap:12px; }
.head { display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:8px 16px; }
.sws { display:flex; flex-wrap:wrap; gap:6px 14px; font-size:.82rem; color:var(--muted); }
.sw { display:inline-flex; align-items:center; gap:6px; }
.sw i { width:18px; height:18px; border-radius:4px; border:1px solid var(--line); display:inline-block; }
.sw code { font-size:.75rem; }
.main, .minor { display:grid; grid-template-columns:repeat(auto-fit, minmax(320px, 1fr)); gap:12px; }
figure { margin:0; display:grid; gap:4px; min-width:0; }
img { width:100%; height:auto; max-width:100%; border:1px solid var(--line); border-radius:6px; display:block; }
figcaption { font-size:.8rem; color:var(--muted); }
</style>
<div class="wrap">
  <header style="display:grid;gap:8px">
    <h1>Pick a palette for VCRM Sync</h1>
    <p class="lede">Four palettes, each one system instead of a mix of unrelated colors: one grey family, one product color, and red, green and amber that only ever mean differs or removed, added, and exception. Built from Radix Colors, an open color system. Every text color passes WCAG AA in light and dark, checked for all 41 working pairs.</p>
    <p class="lede">Shown on the triage board (the most colorful direction) in light and dark, plus the instrument panel and ledger in light, inside a simulated ADO frame. The data is generated example data.</p>
    <nav aria-label="Palettes">${Object.entries(PALETTES).map(([id, p]) => `<a href="#${id}">${id.toUpperCase()} · ${esc(p.name)}</a>`).join('')}</nav>
  </header>
  ${sections}
</div>`;
writeFileSync(out, page);
console.log(Math.round(page.length / 1024), 'KB');
