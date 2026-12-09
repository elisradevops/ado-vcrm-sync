// Word-level diff for the inspector: removed words on the Customer side,
// added words on the TFS side (Git convention, DEC-075). A plain LCS over words.
export interface Part {
  text: string;
  changed: boolean;
}

/**
 * The LCS table's size limit (performance review #7): 4M cells, 16 MB. Above it the differing middle is marked changed
 * as a whole rather than word by word; the shared start and end are trimmed first, so a typical edit never gets near it.
 */
export const MAX_DIFF_CELLS = 4_000_000;

/** Word-level diff: removed words on the Customer side, added words on the TFS side (Git convention). */
export function wordDiff(a: string, b: string): { left: Part[]; right: Part[] } {
  const x = a.split(/(\s+)/);
  const y = b.split(/(\s+)/);
  const word = (s: string) => !/^\s+$/.test(s);
  // The shared start and end: unchanged, and no part of the table.
  let start = 0;
  while (start < x.length && start < y.length && x[start] === y[start]) start++;
  let end = 0;
  while (end < x.length - start && end < y.length - start && x[x.length - 1 - end] === y[y.length - 1 - end]) end++;
  const xs = x.slice(start, x.length - end);
  const ys = y.slice(start, y.length - end);
  const left: Part[] = x.slice(0, start).map((text) => ({ text, changed: false }));
  const right: Part[] = y.slice(0, start).map((text) => ({ text, changed: false }));
  const n = xs.length;
  const m = ys.length;
  if ((n + 1) * (m + 1) > MAX_DIFF_CELLS) {
    left.push(...xs.map((text) => ({ text, changed: word(text) })));
    right.push(...ys.map((text) => ({ text, changed: word(text) })));
  } else {
    const w = m + 1;
    const dp = new Int32Array((n + 1) * w);
    for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) dp[i * w + j] = xs[i] === ys[j] ? dp[(i + 1) * w + j + 1] + 1 : Math.max(dp[(i + 1) * w + j], dp[i * w + j + 1]);
    let i = 0;
    let j = 0;
    while (i < n && j < m) {
      if (xs[i] === ys[j]) {
        left.push({ text: xs[i++], changed: false });
        right.push({ text: ys[j++], changed: false });
      } else if (dp[(i + 1) * w + j] >= dp[i * w + j + 1]) left.push({ text: xs[i], changed: word(xs[i++]) });
      else right.push({ text: ys[j], changed: word(ys[j++]) });
    }
    while (i < n) left.push({ text: xs[i], changed: word(xs[i++]) });
    while (j < m) right.push({ text: ys[j], changed: word(ys[j++]) });
  }
  left.push(...x.slice(x.length - end).map((text) => ({ text, changed: false })));
  right.push(...y.slice(y.length - end).map((text) => ({ text, changed: false })));
  return { left, right };
}
