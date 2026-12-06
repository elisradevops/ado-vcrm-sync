// Mockup M03 (DEC-072): three visual directions for the workspace at ENERGY 3
// (DEC-070), built on prototype A's stack with the real comparison core.
// 1 Instrument panel, 2 Two-sided ledger, 3 Triage board. Same data and
// keyboard model in all three; only the presentation changes.
import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent as RPointerEvent } from 'react';
import { useVirtualizer } from '@tanstack/react-virtual';
import { FieldMark, PairMark, ValuePair } from '../common/marks';
import { applyFilter, countBy, FILTERS, generate, MARK_FIELDS, STATUS_LABEL, type Filter, type RunView, type ViewRow, type ViewStatus } from '../common/model';
import { useTheme, type ThemeChoice } from '../common/useTheme';
import type { RunState } from '../common/MockBar';

type Direction = 'instrument' | 'ledger' | 'triage';
type Palette = 'p1' | 'p2' | 'p3' | 'p4';
const PALETTES: Record<Palette, string> = { p1: 'P1 · Slate + Indigo', p2: 'P2 · Gray + Blue', p3: 'P3 · Mauve + Violet', p4: 'P4 · Sage + Teal' };
const DIRECTIONS: Record<Direction, string> = { instrument: '1 · Instrument panel', ledger: '2 · Two-sided ledger', triage: '3 · Triage board' };
const ROW = 30;
const INSP_MIN = 320;
const INSP_MAX = 720;
/** Worst first: the order the triage board groups by. */
const SEVERITY: ViewStatus[] = ['exception', 'differs', 'customer', 'tfs', 'matches'];
const fmt = (n: number) => n.toLocaleString('en-US');

type Item = { kind: 'group'; status: ViewStatus; count: number } | { kind: 'row'; row: ViewRow; index: number };

