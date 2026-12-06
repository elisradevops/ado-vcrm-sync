// Text comparison under the rules in docs/design/comparison-rules.md (DEC-044).
// The rules change only what is compared; callers always display the originals.
// compareText reports the rules that were needed for equality, so the inspector
// can say "equal after ignoring case (N-1)" instead of hiding the difference.

export type TextRule = 'N-1' | 'N-3' | 'N-4' | 'N-5' | 'N-6' | 'N-10';
const ALL: TextRule[] = ['N-1', 'N-3', 'N-4', 'N-5', 'N-6', 'N-10'];

export interface TextComparison {
  equal: boolean;
  /** Rules without which the values would not be equal; empty when not equal or identical. */
  rules: TextRule[];
}

export interface TextOptions {
  /** The value on that side is HTML (an ADO rich-text field). */
  htmlA?: boolean;
  htmlB?: boolean;
}

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: '\u00a0' };

/** Rich text to plain text: tags dropped, entities decoded, blocks on new lines, table cells separated by a space. */
export function htmlToText(html: string): string {
  return html
    .replace(/<\s*br\s*\/?>/gi, '\n')
    .replace(/<\/\s*(td|th)\s*>/gi, ' ')
    .replace(/<\/\s*(p|div|li|tr|h[1-6]|table|ul|ol|pre|blockquote)\s*>/gi, '\n')
    .replace(/<[^>]*>/g, '')
    .replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => {
      if (e[0] === '#') return String.fromCodePoint(e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10));
      return ENTITIES[e.toLowerCase()] ?? m;
    })
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n[ \t]+/g, '\n')
    .replace(/\n{2,}/g, '\n')
    .trim();
}

const INVISIBLE = /[\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g;

/** N-5: lookalike characters to one form, invisible direction marks removed. */
function lookalikes(s: string): string {
  return s
    .normalize('NFC')
    .replace(INVISIBLE, '')
    .replace(/[‐-―−־]/g, '-')
    .replace(/[“-‟″״]/g, '"')
    .replace(/[‘-‛′׳]/g, "'")
    .replace(/[\u00a0\u2000-\u200a\u202f\u205f\u3000]/g, ' ');
}

/** N-6: Hebrew vowel points and cantillation marks. Letters are kept, so a different spelling still differs. */
const NIQQUD = /[\u0591-\u05bd\u05bf\u05c1\u05c2\u05c4\u05c5\u05c7]/g;

// Only ASCII whitespace separates tokens; other spaces are N-5's business.
const ASCII_WS = /[ \t\n\r\f\v]+/;
const NUMBER = /^(?:\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:\.\d+)?|\.\d+)$/;
const PUNCT = /^([("'[{]*)(.*?)([)"'\]}.,;:!?]*)$/s;

/** N-2: tokens that keep their case. Codes (letters with digits), mixed or upper case beyond the first letter, units after a number. */
function keepsCase(core: string, afterNumber: boolean): boolean {
  if (/\p{L}/u.test(core) && /\d/.test(core)) return true;
  if (/\p{Lu}/u.test(core.slice(1))) return true;
  if (afterNumber && /^\p{L}{1,4}$/u.test(core)) return true;
  return false;
}

function canonical(raw: string, html: boolean, on: Set<TextRule>): string {
  let s = raw;
  if (html && on.has('N-4')) s = htmlToText(s).replace(/[ \t\n\r\f\v]+/g, ' ').trim(); // HTML whitespace is not significant
  if (on.has('N-5')) s = lookalikes(s);
  if (on.has('N-6')) s = s.replace(NIQQUD, '');
  const parts = on.has('N-3') ? s.trim().split(ASCII_WS).filter(Boolean) : s.split(/([ \t\n\r\f\v]+)/);
  let prevNumber = false;
  const out = parts.map((tok) => {
    if (!on.has('N-3') && /^[ \t\n\r\f\v]+$/.test(tok)) return tok;
    const m = PUNCT.exec(tok)!;
    let [, lead, core, trail] = m;
    const isNumber = NUMBER.test(core);
    if (isNumber && on.has('N-10')) core = String(Number(core.replace(/,/g, '')));
    else if (!isNumber && on.has('N-1') && !keepsCase(core, prevNumber)) core = core.toLowerCase();
    if (core) prevNumber = isNumber;
    return lead + core + trail;
  });
  return on.has('N-3') ? out.join(' ') : out.join('');
}

/** The comparison form of a value with every rule applied. Used for keys and lookups. */
export function comparisonForm(raw: string, html = false): string {
  return canonical(raw, html, new Set(ALL));
}

export function compareText(a: string, b: string, opts: TextOptions = {}): TextComparison {
  if (a === b && !opts.htmlA && !opts.htmlB) return { equal: true, rules: [] };
  const full = new Set(ALL);
  if (canonical(a, !!opts.htmlA, full) !== canonical(b, !!opts.htmlB, full)) return { equal: false, rules: [] };
  const needed = ALL.filter((rule) => {
    const without = new Set(ALL.filter((r) => r !== rule));
    return canonical(a, !!opts.htmlA, without) !== canonical(b, !!opts.htmlB, without);
  });
  return { equal: true, rules: needed };
}
