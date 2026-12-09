// AI drafts readings for the cells the rules could not settle (owner, 2026-12-09; DEC-103). The model gets, per choice
// field, its name, its TFS values and the distinct unsettled cell texts (the owner approved this payload), and answers
// per cell with its values, its notes and how to treat each note. It decides how a cell reads, never what TFS accepts:
// a value outside the field's list rejects that cell's draft. Every draft waits for the person's review.
import { z } from 'zod';
import { comparisonForm } from '../compare/text.js';
import { indexOfAllowed } from '../compare/multiValue.js';
import type { CellReading } from '../compare/cellReading.js';

export const CELL_STUDY_PROMPT_VERSION = 'cell-study-1';
/** Cells per request: large VCRMs repeat a few dozen distinct texts per field. */
export const CELL_STUDY_MAX_CELLS = 80;

export interface CellStudyField {
  referenceName: string;
  name: string;
  /** The field's TFS values: the only values a reading may use. */
  allowed: string[];
  multi: boolean;
  /** Codes the project's dictionary already pairs, so the model can read them as values. */
  pairs?: Record<string, string>;
}

export function cellStudyMessages(field: CellStudyField, cells: string[]): { role: 'system' | 'user'; content: string }[] {
  const system = [
    'You read cells of a customer requirements spreadsheet (a VCRM) for one Azure DevOps field.',
    'A cell can hold one or more values of the field, and notes such as a document reference or a description.',
    'For each cell, give the values it means, using only values from the "allowed" list, exactly as written there, or a code from "pairs". Give every other part of the cell as a note.',
    'For each note, say whether it should be ignored when comparing (treatment "ignore") or kept as part of the value (treatment "part"). Prefer "ignore" for references and descriptions.',
    `${field.multi ? 'The field takes several values.' : 'The field takes one value; if a cell clearly holds more, give them all and say so in the reason.'}`,
    'If you are not sure what a cell means, give no values and say why. Do not guess.',
    'Answer with one JSON object and nothing else: {"cells": [{"id": number, "values": string[], "notes": [{"text": string, "treatment": "ignore"|"part"}], "reason": string}]}',
  ].join('\n');
  const user = JSON.stringify({
    field: field.name,
    allowed: field.allowed,
    pairs: field.pairs ?? {},
    cells: cells.slice(0, CELL_STUDY_MAX_CELLS).map((text, id) => ({ id, text })),
  });
  return [
    { role: 'system', content: system },
    { role: 'user', content: user },
  ];
}

const Answer = z.object({
  cells: z
    .array(
      z.object({
        id: z.number().int(),
        values: z.array(z.string()).catch([]),
        notes: z.array(z.object({ text: z.string(), treatment: z.enum(['ignore', 'part']).catch('ignore') })).catch([]),
        reason: z.string().catch(''),
      }),
    )
    .max(CELL_STUDY_MAX_CELLS),
});

/** The JSON object in the model's text: fenced or not, with prose around it or not. */
export function parseCellAnswer(text: string): z.infer<typeof Answer> {
  const unfenced = text.replace(/```(?:json)?/gi, '');
  const start = unfenced.indexOf('{');
  const end = unfenced.lastIndexOf('}');
  if (start < 0 || end <= start) throw new Error('The model did not answer with JSON.');
  let raw: unknown;
  try {
    raw = JSON.parse(unfenced.slice(start, end + 1));
  } catch {
    throw new Error('The model answered with JSON that could not be read.');
  }
  const parsed = Answer.safeParse(raw);
  if (!parsed.success) throw new Error('The model’s answer is missing the cells.');
  return parsed.data;
}

export interface CellDraft {
  cell: string;
  /** The draft to review; absent when the answer for this cell could not be used. */
  reading?: CellReading;
  /** Why there is no usable draft (or what to check), in plain words. */
  problem?: string;
}

/**
 * Keeps what holds: values are mapped to the field's own spelling (by comparison form) or must be a dictionary code;
 * anything else rejects that cell's draft. Notes must come from the cell's own text. A cell the model skipped, or
 * answered with no values, gets no draft.
 */
export function checkCellAnswer(answer: z.infer<typeof Answer>, field: CellStudyField, cells: string[]): CellDraft[] {
  // AI's case may differ from TFS's; the draft always takes TFS's own spelling (first value wins on a tie).
  const listed = new Map<string, string>();
  for (const [form, value] of indexOfAllowed(field.allowed)) if (!listed.has(form.toLowerCase())) listed.set(form.toLowerCase(), value);
  const codes = new Map(Object.keys(field.pairs ?? {}).map((k) => [comparisonForm(k).toLowerCase(), k]));
  const byId = new Map(answer.cells.map((c) => [c.id, c]));
  return cells.slice(0, CELL_STUDY_MAX_CELLS).map((cell, id) => {
    const a = byId.get(id);
    if (!a) return { cell, problem: 'AI gave no reading for this cell.' };
    const values: string[] = [];
    for (const v of a.values) {
      const own = listed.get(comparisonForm(v).toLowerCase()) ?? codes.get(comparisonForm(v).toLowerCase());
      if (own === undefined) return { cell, problem: `AI named "${v}", which is not a value of ${field.name} in TFS or a dictionary code; not used.` };
      if (!values.includes(own)) values.push(own);
    }
    if (!values.length) return { cell, problem: a.reason ? `AI was not sure: ${a.reason}` : 'AI found no value of the field in this cell.' };
    const flat = cell.replace(/\s+/g, ' ');
    const notes = a.notes.filter((n) => n.text.trim() && flat.includes(n.text.replace(/\s+/g, ' ').trim()));
    return { cell, reading: { values, notes, by: 'ai', reason: a.reason || undefined } };
  });
}
