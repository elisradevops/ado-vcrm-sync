// Reading a customer cell of a choice field into values and notes (owner, 2026-12-09; DEC-103). A VCRM cell can hold
// two values ("CDR⏎DAL") or a value and a note ("CDR⏎(some document)", "CDR⏎Technical Description …"). The unit of
// decision is the exact cell text for a field: rules settle the clear cells, a confirmed reading (drafted by AI or by
// the person) settles the rest, and anything still unread is an Exception (DEC-098). Comparison uses the values only;
// the notes stay with the row for the details and the report.
import { isCodeShaped } from '../vcrm/suggest.js';
import { mapValue, type ValueMapping } from './multiValue.js';
import type { CustomerRow, FieldSpec } from './run.js';

/** How a confirmed reading treats a note: left out of the comparison, or kept as part of the value. */
export type NoteTreatment = 'ignore' | 'part';

/** A confirmed reading of one exact cell text: its values (TFS values, or codes the dictionary pairs) and its notes. */
export interface CellReading {
  values: string[];
  notes: { text: string; treatment: NoteTreatment }[];
  /** Who confirmed it: the person, or the person accepting AI's draft. */
  by: 'you' | 'ai';
  reason?: string;
}

/** Confirmed readings per field reference name, then per exact cell text (`cellKey`). */
export type CellReadings = Record<string, Record<string, CellReading>>;

export type PieceKind = 'value' | 'note' | 'unsettled';
export interface CellPiece {
  text: string;
  kind: PieceKind;
}

export interface ReadCell {
  /** The values to compare, as written in the cell (codes, listed values, or parts kept with their note). */
  values: string[];
  /** Text left out of the comparison. */
  notes: string[];
  /** Pieces no rule could place: the cell needs a confirmed reading. */
  unsettled: string[];
  pieces: CellPiece[];
  /** The confirmed reading used, if any. */
  reading?: CellReading;
}

/** The exact cell text a reading is saved under: the cell as written, line ends unified, outer spaces trimmed. */
export const cellKey = (raw: string) => raw.replace(/\r\n?/g, '\n').trim();

