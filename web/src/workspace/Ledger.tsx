// Results in the Clean look (DEC-080) on the Two-sided ledger (DEC-077): key
// numbers over the beam, notices, filters, the virtualized ledger (status pill
// and changed-field chips) and a persistent, resizable inspector (PF-02) with
// differing fields first. Keyboard: / search, arrows or j/k move, Enter opens
// the inspector, Escape returns to the row.
import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent as RPointerEvent } from 'react';
import { useVirtualizer } from '@tanstack/react-virtual';
import { FieldMark, ValuePair } from './marks';
import { applyFilter, countBy, fieldFilterOptions, revisionText, STATUS_LABEL, type Filter, type RunView, type ViewRow, type ViewStatus } from './model';
import { downloadFile } from '../report/download';
import { buildReport, reportFileName, type ReportMeta } from '../report/report';
import { writeXlsx } from '../report/xlsx';

const XLSX_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

const ROW = 56;
const HEAD = 40;
const INSP_MIN = 320;
const INSP_MAX = 720;
/** Rows are listed with what needs a look first. */
const ORDER: ViewStatus[] = ['differs', 'customer', 'tfs', 'exception', 'matches'];
const fmt = (n: number) => n.toLocaleString('en-US');
const plural = (n: number, one: string, many = `${one}s`) => `${fmt(n)} ${n === 1 ? one : many}`;

/** Pairing a customer value from the inspector (task 9): the TFS values each field allows, and what to do with a new pair. */
export interface Pairing {
  allowed: Record<string, string[]>;
  labels: Record<string, string>;
  onAddPair: (field: string, value: string, to: string) => void;
}