export function App() {
  const initial = (new URLSearchParams(location.search).get('d') as Direction) || 'instrument';
  const [direction, setDirection] = useState<Direction>(initial in DIRECTIONS ? initial : 'instrument');
  const initialPalette = new URLSearchParams(location.search).get('p') as Palette;
  const [palette, setPalette] = useState<Palette>(initialPalette in PALETTES ? initialPalette : 'p1');
  const [host, setHost] = useState(new URLSearchParams(location.search).get('host') !== '0');
  const [runState, setRunState] = useState<RunState>('complete');
  const [themeChoice, setThemeChoice] = useState<ThemeChoice>('');
  useTheme(themeChoice);
  const run = useMemo(() => generate(2000, runState === 'incomplete'), [runState]);
  const counts = useMemo(() => countBy(run.rows), [run]);
  const [filter, setFilter] = useState<Filter>('all');
  const [fieldFilter, setFieldFilter] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const rows = useMemo(() => {
    const base = applyFilter(run.rows, filter, query);
    const byField = fieldFilter ? base.filter((r) => r.fields.some((f) => f.field === fieldFilter && (f.mark === 'differs' || f.mark === 'unpaired'))) : base;
    return direction === 'triage' ? [...byField].sort((a, b) => SEVERITY.indexOf(a.status) - SEVERITY.indexOf(b.status)) : byField;
  }, [run, filter, query, fieldFilter, direction]);
  const items: Item[] = useMemo(() => {
    if (direction !== 'triage') return rows.map((row, index) => ({ kind: 'row' as const, row, index }));
    const out: Item[] = [];
    rows.forEach((row, index) => {
      if (index === 0 || rows[index - 1].status !== row.status) out.push({ kind: 'group', status: row.status, count: rows.filter((r) => r.status === row.status).length });
      out.push({ kind: 'row', row, index });
    });
    return out;
  }, [rows, direction]);
  const itemIndexOfRow = useMemo(() => {
    const m = new Map<number, number>();
    items.forEach((it, i) => it.kind === 'row' && m.set(it.index, i));
    return m;
  }, [items]);

  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [inspWidth, setInspWidth] = useState(420);
  const selectedIndex = rows.findIndex((r) => r.key === selectedKey);
  const selected = selectedIndex >= 0 ? rows[selectedIndex] : null;
  const scrollRef = useRef<HTMLDivElement>(null);
  const virtualizer = useVirtualizer({ count: items.length, getScrollElement: () => scrollRef.current, estimateSize: () => ROW, overscan: 12, scrollPaddingStart: 40 });

  const pendingFocus = useRef<string | null>(null);
  function focusPending() {
    const key = pendingFocus.current;
    if (!key) return;
    const el = scrollRef.current?.querySelector<HTMLElement>(`[data-key="${CSS.escape(key)}"]`);
    if (el) {
      el.focus({ preventScroll: true });
      pendingFocus.current = null;
    }
  }
  useEffect(focusPending);
  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (e.key === '/' && !(t instanceof HTMLInputElement) && !(t instanceof HTMLSelectElement)) {
        e.preventDefault();
        document.getElementById('q')?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  function moveTo(index: number) {
    if (!rows.length) return;
    const i = Math.max(0, Math.min(rows.length - 1, index));
    pendingFocus.current = rows[i].key;
    setSelectedKey(rows[i].key);
    virtualizer.scrollToIndex(itemIndexOfRow.get(i) ?? i, { align: 'auto' });
    requestAnimationFrame(focusPending);
  }
  function onGridKey(e: KeyboardEvent<HTMLDivElement>) {
    const step: Record<string, number> = { ArrowDown: 1, j: 1, ArrowUp: -1, k: -1, PageDown: 15, PageUp: -15 };
    if (e.key in step) {
      e.preventDefault();
      moveTo(selectedIndex < 0 ? 0 : selectedIndex + step[e.key]);
    } else if (e.key === 'Home' || e.key === 'End') {
      e.preventDefault();
      moveTo(e.key === 'Home' ? 0 : rows.length - 1);
    } else if (e.key === 'Enter' && selected) {
      e.preventDefault();
      document.getElementById('insp-title')?.focus();
    }
  }
  function onSepKey(e: KeyboardEvent<HTMLDivElement>) {
    const d = e.key === 'ArrowLeft' ? 20 : e.key === 'ArrowRight' ? -20 : 0;
    if (d) {
      e.preventDefault();
      setInspWidth((w) => Math.max(INSP_MIN, Math.min(INSP_MAX, w + d)));
    }
  }
  function onSepDrag(e: RPointerEvent<HTMLDivElement>) {
    const startX = e.clientX;
    const start = inspWidth;
    const move = (ev: PointerEvent) => setInspWidth(Math.max(INSP_MIN, Math.min(INSP_MAX, start + (startX - ev.clientX))));
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  }
  const clearAll = () => {
    setFilter('all');
    setFieldFilter(null);
    setQuery('');
  };

  const summaryProps = { run, counts, filter, setFilter, fieldFilter, setFieldFilter, runState };
  const ledger = direction === 'ledger';

  return (
    <div className="m03" data-direction={direction} data-palette={palette}>
      <div className="mock" role="region" aria-label="Mockup controls">
        <strong>Mockup M03, three visual directions. Not the product.</strong>
        <span>Example data only, generated: 2,000 rows through the real comparison core.</span>
        <label htmlFor="m-direction">
          Direction{' '}
          <select id="m-direction" value={direction} onChange={(e) => { setDirection(e.target.value as Direction); setSelectedKey(null); }}>
            {Object.entries(DIRECTIONS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </label>
        <label htmlFor="m-palette">
          Palette{' '}
          <select id="m-palette" value={palette} onChange={(e) => setPalette(e.target.value as Palette)}>
            {Object.entries(PALETTES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </label>
        <label htmlFor="m-host">
          Frame{' '}
          <select id="m-host" value={host ? '1' : '0'} onChange={(e) => setHost(e.target.value === '1')}>
            <option value="1">Inside ADO (simulated)</option>
            <option value="0">Standalone</option>
          </select>
        </label>
        <label htmlFor="m-state">
          State{' '}
          <select id="m-state" value={runState} onChange={(e) => setRunState(e.target.value as RunState)}>
            <option value="complete">Complete run</option>
            <option value="incomplete">Incomplete run</option>
            <option value="loading">Reading TFS items</option>
            <option value="error">Query could not be read</option>
          </select>
        </label>
        <label htmlFor="m-theme">
          Theme{' '}
          <select id="m-theme" value={themeChoice} onChange={(e) => setThemeChoice(e.target.value as ThemeChoice)}>
            <option value="">Follow system</option>
            <option value="light">Light</option>
            <option value="dark">Dark</option>
          </select>
        </label>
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
      <div className="appbody">
      {direction === 'instrument' && <InstrumentBand {...summaryProps} />}
      {direction === 'ledger' && <LedgerHeader {...summaryProps} />}
      {direction === 'triage' && <TriageBoard {...summaryProps} />}

      <main className="main">
        <h1 className="sr">Reconciliation workspace</h1>
        {runState === 'loading' ? (
          <div className="state panel" role="status">
            <strong className="display">Reading TFS items: 1,200 of 2,000</strong>
            <div className="progress" role="progressbar" aria-label="TFS items read" aria-valuemin={0} aria-valuemax={2000} aria-valuenow={1200}><div style={{ width: '60%' }} /></div>
            <span>The comparison starts when every item is read.</span>
          </div>
        ) : runState === 'error' ? (
          <div className="state panel" role="alert">
            <strong className="warn-text display">! The query could not be read.</strong>
            <span>ADO answered 404 TF401243: the query does not exist. Check the query in the comparison settings, then try again.</span>
            <button className="btn" type="button" onClick={() => setRunState('complete')}>Try again</button>
          </div>
        ) : (
          <>
            {!run.complete && (
              <div className="banner" role="alert">
                <b>!</b>
                <span><b>{run.unread} work items could not be read.</b> The comparison is incomplete: Customer only results are provisional until every item is read.</span>
              </div>
            )}
            <div className="toolbar">
              {direction === 'ledger' && (
                <div className="tabs" role="group" aria-label="Filter by status">
                  {FILTERS.map((f) => (
                    <button key={f} type="button" className={`tab ${f}`} aria-pressed={filter === f} data-filter={f} onClick={() => setFilter(f)}>
                      {f === 'all' ? 'All' : STATUS_LABEL[f]} <span className="cnt">{fmt(counts[f])}</span>
                    </button>
                  ))}
                </div>
              )}
              {fieldFilter && (
                <button type="button" className="btn small" onClick={() => setFieldFilter(null)}>
                  Showing rows where {MARK_FIELDS.find((f) => f.field === fieldFilter)?.label} differs. Show every field
                </button>
              )}
              <label className="search" htmlFor="q">
                Search
                <input id="q" type="search" placeholder="Customer ID or title" value={query} onChange={(e) => setQuery(e.target.value)} />
              </label>
            </div>
            <div className="work" style={{ ['--insp' as any]: `${inspWidth}px` }}>
              <section className="matrix panel" aria-label="Comparison">
                <div className="scroller" id="view" ref={scrollRef}>
                  {rows.length === 0 ? (
                    <div className="empty" role="status">
                      <span>No requirements match this filter and search.</span>
                      <button className="btn" type="button" onClick={clearAll}>Show all requirements</button>
                    </div>
                  ) : (
                    <div className={`grid ${ledger ? 'ledger' : 'standard'}`} role="grid" aria-label="Requirements" aria-rowcount={rows.length + 1} style={{ height: virtualizer.getTotalSize() + 40 }} onKeyDown={onGridKey}>
                      <HeaderRow ledger={ledger} />
                      {virtualizer.getVirtualItems().map((v) => {
                        const it = items[v.index];
                        if (it.kind === 'group') {
                          return (
                            <div key={`g-${it.status}`} className={`grow ${it.status}`} role="row" style={{ top: 40 + v.start }}>
                              <div role="columnheader" className="gcell"><PairMark status={it.status} /> <span className="gcount">{fmt(it.count)}</span></div>
                            </div>
                          );
                        }
                        const r = it.row;
                        const isSel = r.key === selectedKey;
                        return (
                          <div key={r.key} className={`drow ${r.status}`} role="row" aria-rowindex={it.index + 2} aria-selected={isSel} data-key={r.key} tabIndex={isSel || (selectedIndex < 0 && it.index === 0) ? 0 : -1} style={{ top: 40 + v.start }} onClick={() => moveTo(it.index)}>
                            {ledger ? <LedgerCells r={r} /> : <StandardCells r={r} />}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </section>
              <div role="separator" id="sep" tabIndex={0} aria-orientation="vertical" aria-label="Resize details panel" aria-valuemin={INSP_MIN} aria-valuemax={INSP_MAX} aria-valuenow={inspWidth} onKeyDown={onSepKey} onPointerDown={onSepDrag} />
              <aside className="insp panel" id="insp" aria-label="Requirement details" onKeyDown={(e) => e.key === 'Escape' && selected && moveTo(selectedIndex)}>
                {selected ? <Inspector key={selected.key} row={selected} /> : <p className="note">Select a requirement to see its fields side by side.</p>}
              </aside>
            </div>
          </>
        )}
      </main>
      </div>
      </div>
    </div>
  );
}

interface SummaryProps {
  run: RunView;
  counts: Record<Filter, number>;
  filter: Filter;
  setFilter: (f: Filter) => void;
  fieldFilter: string | null;
  setFieldFilter: (f: string | null) => void;
  runState: RunState;
}

function Integrity({ run, runState }: { run: RunView; runState: RunState }) {
  const text = runState === 'loading' ? 'Reading TFS items' : runState === 'error' ? 'Not compared' : run.complete ? 'Complete run' : `Incomplete run: ${run.unread} items not read`;
  return (
    <div className={`integrity${run.complete && runState === 'complete' ? ' ok' : ' bad'}`} role="status">
      <span className="lamp" aria-hidden="true">{run.complete && runState === 'complete' ? '' : '!'}</span>
      {text}
    </div>
  );
}

const RING_ORDER: ViewStatus[] = ['differs', 'customer', 'tfs', 'exception', 'matches'];
/** The whole run as one ring; segments settle into place when the numbers change. */
function Ring({ counts, size = 92, label }: { counts: Record<Filter, number>; size?: number; label: string }) {
  const r = 38;
  const c = 2 * Math.PI * r;
  const total = counts.all || 1;
  let offset = 0;
  const share = Math.round(((counts.all - counts.matches) / total) * 100);
  return (
    <svg className="ring" width={size} height={size} viewBox="0 0 100 100" role="img" aria-label={`${label}: ${RING_ORDER.map((s) => `${STATUS_LABEL[s]} ${counts[s]}`).join(', ')}`}>
      <circle cx="50" cy="50" r={r} className="ring-track" />
      {RING_ORDER.map((s) => {
        const len = (counts[s] / total) * c;
        const el = <circle key={s} cx="50" cy="50" r={r} className={`ring-seg ${s}`} strokeDasharray={`${len} ${c - len}`} strokeDashoffset={-offset} />;
        offset += len;
        return el;
      })}
      <text x="50" y="49" className="ring-num">{share}%</text>
      <text x="50" y="64" className="ring-lbl">to review</text>
    </svg>
  );
}

/** 1 · Instrument panel: a dark command band with large readouts and one stacked bar of the whole run. */
function InstrumentBand({ run, counts, filter, setFilter, runState }: SummaryProps) {
  const total = counts.all || 1;
  return (
    <header className="band">
      <div className="band-top">
        <div className="wordmark display">VCRM Sync</div>
        <div className="ctx">Customer project <b>Falcon (example)</b> · Query <b>Shared Queries/VCRM (example)</b></div>
        <div className="spacer" />
        <Integrity run={run} runState={runState} />
      </div>
      {runState !== 'loading' && runState !== 'error' && (
        <>
          <div className="readouts">
            <Ring counts={counts} label="Run breakdown" />
            <button type="button" className="readout" aria-pressed={filter === 'all'} data-filter="all" onClick={() => setFilter('all')}>
              <span className="num display">{fmt(counts.all)}</span>
              <span className="lbl">Requirements</span>
            </button>
            {SEVERITY.map((s) => (
              <button key={s} type="button" className={`readout ${s}`} aria-pressed={filter === s} data-filter={s} onClick={() => setFilter(s)}>
                <span className="num display">{fmt(counts[s])}</span>
                <span className="lbl"><PairMark status={s} /></span>
              </button>
            ))}
          </div>
          <div className="runbar" role="img" aria-label={SEVERITY.map((s) => `${STATUS_LABEL[s]} ${counts[s]}`).join(', ')}>
            {SEVERITY.map((s) => <span key={s} className={`seg ${s}`} style={{ width: `${(counts[s] / total) * 100}%` }} />)}
          </div>
        </>
      )}
    </header>
  );
}

/** 2 · Two-sided ledger: Customer totals on the left, TFS on the right, the comparison in the seam. */
function LedgerHeader({ run, counts, runState }: SummaryProps) {
  const customerRows = counts.all - counts.tfs;
  const tfsItems = counts.all - counts.customer;
  return (
    <header className="ledger-head">
      <div className="lh-top">
        <div className="wordmark display">VCRM Sync</div>
        <div className="ctx">Customer project <b>Falcon (example)</b></div>
        <div className="spacer" />
        <Integrity run={run} runState={runState} />
      </div>
      {runState !== 'loading' && runState !== 'error' && (
        <div className="balance">
          <div className="side cust">
            <span className="lbl">Customer file</span>
            <span className="num display">{fmt(customerRows)}</span>
            <span className="sub">rows · VCRM_Falcon_RevD.xlsx (example)</span>
          </div>
          <div className="seam">
            <div className="beam" role="img" aria-label={`Customer only ${counts.customer}, in both ${counts.all - counts.customer - counts.tfs}, TFS only ${counts.tfs}`}>
              <span className="b-cust" style={{ flexGrow: counts.customer }} />
              <span className="b-both" style={{ flexGrow: counts.all - counts.customer - counts.tfs }}>
                <span className="b-exc" style={{ flexGrow: counts.exception }} />
                <span className="b-diff" style={{ flexGrow: counts.differs }} />
                <span className="b-match" style={{ flexGrow: counts.matches }} />
              </span>
              <span className="b-tfs" style={{ flexGrow: counts.tfs }} />
            </div>
            <span><PairMark status="matches" label={false} /> <b>{fmt(counts.matches)}</b> match</span>
            <span><PairMark status="differs" label={false} /> <b>{fmt(counts.differs)}</b> differ</span>
            <span><PairMark status="customer" label={false} /> <b>{fmt(counts.customer)}</b> customer only</span>
            <span><PairMark status="tfs" label={false} /> <b>{fmt(counts.tfs)}</b> TFS only</span>
            <span><PairMark status="exception" label={false} /> <b>{fmt(counts.exception)}</b> exceptions</span>
          </div>
          <div className="side tfs">
            <span className="lbl">TFS query</span>
            <span className="num display">{fmt(tfsItems)}</span>
            <span className="sub">items · Shared Queries/VCRM (example)</span>
          </div>
        </div>
      )}
    </header>
  );
}

/** 3 · Triage board: status tiles and which fields differ most, before the rows. */
function TriageBoard({ run, counts, filter, setFilter, fieldFilter, setFieldFilter, runState }: SummaryProps) {
  const byField = MARK_FIELDS.map((f, i) => ({ f, n: run.rows.filter((r) => r.fields[i].mark === 'differs' || r.fields[i].mark === 'unpaired').length }));
  const max = Math.max(1, ...byField.map((x) => x.n));
  return (
    <header className="triage-head">
      <div className="th-top">
        <div className="wordmark display">VCRM Sync</div>
        <div className="ctx">Customer project <b>Falcon (example)</b></div>
        <div className="spacer" />
        <Integrity run={run} runState={runState} />
      </div>
      {runState !== 'loading' && runState !== 'error' && (
        <div className="board">
          <div className="tiles" role="group" aria-label="Filter by status">
            <button type="button" className="tile all" aria-pressed={filter === 'all'} data-filter="all" onClick={() => setFilter('all')}>
              <Ring counts={counts} size={76} label="Run breakdown" />
              <span className="num display">{fmt(counts.all)}</span><span className="lbl">All requirements</span>
            </button>
            {SEVERITY.map((s) => (
              <button key={s} type="button" className={`tile ${s}`} aria-pressed={filter === s} data-filter={s} onClick={() => setFilter(s)}>
                <span className="num display">{fmt(counts[s])}</span>
                <span className="lbl"><PairMark status={s} /></span>
              </button>
            ))}
          </div>
          <div className="heat" role="group" aria-label="Fields that differ most">
            <span className="heat-title">Where they differ</span>
            {byField.map(({ f, n }) => (
              <button key={f.field} type="button" className="hbar" aria-pressed={fieldFilter === f.field} data-field={f.field} onClick={() => setFieldFilter(fieldFilter === f.field ? null : f.field)}>
                <span className="hl">{f.label}</span>
                <span className="track" aria-hidden="true"><span style={{ width: `${(n / max) * 100}%` }} /></span>
                <span className="hn">{fmt(n)}</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </header>
  );
}

function HeaderRow({ ledger }: { ledger: boolean }) {
  return ledger ? (
    <div className="hrow" role="row" aria-rowindex={1}>
      <div role="columnheader" className="c id pin">Customer ID</div>
      <div role="columnheader" className="c ctitle">Customer title</div>
      <div role="columnheader" className="c seamcol">Comparison</div>
      <div role="columnheader" className="c wi">Work item</div>
      <div role="columnheader" className="c ttitle">TFS title</div>
    </div>
  ) : (
    <div className="hrow" role="row" aria-rowindex={1}>
      <div role="columnheader" className="c id pin">Customer ID</div>
      <div role="columnheader" className="c title pin">Title</div>
      <div role="columnheader" className="c status">Status</div>
      {MARK_FIELDS.map((f) => <div key={f.field} role="columnheader" className="c mark">{f.label}</div>)}
      <div role="columnheader" className="c wi">Work item</div>
    </div>
  );
}

function StandardCells({ r }: { r: ViewRow }) {
  return (
    <>
      <div role="gridcell" className="c id pin"><bdi className="mono">{r.customerId}</bdi></div>
      <div role="gridcell" className="c title pin"><span dir="auto">{r.title}</span></div>
      <div role="gridcell" className="c status"><PairMark status={r.status} />{r.provisional && <span className="prov">provisional</span>}</div>
      {r.fields.map((f) => <div key={f.field} role="gridcell" className="c mark">{f.mark !== 'none' && <FieldMark mark={f.mark} label={f.label} />}</div>)}
      <div role="gridcell" className="c wi"><span className="mono">{r.workItem ?? ''}</span></div>
    </>
  );
}

function LedgerCells({ r }: { r: ViewRow }) {
  const tfsTitle = r.tfsTitle;
  return (
    <>
      <div role="gridcell" className="c id pin"><bdi className="mono">{r.customerId}</bdi></div>
      <div role="gridcell" className="c ctitle">{r.customerTitle === null ? <span className="missing">Not in the customer file</span> : <span dir="auto">{r.customerTitle}</span>}</div>
      <div role="gridcell" className="c seamcol">
        <PairMark status={r.status} label={false} />
        <span className="marks">{r.fields.map((f) => f.mark !== 'none' && <FieldMark key={f.field} mark={f.mark} label={f.label} />)}</span>
        {r.provisional && <span className="prov">provisional</span>}
      </div>
      <div role="gridcell" className="c wi"><span className="mono">{r.workItem ?? ''}</span></div>
      <div role="gridcell" className="c ttitle">{tfsTitle === null ? <span className="missing">Not in TFS</span> : <span dir="auto">{tfsTitle}</span>}</div>
    </>
  );
}

function Inspector({ row }: { row: ViewRow }) {
  return (
    <div className="insp-body">
      <div className={`insp-head ${row.status}`}>
        <h2 id="insp-title" tabIndex={-1}>
          <bdi className="mono">{row.customerId}</bdi>
          <span dir="auto" className="display">{row.title}</span>
        </h2>
        <span className="insp-status"><PairMark status={row.status} /></span>
      </div>
      <div className="meta">
        {row.row !== undefined && <span>Row {row.row} in the customer file</span>}
        {row.workItem !== undefined && <span>Work item <span className="mono">{row.workItem}</span></span>}
      </div>
      {row.provisional && <p className="warn-text" style={{ margin: 0 }}>! Provisional: some work items could not be read, so this item may exist in TFS.</p>}
      {row.exceptions.length > 0 && (
        <ul className="exc" aria-label="Exceptions">{row.exceptions.map((e, i) => <li key={i}>! {e.detail}</li>)}</ul>
      )}
      {row.fields.map((f) => (
        <section className="field" key={f.field} aria-label={f.label}>
          <h3>{f.mark !== 'none' && <FieldMark mark={f.mark} label={f.label} />}{f.label}</h3>
          <ValuePair customer={f.customer} tfs={f.tfs} html={f.field === 'System.Description'} differs={f.mark === 'differs'} />
          {f.note && <p className="note">{f.note}</p>}
        </section>
      ))}
    </div>
  );
}
