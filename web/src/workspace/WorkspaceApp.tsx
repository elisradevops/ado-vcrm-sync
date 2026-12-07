// The VCRM Sync workspace, look "Clean" (DEC-080). Setup is one column of
// steps that can be filled in any order (PF-01: not a wizard) with a sticky
// Compare bar; Compare runs the real pipeline (sheet reading, column pairing,
// TFS retrieval, the comparison) and shows the results. Nothing is saved:
// pairs and dictionary entries last for the session (saving comes with DIC-2).
import { useEffect, useMemo, useRef, useState, type DragEvent } from 'react';
import { applyMapping, compareRun, headersOf, readWorkbook, suggestHeaderRow, suggestIdColumn, suggestPairs, type CustomerWorkbook, type SheetGrid } from '@vcrm-sync/shared';
import '@fontsource/manrope/latin-400.css';
import '@fontsource/manrope/latin-600.css';
import '@fontsource/manrope/latin-700.css';
import '@fontsource/manrope/latin-800.css';
import './palette.css';
import './workspace.css';
import type { AdoRest } from '../probe/adoRest';
import { describeError } from '../probe/adoRest';
import { toTfsItems } from '../compare/retrieve';
import { Results } from './Ledger';
import { buildFieldSpecs, columnsNotCompared, notComparedNote, toView, valuesNeedingPairs, type RunView } from './model';
import { loadQuery, type QueryData } from './pipeline';
import { matchLayout, mergeSetup, restSetupStore, SetupConflictError, type StoredSetup } from '../settings/setupStore';
import { formatDateTime } from './model';
import { AiStudyPanel } from '../study/AiStudyPanel';
import { historyNote, updateAll, type UpdateItem, type UpdateOutcome } from '../update/updateTfs';
import type { StudyResult } from '../study/aiStudy';

interface FileState {
  name: string;
  wb: CustomerWorkbook;
  sheet: string;
  grid: SheetGrid;
}

const fmt = (n: number) => n.toLocaleString('en-US');
const plural = (n: number, one: string, many = `${one}s`) => `${fmt(n)} ${n === 1 ? one : many}`;

function Step({ n, state, title, children }: { n: number; state: 'done' | 'attention' | 'todo'; title: string; children: React.ReactNode }) {
  return (
    <li className={`step ${state}`}>
      <div className="step-mark" aria-hidden="true">{state === 'done' ? '✓' : state === 'attention' ? '!' : n}</div>
      <div className="step-body">
        <h2>{title}</h2>
        {children}
      </div>
    </li>
  );
}