const BRACKETED = /\([^)]*\)|\[[^\]]*\]/g;
const words = (s: string) => s.trim().split(/\s+/).filter(Boolean).length;
/** One token shaped like a code: "CDR", "M-A", "QT", "Func.", "A1". */
const looksLikeCode = (p: string) => /^\S{1,12}$/.test(p) && /[\p{Lu}\p{N}.-]/u.test(p) && !/^\p{Ll}+$/u.test(p);
/** A note by its shape: in brackets, a sentence, or long text. */
const looksLikeNote = (p: string) => /^[([]/.test(p) || words(p) >= 4 || p.length > 40 || /[.!?:,]\s/.test(p);

function piecesOf(raw: string, multi: boolean): string[] {
  const out: string[] = [];
  for (const line of cellKey(raw).split('\n')) {
    // A bracketed part of a line is its own piece ("STAGE-A (Example note only)").
    for (const b of line.match(BRACKETED) ?? []) out.push(b.trim());
    const rest = line.replace(BRACKETED, ' ');
    // ';' separates values in both kinds (TFS joins multi-values with it); ',' and '/' only in multi-value fields.
    for (const p of rest.split(multi ? /[;,/]+/ : /;+/)) if (p.trim()) out.push(p.trim());
  }
  return out;
}

/**
 * Reads one cell of a choice field. With a confirmed reading for its exact text, that reading is the answer. Otherwise
 * each piece is a value (a listed TFS value, a dictionary code, or code-shaped), a note (bracketed, a sentence, long),
 * or unsettled. A cell with no line break, bracket or ';' that is a listed value or a code stays one value, as before.
 */
export function readCell(raw: string, opts: { multi: boolean; mapping: ValueMapping; reading?: CellReading }): ReadCell {
  if (!raw.trim()) return { values: [], notes: [], unsettled: [], pieces: [] };
  if (opts.reading) {
    const parts = opts.reading.notes.filter((n) => n.treatment === 'part').map((n) => n.text);
    return {
      values: [...opts.reading.values, ...parts],
      notes: opts.reading.notes.filter((n) => n.treatment === 'ignore').map((n) => n.text),
      unsettled: [],
      pieces: [...opts.reading.values.map((text) => ({ text, kind: 'value' as const })), ...opts.reading.notes.map((n) => ({ text: n.text, kind: n.treatment === 'part' ? ('value' as const) : ('note' as const) }))],
      reading: opts.reading,
    };
  }
  const pieces: CellPiece[] = piecesOf(raw, opts.multi).map((text) => {
    if (opts.mapping.allowedValues && mapValue(text, opts.mapping).mapped !== null) return { text, kind: 'value' }; // listed or paired
    if (looksLikeNote(text)) return { text, kind: 'note' };
    if (isCodeShaped(text) && looksLikeCode(text)) return { text, kind: 'value' };
    return { text, kind: 'unsettled' };
  });
  return {
    values: pieces.filter((p) => p.kind === 'value').map((p) => p.text),
    notes: pieces.filter((p) => p.kind === 'note').map((p) => p.text),
    unsettled: pieces.filter((p) => p.kind === 'unsettled').map((p) => p.text),
    pieces,
  };
}

/**
 * The customer rows as the comparison sees them: each choice field's cell replaced by its values (joined with "; " in a
 * multi-value field), its notes and unread pieces kept on the row, and several values in a single-value field marked.
 * Other fields are untouched.
 */
export function readCustomerCells(customer: CustomerRow[], specs: FieldSpec[], readings: CellReadings = {}): CustomerRow[] {
  const choice = specs.filter((s) => (s.kind === 'single' || s.kind === 'multi') && s.allowedValues);
  if (!choice.length) return customer;
  return customer.map((row) => {
    let next: CustomerRow | null = null;
    for (const spec of choice) {
      const raw = row.values[spec.field];
      if (raw === undefined || !raw.trim()) continue;
      const read = readCell(raw, { multi: spec.kind === 'multi', mapping: spec, reading: readings[spec.field]?.[cellKey(raw)] });
      const plain = read.values.length === 1 && !read.notes.length && !read.unsettled.length && read.values[0] === raw.trim();
      if (plain) continue;
      next ??= { ...row, values: { ...row.values }, notes: { ...row.notes }, unread: { ...row.unread }, several: { ...row.several } };
      next.values[spec.field] = read.values.join('; ');
      if (read.notes.length) next.notes![spec.field] = read.notes;
      if (read.unsettled.length) next.unread![spec.field] = read.unsettled;
      if (spec.kind === 'single' && read.values.length > 1) next.several![spec.field] = read.values;
    }
    return next ?? row;
  });
}

export interface CellToRead {
  field: string;
  /** The exact cell text (`cellKey`). */
  cell: string;
  rows: number;
  pieces: CellPiece[];
}

/** The distinct cells of each choice field that no rule or confirmed reading settles, most-used first. */
export function cellsNeedingReading(customer: CustomerRow[], specs: FieldSpec[], readings: CellReadings = {}): CellToRead[] {
  const out = new Map<string, CellToRead>();
  for (const spec of specs) {
    if ((spec.kind !== 'single' && spec.kind !== 'multi') || !spec.allowedValues) continue;
    for (const row of customer) {
      const raw = row.values[spec.field];
      if (!raw?.trim()) continue;
      const key = cellKey(raw);
      if (readings[spec.field]?.[key]) continue;
      const id = `${spec.field}\u0000${key}`;
      const hit = out.get(id);
      if (hit) {
        hit.rows++;
        continue;
      }
      const read = readCell(raw, { multi: spec.kind === 'multi', mapping: spec });
      if (read.unsettled.length) out.set(id, { field: spec.field, cell: key, rows: 1, pieces: read.pieces });
    }
  }
  return [...out.values()].sort((a, b) => b.rows - a.rows || a.cell.localeCompare(b.cell));
}
