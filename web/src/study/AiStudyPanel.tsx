// AI reads the layout (task 5, DEC-083; automatic since DEC-090). With AI set
// up, a file whose layout has no saved match is read by the default model as
// soon as it is chosen; the answer is checked against the whole sheet, then
// applied as the starting point the user confirms ("Undo" puts the earlier
// choices back). Without AI set up, it offers "Set up AI". What AI is doing and what it was sent are said on the
// page (DEC-094): the reading's stages while it runs, then the exact rows sent.
import { useEffect, useRef, useState } from 'react';
import { studySentRows, type SheetGrid, type StudyField } from '@vcrm-sync/shared';
import { runStudy, type StudyResult } from './aiStudy';
import type { StudyPair } from '@vcrm-sync/shared';
import type { AiSettings } from './aiSettings';
import type { AiRoute } from './aiStudy';
import { Spinner } from '../fx/busy';
import type { AiApplied } from './AiReadTag';
import { Icon } from '../icons/Icon';

/** What applying a reading did (A7): the headers paired, the ones the person had paired otherwise, and the undo. */
const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`;

export interface StudyApplied {
  applied: string[];
  kept: string[];
  undo: () => void;
}

export function AiStudyPanel({ route, available, settings, auto, grid, sheet, fields, idField, onApply, onReading, onApplied, onSetUp }: {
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
  /** AI's reading was applied (the model and how many pairs), or was undone, read again or left: the file summary says so. */
  onApplied?: (applied: AiApplied | null) => void;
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
  useEffect(() => () => { abort.current?.abort(); onApplied?.(null); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  async function read() {
    if (!settings) return;
    setError('');
    setResult(null);
    setApplied(null);
    onApplied?.(null);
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
        onApplied?.({ model: settings.model, pairs: a.applied.length });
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
  // A7: the summary counts what was applied, not what AI proposed. DEC-104 (4B): the pairs grouped by state.
  const done = new Set(applied?.applied ?? []);
  const appliedPairs = result?.pairs.filter((p) => p.field && done.has(p.header)) ?? [];
  const review = result?.pairs.filter((p) => p.review) ?? [];
  const kept = result?.pairs.filter((p) => applied?.kept.includes(p.header)) ?? [];
  const notCompared = result?.pairs.filter((p) => !p.field && done.has(p.header)) ?? [];
  const seconds = (r: StudyResult) => (r.seconds < 1 ? 'under 1 s' : `${r.seconds} s`);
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
            <>
              <div className="ai-sum">
                <Icon name="ai-read" className="accent-ic" />
                <p>{undo.current
                  ? <><b>AI read the layout.</b> {plural(appliedPairs.length, 'pair')} applied{review.length ? `, ${review.length} ${review.length === 1 ? 'needs' : 'need'} your review` : ''}{notCompared.length ? `, ${plural(notCompared.length, 'column')} not compared` : ''}.</>
                  : <><b>Undone:</b> the layout is back as it was before AI read it.</>}</p>
                <div className="ai-actions">
                  {undo.current && <button type="button" className="btn small" onClick={() => { undo.current?.(); undo.current = null; onApplied?.(null); setResult({ ...result }); }}><Icon name="arrow_undo" size={16} />Undo</button>}
                  <button type="button" className="btn small" onClick={() => void read()}><Icon name="arrow_clockwise" size={16} />Read again</button>
                </div>
              </div>
              <p className="ai-meta" id="ai-checks">{result.model} · {seconds(result)} · header row {result.headerRow}{result.idColumn ? ` · Customer ID in "${result.idColumn}"` : ''} · checked against all {grid.rows.length} rows: {result.idColumn ? `"${result.idColumn}" is filled and unique, ` : ''}every column exists, each choice column holds its field's values or known codes.</p>
              {undo.current && <p className="ai-instr">Review the pairs below before you compare. Pairs you set yourself are never changed by AI.</p>}
            </>
          ) : (
            <div className="ai-sum">
              <Icon name="warning" filled className="warn-ic" />
              <p className="warn-text">AI's reading did not hold against the whole sheet, so nothing was changed. Pair the columns below yourself.</p>
              <div className="ai-actions"><button type="button" className="btn small" onClick={() => void read()}><Icon name="arrow_clockwise" size={16} />Read again</button></div>
            </div>
          )}
          <details className="ai-sent">
            <summary>What AI was sent</summary>
            <p className="note">Rows {sent.first} to {sent.last} of sheet {sheet} (cells longer than 120 characters cut short), the number of filled and distinct cells per column, and the names of the query's fields. Sent to {result.model} with your Open WebUI key. Nothing else from the file left this browser.</p>
          </details>
          {review.length > 0 && (
            // Needs action: never folded (spec #6).
            <section className="ai-group review" id="ai-review" aria-label="Needs your review">
              <div className="ai-group-head"><h3><StateMark s="review" /><span className="ai-count">{review.length}</span></h3><span className="muted">Not applied until you pair them below.</span></div>
              <PairTable rows={review.map((p) => ({ ...p, state: 'review' as const }))} label={label} caption="Needs your review" />
            </section>
          )}
          {appliedPairs.length > 0 && undo.current && (
            <details className="ai-group" open>
              <summary><h3><StateMark s="applied" /><span className="ai-count">{appliedPairs.length}</span></h3><span className="muted">Compared as shown, unless you change them below.</span></summary>
              <PairTable rows={appliedPairs.map((p) => ({ ...p, state: 'applied' as const }))} label={label} caption="Applied" />
            </details>
          )}
          {kept.length > 0 && (
            <details className="ai-group" id="ai-kept" open>
              <summary><h3><StateMark s="kept" /><span className="ai-count">{kept.length}</span></h3><span className="muted">You paired these yourself; AI suggested otherwise.</span></summary>
              <PairTable rows={kept.map((p) => ({ ...p, state: 'kept' as const }))} label={label} caption="Kept your choice" />
            </details>
          )}
          {notCompared.length > 0 && undo.current && (
            <details className="ai-group">
              <summary><h3><StateMark s="not-compared" /><span className="ai-count">{notCompared.length}</span></h3><span className="muted">AI suggests leaving these out.</span></summary>
              <PairTable rows={notCompared.map((p) => ({ ...p, state: 'not-compared' as const }))} label={label} caption="Not compared" />
            </details>
          )}
          {result.problems.length > 0 && (
            <details className="ai-group" id="ai-not-used" open={result.headerRow === undefined}>
              <summary><h3><StateMark s="not-used" /><span className="ai-count">{result.problems.length}</span></h3><span className="muted">Parts of AI's answer the checks refused.</span></summary>
              <ul className="ai-refused">{result.problems.map((p, i) => <li key={i}>{p}</li>)}</ul>
            </details>
          )}
        </div>
      ) : (
        <div className="ai-sum ai-idle" id="ai-idle">
          <Icon name="ai-read" className="accent-ic" />
          <p>{error ? <span className="warn-text">{error} </span> : <><b>AI can read this layout.</b> This file's layout is already saved; AI can still suggest the pairs for you to review. </>}
            <button type="button" className="btn small" onClick={() => void read()}><Icon name={error ? 'arrow_clockwise' : 'ai-read'} size={16} />{error ? 'Try again' : 'Read the layout with AI'}</button>
          </p>
        </div>
      )}
    </section>
  );
}

type PairState = 'review' | 'applied' | 'kept' | 'not-compared' | 'not-used';
const STATE: Record<PairState, { label: string; icon: 'warning' | 'checkmark_circle' | 'edit' | 'info' | 'dismiss'; filled: boolean }> = {
  review: { label: 'Needs your review', icon: 'warning', filled: true },
  applied: { label: 'Applied', icon: 'checkmark_circle', filled: true },
  kept: { label: 'Kept your choice', icon: 'edit', filled: false },
  'not-compared': { label: 'Not compared', icon: 'info', filled: false },
  'not-used': { label: 'Not used', icon: 'dismiss', filled: false },
};
/** A state as an icon and its word: never colour alone; amber only for what needs review (DEC-104). */
function StateMark({ s }: { s: PairState }) {
  return <span className={`ai-state ${s}`}><Icon name={STATE[s].icon} filled={STATE[s].filled} size={16} />{STATE[s].label}</span>;
}
const CONFIDENCE = { high: 'High', medium: 'Medium', low: 'Low' } as const;
/** AI's pairs in stable columns: the app's check result visible, AI's own reason folded. */
function PairTable({ rows, label, caption }: { rows: (StudyPair & { state: PairState })[]; label: (f: string) => string; caption: string }) {
  return (
    <div className="ai-table-box">
      <table className="ai-table">
        <caption className="sr">{caption}</caption>
        <thead><tr><th scope="col">Column in the file</th><th scope="col">TFS field</th><th scope="col">State</th><th scope="col">AI's confidence</th><th scope="col">Why</th></tr></thead>
        <tbody>
          {rows.map((p) => (
            <tr key={p.header} className={p.state === 'review' ? 'attn' : undefined}>
              <th scope="row"><bdi dir="auto">{p.header}</bdi></th>
              <td>{p.field ? label(p.field) : <span className="muted">none</span>}</td>
              <td><StateMark s={p.state} /></td>
              <td>{CONFIDENCE[p.confidence]}</td>
              <td className="ai-why">
                {p.review && <p className="warn-text">{p.review}</p>}
                {p.reason ? <details><summary>AI's reason</summary><p>{p.reason}</p></details> : <span className="muted">No reason given</span>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
