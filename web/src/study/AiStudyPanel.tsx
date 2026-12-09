// AI reads the layout (task 5, DEC-083; automatic since DEC-090). With AI set
// up, a file whose layout has no saved match is read by the default model as
// soon as it is chosen; the answer is checked against the whole sheet, then
// applied as the starting point the user confirms ("Undo" puts the earlier
// choices back). Without AI set up, it offers "Set up AI". What AI is doing and what it was sent are said on the
// page (DEC-094): the reading's stages while it runs, then the exact rows sent.
import { useEffect, useRef, useState } from 'react';
import { studySentRows, type SheetGrid, type StudyField } from '@vcrm-sync/shared';
import { runStudy, type StudyResult } from './aiStudy';
import type { AiSettings } from './aiSettings';
import type { AiRoute } from './aiStudy';
import { Spinner } from '../fx/busy';
import { Icon } from '../icons/Icon';

/** What applying a reading did (A7): the headers paired, the ones the person had paired otherwise, and the undo. */
export interface StudyApplied {
  applied: string[];
  kept: string[];
  undo: () => void;
}

export function AiStudyPanel({ route, available, settings, auto, grid, sheet, fields, idField, onApply, onReading, onSetUp }: {
  /** The way to Open WebUI: direct (DEC-097) or through the relay. */
  route: AiRoute;
  /** AI is set up here (an Open WebUI address). */
  available: boolean;
  /** The user's working AI settings, or null when AI is not set up (or the key stopped working). */
  settings: AiSettings | null;
  /** Read the layout as soon as this panel shows (a new layout with no saved match). */
  auto: boolean;
  grid: SheetGrid;
  /** The sheet's name, to say which rows were sent. */
  sheet: string;
  fields: StudyField[];
  idField: string;
  /** Applies the result; returns what it applied and how to undo it. */
  onApply: (r: StudyResult) => StudyApplied;
  /** Told when a reading starts and ends (the header's AI button says so). */
  onReading?: (reading: boolean) => void;
  onSetUp: () => void;
}) {
  const [busy, setBusy] = useState<number | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const [error, setError] = useState('');
  const [result, setResult] = useState<StudyResult | null>(null);
  const undo = useRef<(() => void) | null>(null);
  const [applied, setApplied] = useState<Omit<StudyApplied, 'undo'> | null>(null);
  const abort = useRef<AbortController | null>(null);
  const label = (f: string) => fields.find((x) => x.referenceName === f)?.name ?? f;
  const sent = studySentRows(grid);
  useEffect(() => onReading?.(busy !== null), [busy]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => onReading?.(false), []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (busy === null) return;
    const t = setInterval(() => setElapsed(Math.round((Date.now() - busy) / 1000)), 1000);
    return () => clearInterval(t);
  }, [busy]);
  useEffect(() => () => abort.current?.abort(), []);

  async function read() {
    if (!settings) return;
    setError('');
    setResult(null);
    setApplied(null);
    undo.current = null;
    abort.current?.abort();
    abort.current = new AbortController();
    setElapsed(0);
    setBusy(Date.now());
    try {
      const r = await runStudy({ route, key: settings.key }, settings.model, grid, fields, idField, abort.current.signal);
      setResult(r);
      if (r.headerRow !== undefined) {
        const a = onApply(r);
        undo.current = a.undo;
        setApplied({ applied: a.applied, kept: a.kept });
      }
    } catch (err) {
      if ((err as Error).name !== 'AbortError') setError((err as Error).message);
    } finally {
      setBusy(null);
    }
  }
  // When the panel appears (the parent keys it by file and sheet), with the settings it had then. The cleanup cancels a
  // reading still running, so a remount (React's development double run included) starts one afresh.
  useEffect(() => {
    if (!auto || !settings) return;
    void read();
    return () => abort.current?.abort();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  if (!available) {
    return <p className="muted" id="ai-off">AI layout reading is not available here: this relay has no Open WebUI address. Pair the columns below yourself.</p>;
  }
  if (!settings) {
    return (
      <p className="ai-line" id="ai-setup">
        AI can read this file's layout for you. <button type="button" className="btn small" onClick={onSetUp}>Set up AI</button>
      </p>
    );
  }
  // A7: the summary counts what was applied, not what AI proposed.
  const done = new Set(applied?.applied ?? []);
  const appliedPairs = result?.pairs.filter((p) => p.field && done.has(p.header)) ?? [];
  const review = result?.pairs.filter((p) => p.review) ?? [];
  const kept = result?.pairs.filter((p) => applied?.kept.includes(p.header)) ?? [];
  const notCompared = result?.pairs.filter((p) => !p.field && done.has(p.header)) ?? [];
  const pairs = appliedPairs.length;
  const why = (p: { reason: string }) => (p.reason ? <span className="muted"> AI's reason: {p.reason}</span> : null);
  return (
    <section className="ai-box" aria-label="AI layout reading">
      {busy !== null ? (
        <div className="ai-busy" role="status">
          <ol className="ai-stages">
            <li className="done"><Icon name="checkmark_circle" filled size={16} /> Read the sheet: {grid.rows.length} rows</li>
            <li className="now"><Spinner size={12} /><span>Sent rows {sent.first} to {sent.last} to <b>{settings.model}</b>; waiting for its answer · {elapsed} s</span></li>
            <li><span aria-hidden="true">○</span> Check the answer against all {grid.rows.length} rows</li>
          </ol>
          <div className="inline">
            <button type="button" className="btn small" onClick={() => abort.current?.abort()}>Cancel</button>
            <span className="note">Usually 10 to 60 s, depending on the model. You can pair the columns below meanwhile.</span>
          </div>
        </div>
      ) : result ? (
        <div className="ai-result" role="status" id="ai-result">
          {result.headerRow !== undefined ? (
            <p className="hang"><Icon name="ai-read" className="accent-ic" /><span>
              {undo.current ? 'AI read the layout' : 'Undone: AI had suggested'} with <b>{result.model}</b> in {result.seconds < 1 ? 'under 1 s' : `${result.seconds} s`}, checked against all {grid.rows.length} rows: header row {result.headerRow}
              {result.idColumn ? `, Customer ID in "${result.idColumn}"` : ''}, {pairs} column pair{pairs === 1 ? '' : 's'}{review.length ? `; ${review.length} kept for your review` : ''}. {undo.current ? 'Check them below before you compare.' : ''}</span>
            </p>
          ) : (
            <p className="warn-text">AI's reading did not hold against the whole sheet, so nothing was changed. Pair the columns below yourself.</p>
          )}
          <details className="ai-sent">
            <summary>What AI was sent</summary>
            <p className="note">Rows {sent.first} to {sent.last} of sheet {sheet} (cells longer than 120 characters cut short), the number of filled and distinct cells per column, and the names of the query's fields. Sent to {result.model} with your Open WebUI key. Nothing else from the file left this browser.</p>
          </details>
          {result.headerRow !== undefined && (
            <p className="note" id="ai-checks">Checked against all {grid.rows.length} rows: {result.idColumn ? `"${result.idColumn}" is filled and unique, ` : ''}every column exists, and each choice column holds its field's values or known codes.</p>
          )}
          {review.length > 0 && (
            <div id="ai-review">
              <p className="warn-text">Needs your review, not applied:</p>
              <ul className="problems">{review.map((p) => <li key={p.header}>{p.header} → {label(p.field)}: {p.review}{why(p)}</li>)}</ul>
            </div>
          )}
          {kept.length > 0 && (
            <p className="note" id="ai-kept">Kept your choice for {kept.map((p) => `"${p.header}" (AI suggested ${p.field ? label(p.field) : 'not comparing it'})`).join(', ')}.</p>
          )}
          {(appliedPairs.length > 0 || notCompared.length > 0) && (
            <details>
              <summary>What AI applied, and why</summary>
              <ul className="study-list">
                {appliedPairs.map((p) => <li key={p.header}>{p.header} → {label(p.field)} ({p.confidence}).{why(p)}</li>)}
                {notCompared.map((p) => <li key={p.header}>{p.header}: not compared.{why(p)}</li>)}
              </ul>
            </details>
          )}
          {result.problems.length > 0 && (
            <>
              <p className="warn-text">Not used:</p>
              <ul className="problems">{result.problems.map((p, i) => <li key={i}>{p}</li>)}</ul>
            </>
          )}
          <div className="inline">
            {undo.current && <button type="button" className="btn small" onClick={() => { undo.current?.(); undo.current = null; setResult({ ...result }); }}><Icon name="arrow_undo" size={16} />Undo</button>}
            <button type="button" className="btn small" onClick={() => void read()}><Icon name="arrow_clockwise" size={16} />Read the layout again</button>
          </div>
        </div>
      ) : (
        <p className="ai-line">
          {error ? <span className="warn-text">{error} </span> : 'AI can read this layout for you. '}
          <button type="button" className="btn small" onClick={() => void read()}><Icon name={error ? 'arrow_clockwise' : 'ai-read'} size={16} />{error ? 'Try again' : 'Read the layout with AI'}</button>
        </p>
      )}
    </section>
  );
}
