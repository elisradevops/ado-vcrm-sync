// AI structure detection (task 5, DEC-083): the prompt that asks a model to
// read the customer sheet's layout, and the checks that decide which parts of
// its answer may be used. Only the top rows (headers and about 10 sample rows)
// and per-column statistics are sent, never the whole file. The answer is
// plain JSON in the text (no response_format), so it works with every model
// family on the production route; a deterministic check against the whole
// sheet decides what is shown, as in req2ado's sheet study.
import { z } from 'zod';
import { headersOf, suggestHeaderRow, suggestIdColumn } from '../vcrm/mapping.js';
import { suggestValue } from '../vcrm/suggest.js';
import { comparisonForm } from '../compare/text.js';
import { indexOfAllowed, splitMulti } from '../compare/multiValue.js';
import type { SheetGrid } from '../vcrm/readSheet.js';

/** Sample rows sent under the (suggested) header row (DEC-083: about 10). */
export const STUDY_SAMPLE_ROWS = 10;
/** Never more rows than this from the top, however far down the header seems to be. */
export const STUDY_TOP_ROWS = 25;
/** A cell longer than this is cut in the prompt; the layout does not need whole requirement texts. */
export const STUDY_CELL_CHARS = 120;
export const STUDY_PROMPT_VERSION = 'sheet-study-1';

export interface StudyField {
  referenceName: string;
  name: string;
  /** A choice field's values (DEC-098): a pair whose column mostly holds other text needs review (A7). Not sent to AI. */
  allowed?: string[];
  /** The project's code pairs for the field (the dictionary). */
  pairs?: Record<string, string>;
  multi?: boolean;
}

/** Below this share of filled cells that are the field's values or known codes, AI's pair is not applied (A7). */
export const STUDY_VALUE_FIT = 0.6;

export interface ColumnStats {
  column: string;
  filled: number;
  distinct: number;
  averageLength: number;
}

