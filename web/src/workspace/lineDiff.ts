// The aligned line diff behind the details dialog (2026-12-21; mockup M17, direction A). Customer on the left, TFS on the right.
// Lines are matched by their comparison form, so a line that differs only by a comparison rule (case, spacing, lookalike letters,
// Hebrew vowel points) shows as "same after rules" and never as a difference: the dialog cannot disagree with the ledger. The lines
// between two matches pair by likeness (words shared) as changed rows, with the words marked by the product's word diff; the rest
// stand alone on their side.
import { comparisonForm } from '@vcrm-sync/shared';
import { wordDiff, type Part } from './wordDiff';

export type DiffKind = 'same' | 'rules' | 'changed' | 'left' | 'right';
export interface Side { n: number; text: string; parts?: Part[] }
export interface DiffRow { kind: DiffKind; l?: Side; r?: Side; note?: string }

/** The alignment table's size limit, as for the word diff: above it the two texts are shown as removed lines then added lines. */
export const MAX_LINE_CELLS = 4_000_000;
/** Lines that share at least this share of their words are paired as one changed row. */
const PAIR_AT = 0.4;

const key = (s: string) => comparisonForm(s);
const lines = (s: string) => (s === '' ? [] : s.split(/\r\n|\r|\n/));
const words = (s: string) => new Set(key(s).split(/[^\p{L}\p{N}]+/u).filter((t) => t.length > 1));
function likeness(a: string, b: string): number {
  const A = words(a);
  const B = words(b);
  let shared = 0;
  A.forEach((t) => { if (B.has(t)) shared++; });
  return A.size + B.size ? (2 * shared) / (A.size + B.size) : 0;
}

export const isDiff = (k: DiffKind) => k === 'changed' || k === 'left' || k === 'right';
/** The number of differences: a run of changed rows is one. */
export function blocksOf(rows: DiffRow[]): number {
  let n = 0;
  rows.forEach((r, i) => { if (isDiff(r.kind) && !(i > 0 && isDiff(rows[i - 1].kind))) n++; });
  return n;
}

export function diffLines(left: string, right: string): DiffRow[] {
  const x = lines(left);
  const y = lines(right);
  const n = x.length;
  const m = y.length;
  const out: DiffRow[] = [];
  if ((n + 1) * (m + 1) > MAX_LINE_CELLS) {
    x.forEach((text, i) => out.push({ kind: 'left', l: { n: i + 1, text } }));
    y.forEach((text, j) => out.push({ kind: 'right', r: { n: j + 1, text } }));
    return out;
  }
  const kx = x.map(key);
  const ky = y.map(key);
  const w = m + 1;
  const dp = new Int32Array((n + 1) * w);
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) dp[i * w + j] = kx[i] === ky[j] ? dp[(i + 1) * w + j + 1] + 1 : Math.max(dp[(i + 1) * w + j], dp[i * w + j + 1]);

  const flush = (ls: number[], rs: number[]) => {
    let next = 0;
    // One line against one line between two matches (a Title, a number) is one changed row, whatever they share.
    const lone = ls.length === 1 && rs.length === 1;
    for (const li of ls) {
      let best = -1;
      let score = lone ? 0 : PAIR_AT;
      for (let t = next; t < rs.length; t++) {
        const v = likeness(x[li], y[rs[t]]);
        if (v >= score) { score = v; best = t; }
      }
      if (best < 0) { out.push({ kind: 'left', l: { n: li + 1, text: x[li] } }); continue; }
      for (; next < best; next++) out.push({ kind: 'right', r: { n: rs[next] + 1, text: y[rs[next]] } });
      const d = wordDiff(x[li], y[rs[best]]);
      out.push({ kind: 'changed', l: { n: li + 1, text: x[li], parts: d.left }, r: { n: rs[best] + 1, text: y[rs[best]], parts: d.right } });
      next = best + 1;
    }
    for (; next < rs.length; next++) out.push({ kind: 'right', r: { n: rs[next] + 1, text: y[rs[next]] } });
  };

  let i = 0;
  let j = 0;
  let pl: number[] = [];
  let pr: number[] = [];
  while (i < n && j < m) {
    if (kx[i] === ky[j]) {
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
