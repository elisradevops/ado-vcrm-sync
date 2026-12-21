// Mockup M17 only: invented example requirements (no real project data).
import type { Mark, ViewStatus } from '../../web/src/workspace/model';
import { diffLines, type DiffRow } from './lineDiff';

export interface MField {
  key: string;
  label: string;
  mark: Mark;
  customer: string | null;
  tfs: string | null;
  /** The compare pane's rows: line by line for text, one row per value for a choice field. */
  rows: DiffRow[];
  /** Equal through the dictionary, or why it differs, in words. */
  note?: string;
  write?: boolean;
}
export interface MRow {
  id: string;
  status: ViewStatus;
  title: string;
  row?: number;
  workItem?: number;
  rev?: string;
  fields: MField[];
  /** Exceptions, in words; `pair` is the value an exception lets the person pair. */
  attention?: { text: string; pair?: string }[];
}

const text = (key: string, label: string, customer: string | null, tfs: string | null, write = true): MField => {
  const rows = diffLines(customer ?? '', tfs ?? '');
  const mark: Mark = customer === null || tfs === null ? 'none' : rows.every((r) => r.kind === 'same' || r.kind === 'rules') ? 'equal' : 'differs';
  return { key, label, mark, customer, tfs, rows, write: write && mark === 'differs' };
};
const one = (n: number, t: string) => ({ n, text: t });

// ---- FAL-2.1: a long English requirement: one word, a case-only line, a missing line, an extra line, a longer line, and a run of identical lines.
const REF = Array.from({ length: 9 }, (_, i) => `Interface per ICD-114, section 4.${i + 1}.`).join('\n');
const descC = ['The system shall store the last 200 events in memory', 'within 5 seconds of occurrence.', 'The operator may clear the log.', 'Events are stored in non-volatile memory.', REF, 'The log shall be exportable as CSV.', 'The export shall complete within 10 seconds.'].join('\n');
const descT = ['The system shall store the last 200 events in memory', 'within 3 seconds of occurrence.', 'the operator may clear the log.', REF, 'The log shall be exportable as CSV.', 'Each event shall include a time stamp with 1 ms resolution.', 'The export shall complete within 15 seconds for 200 events.'].join('\n');

const fal21: MRow = {
  id: 'FAL-2.1', status: 'differs', title: 'The system shall store the last 200 events in memory within 5 seconds of occurrence.', row: 6, workItem: 51014, rev: 'Revision 4, 2026-11-20 14:05',
  fields: [
    text('desc', 'Description', descC, descT),
    {
      key: 'phase', label: 'Test Phase', mark: 'differs', customer: 'QT; ATP', tfs: 'Qualification', write: true,
      note: 'QT is paired with Qualification in your dictionary. ATP has no match in TFS.',
      rows: [
        { kind: 'same', l: one(1, 'QT'), r: one(1, 'Qualification'), note: 'via your pair: QT = Qualification' },
        { kind: 'left', l: one(2, 'ATP'), note: 'Acceptance, not in TFS' },
      ],
    },
    { key: 'method', label: 'Verification Method', mark: 'equal', customer: 'D', tfs: 'Demonstration', note: 'Equal through your value pairs: D = Demonstration.', rows: [{ kind: 'same', l: one(1, 'D'), r: one(1, 'Demonstration'), note: 'via your pair: D = Demonstration' }] },
    text('title', 'Title', 'Store the last 200 events', 'Store the last 200 events', false),
    text('level', 'Verification Level', 'Subsystem', 'Subsystem', false),
    text('prio', 'Priority', '2', '2.0', false),
  ],
};
fal21.fields[5].mark = 'equal';
fal21.fields[5].rows = [{ kind: 'rules', l: one(1, '2'), r: one(1, '2.0') }];

// ---- FAL-3.4: Hebrew (right to left): one number changed.
const heC = ['המערכת תציג את מצב המערכת למפעיל', 'בתוך 4 שניות מרגע השינוי.', 'המצב יוצג בצבע ירוק בעת תקינות.'].join('\n');
const heT = ['המערכת תציג את מצב המערכת למפעיל', 'בתוך 6 שניות מרגע השינוי.', 'המצב יוצג בצבע ירוק בעת תקינות.'].join('\n');
const fal34: MRow = {
  id: 'FAL-3.4', status: 'differs', title: 'המערכת תציג את מצב המערכת למפעיל בתוך 4 שניות', row: 11, workItem: 51019, rev: 'Revision 2, 2026-11-18 09:40',
  fields: [text('desc', 'Description', heC, heT), text('title', 'Title', 'המערכת תציג את המצב', 'המערכת תציג את המצב', false), text('level', 'Verification Level', 'System', 'System', false)],
};

// ---- FAL-4.1: an exception: a verification value no pair covers.
const fal41: MRow = {
  id: 'FAL-4.1', status: 'exception', title: 'The system shall log every operator command within 2 seconds.', row: 14, workItem: 51025, rev: 'Revision 3, 2026-11-19 16:12',
  attention: [{ text: 'Sim has no pair in the dictionary for Verification Method. Pair it in the dictionary; if TFS has no such value, contact the ALM team.', pair: 'Sim' }],
  fields: [
    { key: 'method', label: 'Verification Method', mark: 'unpaired', customer: 'Sim', tfs: 'Simulation', rows: [{ kind: 'changed', l: { n: 1, text: 'Sim', parts: [{ text: 'Sim', changed: true }] }, r: { n: 1, text: 'Simulation', parts: [{ text: 'Simulation', changed: true }] }, note: 'no pair for Sim' }] },
    text('desc', 'Description', 'The system shall log every operator command within 2 seconds.', 'The system shall log every operator command within 2 seconds.', false),
    text('level', 'Verification Level', 'Component', 'Component', false),
  ],
};

// ---- FAL-3.3: only in TFS: the work item's own text.
const fal33: MRow = {
  id: 'FAL-3.3', status: 'tfs', title: 'The system shall show the current mode on the status display within 5 seconds.', workItem: 51020, rev: 'Revision 1, 2026-11-12 11:03',
  fields: [
    text('desc', 'Description', null, 'The system shall show the current mode on the status display within 5 seconds.', false),
    text('level', 'Verification Level', null, 'System', false),
    text('method', 'Verification Method', null, 'Test', false),
  ],
};

export const ROWS: MRow[] = [fal21, fal34, fal41, fal33];
