// Word-level diff for the inspector (DEC-032): the Customer side shows removed
// words, the TFS side shows added words. A plain LCS over words; the product
// will port DocGen's htmlDiffUtils instead.
export interface Part {
  text: string;
  changed: boolean;
}

export function wordDiff(a: string, b: string): { left: Part[]; right: Part[] } {
  const x = a.split(/(\s+)/);
  const y = b.split(/(\s+)/);
  const n = x.length;
  const m = y.length;
  const dp = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) dp[i][j] = x[i] === y[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
  const left: Part[] = [];
  const right: Part[] = [];
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (x[i] === y[j]) {
      left.push({ text: x[i], changed: false });
      right.push({ text: y[j], changed: false });
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) left.push({ text: x[i++], changed: !/^\s+$/.test(x[i - 1]) });
    else right.push({ text: y[j++], changed: !/^\s+$/.test(y[j - 1]) });
  }
  while (i < n) left.push({ text: x[i++], changed: !/^\s+$/.test(x[i - 1]) });
  while (j < m) right.push({ text: y[j++], changed: !/^\s+$/.test(y[j - 1]) });
  return { left, right };
}