const letter = (i: number) => {
  let n = i + 1;
  let s = '';
  while (n > 0) {
    const m = (n - 1) % 26;
    s = String.fromCharCode(65 + m) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
};

/** Fill rate, distinct values and average length per column, over the whole sheet. Numbers only. */
export function columnStats(grid: SheetGrid): ColumnStats[] {
  const width = Math.max(0, ...grid.rows.map((r) => r.length));
  return Array.from({ length: width }, (_, c) => {
    const values = grid.rows.map((r) => (r[c] ?? '').trim()).filter(Boolean);
    return {
      column: letter(grid.firstColumn + c),
      filled: values.length,
      distinct: new Set(values).size,
      averageLength: values.length ? Math.round(values.reduce((n, v) => n + v.length, 0) / values.length) : 0,
    };
  });
}

/**
 * The sheet rows the study sends (DEC-083): the title rows, the header row and the sample rows under it, never more
 * than STUDY_TOP_ROWS from the top. The page names them, so people see exactly what AI got.
 */
export function studySentRows(grid: SheetGrid): { first: number; last: number } {
  const headerAt = suggestHeaderRow(grid) ?? grid.firstRow + 4;
  const count = Math.min(STUDY_TOP_ROWS, headerAt - grid.firstRow + 1 + STUDY_SAMPLE_ROWS, grid.rows.length);
  return { first: grid.firstRow, last: grid.firstRow + count - 1 };
}

/** The chat messages for the study: instructions, the query's fields, the top rows and the statistics. */
export function studyMessages(grid: SheetGrid, fields: StudyField[], idFieldName: string): { role: 'system' | 'user'; content: string }[] {
  // Title rows, the header row and the sample rows under it; the model confirms or corrects the header row.
  const sent = studySentRows(grid);
  const top = grid.rows.slice(0, sent.last - sent.first + 1).map((row, i) => ({
    row: grid.firstRow + i,
    cells: row.map((v) => (v.length > STUDY_CELL_CHARS ? `${v.slice(0, STUDY_CELL_CHARS)}…` : v)),
  }));
  const system = [
    'You read the layout of a customer requirements spreadsheet (a VCRM) so it can be compared with Azure DevOps work items.',
    'Find: the header row (its sheet row number), the column that holds the customer requirement ID (by its header text), and for each other header the Azure DevOps field it holds.',
    'Use only fields from the list you are given, by their referenceName. A header that matches no field gets field "".',
    'Give each pair a confidence (high, medium or low) and a one-sentence reason.',
    'Answer with one JSON object and nothing else: {"headerRow": number, "idColumn": string, "pairs": [{"header": string, "field": string, "confidence": "high"|"medium"|"low", "reason": string}]}',
  ].join('\n');
  const user = JSON.stringify({
    fields: fields.map((f) => ({ referenceName: f.referenceName, name: f.name })),
    customerIdField: idFieldName,
    topRows: top,
    totalRows: grid.rows.length,
    columnStatistics: columnStats(grid),
  });
  return [
    { role: 'system', content: system },
    { role: 'user', content: user },
  ];
}

const Answer = z.object({
  headerRow: z.number().int(),
  idColumn: z.string(),
  pairs: z
    .array(z.object({ header: z.string(), field: z.string(), confidence: z.enum(['high', 'medium', 'low']).catch('low'), reason: z.string().catch('') }))
    .max(500),
});
export type StudyAnswer = z.infer<typeof Answer>;

/** The JSON object in the model's text: fenced or not, with prose around it or not. */
export function parseStudyAnswer(text: string): StudyAnswer {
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
  if (!parsed.success) throw new Error('The model’s answer is missing the header row, the ID column or the pairs.');
  return parsed.data;
}

export interface StudyPair {
  header: string;
  field: string;
  confidence: 'high' | 'medium' | 'low';
  reason: string;
  /** Set when the pair is kept for review instead of applied (A7): why, in plain words. */
  review?: string;
}

export interface CheckedStudy {
  /** Present only when the header row and the ID column pass the checks. */
  headerRow?: number;
  idColumn?: string;
  pairs: StudyPair[];
  /** What was not used, and why, in plain words. */
  problems: string[];
}

const RANK = { high: 0, medium: 1, low: 2 } as const;

/**
 * Checks the answer against the whole sheet and the query: the header row
 * exists and has headers, the ID column is in it and its values are filled
 * and unique, each pair names a header in that row and a field in the query,
 * and no field is used twice (the more confident pair wins).
 */
export function checkStudy(ans: StudyAnswer, grid: SheetGrid, fields: StudyField[], idField: string): CheckedStudy {
  const problems: string[] = [];
  const lastRow = grid.firstRow + grid.rows.length - 1;
  if (ans.headerRow < grid.firstRow || ans.headerRow > lastRow) {
    return { pairs: [], problems: [`Header row ${ans.headerRow} is not in the sheet (rows ${grid.firstRow} to ${lastRow}), so nothing from the answer was used.`] };
  }
  const headers = headersOf(grid, ans.headerRow);
  if (headers.filter(Boolean).length < 2) {
    return { pairs: [], problems: [`Row ${ans.headerRow} does not look like a header row, so nothing from the answer was used.`] };
  }

  let idColumn: string | undefined = ans.idColumn;
  const idIndex = headers.indexOf(ans.idColumn);
  if (idIndex < 0) {
    problems.push(`There is no "${ans.idColumn}" column in row ${ans.headerRow}; the ID column was not used.`);
    idColumn = undefined;
  } else {
    const below = grid.rows.slice(ans.headerRow - grid.firstRow + 1).filter((r) => r.some((c) => c.trim()));
    const ids = below.map((r) => (r[idIndex] ?? '').trim());
    const filled = ids.filter(Boolean);
    if (below.length === 0 || filled.length / below.length < 0.8) {
      problems.push(`"${ans.idColumn}" is empty in too many rows to be the Customer ID column; it was not used.`);
      idColumn = undefined;
    } else if (new Set(filled).size < filled.length * 0.95) {
      problems.push(`"${ans.idColumn}" repeats too many values to be the Customer ID column; it was not used.`);
      idColumn = undefined;
    } else {
      // A7: another column just as ID-like (filled, unique, short codes) makes the choice a guess: the person decides,
      // unless the header itself names the Customer ID.
      const rival = headers.find((h, i) => h && i !== idIndex && looksLikeIdColumn(below.map((r) => (r[i] ?? '').trim()), below.length));
      if (rival && suggestIdColumn(headers) !== ans.idColumn) {
        problems.push(`"${ans.idColumn}" and "${rival}" both look like the Customer ID column, so neither was chosen. Choose it below.`);
        idColumn = undefined;
      }
    }
  }

  const known = new Set(fields.map((f) => f.referenceName).filter((f) => f !== idField && f !== 'System.Id' && f !== 'System.WorkItemType'));
  const used = new Set<string>();
  const pairs: StudyPair[] = [];
  for (const p of [...ans.pairs].sort((a, b) => RANK[a.confidence] - RANK[b.confidence])) {
    if (!headers.includes(p.header)) {
      problems.push(`There is no "${p.header}" column in row ${ans.headerRow}; its pair was not used.`);
      continue;
    }
    if (p.header === idColumn || pairs.some((x) => x.header === p.header)) continue;
    if (p.field && !known.has(p.field)) {
      problems.push(`"${p.header}" was paired with ${p.field}, which is not a field in this query; the pair was not used.`);
      continue;
    }
    if (p.field && used.has(p.field)) {
      problems.push(`"${p.header}" was paired with a field another column already has; the pair was not used.`);
      continue;
    }
    if (p.field) used.add(p.field);
    pairs.push({ header: p.header, field: p.field, confidence: p.confidence, reason: p.reason.slice(0, 300), ...reviewOf(p, grid, ans.headerRow, headers, fields) });
  }
  return { headerRow: ans.headerRow, idColumn, pairs, problems };
}

/** Filled in almost every row, almost never repeated, and short code-like values: what a Customer ID column holds. */
function looksLikeIdColumn(values: string[], rows: number): boolean {
  const filled = values.filter(Boolean);
  if (!rows || filled.length / rows < 0.8 || new Set(filled).size < filled.length * 0.95) return false;
  const codeLike = filled.filter((v) => v.length <= 24 && v.split(/\s+/).length <= 2).length;
  return codeLike >= filled.length * 0.9;
}

/** A7: a low-confidence pair, or a choice field whose column mostly holds other text, is kept for review. */
function reviewOf(p: { header: string; field: string; confidence: string }, grid: SheetGrid, headerRow: number, headers: string[], fields: StudyField[]): { review?: string } {
  if (!p.field) return {};
  if (p.confidence === 'low') return { review: 'AI was not sure of this pair.' };
  const f = fields.find((x) => x.referenceName === p.field);
  if (!f?.allowed?.length) return {};
  const at = headers.indexOf(p.header);
  const cells = grid.rows.slice(headerRow - grid.firstRow + 1).map((r) => (r[at] ?? '').trim()).filter(Boolean);
  if (!cells.length) return {};
  const index = indexOfAllowed(f.allowed);
  const known = (piece: string) => index.has(comparisonForm(piece)) || !!f.pairs?.[piece] || !!suggestValue(piece, f.allowed!);
  // A cell fits when its first piece is a value or a known code: a note beside it is the cell reading's to settle.
  const fits = cells.filter((c) => { const first = (f.multi ? splitMulti(c) : c.split(/\r?\n/))[0]?.trim(); return !!first && known(first); }).length;
  const share = fits / cells.length;
  return share < STUDY_VALUE_FIT ? { review: `Only ${Math.round(share * 100)}% of its ${cells.length} filled cells are ${f.name} values or known codes.` } : {};
}
