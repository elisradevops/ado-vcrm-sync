// Mockup M04: three polished options for the whole flow (setup and results),
// on the fixtures through the product's pipeline. 1 Clean, 2 Console,
// 3 Report. All keep the Two-sided ledger and palette P1 (DEC-076, DEC-077).
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { useVirtualizer } from '@tanstack/react-virtual';
import { FieldMark, PairMark, ValuePair } from '../../web/src/workspace/marks';
import { applyFilter, countBy, STATUS_LABEL, type Filter, type RunView, type ViewRow, type ViewStatus } from '../../web/src/workspace/model';
import { useTheme, type ThemeChoice } from '../common/useTheme';
import { derive, FILE_NAME, initialSetup, labels, pairable, QUERY_PATH, run, sampleOf, type Setup } from './data';

type Option = 'clean' | 'console' | 'report';
const OPTIONS: Record<Option, string> = { clean: '1 · Clean', console: '2 · Console', report: '3 · Report' };
const ORDER: ViewStatus[] = ['differs', 'customer', 'tfs', 'exception', 'matches'];
const fmt = (n: number) => n.toLocaleString('en-US');
const plural = (n: number, one: string, many = `${one}s`) => `${fmt(n)} ${n === 1 ? one : many}`;

export function App() {
  const params = new URLSearchParams(location.search);
  const [option, setOption] = useState<Option>((params.get('o') as Option) in OPTIONS ? (params.get('o') as Option) : 'clean');
  const [theme, setTheme] = useState<ThemeChoice>('');
  const [host, setHost] = useState(params.get('host') !== '0');
  useTheme(theme);
  const [setup, setSetup] = useState<Setup | null>(null);
  const [view, setView] = useState<RunView | null>(null);
  const [screen, setScreen] = useState<'setup' | 'results'>(params.get('s') === 'setup' ? 'setup' : 'results');
  useEffect(() => {
    void initialSetup().then((s) => {
      setSetup(s);
      setView(run(s));
    });
  }, []);
  const compare = () => {
    if (!setup) return;
    setView(run(setup));
    setScreen('results');
  };

  const body = !setup || !view ? (
    <p className="loading" role="status">Reading the fixture workbook…</p>
  ) : option === 'console' ? (
    <Console setup={setup} setSetup={setSetup} view={view} onCompare={compare} />
  ) : screen === 'setup' ? (
    option === 'clean' ? <SetupSteps setup={setup} setSetup={setSetup} onCompare={compare} /> : <SetupSentence setup={setup} setSetup={setSetup} onCompare={compare} />
  ) : (
    <Results option={option} view={view} onChangeSetup={() => setScreen('setup')} />
  );

  return (
    <div className="m03 m04" data-palette="p1" data-option={option}>
      <div className="mock" role="region" aria-label="Mockup controls">
        <strong>Mockup M04, not the product.</strong>
        <span>Fixture data (falcon-rev-c.xlsx against the Falcon test project), through the product's own pipeline.</span>
        <label htmlFor="m-option">Option <select id="m-option" value={option} onChange={(e) => setOption(e.target.value as Option)}>{Object.entries(OPTIONS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
        <label htmlFor="m-screen">Screen <select id="m-screen" value={option === 'console' ? 'results' : screen} disabled={option === 'console'} onChange={(e) => setScreen(e.target.value as 'setup' | 'results')}><option value="setup">Setup</option><option value="results">Results</option></select></label>
        <label htmlFor="m-host">Frame <select id="m-host" value={host ? '1' : '0'} onChange={(e) => setHost(e.target.value === '1')}><option value="1">Inside ADO (simulated)</option><option value="0">Standalone</option></select></label>
        <label htmlFor="m-theme">Theme <select id="m-theme" value={theme} onChange={(e) => setTheme(e.target.value as ThemeChoice)}><option value="">Follow system</option><option value="light">Light</option><option value="dark">Dark</option></select></label>
      </div>
      <div className={host ? 'host' : 'plain'}>
        {host && (
          <>
            <div className="host-top" role="region" aria-label="Simulated Azure DevOps host">
              <span className="host-tag">Simulated host</span>
              <span>Organization (example)</span><span aria-hidden="true">›</span><span>Falcon (example)</span><span aria-hidden="true">›</span><span>Boards</span><span aria-hidden="true">›</span><b>VCRM Sync</b>
            </div>
            <div className="host-nav" aria-hidden="true">{[0, 1, 2, 3, 4, 5].map((i) => <span key={i} className={i === 2 ? 'on' : undefined} />)}</div>
          </>
        )}
        <div className="app">{body}</div>
      </div>
    </div>
  );
}

/* ---------- Shared pieces ---------- */

function StatusPill({ status }: { status: ViewStatus }) {
  return (
    <span className={`pill ${status}`}>
      <PairMark status={status} label={false} />
      <span>{STATUS_LABEL[status]}</span>
    </span>
  );
}

function Changes({ row }: { row: ViewRow }) {
  const changed = row.fields.filter((f) => f.mark === 'differs' || f.mark === 'unpaired');
  if (row.status === 'exception' && row.exceptions[0] && !changed.length) return <span className="reason">{shortReason(row)}</span>;
  return (
    <span className="chips">
      {changed.map((f) => <span key={f.field} className={`chip ${f.mark}`}>{f.mark === 'unpaired' ? '! ' : ''}{f.label}</span>)}
      {row.customerTitle !== null && row.tfsTitle !== null && row.customerTitle !== row.tfsTitle && <span className="chip differs">Title</span>}
    </span>
  );
}

function shortReason(row: ViewRow): string {
  const k = row.exceptions[0]?.kind;
  return k === 'missing-id' ? 'No Customer ID' : k === 'duplicate-id' ? 'Customer ID used twice' : k === 'same-id-different-requirement' ? 'Different requirement' : k === 'value-not-in-dictionary' ? 'Value not in the dictionary' : 'Needs a look';
}

function useLedgerState(view: RunView) {
  const [filter, setFilter] = useState<Filter>('all');
  const [query, setQuery] = useState('');
  const rows = useMemo(() => applyFilter(view.rows, filter, query).sort((a, b) => ORDER.indexOf(a.status) - ORDER.indexOf(b.status)), [view, filter, query]);
  const [selectedKey, setSelectedKey] = useState<string | null>(rows.find((r) => r.status === 'differs')?.key ?? null);
  return { filter, setFilter, query, setQuery, rows, selectedKey, setSelectedKey, counts: countBy(view.rows) };
}

function Ledger({ rows, selectedKey, onSelect, rowHeight }: { rows: ViewRow[]; selectedKey: string | null; onSelect: (k: string) => void; rowHeight: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const v = useVirtualizer({ count: rows.length, getScrollElement: () => ref.current, estimateSize: () => rowHeight, overscan: 10, scrollPaddingStart: 40 });
  const index = rows.findIndex((r) => r.key === selectedKey);
  const pending = useRef<string | null>(null);
  const focusPending = () => {
    const k = pending.current;
    const el = k ? ref.current?.querySelector<HTMLElement>(`[data-key="${CSS.escape(k)}"]`) : null;
    if (el) {
      el.focus({ preventScroll: true });
      pending.current = null;
    }
  };
  useEffect(focusPending);
  const moveTo = (i: number) => {
    const n = Math.max(0, Math.min(rows.length - 1, i));
    pending.current = rows[n].key;
    onSelect(rows[n].key);
    v.scrollToIndex(n);
    requestAnimationFrame(focusPending);
  };
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const step: Record<string, number> = { ArrowDown: 1, j: 1, ArrowUp: -1, k: -1 };
    if (e.key in step) { e.preventDefault(); moveTo(index < 0 ? 0 : index + step[e.key]); }
    else if (e.key === 'Enter' && index >= 0) { e.preventDefault(); document.getElementById('insp-title')?.focus(); }
  };
  if (!rows.length) return <div className="empty" role="status">No requirements match this filter.</div>;
  return (
    <div className="scroller" id="view" ref={ref}>
      <div className="grid" role="grid" aria-label="Requirements" aria-rowcount={rows.length + 1} style={{ height: v.getTotalSize() + 40 }} onKeyDown={onKey}>
        <div className="hrow" role="row" aria-rowindex={1}>
          <div role="columnheader" className="c id">Customer ID</div>
          <div role="columnheader" className="c ctitle">Requirement</div>
          <div role="columnheader" className="c seam">Comparison</div>
          <div role="columnheader" className="c tfs">In TFS</div>
        </div>
        {v.getVirtualItems().map((it) => {
          const r = rows[it.index];
          const sel = r.key === selectedKey;
          return (
            <div key={r.key} className={`drow ${r.status}`} role="row" aria-rowindex={it.index + 2} aria-selected={sel} data-key={r.key} tabIndex={sel || (index < 0 && it.index === 0) ? 0 : -1} style={{ top: 40 + it.start, height: rowHeight }} onClick={() => moveTo(it.index)}>
              <div role="gridcell" className="c id"><bdi className="mono">{r.customerId}</bdi></div>
              <div role="gridcell" className="c ctitle">{r.customerTitle === null ? <span className="missing">Not in the customer file</span> : <span dir="auto">{r.customerTitle}</span>}{r.hidden && <span className="tag">hidden</span>}</div>
              <div role="gridcell" className="c seam"><StatusPill status={r.status} /><Changes row={r} /></div>
              <div role="gridcell" className="c tfs">
                {r.workItem === undefined ? <span className="missing">Not in TFS</span> : <span className="mono wi">{r.workItem}</span>}
                {r.tfsTitle !== null && r.customerTitle !== null && r.tfsTitle !== r.customerTitle && <span dir="auto" className="alt">{r.tfsTitle}</span>}
                {r.customerTitle === null && r.tfsTitle && <span dir="auto" className="alt">{r.tfsTitle}</span>}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function Inspector({ row }: { row: ViewRow | null }) {
  if (!row) return <p className="note">Select a requirement to see its fields side by side.</p>;
  const differing = row.fields.filter((f) => f.mark === 'differs' || f.mark === 'unpaired');
  const rest = row.fields.filter((f) => !differing.includes(f) && f.mark !== 'none');
  const titleDiffers = row.customerTitle !== null && row.tfsTitle !== null && row.customerTitle !== row.tfsTitle;
  return (
    <div className="insp-body" key={row.key}>
      <div className={`insp-head ${row.status}`}>
        <StatusPill status={row.status} />
        <h2 id="insp-title" tabIndex={-1}><span className="display" dir="auto">{row.customerTitle ?? row.tfsTitle}</span></h2>
        <div className="meta">
          <span><bdi className="mono">{row.customerId}</bdi></span>
          {row.row !== undefined && <span>Row {row.row}{row.hidden ? ', hidden in Excel' : ''}</span>}
          {row.workItem !== undefined && <span>Work item <span className="mono">{row.workItem}</span></span>}
        </div>
      </div>
      {row.exceptions.map((e, i) => <p key={i} className="callout warn"><b>!</b> {e.detail}</p>)}
      {titleDiffers && (
        <section className="field"><h3>Title</h3><ValuePair customer={row.customerTitle} tfs={row.tfsTitle} html={false} differs /></section>
      )}
      {differing.map((f) => (
        <section className="field" key={f.field}>
          <h3><FieldMark mark={f.mark} label={f.label} />{f.label}</h3>
          <ValuePair customer={f.customer} tfs={f.tfs} html={f.html} differs={f.mark === 'differs'} />
        </section>
      ))}
      {rest.length > 0 && (
        <details className="equal" open={!differing.length && !titleDiffers}>
          <summary>{plural(rest.length, 'field')} equal</summary>
          {rest.map((f) => (
            <section className="field" key={f.field}>
              <h3><FieldMark mark={f.mark} label={f.label} />{f.label}</h3>
              <ValuePair customer={f.customer} tfs={f.tfs} html={f.html} differs={false} />
              {f.note && <p className="note">{f.note}</p>}
            </section>
          ))}
        </details>
      )}
    </div>
  );
}

function Beam({ counts }: { counts: Record<Filter, number> }) {
  const both = counts.all - counts.customer - counts.tfs;
  return (
    <div className="beam" role="img" aria-label={`Customer only ${counts.customer}, in both ${both}, TFS only ${counts.tfs}`}>
      <span className="b-cust" style={{ flexGrow: counts.customer }} />
      <span className="b-both" style={{ flexGrow: both }}>
        <span className="b-diff" style={{ flexGrow: counts.differs }} />
        <span className="b-exc" style={{ flexGrow: counts.exception }} />
        <span className="b-match" style={{ flexGrow: counts.matches }} />
      </span>
      <span className="b-tfs" style={{ flexGrow: counts.tfs }} />
    </div>
  );
}

function Filters({ counts, filter, setFilter, query, setQuery }: { counts: Record<Filter, number>; filter: Filter; setFilter: (f: Filter) => void; query: string; setQuery: (q: string) => void }) {
  return (
    <div className="filters">
      <div className="seg" role="group" aria-label="Filter by status">
        {(['all', ...ORDER] as Filter[]).map((f) => (
          <button key={f} type="button" aria-pressed={filter === f} data-filter={f} className={f} onClick={() => setFilter(f)}>
            {f === 'all' ? 'All' : STATUS_LABEL[f]}<span className="cnt">{fmt(counts[f])}</span>
          </button>
        ))}
      </div>
      <label className="search" htmlFor="q"><span className="sr">Search</span><input id="q" type="search" placeholder="Search Customer ID or title" value={query} onChange={(e) => setQuery(e.target.value)} /></label>
    </div>
  );
}

/* ---------- Results (options 1 and 3) ---------- */

function Results({ option, view, onChangeSetup }: { option: Option; view: RunView; onChangeSetup: () => void }) {
  const s = useLedgerState(view);
  const selected = s.rows.find((r) => r.key === s.selectedKey) ?? null;
  const c = s.counts;
  return (
    <main className="results">
      <h1 className="sr">Comparison results</h1>
      {option === 'clean' ? (
        <section className="kpis" aria-label="Summary">
          <div className="kpi src"><span className="k">Customer file</span><span className="v">{fmt(view.customerRows)}</span><span className="s">rows · {FILE_NAME}</span></div>
          <div className="kpi src tfs"><span className="k">TFS query</span><span className="v">{fmt(view.tfsItems)}</span><span className="s">items · {QUERY_PATH}</span></div>
          {ORDER.slice(0, 4).map((st) => (
            <button key={st} type="button" className={`kpi kpi-stat ${st}`} aria-pressed={s.filter === st} onClick={() => s.setFilter(s.filter === st ? 'all' : st)}>
              <span className="k">{STATUS_LABEL[st]}</span><span className="v">{fmt(c[st])}</span>
            </button>
          ))}
          <div className="kpi-beam"><Beam counts={c} /><span className="s">{fmt(c.matches)} of {fmt(c.all)} match</span></div>
          <button type="button" className="btn ghost change" onClick={onChangeSetup}>Change setup</button>
        </section>
      ) : (
        <section className="headline" aria-label="Summary">
          <p className="eyebrow">{FILE_NAME} compared with {QUERY_PATH}</p>
          <h2 className="display">
            {plural(c.differs, 'requirement differs', 'requirements differ')}, {fmt(c.customer)} {c.customer === 1 ? 'is' : 'are'} only in the customer file and {fmt(c.tfs)} only in TFS.
          </h2>
          <p className="sub">{plural(c.matches, 'requirement matches', 'requirements match')}. {plural(c.exception, 'exception needs', 'exceptions need')} a look.</p>
          <Beam counts={c} />
          <button type="button" className="btn ghost change" onClick={onChangeSetup}>Change setup</button>
        </section>
      )}
      {view.runNotes.map((n, i) => <p key={i} className="callout info"><b>i</b> {n.detail}</p>)}
      <Filters counts={c} filter={s.filter} setFilter={s.setFilter} query={s.query} setQuery={s.setQuery} />
      <div className="work">
        <section className="panel matrix" aria-label="Requirements"><Ledger rows={s.rows} selectedKey={s.selectedKey} onSelect={s.setSelectedKey} rowHeight={option === 'clean' ? 40 : 38} /></section>
        <aside className="panel insp" id="insp" aria-label="Requirement details"><Inspector row={selected} /></aside>
      </div>
    </main>
  );
}

/* ---------- Option 2: one screen ---------- */

function Console({ setup, setSetup, view, onCompare }: { setup: Setup; setSetup: (s: Setup) => void; view: RunView; onCompare: () => void }) {
  const s = useLedgerState(view);
  const selected = s.rows.find((r) => r.key === s.selectedKey) ?? null;
  const [editing, setEditing] = useState(false);
  const c = s.counts;
  return (
    <main className="console">
      <h1 className="sr">Comparison</h1>
      <aside className="side" aria-label="Setup and summary">
        <section className="side-block">
          <div className="side-head"><h2>Setup</h2><button type="button" className="btn ghost small" aria-expanded={editing} onClick={() => setEditing(!editing)}>{editing ? 'Done' : 'Edit'}</button></div>
          {editing ? (
            <SetupSteps setup={setup} setSetup={setSetup} onCompare={() => { onCompare(); setEditing(false); }} compact />
          ) : (
            <dl className="facts">
              <dt>Customer file</dt><dd>{FILE_NAME} · VCRM · {fmt(view.customerRows)} rows</dd>
              <dt>TFS query</dt><dd>{QUERY_PATH} · {fmt(view.tfsItems)} items</dd>
              <dt>Key</dt><dd>{setup.idColumn} = {labels['Custom.CustomerID']}</dd>
              <dt>Compared</dt><dd>{derive(setup).paired.length} fields</dd>
            </dl>
          )}
        </section>
        <section className="side-block">
          <h2>Result</h2>
          <Beam counts={c} />
          <div className="statlist" role="group" aria-label="Filter by status">
            {(['all', ...ORDER] as Filter[]).map((f) => (
              <button key={f} type="button" className={`stat ${f}`} data-filter={f} aria-pressed={s.filter === f} onClick={() => s.setFilter(f)}>
                {f === 'all' ? <span className="lbl">All requirements</span> : <span className="lbl"><PairMark status={f} label={false} /> {STATUS_LABEL[f]}</span>}
                <span className="cnt">{fmt(c[f])}</span>
              </button>
            ))}
          </div>
          {view.runNotes.map((n, i) => <p key={i} className="callout info"><b>i</b> {n.detail}</p>)}
        </section>
      </aside>
      <section className="center">
        <label className="search" htmlFor="q"><span className="sr">Search</span><input id="q" type="search" placeholder="Search Customer ID or title" value={s.query} onChange={(e) => s.setQuery(e.target.value)} /></label>
        <div className="work">
          <section className="panel matrix" aria-label="Requirements"><Ledger rows={s.rows} selectedKey={s.selectedKey} onSelect={s.setSelectedKey} rowHeight={34} /></section>
          <aside className="panel insp" id="insp" aria-label="Requirement details"><Inspector row={selected} /></aside>
        </div>
      </section>
    </main>
  );
}

/* ---------- Setup, option 1 (and the console's side panel) ---------- */

function SetupSteps({ setup, setSetup, onCompare, compact }: { setup: Setup; setSetup: (s: Setup) => void; onCompare: () => void; compact?: boolean }) {
  const d = derive(setup);
  const pendingCount = Object.entries(d.pending).reduce((n, [f, vs]) => n + vs.filter((v) => !setup.dictionary[f]?.[v.value]).length, 0);
  const setPair = (h: string, f: string) => setSetup({ ...setup, pairs: { ...setup.pairs, [h]: f } });
  const setValue = (field: string, v: string, to: string) => setSetup({ ...setup, dictionary: { ...setup.dictionary, [field]: { ...(setup.dictionary[field] ?? {}), [v]: to } } });
  const Wrapper = compact ? 'div' : 'main';
  return (
    <Wrapper className={compact ? 'steps compact' : 'steps'}>
      {!compact && <header className="steps-head"><h1 className="display">Set up the comparison</h1><p>Pick the TFS query and the customer file, check how columns and values pair, then compare.</p></header>}
      <ol className="step-list">
        <li className="step done">
          <div className="step-mark" aria-hidden="true">✓</div>
          <div className="step-body">
            <h2>TFS query</h2>
            <div className="value-box mono">{QUERY_PATH}</div>
            <p className="ok">28 work items, 7 columns. The Customer ID is in <b>{labels['Custom.CustomerID']}</b>.</p>
          </div>
        </li>
        <li className="step done">
          <div className="step-mark" aria-hidden="true">✓</div>
          <div className="step-body">
            <h2>Customer file</h2>
            <div className="file-chip"><b>{FILE_NAME}</b><span>Sheet VCRM · {fmt(setup.grid.rows.length)} rows · {setup.grid.hiddenRows.length} hidden · {setup.grid.warnings.length} formula without a value</span></div>
          </div>
        </li>
        <li className="step done">
          <div className="step-mark" aria-hidden="true">✓</div>
          <div className="step-body">
            <h2>Columns</h2>
            <p className="muted">Headers on row {setup.headerRow}. <b>{setup.idColumn}</b> is the key.</p>
            <table className="pairs">
              <thead><tr><th scope="col">Customer column</th><th scope="col"><span className="sr">Pairs with</span></th><th scope="col">TFS field</th>{!compact && <th scope="col">Example</th>}</tr></thead>
              <tbody>
                {setup.headers.filter((h) => h && h !== setup.idColumn).map((h) => (
                  <tr key={h}>
                    <td>{h}</td>
                    <td className="arrow" aria-hidden="true">→</td>
                    <td><select aria-label={`TFS field for ${h}`} value={setup.pairs[h] ?? ''} onChange={(e) => setPair(h, e.target.value)}><option value="">Not compared</option>{pairable.map((c) => <option key={c.referenceName} value={c.referenceName}>{c.name}</option>)}</select></td>
                    {!compact && <td className="sample" dir="auto">{sampleOf(setup, h)}</td>}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </li>
        <li className={`step ${pendingCount ? 'attention' : 'done'}`}>
          <div className="step-mark" aria-hidden="true">{pendingCount ? '!' : '✓'}</div>
          <div className="step-body">
            <h2>Values</h2>
            <p className="muted">Customer codes and the TFS values they mean. Pairs last for this session.</p>
            {Object.entries(d.pending).map(([field, values]) => (
              <table className="pairs values" key={field}>
                <caption>{labels[field]}</caption>
                <tbody>
                  {values.map((v) => (
                    <tr key={v.value} className={setup.dictionary[field]?.[v.value] ? '' : 'unpaired'}>
                      <td><b>{v.value}</b> <span className="muted">· {plural(v.rows, 'row')}</span></td>
                      <td className="arrow" aria-hidden="true">→</td>
                      <td><select aria-label={`TFS value for ${v.value}`} value={setup.dictionary[field]?.[v.value] ?? ''} onChange={(e) => setValue(field, v.value, e.target.value)}><option value="">Not paired</option>{(setup.columns.find((c) => c.referenceName === field)?.allowed ?? []).map((a) => <option key={a} value={a}>{a}</option>)}</select></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ))}
          </div>
        </li>
      </ol>
      <div className="actionbar">
        <span className="ready">{pendingCount ? <><b className="warn-text">{plural(pendingCount, 'value')} not paired.</b> Rows with it will show as exceptions.</> : 'Everything is paired.'}</span>
        <button type="button" className="btn primary" onClick={onCompare}>Compare {fmt(d.customer.length)} rows</button>
      </div>
    </Wrapper>
  );
}

/* ---------- Setup, option 3: as a sentence ---------- */

function SetupSentence({ setup, setSetup, onCompare }: { setup: Setup; setSetup: (s: Setup) => void; onCompare: () => void }) {
  const d = derive(setup);
  const pendingCount = Object.entries(d.pending).reduce((n, [f, vs]) => n + vs.filter((v) => !setup.dictionary[f]?.[v.value]).length, 0);
  const pairedValues = Object.values(setup.dictionary).reduce((n, m) => n + Object.keys(m).length, 0);
  return (
    <main className="sentence-setup">
      <h1 className="sr">Set up the comparison</h1>
      <p className="sentence display">
        Compare <span className="token">{FILE_NAME} · VCRM</span> with <span className="token">{QUERY_PATH}</span>, matching <span className="token">{setup.idColumn}</span> to <span className="token">{labels['Custom.CustomerID']}</span>.
      </p>
      <div className="sentence-details">
        <details open>
          <summary><b>{plural(d.paired.length, 'column')}</b> compared</summary>
          <ul className="pairs-list">{Object.entries(setup.pairs).filter(([, f]) => f).map(([h, f]) => <li key={h}><span>{h}</span><span aria-hidden="true">→</span><span>{labels[f]}</span></li>)}</ul>
        </details>
        <details open={pendingCount > 0}>
          <summary><b>{plural(pairedValues, 'value')}</b> paired{pendingCount ? <>, <span className="warn-text">{fmt(pendingCount)} not paired</span></> : ''}</summary>
          <ul className="pairs-list">
            {Object.entries(d.pending).flatMap(([f, vs]) => vs.map((v) => (
              <li key={`${f}-${v.value}`}><span>{v.value}</span><span aria-hidden="true">→</span>
                <select aria-label={`TFS value for ${v.value}`} value={setup.dictionary[f]?.[v.value] ?? ''} onChange={(e) => setSetup({ ...setup, dictionary: { ...setup.dictionary, [f]: { ...(setup.dictionary[f] ?? {}), [v.value]: e.target.value } } })}>
                  <option value="">Not paired</option>{(setup.columns.find((c) => c.referenceName === f)?.allowed ?? []).map((a) => <option key={a} value={a}>{a}</option>)}
                </select>
              </li>
            )))}
          </ul>
        </details>
      </div>
      <div className="actionbar"><span className="ready">{fmt(d.customer.length)} customer rows and 28 work items are ready.</span><button type="button" className="btn primary" onClick={onCompare}>Compare</button></div>
    </main>
  );
}
