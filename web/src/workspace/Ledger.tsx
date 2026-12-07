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
import type { UpdateItem, UpdateOutcome } from '../update/updateTfs';

/** Updating TFS from the results (DEC-084, DEC-085: from the inspector, plus "update all"). */
export interface Updating {
  outcomes: Record<string, UpdateOutcome>;
  progress: { done: number; total: number } | null;
  comparing: boolean;
  onUpdate: (items: UpdateItem[]) => void;
  onCompareAgain: () => void;
  onCancel: () => void;
}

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

export function Results({ view, report, onChangeSetup, notice, pairing, savedText, updating }: { view: RunView; report: ReportMeta; onChangeSetup: () => void; notice?: React.ReactNode; pairing?: Pairing; savedText?: string; updating?: Updating }) {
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
  // Fields ticked per row for an update; by default every field the row would write.
  const [picks, setPicks] = useState<Record<string, string[]>>({});
  const [confirm, setConfirm] = useState<UpdateItem[] | null>(null);
  const outcomes = updating?.outcomes ?? {};
  const busy = !!updating?.progress || !!updating?.comparing;
  const pickedOf = (r: ViewRow) => picks[r.key] ?? r.writes.map((w) => w.field);
  const itemOf = (r: ViewRow, fields = pickedOf(r)): UpdateItem => ({ key: r.key, workItem: r.workItem!, rev: r.rev!, writes: r.writes.filter((w) => fields.includes(w.field)) });
  const canUpdate = (r: ViewRow) => !!updating && r.writes.length > 0 && r.workItem !== undefined && r.rev !== undefined && !outcomes[r.key];
  // "Update all" takes the Differs requirements the ledger shows (all of them when nothing is filtered).
  const updatable = rows.filter(canUpdate);
  const filterText = [
    filter !== 'all' && STATUS_LABEL[filter],
    fieldFilter && `changed field ${fieldOptions.find((o) => o.field === fieldFilter)?.label ?? fieldFilter}`,
    query.trim() && `search "${query.trim()}"`,
  ].filter(Boolean).join('; ');
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [inspWidth, setInspWidth] = useState(() => (window.innerWidth < 1280 ? 340 : 400));
  const selectedIndex = rows.findIndex((r) => r.key === selectedKey);
  const selected = selectedIndex >= 0 ? rows[selectedIndex] : null;
  const inspRef = useRef<HTMLElement>(null);
  const selectedOutcome = selectedKey ? updating?.outcomes[selectedKey] : undefined;
  useEffect(() => {
    if (inspRef.current) inspRef.current.scrollTop = 0; // each requirement opens at its top: status, outcome, update box
  }, [selectedKey, selectedOutcome]);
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
          {updating && (
            <button type="button" className="btn primary" disabled={!updatable.length || busy} onClick={() => setConfirm(updatable.map((r) => itemOf(r, r.writes.map((w) => w.field))))}>
              {updatable.length ? (filtered ? `Update ${plural(updatable.length, 'shown requirement')} in TFS…` : `Update all ${fmt(updatable.length)} Differs in TFS…`) : 'No Differs left to update'}
            </button>
          )}
          <button type="button" className={updating ? 'btn' : 'btn primary'} onClick={exportReport} disabled={rows.length === 0}>{filtered ? `Export ${fmt(rows.length)} shown to Excel` : 'Export to Excel'}</button>
          <button type="button" className="btn" onClick={onChangeSetup}>Change setup</button>
        </div>
      </section>
      {exportError && <p className="callout warn" role="alert"><b>!</b> <span>{exportError}</span></p>}
      {notice}
      {updating?.progress && (
        <div className="callout info" role="status">
          <b aria-hidden="true">i</b>
          <span>Updating {fmt(updating.progress.done)} of {fmt(updating.progress.total)} work items…</span>
          <span className="bar" aria-hidden="true"><span style={{ width: `${(updating.progress.done / updating.progress.total) * 100}%` }} /></span>
          <button type="button" className="btn small" onClick={updating.onCancel}>Stop after this item</button>
        </div>
      )}
      {updating && !updating.progress && Object.keys(outcomes).length > 0 && <Outcomes outcomes={outcomes} rows={view.rows} comparing={updating.comparing} onCompareAgain={updating.onCompareAgain} />}
      {confirm && <ConfirmUpdate items={confirm} rows={view.rows} fileName={fileName} onCancel={() => setConfirm(null)} onConfirm={() => { updating?.onUpdate(confirm); setConfirm(null); }} />}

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
                      <LedgerCells r={r} outcome={outcomes[r.key]} />
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>
        <div role="separator" id="sep" tabIndex={0} aria-orientation="vertical" aria-label="Resize details panel" aria-valuemin={INSP_MIN} aria-valuemax={INSP_MAX} aria-valuenow={inspWidth} onKeyDown={onSepKey} onPointerDown={onSepDrag} />
        <aside ref={inspRef} className="insp panel" id="insp" aria-label="Requirement details" onKeyDown={(e) => e.key === 'Escape' && selected && moveTo(selectedIndex)}>
          {selected ? (
            <Inspector key={selected.key} row={selected} pairing={pairing} outcome={outcomes[selected.key]}
              update={canUpdate(selected) ? { picked: pickedOf(selected), busy, onToggle: (f) => setPicks((p) => { const cur = pickedOf(selected); return { ...p, [selected.key]: cur.includes(f) ? cur.filter((x) => x !== f) : [...cur, f] }; }), onUpdate: () => setConfirm([itemOf(selected)]) } : undefined} />
          ) : <p className="note">Select a requirement to see its fields side by side.</p>}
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

function LedgerCells({ r, outcome }: { r: ViewRow; outcome?: UpdateOutcome }) {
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
        {/* After an update the changed-field chips are out of date until the next comparison: show the outcome instead. */}
        {outcome && <span className={`tag ${outcome.kind === 'updated' ? 'ok-tag' : 'warn-tag'}`}>{outcome.kind === 'updated' ? 'Updated' : 'Not updated'}</span>}
        {!outcome && <Changes row={r} />}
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

function OutcomeLine({ row, outcome }: { row: ViewRow; outcome: UpdateOutcome }) {
  if (outcome.kind === 'updated') return <p className="callout info"><b aria-hidden="true">✓</b> <span>Updated work item {row.workItem}: revision {outcome.from} → {outcome.to}. Compare again to see it as TFS has it now.</span></p>;
  if (outcome.kind === 'changed') return <p className="callout warn"><b aria-hidden="true">!</b> <span>Not updated: work item {row.workItem} changed in TFS after you compared (revision {outcome.compared}{outcome.now ? `, now ${outcome.now}` : ''}). Nothing was written to it. Compare again to see the change.</span></p>;
  return <p className="callout warn"><b aria-hidden="true">!</b> <span>Not updated: {outcome.reason}</span></p>;
}

function Inspector({ row, pairing, outcome, update }: { row: ViewRow; pairing?: Pairing; outcome?: UpdateOutcome; update?: { picked: string[]; busy: boolean; onToggle: (field: string) => void; onUpdate: () => void } }) {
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
      {outcome && <OutcomeLine row={row} outcome={outcome} />}
      {update && (
        <section className="update-box" aria-labelledby="update-title">
          <h3 id="update-title">Update work item {row.workItem} in TFS</h3>
          <p className="note">Writes the customer values into the fields you tick, as TFS values.</p>
          {row.writes.map((w) => (
            <label key={w.field} className="update-check">
              <input type="checkbox" checked={update.picked.includes(w.field)} onChange={() => update.onToggle(w.field)} />
              <span><b>{w.label}</b>: <span className="update-next" dir="auto">{w.shown}</span></span>
            </label>
          ))}
          <button type="button" className="btn primary" disabled={!update.picked.length || update.busy} onClick={update.onUpdate}>
            Update {update.picked.length} field{update.picked.length === 1 ? '' : 's'} in TFS…
          </button>
        </section>
      )}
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

/** The confirmation (DEC-085): every work item and field, what happens to each, and what happens to items changed meanwhile. */
function ConfirmUpdate({ items, rows, fileName, onCancel, onConfirm }: { items: UpdateItem[]; rows: ViewRow[]; fileName: string; onCancel: () => void; onConfirm: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  const fields = items.reduce((n, i) => n + i.writes.length, 0);
  const many = items.length === 1 ? 'work item' : 'work items';
  return (
    <dialog ref={ref} className="confirm-dialog" aria-labelledby="confirm-title" onCancel={(e) => { e.preventDefault(); onCancel(); }}>
      <h2 id="confirm-title">Update {fmt(items.length)} {many} in TFS?</h2>
      <p>{plural(fields, 'field')} will get the customer's values. Each work item gets a new revision and a history note naming {fileName}.</p>
      <ul className="confirm-list">
        {items.map((i) => {
          const r = rows.find((x) => x.key === i.key);
          return <li key={i.key}><span className="mono">{i.workItem}</span> <bdi className="mono">{r?.customerId}</bdi>: {i.writes.map((w) => w.label).join(', ')}</li>;
        })}
      </ul>
      <p className="note">A work item changed in TFS after you compared is not updated; it is listed, and nothing is written to it.</p>
      <div className="confirm-actions">
        <button type="button" className="btn" onClick={onCancel}>Cancel</button>
        <button type="button" className="btn primary" autoFocus onClick={onConfirm}>Update {fmt(items.length)} {many}</button>
      </div>
    </dialog>
  );
}

/** The per-item report after an update. */
function Outcomes({ outcomes, rows, comparing, onCompareAgain }: { outcomes: Record<string, UpdateOutcome>; rows: ViewRow[]; comparing: boolean; onCompareAgain: () => void }) {
  const list = Object.entries(outcomes);
  const updated = list.filter(([, o]) => o.kind === 'updated').length;
  const refused = list.length - updated;
  return (
    <section className={`callout ${refused ? 'warn' : 'info'} outcomes`} role="status" aria-label="Update results" id="update-results">
      <b aria-hidden="true">{refused ? '!' : '✓'}</b>
      <div>
        <p><b>{plural(updated, 'work item')} updated</b>{refused ? <>, <b>{fmt(refused)} not updated</b></> : ''}. The comparison shows the values from before the update until you compare again.</p>
        <ul className="confirm-list">
          {list.map(([k, o]) => {
            const r = rows.find((x) => x.key === k);
            return (
              <li key={k}>
                {o.kind === 'updated' ? '✓' : '!'} <span className="mono">{r?.workItem}</span> <bdi className="mono">{r?.customerId}</bdi>:{' '}
                {o.kind === 'updated' ? `revision ${o.from} → ${o.to}` : o.kind === 'changed' ? `not updated, it changed in TFS after you compared${o.now ? ` (now revision ${o.now})` : ''}` : `not updated: ${o.reason}`}
              </li>
            );
          })}
        </ul>
      </div>
      <button type="button" className="btn small" disabled={comparing} onClick={onCompareAgain}>{comparing ? 'Comparing…' : 'Compare again'}</button>
    </section>
  );
}
