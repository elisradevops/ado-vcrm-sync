// Mockup M17 only: a prototype of the aligned line diff the details dialog would use (the real one is written with tests
// after the owner's pick). Lines are matched by their comparison form (case and spacing ignored); a matched pair that is not
// character for character the same is "same after rules"; the lines between two matches pair up as changed (words marked by the
// product's word diff) or stand alone on one side.
import { wordDiff, type Part } from '../../web/src/workspace/wordDiff';

export type DiffKind = 'same' | 'rules' | 'changed' | 'left' | 'right';
export interface Side { n: number; text: string; parts?: Part[] }
export interface DiffRow { kind: DiffKind; l?: Side; r?: Side; note?: string }

const key = (s: string) => s.toLowerCase().replace(/\s+/g, ' ').trim();

export function diffLines(a: string, b: string): DiffRow[] {
  const x = a === '' ? [] : a.split(/\r?\n/);
  const y = b === '' ? [] : b.split(/\r?\n/);
  const n = x.length; const m = y.length; const w = m + 1;
  const dp = new Int32Array((n + 1) * w);
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) dp[i * w + j] = key(x[i]) === key(y[j]) ? dp[(i + 1) * w + j + 1] + 1 : Math.max(dp[(i + 1) * w + j], dp[i * w + j + 1]);
  const out: DiffRow[] = [];
  let i = 0; let j = 0;
  // The lines between two matches: each left line pairs with the most similar right line after the last one used (when they share
  // enough words); the rest stand alone. Pairing by likeness, not by position, keeps an inserted line from shifting every pair.
  const words = (s: string) => new Set(key(s).split(/[^\p{L}\p{N}]+/u).filter((t) => t.length > 1));
  const sim = (p: string, q: string) => { const A = words(p); const B = words(q); let c = 0; A.forEach((t) => { if (B.has(t)) c++; }); return A.size + B.size ? (2 * c) / (A.size + B.size) : 0; };
  const flush = (ls: number[], rs: number[]) => {
    let next = 0;
    for (const li of ls) {
      let best = -1; let score = 0.4;
      for (let t = next; t < rs.length; t++) { const v = sim(x[li], y[rs[t]]); if (v >= score) { score = v; best = t; } }
      if (best < 0) { out.push({ kind: 'left', l: { n: li + 1, text: x[li] } }); continue; }
      for (; next < best; next++) out.push({ kind: 'right', r: { n: rs[next] + 1, text: y[rs[next]] } });
      const d = wordDiff(x[li], y[rs[best]]);
      out.push({ kind: 'changed', l: { n: li + 1, text: x[li], parts: d.left }, r: { n: rs[best] + 1, text: y[rs[best]], parts: d.right } });
      next = best + 1;
    }
    for (; next < rs.length; next++) out.push({ kind: 'right', r: { n: rs[next] + 1, text: y[rs[next]] } });
  };
  let pl: number[] = []; let pr: number[] = [];
  while (i < n && j < m) {
    if (key(x[i]) === key(y[j])) {
      flush(pl, pr); pl = []; pr = [];
      out.push({ kind: x[i] === y[j] ? 'same' : 'rules', l: { n: i + 1, text: x[i] }, r: { n: j + 1, text: y[j] } });
      i++; j++;
    } else if (dp[(i + 1) * w + j] >= dp[i * w + j + 1]) pl.push(i++);
    else pr.push(j++);
  }
  while (i < n) pl.push(i++);
  while (j < m) pr.push(j++);
  flush(pl, pr);
  return out;
}
