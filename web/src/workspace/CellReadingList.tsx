// The cells no rule could read (DEC-103): each distinct cell text once, with the rows it covers. The person reads each
// unsettled piece as a note or as a TFS value, or asks AI to draft the readings and accepts them. Nothing is applied
// until confirmed; a confirmed reading is saved with the project's setup. The layout here is functional; its final
// design comes with mockup M15.
import { useRef, useState } from 'react';
import type { CellDraft, CellReading, CellStudyField, CellToRead } from '@vcrm-sync/shared';
import { Icon } from '../icons/Icon';
import { Spinner } from '../fx/busy';

const fmt = (n: number) => n.toLocaleString('en-US');
const plural = (n: number, one: string, many = `${one}s`) => `${fmt(n)} ${n === 1 ? one : many}`;
/** A piece's choice: '' not read yet, NOTE a note left out of the comparison, else the TFS value it means. */
const NOTE = '\u0000note';

export function CellReadingList({ cells, labels, listOf, pairsOf, multiOf, draftWith, onConfirm }: {
  cells: CellToRead[];
  labels: Record<string, string>;
  listOf: (field: string) => string[];
  pairsOf: (field: string) => Record<string, string>;
  multiOf: (field: string) => boolean;
  /** Runs AI for one field's cells; absent when AI is not set up. */
  draftWith?: (field: CellStudyField, cells: string[], signal: AbortSignal) => Promise<CellDraft[]>;
  onConfirm: (field: string, cell: string, reading: CellReading) => void;
}) {
  const [choices, setChoices] = useState<Record<string, string>>({});
  const [drafts, setDrafts] = useState<Record<string, CellDraft>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const abort = useRef<AbortController | null>(null);
  const id = (c: CellToRead) => `${c.field}\u0000${c.cell}`;
  const rows = cells.reduce((n, c) => n + c.rows, 0);

  async function askAi() {
    if (!draftWith) return;
    setBusy(true);
    setError('');
    abort.current?.abort();
    abort.current = new AbortController();
    try {
      const next: Record<string, CellDraft> = {};
      for (const field of [...new Set(cells.map((c) => c.field))]) {
        const mine = cells.filter((c) => c.field === field);
        const got = await draftWith({ referenceName: field, name: labels[field] ?? field, allowed: listOf(field), multi: multiOf(field), pairs: pairsOf(field) }, mine.map((c) => c.cell), abort.current.signal);
        got.forEach((d, i) => { if (mine[i]) next[id(mine[i])] = d; });
      }
      setDrafts(next);
    } catch (err) {
      if ((err as Error).name !== 'AbortError') setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  /** The reading the person's choices make: rule-read values and notes as they are, each unsettled piece as chosen. */
  function manualReading(c: CellToRead): CellReading | null {
    const values: string[] = [];
    const notes: CellReading['notes'] = [];
    for (const [i, p] of c.pieces.entries()) {
      if (p.kind === 'value') values.push(p.text);
      else if (p.kind === 'note') notes.push({ text: p.text, treatment: 'ignore' });
      else {
        const pick = choices[`${id(c)}\u0000${i}`];
        if (!pick) return null;
        if (pick === NOTE) notes.push({ text: p.text, treatment: 'ignore' });
        else values.push(pick);
      }
    }
    return { values, notes, by: 'you' };
  }
  const acceptable = cells.filter((c) => drafts[id(c)]?.reading);

  return (
    <div className="cell-reading" id="cells-to-read">
      <p className="hang"><Icon name="warning" filled size={16} className="warn-ic" /><span><b>{plural(cells.length, 'cell')} to read</b>, covering {plural(rows, 'row')}: they hold text that is neither a TFS value nor clearly a note. Rows that use them are Exceptions until each is read.</span></p>
      {draftWith && (
        <div className="inline">
          <button type="button" className="btn" id="ask-ai-cells" disabled={busy} onClick={() => void askAi()}>{busy ? <><Spinner /> AI is reading {plural(cells.length, 'cell')}…</> : <><Icon name="ai-read" size={16} />Ask AI to read {plural(cells.length, 'cell')}</>}</button>
          {acceptable.length > 0 && <button type="button" className="btn primary" id="accept-ai-cells" onClick={() => acceptable.forEach((c) => onConfirm(c.field, c.cell, drafts[id(c)].reading!))}><Icon name="checkmark_circle" size={16} />Accept {plural(acceptable.length, 'AI reading')}</button>}
        </div>
      )}
      {error && <p className="warn-text" role="alert">{error}</p>}
      <ul className="cell-list">
        {cells.map((c) => {
          const draft = drafts[id(c)];
          const manual = manualReading(c);
          return (
            <li key={id(c)} className="cell-item">
              <div className="cell-head"><span className="gfield">{labels[c.field] ?? c.field}</span> <span className="muted">· {plural(c.rows, 'row')}</span></div>
              <pre className="cell-text" dir="auto">{c.cell}</pre>
              {draft?.reading && (
                <p className="note"><b>AI reads it as</b> {draft.reading.values.join(', ')}{draft.reading.notes.length ? `; ${draft.reading.notes.length === 1 ? 'note' : 'notes'} not compared: ${draft.reading.notes.map((n) => n.text).join('; ')}` : ''}.{draft.reading.reason && <> <span className="muted">AI's reason: {draft.reading.reason}</span></>}{' '}
                  <button type="button" className="btn small" onClick={() => onConfirm(c.field, c.cell, draft.reading!)}>Accept</button></p>
              )}
              {draft?.problem && <p className="note muted">{draft.problem}</p>}
              <div className="cell-pieces">
                {c.pieces.map((p, i) => p.kind === 'unsettled' ? (
                  <label key={i} className="inline" htmlFor={`piece-${c.field}-${c.cell}-${i}`}>
                    <bdi className="mono" dir="auto">{p.text}</bdi> is
                    <select id={`piece-${c.field}-${c.cell}-${i}`} value={choices[`${id(c)}\u0000${i}`] ?? ''} onChange={(e) => setChoices((x) => ({ ...x, [`${id(c)}\u0000${i}`]: e.target.value }))}>
                      <option value="">Not read yet</option>
                      <option value={NOTE}>A note, not compared</option>
                      {listOf(c.field).map((v) => <option key={v} value={v}>The value {v}</option>)}
                    </select>
                  </label>
                ) : (
                  <span key={i} className="tag">{p.kind === 'value' ? 'value' : 'note'}: <bdi dir="auto">{p.text}</bdi></span>
                ))}
                <button type="button" className="btn small" disabled={!manual} onClick={() => manual && onConfirm(c.field, c.cell, manual)}>Use this reading</button>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
