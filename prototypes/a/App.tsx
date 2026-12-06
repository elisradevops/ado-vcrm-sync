// Prototype A: headless TanStack Table for the column model, TanStack Virtual
// for the rows, our own CSS for everything else (PF-07, DEC-P08).
import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent as RPointerEvent } from 'react';
import { createColumnHelper, flexRender, getCoreRowModel, useReactTable, type ColumnDef } from '@tanstack/react-table';
import { useVirtualizer } from '@tanstack/react-virtual';
import { MockBar, type RunState } from '../common/MockBar';
import { FieldMark, PairMark, ValuePair } from '../common/marks';
import { applyFilter, countBy, FILTERS, generate, MARK_FIELDS, type Filter, type ViewRow } from '../common/model';
import { useTheme, type ThemeChoice } from '../common/useTheme';

const ROW = 30;
const INSP_MIN = 320;
const INSP_MAX = 720;
const col = createColumnHelper<ViewRow>();

/** Column widths and the left offsets of the pinned columns. */
const WIDTH: Record<string, number> = { id: 136, title: 280, status: 140, wi: 96 };
const HEAD = 40;
for (const f of MARK_FIELDS) WIDTH[f.field] = 92;
const PIN_LEFT: Record<string, number> = { id: 0, title: WIDTH.id };

const columns: ColumnDef<ViewRow, any>[] = [
  col.accessor('customerId', { id: 'id', header: 'Customer ID', cell: (c) => <bdi className="mono">{c.getValue()}</bdi> }),
  col.accessor('title', { id: 'title', header: 'Title', cell: (c) => <span dir="auto">{c.getValue()}</span> }),
  col.accessor('status', {
    id: 'status',
    header: 'Status',
    cell: (c) => (
      <>
        <PairMark status={c.getValue()} />
        {c.row.original.provisional && <span className="prov">provisional</span>}
      </>
    ),
  }),
  ...MARK_FIELDS.map((f, i) =>
    col.display({ id: f.field, header: f.label, cell: (c) => <FieldMark mark={c.row.original.fields[i].mark} label={f.label} /> }),
  ),
  col.accessor('workItem', { id: 'wi', header: 'Work item', cell: (c) => <span className="mono">{c.getValue() ?? ''}</span> }),
];
const TOTAL = columns.reduce((n, c) => n + WIDTH[c.id as string], 0);