export function WorkspaceApp({ ado, standaloneBar, relayUrl }: { ado: AdoRest; project: string; standaloneBar?: React.ReactNode; relayUrl?: string }) {
  const [queryRef, setQueryRef] = useState('');
  const [query, setQuery] = useState<{ busy: boolean; data?: QueryData; error?: string }>({ busy: false });
  const [idField, setIdField] = useState('');
  const [file, setFile] = useState<FileState | null>(null);
  const [fileError, setFileError] = useState('');
  const [dragOver, setDragOver] = useState(false);
  const [headerRow, setHeaderRow] = useState(1);
  const [idColumn, setIdColumn] = useState('');
  const [pairs, setPairs] = useState<Record<string, string>>({});
  const [dictionary, setDictionary] = useState<Record<string, Record<string, string>>>({});
  const [view, setView] = useState<RunView | null>(null);
  const [comparedAt, setComparedAt] = useState(() => new Date());
  const [showSetup, setShowSetup] = useState(true);

  const columns = query.data?.columns ?? [];
  const pairable = columns.filter((c) => c.referenceName !== idField && c.referenceName !== 'System.Id' && c.referenceName !== 'System.WorkItemType');
  const headers = useMemo(() => (file ? headersOf(file.grid, headerRow) : []), [file, headerRow]);

  // The saved setup for this ADO project (DEC-081, DEC-082): loaded once, applied over the suggestions.
  const store = useMemo(() => restSetupStore(ado), [ado]);
  const saved = useRef<StoredSetup | null>(null);
  const [savedInfo, setSavedInfo] = useState<{ kind: 'loading' | 'none' | 'loaded' | 'error'; text?: string }>({ kind: 'loading' });
  const [saveNote, setSaveNote] = useState<{ kind: 'ok' | 'conflict' | 'error'; text: string } | null>(null);
  useEffect(() => {
    let live = true;
    store.load().then(
      (s) => {
        if (!live) return;
        saved.current = s;
        if (!s) return setSavedInfo({ kind: 'none' });
        setQueryRef((q) => q || s.setup.queryRef);
        setDictionary((d) => ({ ...s.setup.valuePairs, ...d }));
        setSavedInfo({ kind: 'loaded', text: `Loaded the saved setup for ${ado.project}, saved ${formatDateTime(s.setup.savedAt)}.` });
      },
      (err) => live && setSavedInfo({ kind: 'error', text: `The saved setup could not be loaded, so nothing was filled in. (${describeError(err).slice(0, 120)})` }),
    );
    return () => {
      live = false;
    };
  }, [store, ado.project]);

  function suggest(grid: SheetGrid, cols = columns, idf = idField) {
    const s = saved.current?.setup;
    const layout = s ? matchLayout(s.layouts, (r) => headersOf(grid, r)) : null;
    const hr = layout?.headerRow ?? suggestHeaderRow(grid) ?? 1;
    const hs = headersOf(grid, hr);
    setHeaderRow(hr);
    setIdColumn(layout?.idColumn ?? suggestIdColumn(hs) ?? '');
    const usable = cols.filter((c) => c.referenceName !== idf && c.referenceName !== 'System.Id');
    const next: Record<string, string> = Object.fromEntries(suggestPairs(hs, usable).map((p) => [p.header, p.field]));
    // Saved column pairs win over name suggestions, for the headers this file has and fields this query has.
    for (const h of hs) {
      const f = s?.columnPairs[h];
      if (f !== undefined && (f === '' || usable.some((c) => c.referenceName === f))) next[h] = f;
    }
    setPairs(next);
  }

  async function saveSetup(force = false, dict = dictionary) {
    const layout = { headers: headers.filter(Boolean), headerRow, idColumn };
    const run = { queryRef: queryRef.trim(), idField, valuePairs: dict, columnPairs: Object.fromEntries(headers.filter((h) => h && h !== idColumn).map((h) => [h, pairs[h] ?? ''])), layout };
    try {
      if (force) saved.current = await store.load(); // take the newer version's etag, then save over it knowingly
      const merged = mergeSetup(saved.current?.setup ?? null, run, new Date());
      const etag = await store.save(merged, saved.current?.etag || null);
      saved.current = { setup: merged, etag };
      setSaveNote({ kind: 'ok', text: `Setup saved for ${ado.project}` });
    } catch (err) {
      if (err instanceof SetupConflictError) setSaveNote({ kind: 'conflict', text: `${err.message} Your comparison ran; your setup was not saved.` });
      else setSaveNote({ kind: 'error', text: `The setup could not be saved; the comparison is not affected. (${describeError(err).slice(0, 120)})` });
    }
  }

  async function readQuery() {
    setQuery({ busy: true });
    try {
      const data = await loadQuery(ado, queryRef.trim());
      setQuery({ busy: false, data });
      const savedId = saved.current?.setup.idField;
      const idf = savedId && data.idFields.includes(savedId) ? savedId : data.idFields[0];
      setIdField(idf);
      if (file) suggest(file.grid, data.columns, idf);
    } catch (err) {
      setQuery({ busy: false, error: describeError(err) });
    }
  }

  async function pickFile(f: File | undefined) {
    setFileError('');
    if (!f) return;
    if (f.size === 0) {
      setFile(null);
      setFileError(`${f.name} is empty. Choose the customer's VCRM file.`);
      return;
    }
    try {
      const wb = readWorkbook(await f.arrayBuffer());
      const sheet = wb.sheets[0];
      const grid = wb.grid(sheet);
      setFile({ name: f.name, wb, sheet, grid });
      suggest(grid);
    } catch (err) {
      setFile(null);
      setFileError(`${f.name} could not be read as an Excel workbook or CSV file. It may be damaged or in another format. (${describeError(err)})`);
    }
  }

  function onDrop(e: DragEvent<HTMLLabelElement>) {
    e.preventDefault();
    setDragOver(false);
    void pickFile(e.dataTransfer.files[0]);
  }

  function pickSheet(sheet: string) {
    if (!file) return;
    const grid = file.wb.grid(sheet);
    setFile({ ...file, sheet, grid });
    suggest(grid);
  }

  /** The first non-empty value under a header, shown as an example next to each column pair. */
  function sampleOf(header: string): string {
    if (!file) return '';
    const i = headers.indexOf(header);
    for (let r = headerRow - file.grid.firstRow + 1; r < file.grid.rows.length; r++) if (file.grid.rows[r]?.[i]?.trim()) return file.grid.rows[r][i];
    return '';
  }

  const pairList = Object.entries(pairs).filter(([h, f]) => f && h !== idColumn).map(([header, field]) => ({ header, field }));
  const mapped = useMemo(() => (file && idColumn ? applyMapping(file.grid, { headerRow, idColumn, pairs: pairList }) : null), [file, idColumn, headerRow, JSON.stringify(pairList)]); // eslint-disable-line react-hooks/exhaustive-deps
  const pending = useMemo(() => (mapped ? valuesNeedingPairs(mapped.customer, buildFieldSpecs(columns, pairList.map((p) => p.field), {})) : {}), [mapped, columns]); // eslint-disable-line react-hooks/exhaustive-deps
  const unpairedValues = Object.entries(pending).reduce((n, [f, vs]) => n + vs.filter((v) => !dictionary[f]?.[v.value]).length, 0);
  const ready = !!query.data && !!mapped && mapped.customer.length > 0;
  const labels = Object.fromEntries(columns.map((c) => [c.referenceName, c.name]));

  function compare(dict = dictionary, data = query.data) {
    if (!data || !mapped) return;
    const cols = data.columns;
    const specs = buildFieldSpecs(cols, pairList.map((p) => p.field), dict);
    const tfs = toTfsItems(data.retrieval.items, idField);
    const out = compareRun({ customer: mapped.customer, tfs, fields: specs, retrieval: data.retrieval.retrieval, availableFields: cols.map((c) => c.referenceName) });
    const v = toView(out, mapped.customer, tfs, specs, Object.fromEntries(cols.map((c) => [c.referenceName, c.name])));
    const note = notComparedNote(columnsNotCompared(cols, pairList.map((p) => p.field), idField));
    setView(note ? { ...v, runNotes: [...v.runNotes, note] } : v);
    setComparedAt(new Date());
    setShowSetup(false);
    setSaveNote(null);
    setOutcomes({});
    void saveSetup(false, dict);
  }

  // Updating TFS (DEC-084, DEC-085): one item at a time, each outcome shown as it lands.
  const [outcomes, setOutcomes] = useState<Record<string, UpdateOutcome>>({});
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [comparing, setComparing] = useState(false);
  const stopUpdate = useRef<AbortController | null>(null);
  async function runUpdate(items: UpdateItem[]) {
    stopUpdate.current = new AbortController();
    setProgress({ done: 0, total: items.length });
    const when = formatDateTime(comparedAt.toISOString());
    await updateAll(ado, items, (i) => historyNote(file?.name ?? 'the customer file', when, i.writes.map((w) => w.label)), (key, o, done) => {
      setOutcomes((prev) => ({ ...prev, [key]: o }));
      setProgress({ done, total: items.length });
    }, stopUpdate.current.signal);
    setProgress(null);
  }
  /** After an update: read the query again and compare with the same setup, so updated items show as TFS has them. */
  async function compareAgain() {
    setComparing(true);
    try {
      const data = await loadQuery(ado, queryRef.trim());
      setQuery({ busy: false, data });
      compare(dictionary, data);
    } catch (err) {
      setSaveNote({ kind: 'error', text: `The query could not be read again: ${describeError(err)}` });
    } finally {
      setComparing(false);
    }
  }

  const [studyNote, setStudyNote] = useState('');
  /** AI layout suggestions (task 5), already checked against the sheet: applied over the current choices. */
  function applyStudy(r: StudyResult) {
    if (r.headerRow !== undefined) setHeaderRow(r.headerRow);
    if (r.idColumn) setIdColumn(r.idColumn);
    setPairs((p) => ({ ...p, ...Object.fromEntries(r.pairs.map((x) => [x.header, x.field])) }));
    setStudyNote(`Applied the suggestions from ${r.model}. Check the pairs below before you compare.`);
  }

  /** From the inspector (task 9): pair a customer value, then compare again with the pair in place. */
  function addPair(field: string, value: string, to: string) {
    const dict = { ...dictionary, [field]: { ...(dictionary[field] ?? {}), [value]: to } };
    setDictionary(dict);
    compare(dict);
  }

  const setPair = (header: string, field: string) => setPairs((p) => ({ ...p, [header]: field }));
  const setValue = (field: string, value: string, to: string) =>
    setDictionary((d) => {
      const next = { ...(d[field] ?? {}) };
      if (to) next[value] = to;
      else delete next[value];
      return { ...d, [field]: next };
    });
  const problemText = (kind: string, header: string) =>
    kind === 'id-column-not-found' ? `There is no "${header}" column in row ${headerRow}.` : kind === 'header-ambiguous' ? `"${header}" appears twice in row ${headerRow}; it is not compared.` : `There is no "${header}" column any more.`;

  const setup = (
    <main className="steps">
      <header className="steps-head">
        <h1>Set up the comparison</h1>
        <p>Pick the TFS query and the customer file, check how columns and values pair, then compare.</p>
        {(savedInfo.kind === 'loaded' || savedInfo.kind === 'error') && <p className={savedInfo.kind === 'error' ? 'warn-text' : 'muted'} role="status" id="saved-status">{savedInfo.text}</p>}
      </header>
      <ol className="step-list">
        <Step n={1} title="TFS query" state={query.data ? (query.data.retrieval.unread.length ? 'attention' : 'done') : 'todo'}>
          <div className="inline">
            <label className="field" htmlFor="query-ref" style={{ flex: '1 1 320px' }}>
              Saved query: path, ID or link
              <input id="query-ref" type="text" placeholder="Shared Queries/VCRM, or paste the query's link" value={queryRef} onChange={(e) => setQueryRef(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && queryRef.trim() && void readQuery()} />
            </label>
            <button className="btn" type="button" disabled={!queryRef.trim() || query.busy} onClick={() => void readQuery()}>
              {query.busy ? 'Reading the query…' : 'Read the query'}
            </button>
          </div>
          {query.error && <p className="error" role="alert">{query.error}</p>}
          {query.data && (
            <>
              <p className="muted" role="status" id="query-status">
                <b>{query.data.retrieval.query.name}</b>: {plural(query.data.retrieval.retrieval.returnedIds.length, 'work item')}, {plural(columns.length, 'column')}.
                {query.data.retrieval.unread.length > 0 && <span className="warn-text"> {plural(query.data.retrieval.unread.length, 'item')} could not be read.</span>}
              </p>
              <label className="field" htmlFor="id-field" style={{ maxWidth: 320 }}>
                Field that holds the Customer ID
                <select id="id-field" value={idField} onChange={(e) => setIdField(e.target.value)}>
                  {query.data.idFields.map((f) => <option key={f} value={f}>{labels[f] ?? f}</option>)}
                </select>
              </label>
            </>
          )}
        </Step>

        <Step n={2} title="Customer file" state={file ? 'done' : 'todo'}>
          <label className={`drop${dragOver ? ' over' : ''}`} htmlFor="vcrm-file" onDragOver={(e) => { e.preventDefault(); setDragOver(true); }} onDragLeave={() => setDragOver(false)} onDrop={onDrop}>
            <input id="vcrm-file" className="sr" type="file" accept=".xlsx,.xlsm,.xls,.csv" onChange={(e) => void pickFile(e.target.files?.[0])} />
            {file ? <b>{file.name}</b> : <b>Drop the VCRM workbook here or <u>choose a file</u></b>}
            <span>{file ? `${fmt(file.grid.rows.length)} rows on this sheet${file.grid.hiddenRows.length ? `, ${file.grid.hiddenRows.length} hidden` : ''}${file.grid.warnings.length ? `, ${plural(file.grid.warnings.length, 'formula')} without a saved value` : ''}. Choose another file to replace it.` : 'Excel workbook (.xlsx, .xls) or CSV. It is read in this browser and not uploaded anywhere.'}</span>
          </label>
          {fileError && <p className="error" role="alert">{fileError}</p>}
          {file && !file.grid.rows.some((r) => r.some((c) => c.trim())) && (
            <p className="error" role="alert">The sheet {file.sheet} is empty.{file.wb.sheets.length > 1 ? ' Choose another sheet.' : ' Choose another file.'}</p>
          )}
          {file && file.wb.sheets.length > 0 && (
            <label className="field" htmlFor="sheet" style={{ maxWidth: 320 }}>
              Sheet
              <select id="sheet" value={file.sheet} onChange={(e) => pickSheet(e.target.value)}>
                {file.wb.sheets.map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
            </label>
          )}
        </Step>

        <Step n={3} title="Columns" state={mapped && !mapped.problems.length && pairList.length ? 'done' : mapped?.problems.length ? 'attention' : 'todo'}>
          {!file ? (
            <p className="muted">Choose the customer file to pair its columns with TFS fields.</p>
          ) : (
            <>
              <div className="row2">
                <label className="field" htmlFor="header-row">
                  Header row
                  <input id="header-row" type="number" min={file.grid.firstRow} value={headerRow} onChange={(e) => setHeaderRow(Number(e.target.value) || file.grid.firstRow)} />
                </label>
                <label className="field" htmlFor="id-column">
                  Customer ID column
                  <select id="id-column" value={idColumn} onChange={(e) => setIdColumn(e.target.value)}>
                    <option value="">Choose a column</option>
                    {headers.filter(Boolean).map((h) => <option key={h} value={h}>{h}</option>)}
                  </select>
                </label>
              </div>
              {query.data && relayUrl && (
                <AiStudyPanel relayUrl={relayUrl} grid={file.grid} fields={columns} idField={idField} onApply={applyStudy} />
              )}
              {studyNote && <p className="muted" role="status" id="study-note">{studyNote}</p>}
              {!query.data ? (
                <p className="muted">Read the query to pair the other columns with its fields.</p>
              ) : (
                <table className="pairs">
                  <caption className="sr">Column pairs</caption>
                  <thead><tr><th scope="col">Customer column</th><th scope="col"><span className="sr">Pairs with</span></th><th scope="col">TFS field</th><th scope="col">Example</th></tr></thead>
                  <tbody>
                    {headers.filter((h) => h && h !== idColumn).map((h) => (
                      <tr key={h}>
                        <td>{h}</td>
                        <td className="arrow" aria-hidden="true">→</td>
                        <td>
                          <select id={`pair-${h}`} aria-label={`TFS field for ${h}`} value={pairs[h] ?? ''} onChange={(e) => setPair(h, e.target.value)}>
                            <option value="">Not compared</option>
                            {pairable.map((c) => <option key={c.referenceName} value={c.referenceName}>{c.name}</option>)}
                          </select>
                        </td>
                        <td className="sample" dir="auto" title={sampleOf(h)}>{sampleOf(h)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
              {query.data && (() => {
                const left = columnsNotCompared(columns, pairList.map((p) => p.field), idField);
                return left.length > 0 && <p className="muted" role="status">Not compared, no customer column paired: <b>{left.map((c) => c.name).join(', ')}</b>.</p>;
              })()}
              {mapped && mapped.problems.length > 0 && (
                <ul className="problems">{mapped.problems.map((p, i) => <li key={i}>{problemText(p.kind, p.header)}</li>)}</ul>
              )}
            </>
          )}
        </Step>

        <Step n={4} title="Values" state={!mapped ? 'todo' : unpairedValues ? 'attention' : 'done'}>
          {!mapped || !Object.keys(pending).length ? (
            <p className="muted">{mapped ? 'Every value in the file is already a TFS value.' : 'Values that need a TFS equivalent appear here once columns are paired.'}</p>
          ) : (
            <>
              <p className="muted">Customer codes and the TFS values they mean. Pairs last for this session.</p>
              {Object.entries(pending).map(([field, values]) => {
                const allowed = columns.find((c) => c.referenceName === field)?.allowed ?? [];
                return (
                  <table className="pairs values" key={field}>
                    <caption>{labels[field] ?? field}</caption>
                    <tbody>
                      {values.map((v) => (
                        <tr key={v.value} className={dictionary[field]?.[v.value] ? undefined : 'unpaired'}>
                          <td className="value-code"><b>{v.value}</b> <span className="muted">· {plural(v.rows, 'row')}</span></td>
                          <td className="arrow" aria-hidden="true">→</td>
                          <td>
                            <select id={`val-${field}-${v.value}`} aria-label={`TFS value for ${v.value}`} value={dictionary[field]?.[v.value] ?? ''} onChange={(e) => setValue(field, v.value, e.target.value)}>
                              <option value="">Not paired</option>
                              {allowed.map((a) => <option key={a} value={a}>{a}</option>)}
                            </select>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                );
              })}
            </>
          )}
        </Step>
      </ol>
      <div className="actionbar">
        <span className="ready" role="status">
          {!query.data ? 'Read the TFS query first.' : !file ? 'Choose the customer file.' : !idColumn ? 'Choose the Customer ID column.' : !mapped?.customer.length ? 'The sheet has no rows under the header row.'
            : unpairedValues ? <><b className="warn-text">{plural(unpairedValues, 'value')} not paired.</b> Rows that use {unpairedValues === 1 ? 'it' : 'them'} will show as exceptions.</> : 'Everything is paired.'}
        </span>
        {view && <button className="btn" type="button" onClick={() => setShowSetup(false)}>Back to the results</button>}
        <button className="btn primary" type="button" disabled={!ready} onClick={() => compare()}>
          {ready ? `Compare ${plural(mapped!.customer.length, 'row')}` : 'Compare'}
        </button>
      </div>
    </main>
  );

  return (
    <div className="vcrm">
      {standaloneBar}
      <div className="scroll">
        {showSetup || !view ? setup : <Results
            view={view}
            report={{
              fileName: file?.name ?? '',
              sheetName: file?.sheet ?? '',
              queryPath: query.data?.retrieval.query.path ?? '',
              idField: labels[idField] ?? idField,
              valuePairs: Object.values(dictionary).reduce((n, m) => n + Object.keys(m).length, 0),
              comparedAt,
            }}
            onChangeSetup={() => setShowSetup(true)}
            updating={{ outcomes, progress, comparing, onUpdate: (items) => void runUpdate(items), onCompareAgain: () => void compareAgain(), onCancel: () => stopUpdate.current?.abort() }}
            pairing={{ allowed: Object.fromEntries(columns.map((c) => [c.referenceName, c.allowed ?? []])), labels, onAddPair: addPair }}
            savedText={saveNote?.kind === 'ok' ? saveNote.text : undefined}
            notice={
              saveNote && saveNote.kind !== 'ok' && (
                <p className="callout warn" role="alert" id="save-note">
                  <b aria-hidden="true">!</b> <span>{saveNote.text}</span>
                  {saveNote.kind === 'conflict' && <button type="button" className="btn small" onClick={() => void saveSetup(true)}>Save mine anyway</button>}
                </p>
              )
            }
          />}
      </div>
    </div>
  );
}
