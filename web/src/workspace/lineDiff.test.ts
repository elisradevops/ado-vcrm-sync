import { blocksOf, diffLines, MAX_LINE_CELLS } from './lineDiff';

const kinds = (a: string, b: string) => diffLines(a, b).map((r) => r.kind);

describe('diffLines (the details dialog, 2026-12-21)', () => {
  it('equal texts are all same, with both line numbers', () => {
    const rows = diffLines('a\nb', 'a\nb');
    expect(rows.map((r) => [r.kind, r.l?.n, r.r?.n])).toEqual([['same', 1, 1], ['same', 2, 2]]);
  });
  it('a changed word is one changed row, with the words marked on each side', () => {
    const [row] = diffLines('within 5 seconds', 'within 3 seconds');
    expect(row.kind).toBe('changed');
    expect(row.l!.parts!.filter((p) => p.changed).map((p) => p.text)).toEqual(['5']);
    expect(row.r!.parts!.filter((p) => p.changed).map((p) => p.text)).toEqual(['3']);
  });
  it('a line that differs only by a comparison rule is "same after rules", never a difference', () => {
    expect(kinds('The operator may clear the log.', 'the operator  may clear the log.')).toEqual(['rules']);
    expect(blocksOf(diffLines('A\nB', 'a\nb'))).toBe(0);
  });
  it('a line on one side only stands alone opposite nothing, and the rest stays aligned', () => {
    const rows = diffLines('one\nonly here\ntwo', 'one\ntwo');
    expect(rows.map((r) => [r.kind, r.l?.n ?? null, r.r?.n ?? null])).toEqual([['same', 1, 1], ['left', 2, null], ['same', 3, 2]]);
    expect(kinds('one\ntwo', 'one\nextra line here\ntwo')).toEqual(['same', 'right', 'same']);
  });
  it('lines in a changed stretch pair by likeness, not by position', () => {
    const rows = diffLines('The export shall complete within 10 seconds.', 'Each event shall include a time stamp with 1 ms resolution.\nThe export shall complete within 15 seconds for 200 events.');
    expect(rows.map((r) => r.kind)).toEqual(['right', 'changed']);
    expect(rows[1].l!.n).toBe(1);
    expect(rows[1].r!.n).toBe(2);
  });
  it('one line against one line is one changed row, even with nothing in common', () => {
    expect(kinds('2', '3')).toEqual(['changed']);
    expect(kinds('a\nSubsystem\nz', 'a\nSystem\nz')).toEqual(['same', 'changed', 'same']);
  });
  it('an empty side makes every line of the other a one-sided row', () => {
    expect(kinds('', 'a\nb')).toEqual(['right', 'right']);
    expect(kinds('a', '')).toEqual(['left']);
    expect(kinds('', '')).toEqual([]);
  });
  it('reads CRLF and a lone CR as line ends', () => {
    expect(kinds('a\r\nb\rc', 'a\nb\nc')).toEqual(['same', 'same', 'same']);
  });
  it('Hebrew lines compare like any other, with the changed number marked', () => {
    const rows = diffLines('המערכת תציג\nבתוך 4 שניות', 'המערכת תציג\nבתוך 6 שניות');
    expect(rows.map((r) => r.kind)).toEqual(['same', 'changed']);
    expect(rows[1].l!.parts!.find((p) => p.changed)!.text).toBe('4');
  });
  it('counts a run of changed rows as one difference', () => {
    const rows = diffLines('a\nx1\nx2\nb\ny\nc', 'a\nz1\nz2\nb\nc');
    expect(blocksOf(rows)).toBe(2);
  });
  it('a text too long to align is shown as removed lines then added lines, not frozen', () => {
    const n = Math.ceil(Math.sqrt(MAX_LINE_CELLS)) + 5;
    const a = Array.from({ length: n }, (_, i) => `left ${i}`).join('\n');
    const b = Array.from({ length: n }, (_, i) => `right ${i}`).join('\n');
    const rows = diffLines(a, b);
    expect(rows).toHaveLength(2 * n);
    expect(rows.slice(0, n).every((r) => r.kind === 'left')).toBe(true);
    expect(rows.slice(n).every((r) => r.kind === 'right')).toBe(true);
  });
});