export function App() {
  const [runState, setRunState] = useState<RunState>('complete');
  const [themeChoice, setThemeChoice] = useState<ThemeChoice>('');
  useTheme(themeChoice);
  const run = useMemo(() => generate(2000, runState === 'incomplete'), [runState]);
  const counts = useMemo(() => countBy(run.rows), [run]);
  const [filter, setFilter] = useState<Filter>('all');
  const [query, setQuery] = useState('');
  const rows = useMemo(() => applyFilter(run.rows, filter, query), [run, filter, query]);
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [inspWidth, setInspWidth] = useState(420);

  const table = useReactTable({ data: rows, columns, getCoreRowModel: getCoreRowModel(), getRowId: (r) => r.key });
  const scrollRef = useRef<HTMLDivElement>(null);
  const virtualizer = useVirtualizer({ count: rows.length, getScrollElement: () => scrollRef.current, estimateSize: () => ROW, overscan: 12, scrollPaddingStart: HEAD });
  const pendingFocus = useRef<string | null>(null);

  const selectedIndex = rows.findIndex((r) => r.key === selectedKey);
  const selected = selectedIndex >= 0 ? rows[selectedIndex] : null;

  useEffect(() => {
    if (rows.length && !(window as any).__firstRowsAt) (window as any).__firstRowsAt = performance.now();
  }, [rows.length]);

  // Focus follows selection once the virtualizer has rendered the row.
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

  // "/" focuses the search box from anywhere except a text field.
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
    requestAnimationFrame(focusPending); // also when the selection did not change, so nothing re-renders
    virtualizer.scrollToIndex(i, { align: 'auto' });
  }

  function onGridKey(e: KeyboardEvent<HTMLDivElement>) {
    const at = selectedIndex < 0 ? 0 : selectedIndex;
    const step: Record<string, number> = { ArrowDown: 1, j: 1, ArrowUp: -1, k: -1, PageDown: 15, PageUp: -15 };
    if (e.key in step) {
      e.preventDefault();
      moveTo(selectedIndex < 0 ? 0 : at + step[e.key]);
    } else if (e.key === 'Home' || e.key === 'End') {
      e.preventDefault();
      moveTo(e.key === 'Home' ? 0 : rows.length - 1);
    } else if (e.key === 'Enter' && selected) {
      e.preventDefault();
      document.getElementById('insp-title')?.focus();
    }
  }

  function backToRow() {
    if (selected) moveTo(selectedIndex);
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

  const items = virtualizer.getVirtualItems();
  const headers = table.getHeaderGroups()[0].headers;
  const tableRows = table.getRowModel().rows;
  const cellStyle = (id: string) => ({ width: WIDTH[id], ...(id in PIN_LEFT ? { left: PIN_LEFT[id] } : {}) });
  const cellClass = (id: string) => `c${id in PIN_LEFT ? ' pin' : ''}${id === 'title' ? ' title' : ''}${MARK_FIELDS.some((f) => f.field === id) ? ' center' : ''}`;

  return (
    <>
      <MockBar name="Prototype A (headless TanStack)" state={runState} setState={setRunState} theme={themeChoice} setTheme={setThemeChoice} />
      <header className="bar">
        <div className="wordmark">VCRM Sync</div>
        <div className="ctx">
          Customer project <b>Falcon (example)</b>
        </div>
        <div className="spacer" />
        <div className={`integrity${run.complete ? '' : ' bad'}`} role="status">
          {runState === 'loading' ? 'Reading TFS items' : runState === 'error' ? 'Not compared' : run.complete ? `Complete run: ${counts.all.toLocaleString()} requirements` : '! Incomplete run'}
        </div>
      </header>
      <main style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0 }}>
        <h1 className="sr">Reconciliation workspace</h1>
        {runState === 'loading' ? (
          <div className="state" role="status">
            <strong>Reading TFS items: 1,200 of 2,000</strong>
            <div className="progress" role="progressbar" aria-label="TFS items read" aria-valuemin={0} aria-valuemax={2000} aria-valuenow={1200}>
              <div style={{ width: '60%' }} />
            </div>
            <span>The comparison starts when every item is read.</span>
          </div>
        ) : runState === 'error' ? (
          <div className="state" role="alert">
            <strong className="warn-text">! The query could not be read.</strong>
            <span>ADO answered 404 TF401243: the query does not exist. Check the query in the comparison settings, then try again.</span>
            <button className="btn" type="button" onClick={() => setRunState('complete')}>
              Try again
            </button>
          </div>
        ) : (
          <>
            {!run.complete && (
              <div className="banner" role="alert">
                <b>!</b>
                <span>
                  <b>{run.unread} work items could not be read.</b> The comparison is incomplete: Customer only results are provisional until every item is read.
                </span>
              </div>
            )}
            <div className="filters" role="group" aria-label="Filter by status">
              {FILTERS.map((f) => (
                <button key={f} type="button" className={`chip ${f}`} aria-pressed={filter === f} data-filter={f} onClick={() => setFilter(f)}>
                  {f === 'all' ? 'All' : <PairMark status={f} />}
                  <span className="cnt">{counts[f].toLocaleString()}</span>
                </button>
              ))}
              <label className="search" htmlFor="q">
                Search
                <input id="q" type="search" placeholder="Customer ID or title" value={query} onChange={(e) => setQuery(e.target.value)} />
              </label>
            </div>
            <div className="work" style={{ ['--insp' as any]: `${inspWidth}px` }}>
              <section className="matrix" aria-label="Comparison">
                <div className="scroller" id="view" ref={scrollRef}>
                  {rows.length === 0 ? (
                    <div className="empty" role="status">
                      <span>No requirements match this filter and search.</span>
                      <button className="btn" type="button" onClick={() => { setFilter('all'); setQuery(''); }}>
                        Show all requirements
                      </button>
                    </div>
                  ) : (
                    <div className="grid" role="grid" aria-label="Requirements" aria-rowcount={rows.length + 1} aria-colcount={columns.length} style={{ width: TOTAL, height: virtualizer.getTotalSize() + HEAD }} onKeyDown={onGridKey}>
                      <div className="hrow" role="row" aria-rowindex={1} style={{ width: TOTAL }}>
                        {headers.map((h) => (
                          <div key={h.id} role="columnheader" className={cellClass(h.id)} style={cellStyle(h.id)}>
                            {flexRender(h.column.columnDef.header, h.getContext())}
                          </div>
                        ))}
                      </div>
                      {items.map((v) => {
                        const r = tableRows[v.index];
                        const isSel = r.id === selectedKey;
                        return (
                          <div
                            key={r.id}
                            className="drow"
                            role="row"
                            aria-rowindex={v.index + 2}
                            aria-selected={isSel}
                            data-key={r.id}
                            tabIndex={isSel || (selectedIndex < 0 && v.index === 0) ? 0 : -1}
                            style={{ width: TOTAL, top: HEAD + v.start }}
                            onClick={() => moveTo(v.index)}
                          >
                            {r.getVisibleCells().map((c) => (
                              <div key={c.id} role="gridcell" className={cellClass(c.column.id)} style={cellStyle(c.column.id)}>
                                {flexRender(c.column.columnDef.cell, c.getContext())}
                              </div>
                            ))}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </section>
              <div
                role="separator"
                id="sep"
                tabIndex={0}
                aria-orientation="vertical"
                aria-label="Resize details panel"
                aria-valuemin={INSP_MIN}
                aria-valuemax={INSP_MAX}
                aria-valuenow={inspWidth}
                onKeyDown={onSepKey}
                onPointerDown={onSepDrag}
              />
              <aside className="insp" id="insp" aria-label="Requirement details" onKeyDown={(e) => e.key === 'Escape' && backToRow()}>
                {selected ? <Inspector row={selected} /> : <p className="note">Select a requirement to see its fields side by side.</p>}
              </aside>
            </div>
          </>
        )}
      </main>
    </>
  );
}

function Inspector({ row }: { row: ViewRow }) {
  return (
    <>
      <h2 id="insp-title" tabIndex={-1}>
        <bdi className="mono">{row.customerId}</bdi>
        <span dir="auto" style={{ fontWeight: 600 }}>{row.title}</span>
      </h2>
      <div className="meta">
        <PairMark status={row.status} />
        {row.row !== undefined && <span>Row {row.row} in the customer file</span>}
        {row.workItem !== undefined && <span>Work item <span className="mono">{row.workItem}</span></span>}
      </div>
      {row.provisional && <p className="warn-text" style={{ margin: 0 }}>! Provisional: some work items could not be read, so this item may exist in TFS.</p>}
      {row.exceptions.length > 0 && (
        <ul className="exc" aria-label="Exceptions">
          {row.exceptions.map((e, i) => (
            <li key={i}>! {e.detail}</li>
          ))}
        </ul>
      )}
      {row.status !== 'exception' || row.fields.some((f) => f.mark !== 'none')
        ? row.fields.map((f) => (
            <section className="field" key={f.field} aria-label={f.label}>
              <h3>
                {f.mark !== 'none' && <FieldMark mark={f.mark} label={f.label} />}
                {f.label}
              </h3>
              <ValuePair customer={f.customer} tfs={f.tfs} html={f.field === 'System.Description'} differs={f.mark === 'differs'} />
              {f.note && <p className="note">{f.note}</p>}
            </section>
          ))
        : null}
    </>
  );
}
