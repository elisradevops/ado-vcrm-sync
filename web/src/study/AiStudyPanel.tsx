// "Ask AI to read the layout" in the Columns step (task 5, DEC-083). The
// model's answer is checked against the whole sheet before it is shown; the
// user applies it or not. The Open WebUI key stays in this component's memory.
import { useEffect, useRef, useState } from 'react';
import type { SheetGrid, StudyField } from '@vcrm-sync/shared';
import { listModels, relayHasAi, runStudy, type StudyResult } from './aiStudy';
import { Spinner } from '../fx/busy';

export function AiStudyPanel({ relayUrl, grid, fields, idField, onApply }: { relayUrl: string; grid: SheetGrid; fields: StudyField[]; idField: string; onApply: (r: StudyResult) => void }) {
  const [key, setKey] = useState('');
  const [models, setModels] = useState<string[] | null>(null);
  const [model, setModel] = useState('');
  const [busy, setBusy] = useState<{ what: string; started: number } | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const [error, setError] = useState('');
  const [result, setResult] = useState<StudyResult | null>(null);
  const abort = useRef<AbortController | null>(null);
  const [available, setAvailable] = useState<boolean | 'unknown' | null>(null);
  useEffect(() => {
    let live = true;
    void relayHasAi(relayUrl).then((a) => live && setAvailable(a));
    return () => {
      live = false;
    };
  }, [relayUrl]);
  const session = { relayUrl, key: key.trim() };
  const label = (f: string) => fields.find((x) => x.referenceName === f)?.name ?? f;

  useEffect(() => {
    if (!busy) return;
    const t = setInterval(() => setElapsed(Math.round((Date.now() - busy.started) / 1000)), 1000);
    return () => clearInterval(t);
  }, [busy]);
  useEffect(() => () => abort.current?.abort(), []);

  async function loadModels() {
    setError('');
    setBusy({ what: 'Loading the models', started: Date.now() });
    try {
      const list = await listModels(session);
      setModels(list);
      setModel((m) => (list.includes(m) ? m : list[0] ?? ''));
      if (!list.length) setError('Open WebUI offers no models for this key.');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(null);
    }
  }

  async function ask() {
    setError('');
    setResult(null);
    abort.current = new AbortController();
    setElapsed(0);
    setBusy({ what: `Asking ${model}`, started: Date.now() });
    try {
      setResult(await runStudy(session, model, grid, fields, idField, abort.current.signal));
    } catch (err) {
      if ((err as Error).name !== 'AbortError') setError((err as Error).message);
    } finally {
      setBusy(null);
    }
  }

  if (available === null) return null; // asking the relay; nothing to show yet
  if (available === false) {
    return (
      <p className="muted" id="ai-off">
        AI layout reading is not available here: this relay has no Open WebUI address. Pair the columns below yourself.
      </p>
    );
  }
  return (
    <section className="ai-box" aria-labelledby="ai-title">
      <h3 id="ai-title">Ask AI to read the layout</h3>
      <p className="muted">Sends the header rows, 10 sample rows and column statistics of this sheet to Open WebUI, with your own key. The key is kept for this session only and is never saved.</p>
      <div className="inline">
        <label className="field" htmlFor="owui-key" style={{ flex: '1 1 220px' }}>
          Open WebUI key
          <input id="owui-key" type="password" autoComplete="off" value={key} onChange={(e) => { setKey(e.target.value); setModels(null); }} />
        </label>
        <button type="button" className="btn" disabled={!key.trim() || !!busy} onClick={() => void loadModels()}>Load models</button>
        {models && models.length > 0 && (
          <>
            <label className="field" htmlFor="ai-model">
              Model
              <select id="ai-model" value={model} onChange={(e) => setModel(e.target.value)}>
                {models.map((m) => <option key={m} value={m}>{m}</option>)}
              </select>
            </label>
            <button type="button" className="btn primary" disabled={!model || !!busy} onClick={() => void ask()}>Ask AI</button>
          </>
        )}
      </div>
      {busy && (
        <p className="muted ai-busy" role="status">
          <Spinner size={12} /> {busy.what}… {elapsed} s{' '}
          {abort.current && busy.what.startsWith('Asking') && <button type="button" className="btn small" onClick={() => abort.current?.abort()}>Cancel</button>}
        </p>
      )}
      {error && <p className="error" role="alert">{error}</p>}
      {result && (
        <div className="ai-result" role="status" id="ai-result">
          <p>
            <b>{result.model}</b> suggests{result.headerRow !== undefined ? ` header row ${result.headerRow}` : ''}
            {result.idColumn ? `, "${result.idColumn}" as the Customer ID column` : ''}
            {(() => { const n = result.pairs.filter((p) => p.field).length; return `, and ${n} column pair${n === 1 ? '' : 's'}`; })()} ({result.seconds} s). Each part was checked against the whole sheet.
          </p>
          {result.pairs.length > 0 && (
            <table className="pairs">
              <caption className="sr">Suggested column pairs</caption>
              <thead><tr><th scope="col">Customer column</th><th scope="col">TFS field</th><th scope="col">Confidence</th><th scope="col">Why</th></tr></thead>
              <tbody>
                {result.pairs.map((p) => (
                  <tr key={p.header}><td>{p.header}</td><td>{p.field ? label(p.field) : 'Not compared'}</td><td className={`conf ${p.confidence}`}>{p.confidence}</td><td className="sample" title={p.reason}>{p.reason}</td></tr>
                ))}
              </tbody>
            </table>
          )}
          {result.problems.length > 0 && (
            <>
              <p className="warn-text">Not used:</p>
              <ul className="problems">{result.problems.map((p, i) => <li key={i}>{p}</li>)}</ul>
            </>
          )}
          <div className="inline">
            <button type="button" className="btn primary" disabled={result.headerRow === undefined} onClick={() => { onApply(result); setResult(null); }}>Apply these suggestions</button>
            <button type="button" className="btn" onClick={() => setResult(null)}>Dismiss</button>
          </div>
        </div>
      )}
    </section>
  );
}
