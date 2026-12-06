// Examples from docs/design/comparison-rules.md (DEC-044). Each rule is checked
// in both directions: what it makes equal, and what must still differ.
import { describe, expect, it } from 'vitest';
import { compareText, htmlToText } from './text';

const eq = (a: string, b: string, rules: string[] = [], opts = {}) => expect(compareText(a, b, opts)).toEqual({ equal: true, rules });
const ne = (a: string, b: string, opts = {}) => expect(compareText(a, b, opts).equal).toBe(false);

describe('compareText', () => {
  it('identical text needs no rule', () => eq('The system shall report.', 'The system shall report.'));

  it('N-1 ordinary words ignore case', () => eq('The system shall report', 'The System Shall report', ['N-1']));

  it('N-2 units and codes keep their case', () => {
    ne('5 mA', '5 MA');
    ne('within 10 ms', 'within 10 Ms');
    ne('buffer of 64 kb', 'buffer of 64 kB');
    ne('see SRS-12 for details', 'see srs-12 for details');
    ne('report BIT results', 'report bit results');
    eq('5 V supply', '5 V supply');
  });

  it('N-3 spaces and line breaks collapse', () => {
    eq('within 5  seconds.', 'within 5 seconds.', ['N-3']);
    eq('first line\nsecond line', 'first line second line', ['N-3']);
    eq('  padded ', 'padded', ['N-3']);
    ne('within 5 seconds.', 'within seconds.');
  });

  it('N-4 rich text compares as text only', () => {
    eq('<p>The <b>system</b> shall report.</p>', 'The system shall report.', ['N-4'], { htmlA: true });
    eq('<table><tr><td>Mode</td><td>Rate</td></tr><tr><td>Fast</td><td>10 Hz</td></tr></table>', 'Mode Rate Fast 10 Hz', ['N-4'], { htmlA: true });
    eq('R&amp;D &lt;tested&gt;', 'R&D <tested>', ['N-4'], { htmlA: true });
    ne('<table><tr><td>Fast</td><td>10 Hz</td></tr></table>', 'Fast 20 Hz', { htmlA: true });
  });

  it('N-4 does not treat plain text as HTML', () => ne('a <b> c', 'a c'));

  it('N-5 lookalike and invisible characters are equal', () => {
    eq('A-T', 'A–T', ['N-5']);
    eq('the “shall” clause', 'the "shall" clause', ['N-5']);
    eq('5 V', '5 V', ['N-5']);
    eq('צה׳ל', "צה'ל", ['N-5']);
    eq('תת־מערכת', 'תת-מערכת', ['N-5']);
    eq('‏SYS-3 shall', 'SYS-3 shall', ['N-5']);
    ne('not exceed 5%', 'not exceed 5 percent');
    ne('power, data and control', 'power data and control');
  });

  it('N-6 Hebrew vowel points are ignored, letters are not', () => {
    eq('דיווח', 'ד\u05bc\u05b4יו\u05bcו\u05b7ח', ['N-6']);
    ne('דיווח', 'דִּוּוּחַ'); // defective spelling: one letter (yod) fewer, so a real difference
    ne('דיווח', 'דיוור');
  });

  it('N-10 numbers compare by value', () => {
    eq('limit 5', 'limit 5.0', ['N-10']);
    eq('up to 1,000 items', 'up to 1000 items', ['N-10']);
    eq('gain 0.5', 'gain .5', ['N-10']);
    ne('limit 5', 'limit 6');
    ne('5 mA', '5.0 MA');
  });

  it('numbers inside codes are not reinterpreted', () => ne('see SYS-3.10', 'see SYS-3.1'));

  it('reports every rule that was needed, and only those', () => {
    eq('The System Shall  report', 'The system shall report', ['N-1', 'N-3']);
    expect(compareText('The System Shall report', 'The system shall report.').rules).toEqual([]);
  });
});

describe('htmlToText', () => {
  it('drops tags, decodes entities and separates blocks and cells', () => {
    expect(htmlToText('<div>Line one</div><div>Line&nbsp;two</div><ul><li>a</li><li>b</li></ul>')).toBe('Line one\nLine two\na\nb');
    expect(htmlToText('<table><tr><td>x</td><td>y</td></tr></table>')).toBe('x y');
  });
});
