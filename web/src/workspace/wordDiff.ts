// Word-level diff for the inspector: removed words on the Customer side,
// added words on the TFS side (Git convention, DEC-075). A plain LCS over words.
export interface Part {
  text: string;
  changed: boolean;
}

/** Word-level diff: removed words on the Customer side, added words on the TFS side (Git convention). */
export function wordDiff(a: string, b: string): { left: Part[]; right: Part[] } {
  const x = a.split(/(\s+)/);
  const y = b.split(/(\s+)/);
  const dp = Array.from({ length: x.length + 1 }, () => new Array<number>(y.length + 1).fill(0));
  for (let i = x.length - 1; i >= 0; i--) for (let j = y.length - 1; j >= 0; j--) dp[i][j] = x[i] === y[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
  const left: Part[] = [];
  const right: Part[] = [];
  const word = (s: string) => !/^\s+$/.test(s);
  let i = 0;
  let j = 0;
  while (i < x.length && j < y.length) {
    if (x[i] === y[j]) {
      left.push({ text: x[i++], changed: false });
      right.push({ text: y[j++], changed: false });
    } else if (dp[i + 1][j] >= dp[i][j + 1]) left.push({ text: x[i], changed: word(x[i++]) });
    else right.push({ text: y[j], changed: word(y[j++]) });
  }
  while (i < x.length) left.push({ text: x[i], changed: word(x[i++]) });
  while (j < y.length) right.push({ text: y[j], changed: word(y[j++]) });
  return { left, right };
}