export function Results({ view, report, onChangeSetup, notice, pairing, savedText }: { view: RunView; report: ReportMeta; onChangeSetup: () => void; notice?: React.ReactNode; pairing?: Pairing; savedText?: string }) {
  const { fileName, queryPath } = report;
  const [exportError, setExportError] = useState('');
  function exportReport() {
    setExportError('');
    try {
      downloadFile(writeXlsx(buildReport(view, report, filtered ? { rows, filter: filterText } : undefined)), reportFileName(fileName, report.comparedAt), XLSX_TYPE);
    } catch (err) {
      setExportError(`The report could not be created: ${err instanceof Error ? err.message : String(err)}`);
    }
  }
  const counts = useMemo(() => countBy(view.rows), [view]);
  const [filter, setFilter] = useState<Filter>('all');
  const [query, setQuery] = useState('');
  const [fieldFilter, setFieldFilter] = useState('');
  const fieldOptions = useMemo(() => fieldFilterOptions(view.rows), [view]);
  const rows = useMemo(() => applyFilter(view.rows, filter, query, fieldFilter).sort((a, b) => ORDER.indexOf(a.status) - ORDER.indexOf(b.status)), [view, filter, query, fieldFilter]);
  const filtered = filter !== 'all' || !!fieldFilter || !!query.trim();
  const filterText = [
    filter !== 'all' && STATUS_LABEL[filter],
    fieldFilter && `changed field ${fieldOptions.find((o) => o.field === fieldFilter)?.label ?? fieldFilter}`,
    query.trim() && `search "${query.trim()}"`,
  ].filter(Boolean).join('; ');
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [inspWidth, setInspWidth] = useState(() => (window.innerWidth < 1280 ? 340 : 400));
  const selectedIndex = rows.findIndex((r) => r.key === selectedKey);
  const selected = selectedIndex >= 0 ? rows[selectedIndex] : null;
  const scrollRef = useRef<HTMLDivElement>(null);
  const virtualizer = useVirtualizer({ count: rows.length, getScrollElement: () => scrollRef.current, estimateSize: () => ROW, overscan: 12, scrollPaddingStart: HEAD });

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
    virtualizer.scrollToIndex(i, { align: 'auto' });
    requestAnimationFrame(focusPending); // also when the selection did not change, so nothing re-renders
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

  return (
    <main className="results">
      <h1 className="sr">Comparison results</h1>
      <section className="summary" aria-label="Summary">
        <div className="src"><span className="k">Customer file</span><span className="v">{fmt(view.customerRows)}</span><span className="s" title={fileName}>rows · {fileName}</span></div>
        <div className="src tfs"><span className="k">TFS query</span><span className="v">{fmt(view.tfsItems)}</span><span className="s" title={queryPath}>items · {queryPath}</span></div>
        <div className="sum-beam"><Beam counts={counts} /><span className="s">{fmt(counts.matches)} of {fmt(counts.all)} match<span role="status">{savedText && <span id="save-note" title="Value pairs, column pairs, the query and this file's layout">{` · ${savedText}`}</span>}</span></span></div>
        <div className="sum-actions">
          <button type="button" className="btn primary" onClick={exportReport} disabled={rows.length === 0}>{filtered ? `Export ${fmt(rows.length)} shown to Excel` : 'Export to Excel'}</button>
          <button type="button" className="btn" onClick={onChangeSetup}>Change setup</button>
        </div>
      </section>
      {exportError && <p className="callout warn" role="alert"><b>!</b> <span>{exportError}</span></p>}
      {notice}

      {!view.complete && (
        <p className="callout warn" role="alert">
          <b>!</b>
          <span><b>{plural(view.unread, 'work item')} could not be read.</b> The comparison is incomplete: Customer only results are provisional until every item is read.</span>
        </p>
      )}
      {view.runNotes.map((n, i) => <p key={i} className="callout info"><b aria-hidden="true">i</b> <span>{n.detail}</span></p>)}

      <div className="filters">
        <div className="seg" role="group" aria-label="Filter by status">
          {(['all', ...ORDER] as Filter[]).map((f) => (
            <button key={f} type="button" aria-pressed={filter === f} data-filter={f} className={f} onClick={() => setFilter(f)}>
              {f === 'all' ? 'All' : STATUS_LABEL[f]}<span className="cnt">{fmt(counts[f])}</span>
            </button>
          ))}
        </div>
        <label className="field-filter" htmlFor="field-filter">
          <span>Changed field</span>
          <select id="field-filter" value={fieldFilter} onChange={(e) => setFieldFilter(e.target.value)}>
            <option value="">Any changed field</option>
            {fieldOptions.map((o) => <option key={o.field} value={o.field}>{o.label} ({fmt(o.count)})</option>)}
          </select>
        </label>
        <label className="search" htmlFor="q">
          <span className="sr">Search</span>
          <input id="q" type="search" placeholder="Search ID or title" value={query} onChange={(e) => setQuery(e.target.value)} />
        </label>
      </div>

      <div className="work" style={{ ['--insp' as string]: `${inspWidth}px` }}>
        <section className="matrix panel" aria-label="Requirements">
          <div className="scroller" id="view" ref={scrollRef}>
            {rows.length === 0 ? (
              <div className="empty" role="status">
                <span>No requirements match this filter and search.</span>
                <button className="btn" type="button" onClick={() => { setFilter('all'); setQuery(''); setFieldFilter(''); }}>Show all requirements</button>
              </div>
            ) : (
              <div className="grid" role="grid" aria-label="Requirements" aria-rowcount={rows.length + 1} style={{ height: virtualizer.getTotalSize() + HEAD }} onKeyDown={onGridKey}>
                <div className="hrow" role="row" aria-rowindex={1}>
                  <div role="columnheader" className="c id">Customer ID</div>
                  <div role="columnheader" className="c ctitle">Requirement</div>
                  <div role="columnheader" className="c seam">Comparison</div>
                  <div role="columnheader" className="c tfs">In TFS</div>
                </div>
                {virtualizer.getVirtualItems().map((v) => {
                  const r = rows[v.index];
                  const isSel = r.key === selectedKey;
                  return (
                    <div key={r.key} className={`drow ${r.status}`} role="row" aria-rowindex={v.index + 2} aria-selected={isSel} data-key={r.key} tabIndex={isSel || (selectedIndex < 0 && v.index === 0) ? 0 : -1} style={{ top: HEAD + v.start }} onClick={() => moveTo(v.index)}>
                      <LedgerCells r={r} />
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>
        <div role="separator" id="sep" tabIndex={0} aria-orientation="vertical" aria-label="Resize details panel" aria-valuemin={INSP_MIN} aria-valuemax={INSP_MAX} aria-valuenow={inspWidth} onKeyDown={onSepKey} onPointerDown={onSepDrag} />
        <aside className="insp panel" id="insp" aria-label="Requirement details" onKeyDown={(e) => e.key === 'Escape' && selected && moveTo(selectedIndex)}>
          {selected ? <Inspector key={selected.key} row={selected} pairing={pairing} /> : <p className="note">Select a requirement to see its fields side by side.</p>}
        </aside>
      </div>
    </main>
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

function StatusPill({ status }: { status: ViewStatus }) {
  return (
    <span className={`pill ${status}`}>
      {STATUS_LABEL[status]}
    </span>
  );
}

const titleDiffers = (r: ViewRow) => r.customerTitle !== null && r.tfsTitle !== null && r.customerTitle !== r.tfsTitle;

function shortReason(row: ViewRow): string {
  const k = row.exceptions[0]?.kind;
  return k === 'missing-id' ? 'No Customer ID' : k === 'duplicate-id' ? 'Customer ID used twice' : k === 'same-id-different-requirement' ? 'Different requirement' : k === 'value-not-in-dictionary' ? 'Value not in the dictionary' : 'Needs a look';
}

/** The fields that differ, as chips; for an exception with nothing to list, its reason. */
function Changes({ row }: { row: ViewRow }) {
  const changed = row.fields.filter((f) => f.mark === 'differs' || f.mark === 'unpaired');
  if (row.status === 'exception' && row.exceptions[0] && !changed.length) return <span className="reason">{shortReason(row)}</span>;
  return (
    <span className="chips">
      {titleDiffers(row) && <span className="chip differs">Title</span>}
      {changed.map((f) => <span key={f.field} className={`chip ${f.mark}`} title={f.label}>{f.mark === 'unpaired' ? '! ' : ''}{f.label}</span>)}
    </span>
  );
}

function LedgerCells({ r }: { r: ViewRow }) {
  return (
    <>
      <div role="gridcell" className="c id"><bdi className="mono" title={r.customerId}>{r.customerId}</bdi></div>
      <div role="gridcell" className="c ctitle">
        {r.customerTitle === null ? <span className="missing">Not in the customer file</span> : <span dir="auto" title={r.customerTitle}>{r.customerTitle}</span>}
        {r.hidden && <span className="tag is-hidden" title="This row is hidden in Excel">hidden</span>}
      </div>
      <div role="gridcell" className="c seam">
        <StatusPill status={r.status} />
        {r.provisional && <span className="tag">provisional</span>}
        <Changes row={r} />
      </div>
      <div role="gridcell" className="c tfs">
        {r.workItem === undefined ? <span className="missing">Not in TFS</span> : <span className="mono wi">{r.workItem}</span>}
        {r.tfsTitle !== null && (r.customerTitle === null || titleDiffers(r)) && <span dir="auto" className="alt" title={r.tfsTitle}>{r.tfsTitle}</span>}
      </div>
    </>
  );
}

/** "Pair Sim with [TFS value]": one line per customer value the dictionary does not cover. */
function PairValue({ field, value, pairing }: { field: string; value: string; pairing: Pairing }) {
  const [to, setTo] = useState('');
  const id = `pair-from-${field}-${value}`;
  const options = pairing.allowed[field] ?? [];
  if (!options.length) return null;
  return (
    <div className="pair-value">
      <label htmlFor={id}>Pair <b>{value}</b> in {pairing.labels[field] ?? field} with</label>
      <select id={id} value={to} onChange={(e) => setTo(e.target.value)}>
        <option value="">Choose a TFS value</option>
        {options.map((o) => <option key={o} value={o}>{o}</option>)}
      </select>
      <button type="button" className="btn small" disabled={!to} onClick={() => pairing.onAddPair(field, value, to)}>Add pair and compare again</button>
    </div>
  );
}

function Inspector({ row, pairing }: { row: ViewRow; pairing?: Pairing }) {
  const differing = row.fields.filter((f) => f.mark === 'differs' || f.mark === 'unpaired');
  const rest = row.fields.filter((f) => !differing.includes(f));
  // Two different requirements under one ID: a word diff of unrelated titles is noise.
  const unrelated = row.exceptions.some((e) => e.kind === 'same-id-different-requirement');
  const field = (f: ViewRow['fields'][number], differs: boolean) => (
    <section className="fieldcmp" key={f.field} aria-label={f.label}>
      <h3>{f.mark !== 'none' && <FieldMark mark={f.mark} label={f.label} />}{f.label}</h3>
      <ValuePair customer={f.customer} tfs={f.tfs} html={f.html} differs={differs} parts={f.parts} />
      {f.note && <p className="note">{f.note}</p>}
    </section>
  );
  return (
    <div className="insp-body">
      <div className={`insp-head ${row.status}`}>
        <StatusPill status={row.status} />
        <h2 id="insp-title" tabIndex={-1}><span dir="auto">{row.customerTitle ?? row.tfsTitle}</span></h2>
        <div className="meta">
          <span><bdi className="mono">{row.customerId}</bdi></span>
          {row.row !== undefined && <span>Row {row.row} in the customer file{row.hidden ? ', hidden in Excel' : ''}</span>}
          {row.workItem !== undefined && <span>Work item <span className="mono">{row.workItem}</span></span>}
          {row.rev !== undefined && <span title="The latest revision, read when you compared">{revisionText(row)}</span>}
        </div>
      </div>
      {row.provisional && <p className="callout warn"><b>!</b> <span>Provisional: some work items could not be read, so this item may exist in TFS.</span></p>}
      {row.exceptions.map((e, i) => (
        <div key={i} className="exc-block">
          <p className="callout warn"><b>!</b> <span>{e.detail}</span></p>
          {pairing && e.kind === 'value-not-in-dictionary' && e.field && (e.values ?? []).map((v) => <PairValue key={v} field={e.field!} value={v} pairing={pairing} />)}
        </div>
      ))}
      {titleDiffers(row) && (
        <section className="fieldcmp" aria-label="Title">
          <h3><FieldMark mark="differs" label="Title" />Title</h3>
          <ValuePair customer={row.customerTitle} tfs={row.tfsTitle} html={false} differs={!unrelated} />
        </section>
      )}
      {differing.map((f) => field(f, f.mark === 'differs'))}
      {rest.length > 0 && (differing.length > 0 || titleDiffers(row)) && <h3 className="group-head">Other fields</h3>}
      {rest.map((f) => field(f, false))}
    </div>
  );
}
