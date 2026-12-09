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

describe('long texts (performance review #7)', () => {
  const words = (n: number, seed: number) => Array.from({ length: n }, (_, i) => `w${(i * 7 + seed) % 97}`).join(' ');
  it('a small edit in a long text is found word by word, quickly: the shared start and end are not compared', () => {
    const a = `${words(5000, 1)} alpha ${words(5000, 2)}`;
    const b = `${words(5000, 1)} beta ${words(5000, 2)}`;
    const t = performance.now();
    const d = wordDiff(a, b);
    expect(performance.now() - t).toBeLessThan(200);
    expect(d.left.filter((p) => p.changed).map((p) => p.text)).toEqual(['alpha']);
    expect(d.right.filter((p) => p.changed).map((p) => p.text)).toEqual(['beta']);
    expect(d.left.map((p) => p.text).join('')).toBe(a);
    expect(d.right.map((p) => p.text).join('')).toBe(b);
  });
  it('two long, wholly different texts are marked changed as a whole, without the table that could exhaust memory', () => {
    const a = words(3000, 1);
    const b = words(3000, 2);
    const d = wordDiff(a, b);
    expect(d.left.map((p) => p.text).join('')).toBe(a);
    expect(d.right.map((p) => p.text).join('')).toBe(b);
    expect(d.left.filter((p) => p.text.trim()).every((p) => p.changed)).toBe(true);
  });
});
