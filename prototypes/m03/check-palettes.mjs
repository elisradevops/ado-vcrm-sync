// Contrast check of every palette's working pairs, light and dark (R-25).
// Text pairs need 4.5:1; non-text marks and state indicators need 3:1.
import { PALETTES, tokens, contrast } from './make-palettes.mjs';

const TEXT = [
  ['--ink', '--surface'], ['--ink-2', '--surface'], ['--ink-2', '--surface-2'], ['--ink', '--canvas'],
  ['--accent-ink', '--surface'], ['--accent-ink', '--t-orphan'], ['--accent-ink', '--tfs-side'], ['--ink-2', '--cust-side'],
  ['--neg-ink', '--t-differs'], ['--neg-ink', '--surface'], ['--del-ink', '--del-bg'], ['--add-ink', '--add-bg'],
  ['--warn', '--t-warn'], ['--warn', '--surface'], ['--warn', '--warn-bg'], ['--ink', '--t-warn'], ['--ink-2', '--t-differs'],
  ['--on-brand', '--brand'], ['--on-differs', '--differs'], ['--ink', '--select'], ['--ink-2', '--select'],
  ['--orphan', '--surface'], ['--orphan', '--canvas'], ['--orphan', '--t-orphan'], ['--tfs-accent', '--tfs-side'], ['--tfs-accent', '--tfs-tint'], ['--cust-accent', '--cust-side'], ['--cust-accent', '--cust-tint'],
  ['--band-ink', '--band-bg'], ['--band-ink-2', '--band-bg'], ['--band-ink-2', '--band-press'], ['--b-differs', '--band-bg'], ['--b-orphan', '--band-bg'], ['--b-warn', '--band-bg'],
];
const NONTEXT = [['--focus', '--surface'], ['--brand-strong', '--surface'], ['--warn-edge', '--surface'], ['--b-brand', '--band-bg'], ['--b-brand', '--band-press'], ['--differs', '--surface'], ['--orphan', '--surface']];
let fails = 0;
for (const [id, p] of Object.entries(PALETTES)) for (const dark of [false, true]) {
  const t = tokens(p, dark);
  const low = [];
  let min = 99;
  for (const [need, pairs] of [[4.5, TEXT], [3, NONTEXT]]) for (const [f, b] of pairs) {
    const r = contrast(t[f], t[b]);
    min = Math.min(min, r);
    if (r < need) low.push(`${f} on ${b} ${r.toFixed(2)} < ${need}`);
  }
  fails += low.length;
  console.log(`${id} ${p.name.padEnd(16)} ${dark ? 'dark ' : 'light'}  ${TEXT.length + NONTEXT.length} pairs, lowest ${min.toFixed(2)}:1  ${low.length ? 'FAIL: ' + low.join('; ') : 'all pass'}`);
}
process.exit(fails ? 1 : 0);
