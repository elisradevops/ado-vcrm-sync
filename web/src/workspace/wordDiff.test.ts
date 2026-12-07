import { describe, expect, it } from 'vitest';
import { wordDiff } from './wordDiff';

describe('wordDiff', () => {
  it('marks only the words that changed, on each side', () => {
    const d = wordDiff('report within 4 seconds', 'report within 9 seconds');
    expect(d.left.filter((p) => p.changed).map((p) => p.text)).toEqual(['4']);
    expect(d.right.filter((p) => p.changed).map((p) => p.text)).toEqual(['9']);
  });
  it('keeps the text intact on both sides', () => {
    const d = wordDiff('a b c', 'a x c d');
    expect(d.left.map((p) => p.text).join('')).toBe('a b c');
    expect(d.right.map((p) => p.text).join('')).toBe('a x c d');
  });
  it('never marks whitespace as a change', () => {
    expect(wordDiff('a  b', 'a b').right.some((p) => p.changed && !p.text.trim())).toBe(false);
  });
});
