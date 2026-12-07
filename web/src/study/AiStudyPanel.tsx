// AI reads the layout (task 5, DEC-083; automatic since DEC-090). With AI set
// up, a file whose layout has no saved match is read by the default model as
// soon as it is chosen; the answer is checked against the whole sheet, then
// applied as the starting point the user confirms ("Undo" puts the earlier
// choices back). Without AI set up, it offers "Set up AI".
import { useEffect, useRef, useState } from 'react';
import type { SheetGrid, StudyField } from '@vcrm-sync/shared';
import { runStudy, type StudyResult } from './aiStudy';
import type { AiSettings } from './aiSettings';
import { Spinner } from '../fx/busy';

export function AiStudyPanel({ relayUrl, available, settings, auto, grid, fields, idField, onApply, onSetUp }: {
  relayUrl: string;
  /** The relay has AI (an Open WebUI address). */
  available: boolean;
  /** The user's working AI settings, or null when AI is not set up (or the key stopped working). */
  settings: AiSettings | null;
  /** Read the layout as soon as this panel shows (a new layout with no saved match). */
  auto: boolean;
  grid: SheetGrid;
  fields: StudyField[];
  idField: string;
  /** Applies the result; returns how to undo it. */
  onApply: (r: StudyResult) => () => void;
  onSetUp: () => void;
}) {
  const [busy, setBusy] = useState<number | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const [error, setError] = useState('');
  const [result, setResult] = useState<StudyResult | null>(null);
  const undo = useRef<(() => void) | null>(null);
  const abort = useRef<AbortController | null>(null);
  const label = (f: string) => fields.find((x) => x.referenceName === f)?.name ?? f;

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
    undo.current = null;
    abort.current?.abort();
    abort.current = new AbortController();
    setElapsed(0);
    setBusy(Date.now());
    try {
      const r = await runStudy({ relayUrl, key: settings.key }, settings.model, grid, fields, idField, abort.current.signal);
      setResult(r);
      if (r.headerRow !== undefined) undo.current = onApply(r);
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
  const pairs = result?.pairs.filter((p) => p.field).length ?? 0;
  return (
    <section className="ai-box" aria-label="AI layout reading">
      {busy !== null ? (
        <p className="ai-line ai-busy" role="status">
          <Spinner size={12} /> AI is reading the layout with <b>{settings.model}</b>… {elapsed} s{' '}
          <button type="button" className="btn small" onClick={() => abort.current?.abort()}>Cancel</button>
        </p>
      ) : result ? (
        <div className="ai-result" role="status" id="ai-result">
          {result.headerRow !== undefined ? (
            <p>
              {undo.current ? 'AI read the layout' : 'Undone: AI had suggested'} with <b>{result.model}</b> in {result.seconds} s: header row {result.headerRow}
              {result.idColumn ? `, Customer ID in "${result.idColumn}"` : ''}, {pairs} column pair{pairs === 1 ? '' : 's'}. {undo.current ? 'Check them below before you compare.' : ''}
            </p>
          ) : (
            <p className="warn-text">AI's reading did not hold against the whole sheet, so nothing was changed. Pair the columns below yourself.</p>
          )}
          {result.pairs.length > 0 && (
            <details>
              <summary>What AI suggested, and why</summary>
              <ul className="problems">{result.pairs.map((p) => <li key={p.header}>{p.header} → {p.field ? label(p.field) : 'not compared'} ({p.confidence}){p.reason ? `: ${p.reason}` : ''}</li>)}</ul>
            </details>
          )}
          {result.problems.length > 0 && (
            <>
              <p className="warn-text">Not used:</p>
              <ul className="problems">{result.problems.map((p, i) => <li key={i}>{p}</li>)}</ul>
            </>
          )}
          <div className="inline">
            {undo.current && <button type="button" className="btn small" onClick={() => { undo.current?.(); undo.current = null; setResult({ ...result }); }}>Undo</button>}
            <button type="button" className="btn small" onClick={() => void read()}>Read the layout again</button>
          </div>
        </div>
      ) : (
        <p className="ai-line">
          {error ? <span className="warn-text">{error} </span> : 'AI can read this layout for you. '}
          <button type="button" className="btn small" onClick={() => void read()}>{error ? 'Try again' : 'Read the layout with AI'}</button>
        </p>
      )}
    </section>
  );
}
