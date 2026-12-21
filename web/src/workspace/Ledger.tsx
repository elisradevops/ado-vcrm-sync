// Results in the Clean look (DEC-080) on the Two-sided ledger (DEC-077): key
// numbers over the beam, notices, filters, the virtualized ledger (status pill
// and changed-field chips) and a persistent, resizable inspector (PF-02) with
// differing fields first. Keyboard: / search, arrows or j/k move, Enter opens
// the inspector, Escape returns to the row.
import { Fragment, memo, useCallback, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type MouseEvent as RMouseEvent, type PointerEvent as RPointerEvent, type RefObject } from 'react';
import { useVirtualizer } from '@tanstack/react-virtual';
import { Count } from '../fx/fx';
import { useToast } from '../fx/toast';
import { EASE, quickSuccession, T } from '../fx/motion';
import { Spinner, WorkingBar } from '../fx/busy';
import { AlmChip, AlmNote, FieldMark, StatusPill, ValuePair } from './marks';
import { ALM_WHY, applyFilter, countBy, countsAccounting, fieldFilterOptions, plain, revisionText, STATUS_ICON, STATUS_LABEL, STATUS_TIP, type Filter, type RunView, type ViewRow, type ViewStatus } from './model';
import { downloadFile } from '../report/download';
import { buildReport, reportFileName, type ReportMeta, type RuleRefusal } from '../report/report';
import { writeXlsx } from '../report/xlsx';
import type { CheckOutcome, UpdateItem, UpdateOutcome } from '../update/updateTfs';
import { summarizeRun } from '../update/runOutcome';
import { Info, Tip } from '../help/Help';
import { Icon } from '../icons/Icon';
import type { RunException } from '@vcrm-sync/shared';

/** Updating TFS from the results (DEC-084, DEC-085: from the inspector, plus "update all"). */
export interface Updating {
  /** Per item while an update runs; afterwards only the items that were not updated. */
  outcomes: Record<string, UpdateOutcome>;
  progress: { done: number; total: number } | null;
  comparing: boolean;
  /** The last update, summed up once TFS has been read again. */
  lastRun: UpdateRun | null;
  /** The items TFS's dry run passed, and the refusals it found (DEC-100), which are listed but never sent. */
  onUpdate: (items: UpdateItem[], refused: Refusal[]) => void;
  /** ADO's dry run, one item at a time (DEC-100). */
  onCheck?: CheckRunner;
  /** The rule refusals of the updates since this comparison, for the report; kept when the results banner is dismissed. */
  ruleRefusals?: RuleRefusal[];
  onDismiss: () => void;
  onCancel: () => void;
}

export type CheckRunner = (items: UpdateItem[], onOutcome: (key: string, o: CheckOutcome) => void, signal: AbortSignal) => Promise<void>;
export interface Refusal { key: string; outcome: UpdateOutcome }

export interface UpdateRun {
  /** known: refused by the dry run before you confirmed, so never sent (DEC-100); not a failure of the write. */
  items: { key: string; outcome: UpdateOutcome; workItem?: number; customerId: string; known?: boolean }[];
  /** Stopped by the user before every item was written. */
  stopped: boolean;
  /** The reread after the writes (VCRM-E02); absent while it runs or when nothing was written. */
  refresh?: 'read' | 'failed';
}

/** Reading the query again, with nothing written (VCRM-E02, E04): the action, whether it runs, and why it last failed. */
export interface ReadAgain { run: () => void; busy: boolean; error: string }

const XLSX_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

const ROW = 56;
const HEAD = 40;
const INSP_MIN = 320;
const INSP_MAX = 720;
/** Rows are listed with what needs a look first. */
const ORDER: ViewStatus[] = ['differs', 'customer', 'tfs', 'exception', 'matches'];
const NO_OUTCOMES: Record<string, UpdateOutcome> = {};
const fmt = (n: number) => n.toLocaleString('en-US');
/** The work items a run note is about, named on screen (task 7); the report lists them all. */
const workItemList = (ids?: number[]) =>
  !ids?.length ? '' : ` ${ids.length === 1 ? 'Work item' : 'Work items'} ${ids.slice(0, 20).join(', ')}${ids.length > 20 ? `, and ${fmt(ids.length - 20)} more (all in the Excel report)` : ''}.`;
const plural = (n: number, one: string, many = `${one}s`) => `${fmt(n)} ${n === 1 ? one : many}`;

/** Pairing a customer value from the inspector (task 9): the TFS values each field allows, and what to do with a new pair. */
export interface Pairing {
  allowed: Record<string, string[]>;
  labels: Record<string, string>;
  onAddPair: (field: string, value: string, to: string) => void;
}

export function Results({ view, report, onChangeSetup, onNewComparison, onCompareAgain, readAgain, trail, stale, blocked, notice, pairing, savedText, updating, workItemUrl }: {
  view: RunView;
  report: ReportMeta;
  onChangeSetup: () => void;
  /** DEC-096: the next customer file, keeping the query, column pairs and dictionary. */
  onNewComparison?: () => void;
  onCompareAgain?: () => void;
  readAgain?: ReadAgain;
  /** "Setup › Results" (DEC-096). */
  trail?: React.ReactNode;
  /** DEC-096: the setup changed after this comparison; what changed, in words. */
  stale?: string;
  /** Why TFS can't be updated from these results (out of date, or restored after a reload): the button label and the reason. */
  blocked?: { label: string; reason: string };
  notice?: React.ReactNode;
  pairing?: Pairing;
  savedText?: string;
  updating?: Updating;
  workItemUrl?: (id: number) => string;
}) {
  const { fileName, queryPath } = report;
  const [exportError, setExportError] = useState('');
  const toast = useToast();
  function exportReport() {
    setExportError('');
    try {
      const name = reportFileName(fileName, report.comparedAt);
      // The last update's rule refusals (dry run or write) go on the "Values to fix (ALM)" sheet (DEC-100).
      const refusals = updating?.ruleRefusals ?? [];
      downloadFile(writeXlsx(buildReport(view, report, filtered ? { rows, filter: filterText } : undefined, refusals)), name, XLSX_TYPE);
      // DEC-102: the toast names the scope of the file made.
      toast(`Exported ${filtered ? plural(rows.length, 'shown requirement') : `all ${plural(rows.length, 'requirement')}`} · ${name}`);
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
  // DEC-102: the count Export and Update act on; announced once typing pauses, emphasised only on a filter click.
  const shownLine = `${fmt(rows.length)} of ${fmt(view.rows.length)} shown`;
  const [shownSaid, setShownSaid] = useState('');
  useEffect(() => {
    const id = window.setTimeout(() => setShownSaid(shownLine), 500);
    return () => window.clearTimeout(id);
  }, [shownLine]);
  const [shownPulse, setShownPulse] = useState(0);
  // Fields ticked per row for an update; by default every field the row would write.
  const [picks, setPicks] = useState<Record<string, string[]>>({});
  const [confirm, setConfirm] = useState<UpdateItem[] | null>(null);
  const outcomes = updating?.outcomes ?? NO_OUTCOMES;
  // Out of date or restored (DEC-096): nothing is written to TFS from these results, here or in the details panel (PF-04).
  const busy = !!updating?.progress || !!updating?.comparing || !!blocked;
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
  const [inspWidth, setInspWidth] = useState(() => Math.max(INSP_MIN, Math.min(600, Math.round(window.innerWidth * 0.28)))) // H3: wide screens give the room to the side-by-side values;
  const selectedIndex = rows.findIndex((r) => r.key === selectedKey);
  const selected = selectedIndex >= 0 ? rows[selectedIndex] : null;
  const inspRef = useRef<HTMLElement>(null);
  const selectedOutcome = selectedKey ? updating?.outcomes[selectedKey] : undefined;
  useEffect(() => {
    if (inspRef.current) inspRef.current.scrollTop = 0; // each requirement opens at its top: status, outcome, update box
  }, [selectedKey, selectedOutcome]);
  const grid = useRef<GridApi>(null);
  // The pressed filter's background glides from the old filter to the new one
  // (FLIP: the old box is read at the click, the new one after the change).
  // Nothing is measured when the results first appear.
  const segRef = useRef<HTMLDivElement>(null);
  const segFrom = useRef<DOMRect | null>(null);
  useLayoutEffect(() => {
    const from = segFrom.current;
    segFrom.current = null;
    const bg = segRef.current?.querySelector<HTMLElement>('.fx-seg-bg');
    if (!from || !bg || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const to = bg.getBoundingClientRect();
    if (!to.width) return;
    bg.animate([{ transform: `translateX(${from.left - to.left}px) scaleX(${from.width / to.width})` }, { transform: 'none' }], { duration: T.mod2 * 1000, easing: `cubic-bezier(${EASE.standard.join(',')})` });
  }, [filter]);
  const showAll = useCallback(() => { setFilter('all'); setQuery(''); setFieldFilter(''); }, []);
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
      <h1 className="sr" id="results-title" tabIndex={-1}>Comparison results</h1>
      {trail}
      <section className="summary" aria-label="Summary">
        <div className="src"><span className="k"><Icon name="side-customer" size={16} />Customer file</span><span className="v"><Count value={view.customerRows} /></span><span className="s" title={fileName}>rows · {fileName}</span></div>
        <div className="src tfs"><span className="k"><Icon name="side-tfs" size={16} />TFS query</span><span className="v"><Count value={view.queryItems ?? view.tfsItems} /></span><span className="s" title={queryPath}>{view.queryItems === undefined ? 'items' : 'work items'} · {queryPath}</span></div>
        <div className="sum-beam"><Beam key={report.comparedAt.getTime()} counts={counts} /><BeamLegend counts={counts} /><span className="s" role="status">{savedText && <span id="save-note" title={savedText.startsWith('Setup saved') ? "Value pairs, column pairs, the query and this file's layout" : 'The VCRM Sync extension is not installed in this collection, so setups are not saved'}><Icon name="save" size={16} />{savedText}</span>}</span></div>
        <div className="sum-actions">
          {/* Out of date: Compare again is the one primary action (DEC-091, DEC-096); Export stays (owner, 2026-12-08). */}
          <button type="button" className={stale ? 'btn' : 'btn primary'} onClick={exportReport} disabled={rows.length === 0}>
            <Icon name="arrow_download" />
            <span className="lbl-long">{filtered ? `Export ${fmt(rows.length)} shown to Excel` : 'Export to Excel'}</span>
            {/* VCD-04: the short label keeps a filtered export's scope. */}
            <span className="lbl-short">{filtered ? `Export ${fmt(rows.length)} shown` : 'Export'}</span>
          </button>
          {updating && (
            // The write is a deliberate step, not the default action (U7): a normal button, always visible.
            <button type="button" className="btn" disabled={!updatable.length || busy} onClick={() => setConfirm(updatable.map((r) => itemOf(r, r.writes.map((w) => w.field))))}>
              <Icon name="arrow_sync" />
              {blocked ? blocked.label : updatable.length ? (
                <>
                  <span className="lbl-long">{filtered ? `Update ${plural(updatable.length, 'shown requirement')} in TFS…` : `Update all ${fmt(updatable.length)} Differs in TFS…`}</span>
                  <span className="lbl-short">{filtered ? `Update ${fmt(updatable.length)} shown…` : `Update ${fmt(updatable.length)} in TFS…`}</span>
                </>
              ) : 'No Differs left to update'}
            </button>
          )}
          {onNewComparison && <button type="button" className="btn" id="new-comparison" onClick={onNewComparison}><Icon name="vcrm-file" />New comparison</button>}
          <button type="button" className="btn" onClick={onChangeSetup}><Icon name="edit" />Change setup</button>
        </div>
      </section>
      <Accounting view={view} />
      {stale && (
        <p className="callout warn" role="status" id="stale-note">
          <Icon name="warning" filled size={16} />
          <span><b>The setup changed after this comparison:</b> {stale}. These results are from {report.comparedAt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}, with the earlier setup.</span>
          {onCompareAgain && <button type="button" className="btn small primary" onClick={onCompareAgain}><Icon name="arrow_swap" size={16} />Compare again</button>}
        </p>
      )}
      {exportError && <p className="callout warn" role="alert"><Icon name="warning" filled size={16} /> <span>{exportError}</span></p>}
      {notice}
      {updating?.progress && (
        <div className="callout info" role="status">
          <Icon name="arrow_sync" size={16} />
          <span>Updating {fmt(updating.progress.done)} of {fmt(updating.progress.total)} work items…</span>
          <span className="bar" aria-hidden="true"><span style={{ width: `${(updating.progress.done / updating.progress.total) * 100}%` }} /></span>
          <button type="button" className="btn small" onClick={updating.onCancel}>Stop after this item</button>
        </div>
      )}
      {updating?.comparing && <p className="callout info" role="status"><Spinner /> <span>Reading TFS again, so the results show it as it is now…</span></p>}
      {updating?.lastRun && !updating.progress && !updating.comparing && <Outcomes run={updating.lastRun} readAgain={readAgain} onDismiss={updating.onDismiss} />}
      {confirm && <ConfirmUpdate items={confirm} rows={view.rows} fileName={fileName} onCheck={updating?.onCheck} onCancel={() => setConfirm(null)} onConfirm={(pass, refused) => { updating?.onUpdate(pass, refused); setConfirm(null); }} />}

      {!view.complete && (
        <p className="callout warn" role="alert">
          <Icon name="warning" filled size={16} />
          <span>{view.unread > 0
            ? <><b>{plural(view.unread, 'work item')} could not be read.</b> The comparison is incomplete: Customer only results are provisional until every item is read.</>
            : <><b>The query returned the server's limit of results.</b> Some work items may be missing, so Customer only results are provisional. Narrow the query so it returns every requirement.</>}{workItemList(view.runNotes.find((n) => n.kind === 'items-not-read')?.tfsIds)}{readAgain?.error && !readAgain.busy && <> Reading again failed: {readAgain.error}</>}</span>
          {readAgain && view.unread > 0 && <button type="button" className="btn small" disabled={readAgain.busy} onClick={readAgain.run}><Icon name="arrow_sync" size={16} />Retry TFS read</button>}
        </p>
      )}
      {/* The unread items are named in the incomplete-run warning above, so their note is not repeated. */}
      {view.runNotes.filter((n) => view.complete || n.kind !== 'items-not-read').map((n, i) => <p key={i} className="callout info"><Icon name="info" size={16} /> <span>{n.detail}{workItemList(n.tfsIds)}</span></p>)}

      <div className="filters">
        <div className="seg" role="group" aria-label="Filter by status" ref={segRef}>
          {(['all', ...ORDER] as Filter[]).map((f) => {
            const button = (
              <button key={f} type="button" aria-pressed={filter === f} data-filter={f} className={f} onClick={() => { segFrom.current = segRef.current?.querySelector('.fx-seg-bg')?.getBoundingClientRect() ?? null; setFilter(f); setShownPulse((n) => n + 1); }}>
                {filter === f && <span className="fx-seg-bg" aria-hidden="true" />}
                {f !== 'all' && <Icon name={STATUS_ICON[f]} size={16} filled={filter === f} />}<span>{f === 'all' ? 'All' : STATUS_LABEL[f]}</span><span className="cnt">{fmt(counts[f])}</span>
              </button>
            );
            return f === 'all' ? button : <Tip key={f} text={STATUS_TIP[f]}>{button}</Tip>;
          })}
        </div>
        <Info topic="status" text="What each status means." />
        <label className="field-filter" htmlFor="field-filter">
          <Icon name="filter" size={16} /><span>Changed field</span>
          <select id="field-filter" value={fieldFilter} onChange={(e) => { setFieldFilter(e.target.value); setShownPulse((n) => n + 1); }}>
            <option value="">Any changed field</option>
            {fieldOptions.map((o) => <option key={o.field} value={o.field}>{o.label} ({fmt(o.count)})</option>)}
          </select>
        </label>
        <Info topic="field" text="Only the rows where this field differs." />
        <span key={shownPulse} className={`shown-count${shownPulse ? ' emph' : ''}`} id="shown-count">{shownLine}</span>
        <span className="sr" aria-live="polite">{shownSaid}</span>
        <label className="search" htmlFor="q">
          {/* VCD-06: what search takes stays visible while typing, not only as a placeholder. */}
          <span className="sr">Search{' '}</span><span className="search-what">ID or title</span>
          <span className="search-box"><Icon name="search" size={16} /><input id="q" type="search" value={query} onChange={(e) => setQuery(e.target.value)} /></span>
        </label>
      </div>

      <div className="work" style={{ ['--insp' as string]: `${inspWidth}px` }}>
        <section className="matrix panel" aria-label="Requirements">
          {updating?.comparing && <WorkingBar />}
          <LedgerGrid apiRef={grid} rows={rows} outcomes={outcomes} selectedKey={selectedKey} onSelect={setSelectedKey} onShowAll={showAll} />
        </section>
        <div role="separator" id="sep" tabIndex={0} aria-orientation="vertical" aria-label="Resize details panel" aria-valuemin={INSP_MIN} aria-valuemax={INSP_MAX} aria-valuenow={inspWidth} onKeyDown={onSepKey} onPointerDown={onSepDrag} />
        <aside ref={inspRef} className="insp panel" id="insp" aria-label="Requirement details" onKeyDown={(e) => e.key === 'Escape' && selected && grid.current?.moveTo(selectedIndex)}>
          {selected ? (
            <Inspector key={selected.key} row={selected} pairing={pairing} outcome={outcomes[selected.key]} readFailed={updating?.lastRun?.refresh === 'failed'} workItemUrl={workItemUrl}
              onClose={() => { const key = selected.key; setSelectedKey(null); requestAnimationFrame(() => document.querySelector<HTMLElement>(`[data-key="${CSS.escape(key)}"]`)?.focus()); }}
              update={canUpdate(selected) ? { picked: pickedOf(selected), busy, blocked: blocked?.reason, onToggle: (f) => setPicks((p) => { const cur = pickedOf(selected); return { ...p, [selected.key]: cur.includes(f) ? cur.filter((x) => x !== f) : [...cur, f] }; }), onUpdate: () => setConfirm([itemOf(selected)]) } : undefined} />
          ) : <p className="note">Select a requirement to see its fields side by side.</p>}
        </aside>
      </div>
    </main>
  );
}

export interface GridApi {
  moveTo(index: number): void;
}

/**
 * The virtualized ledger on its own (polish P1): scrolling re-renders only
 * this list, not the summary, filters or inspector, and each row only when
 * its own data changes. Clicks are read from the row's index, so rows take
 * no callbacks.
 */
const LedgerGrid = memo(function LedgerGrid({ apiRef, rows, outcomes, selectedKey, onSelect, onShowAll }: { apiRef: RefObject<GridApi | null>; rows: ViewRow[]; outcomes: Record<string, UpdateOutcome>; selectedKey: string | null; onSelect: (key: string) => void; onShowAll: () => void }) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const virtualizer = useVirtualizer({ count: rows.length, getScrollElement: () => scrollRef.current, estimateSize: () => ROW, overscan: 12, scrollPaddingStart: HEAD });
  const selectedIndex = rows.findIndex((r) => r.key === selectedKey);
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
  function moveTo(index: number) {
    if (!rows.length) return;
    const i = Math.max(0, Math.min(rows.length - 1, index));
    pendingFocus.current = rows[i].key;
    onSelect(rows[i].key);
    virtualizer.scrollToIndex(i, { align: 'auto' });
    requestAnimationFrame(focusPending); // also when the selection did not change, so nothing re-renders
  }
  useImperativeHandle(apiRef, () => ({ moveTo }));
  function onGridKey(e: KeyboardEvent<HTMLDivElement>) {
    const step: Record<string, number> = { ArrowDown: 1, j: 1, ArrowUp: -1, k: -1, PageDown: 15, PageUp: -15 };
    if (e.key in step) {
      e.preventDefault();
      moveTo(selectedIndex < 0 ? 0 : selectedIndex + step[e.key]);
    } else if (e.key === 'Home' || e.key === 'End') {
      e.preventDefault();
      moveTo(e.key === 'Home' ? 0 : rows.length - 1);
    } else if (e.key === 'Enter' && selectedIndex >= 0) {
      e.preventDefault();
      document.getElementById('insp-title')?.focus();
    }
  }
  function onGridClick(e: RMouseEvent<HTMLDivElement>) {
    const row = (e.target as HTMLElement).closest<HTMLElement>('[data-index]');
    if (row) moveTo(Number(row.dataset.index));
  }
  return (
    <div className="scroller" id="view" ref={scrollRef}>
      {rows.length === 0 ? (
        <div className="empty" role="status">
          <span>No requirements match this filter and search.</span>
          <button className="btn" type="button" onClick={onShowAll}>Show all requirements</button>
        </div>
      ) : (
        <div className="grid" role="grid" aria-label="Requirements" aria-rowcount={rows.length + 1} style={{ height: virtualizer.getTotalSize() + HEAD }} onKeyDown={onGridKey} onClick={onGridClick}>
          <div className="hrow" role="row" aria-rowindex={1}>
            <div role="columnheader" className="c id">Customer ID</div>
            <div role="columnheader" className="c ctitle"><Icon name="side-customer" size={16} />Requirement</div>
            <div role="columnheader" className="c seam">Comparison</div>
            <div role="columnheader" className="c tfs"><Icon name="side-tfs" size={16} />In TFS</div>
          </div>
          {virtualizer.getVirtualItems().map((v) => {
            const r = rows[v.index];
            return <LedgerRow key={r.key} r={r} index={v.index} top={HEAD + v.start} selected={r.key === selectedKey} tabbable={r.key === selectedKey || (selectedIndex < 0 && v.index === 0)} outcome={outcomes[r.key]} />;
          })}
        </div>
      )}
    </div>
  );
});

const LedgerRow = memo(function LedgerRow({ r, index, top, selected, tabbable, outcome }: { r: ViewRow; index: number; top: number; selected: boolean; tabbable: boolean; outcome?: UpdateOutcome }) {
  return (
    <div className={`drow ${r.status}`} role="row" aria-rowindex={index + 2} aria-selected={selected} data-key={r.key} data-index={index} tabIndex={tabbable ? 0 : -1} style={{ top }}>
      <LedgerCells r={r} outcome={outcome} />
    </div>
  );
});

function Beam({ counts }: { counts: Record<Filter, number> }) {
  const both = counts.all - counts.customer - counts.tfs;
  // The segments start empty and grow into place by CSS (--fx-t5) once the first frame is painted.
  const [grown, setGrown] = useState(false);
  useEffect(() => {
    if (grown) return;
    const id = requestAnimationFrame(() => requestAnimationFrame(() => setGrown(true)));
    return () => cancelAnimationFrame(id);
  }, [grown]);
  const g = (n: number) => ({ flexGrow: grown ? n : 0 });
  return (
    // The legend below says the same in words, so the bar itself is not read out.
    <div className="beam" aria-hidden="true">
      <span className="b-cust" style={g(counts.customer)} />
      <span className="b-both" style={g(both)}>
        <span className="b-diff" style={g(counts.differs)} />
        <span className="b-exc" style={g(counts.exception)} />
        <span className="b-match" style={g(counts.matches)} />
      </span>
      <span className="b-tfs" style={g(counts.tfs)} />
    </div>
  );
}

/** The bar's key, in the bar's order and with the filters' names; a status with no rows has no segment, so no entry. */
const BEAM_ORDER: ViewStatus[] = ['customer', 'differs', 'exception', 'matches', 'tfs'];
function BeamLegend({ counts }: { counts: Record<Filter, number> }) {
  return (
    <ul className="beam-legend" aria-label="Rows by status">
      {BEAM_ORDER.filter((s) => counts[s] > 0).map((s) => (
        <li key={s}><span className={`st ${s}`}><Icon name={STATUS_ICON[s]} size={16} /></span>{STATUS_LABEL[s]} <b>{fmt(counts[s])}</b></li>
      ))}
    </ul>
  );
}


// An empty customer title means the file gives none (no Title column): not a difference, as the update flow agrees (A5).
const titleDiffers = (r: ViewRow) => !!r.customerTitle?.trim() && r.tfsTitle !== null && r.customerTitle !== r.tfsTitle;

function shortReason(row: ViewRow): string {
  const k = row.exceptions[0]?.kind;
  return k === 'missing-id' ? 'No Customer ID' : k === 'several-ids' ? 'Several Customer IDs' : k === 'duplicate-id' ? 'Customer ID used twice' : k === 'same-id-different-requirement' ? 'Different requirement' : k === 'value-not-in-dictionary' ? 'Value not in the dictionary' : k === 'value-not-allowed' ? 'Value not allowed' : k === 'cell-not-read' ? 'Cell not read yet' : k === 'several-values' ? 'Several values' : 'Needs a look';
}

/** The fields that differ, as chips; for an exception with nothing to list, its reason. */
function Changes({ row }: { row: ViewRow }) {
  const changed = row.fields.filter((f) => f.mark === 'differs' || f.mark === 'unpaired');
  // A value TFS lacks or a cascade rules out comes first, as the red ALM chip (DEC-100).
  const alm = row.exceptions.find((e) => e.kind === 'value-not-allowed' && e.cause);
  const chip = alm && <AlmChip why={ALM_WHY[alm.cause!]} />;
  if (row.status === 'exception' && row.exceptions[0] && !changed.length) return <>{chip}<span className="reason" title={row.exceptions[0].detail}>{shortReason(row)}</span></>;
  const all = [...(titleDiffers(row) ? ['Title'] : []), ...changed.map((f) => f.label)];
  return (
    <>{chip}<span className="chips" title={all.join(', ')}>
      {titleDiffers(row) && <span className="chip differs">Title</span>}
      {changed.map((f) => <span key={f.field} className={`chip ${f.mark}`} title={f.label}>{f.mark === 'unpaired' && <Icon name="status-exception" size={16} />}{f.label}</span>)}
    </span></>
  );
}

function LedgerCells({ r, outcome }: { r: ViewRow; outcome?: UpdateOutcome }) {
  return (
    <>
      <div role="gridcell" className="c id"><bdi className="mono" title={r.customerId}>{r.customerId}</bdi></div>
      <div role="gridcell" className="c ctitle">
        {r.customerTitle === null ? (r.tfsRequirementText ?? r.tfsTitle) ? <><span dir="auto" title={r.tfsRequirementText ?? r.tfsTitle ?? undefined}>{r.tfsRequirementText ?? r.tfsTitle}</span><span className="tag" title="This text is the work item's; the customer file has no row for it">from TFS</span></> : <span className="missing">No requirement text in TFS</span> : (r.requirementText ?? r.customerTitle) ? <span dir="auto" title={r.requirementText ?? r.customerTitle}>{r.requirementText ?? r.customerTitle}</span> : <span className="missing">No requirement text</span>}
        {r.hidden && <span className="tag is-hidden" title="This row is hidden in Excel">hidden</span>}
      </div>
      <div role="gridcell" className="c seam">
        <StatusPill status={r.status} />
        {r.provisional && <span className="tag">provisional</span>}
        {/* After an update the changed-field chips are out of date until the next comparison: show the outcome instead. */}
        {outcome && <span className={`tag ${outcome.kind === 'updated' ? 'ok-tag' : 'warn-tag'}`}>{outcome.kind === 'updated' ? 'Updated' : outcome.kind === 'unconfirmed' ? 'Unconfirmed' : 'Not updated'}</span>}
        {!outcome && <Changes row={r} />}
      </div>
      <div role="gridcell" className="c tfs">
        {/* Provisional (VCRM-E04): some items were not read, so "not in TFS" is not known. */}
        {r.workItem === undefined ? <span className="missing">{r.provisional ? 'Not verified in the selected query' : 'Not in the selected query'}</span> : <span className="mono wi">{r.workItem}</span>}
        {r.tfsTitle !== null && (r.customerTitle === null || titleDiffers(r)) && <span dir="auto" className="alt" title={r.tfsTitle}>{r.tfsTitle}</span>}
      </div>
    </>
  );
}

/** Fields of a Differs row left out of the update because TFS would refuse the value (DEC-100), each with its reason. */
function Skipped({ row }: { row: ViewRow }) {
  if (!row.skipped.length) return null;
  return (
    <ul className="skipped-list" aria-label="Not written to TFS">
      {row.skipped.map((s) => <li key={s.field}><Icon name="info" size={16} /><span><b>{s.label}</b> is not written: {s.reason}</span></li>)}
    </ul>
  );
}

/** A value the ALM team must settle (DEC-100): the chip and its note, what happened in words, and what to ask for. */
function AlmBlock({ e, row }: { e: RunException; row: ViewRow }) {
  const label = row.fields.find((f) => f.field === e.field)?.label ?? e.field ?? 'this field';
  const rowNo = e.rows?.[0];
  return (
    <div className="alm-block">
      <p className="alm-head"><AlmNote why={ALM_WHY[e.cause!]} /></p>
      {(e.values ?? []).map((v, n) => {
        const from = e.customerValues?.[n] ?? v;
        const paired = from !== v;
        const what = e.cause === 'cascade'
          ? <><b>{v}</b> is on {label}'s list, but a cascade rule does not allow it for this requirement.</>
          : paired ? <>The dictionary pairs <b>{from}</b> with <b>{v}</b>, and {label}'s list in TFS does not have {v}.</>
          : <>{label}'s list in TFS does not have <b>{v}</b>.</>;
        const ask = e.cause === 'cascade'
          ? 'Ask the ALM team to review the cascade rule, or check this requirement\'s other fields.'
          : paired ? `Ask the ALM team to add ${v} to the list, or pair ${from} with another value in the Dictionary.` : `Ask the ALM team to add ${v} to the list.`;
        return (
          <Fragment key={`${from}\u0000${n}`}>
            <p>{rowNo !== undefined && <>Row {rowNo}: </>}{what}</p>
            <p className="note">{ask}</p>
          </Fragment>
        );
      })}
    </div>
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

function OutcomeLine({ row, outcome, readFailed }: { row: ViewRow; outcome: UpdateOutcome; readFailed?: boolean }) {
  // Unconfirmed (VCRM-E01): what TFS has now is shown on its own line; a match does not say which request wrote it.
  if (outcome.kind === 'unconfirmed') {
    return (
      <div className="callout warn">
        <Icon name="warning" filled size={16} />
        <span><b>Unconfirmed:</b> {outcome.reason} Nothing was sent again.<br />
          {readFailed ? 'TFS could not be read again, so what it has now is not known.' : `TFS now: revision ${row.rev}, ${STATUS_LABEL[row.status]}.`}</span>
      </div>
    );
  }
  if (outcome.kind === 'updated') return <p className="callout info"><Icon name="checkmark_circle" filled size={16} /> <span>Updated work item {row.workItem}: revision {outcome.from} → {outcome.to}. Compare again to see it as TFS has it now.</span></p>;
  if (outcome.kind === 'changed') return <p className="callout warn"><Icon name="warning" filled size={16} /> <span>Not updated: work item {row.workItem} changed in TFS after you compared (revision {outcome.compared}{outcome.now ? `, now ${outcome.now}` : ''}). Nothing was written to it. Compare again to see the change.</span></p>;
  return <p className="callout warn"><Icon name="warning" filled size={16} /> <span>Not updated{outcome.checked ? ', TFS\'s check refused it' : ''}: {outcome.reason}{outcome.rule && <> <AlmChip why="A rule in TFS refuses it" /></>}</span></p>;
}

function Inspector({ row, pairing, outcome, readFailed, update, workItemUrl, onClose }: { row: ViewRow; pairing?: Pairing; outcome?: UpdateOutcome; readFailed?: boolean; workItemUrl?: (id: number) => string; onClose: () => void; update?: { picked: string[]; busy: boolean; blocked?: string; onToggle: (field: string) => void; onUpdate: () => void } }) {
  // DEC-102: "Copied" for 1.5 s once the clipboard took it; a refused copy is said in words until the next try.
  const [copied, setCopied] = useState<'idle' | 'done' | 'failed'>('idle');
  const copyTimer = useRef(0);
  useEffect(() => () => window.clearTimeout(copyTimer.current), []);
  function copyId() {
    window.clearTimeout(copyTimer.current);
    const write = navigator.clipboard?.writeText(row.customerId) ?? Promise.reject(new Error('no clipboard'));
    write.then(() => {
      setCopied('done');
      copyTimer.current = window.setTimeout(() => setCopied('idle'), 1500);
    }, () => setCopied('failed'));
  }
  const [quick] = useState(quickSuccession); // opened again right away (arrow keys): no entrance, so moving stays crisp
  const differing = row.fields.filter((f) => f.mark === 'differs' || f.mark === 'unpaired');
  const rest = row.fields.filter((f) => !differing.includes(f));
  // One side only: Customer only, TFS only, or a row that was not compared (no Customer ID).
  const oneSide = row.workItem === undefined ? 'customer' : row.row === undefined ? 'tfs' : null;
  // Two different requirements under one ID: a word diff of unrelated titles is noise.
  const unrelated = row.exceptions.some((e) => e.kind === 'same-id-different-requirement');
  const field = (f: ViewRow['fields'][number], differs: boolean) => {
    const body = (
      <>
        <h3>{f.mark !== 'none' && <FieldMark mark={f.mark} label={f.label} />}{f.label}</h3>
        <ValuePair customer={f.customer} tfs={f.tfs} html={f.html} differs={differs} parts={f.parts} />
        {f.note && <p className="note">{f.note}</p>}
        {f.notes && <p className="note">Not compared, read as {f.notes.length === 1 ? 'a note' : 'notes'}: {f.notes.map((n, i) => <bdi key={i} dir="auto">{i ? '; ' : ''}{n}</bdi>)}</p>}
      </>
    );
    return <section className="fieldcmp" key={f.field} aria-label={f.label}>{body}</section>;
  };
  return (
    // The whole panel cross-fades on a new selection; moving fast with the arrow keys shows it at once.
    <div className={quick ? 'insp-body quick' : 'insp-body'}>
      <div className={`insp-head ${row.status}`}>
        <div className="insp-top">
          <StatusPill status={row.status} />
          {/* Small repeated controls, icon only (DEC-095): each named, with the same words as its tooltip. */}
          <span className="insp-tools">
            {row.customerId && (
              <Tip text="Copy the Customer ID">
                <button type="button" className={`icon-btn${copied === 'done' ? ' copied' : ''}`} aria-label={copied === 'done' ? 'Copied' : 'Copy the Customer ID'} onClick={copyId}><Icon name={copied === 'done' ? 'checkmark_circle' : 'copy'} filled={copied === 'done'} /></button>
              </Tip>
            )}
            {row.workItem !== undefined && workItemUrl && (
              <Tip text={`Open work item ${row.workItem} in TFS`}>
                <a className="icon-btn" href={workItemUrl(row.workItem)} target="_blank" rel="noopener noreferrer" aria-label={`Open work item ${row.workItem} in TFS`}><Icon name="open" /></a>
              </Tip>
            )}
            <Tip text="Close the details">
              <button type="button" className="icon-btn" aria-label="Close the details" onClick={onClose}><Icon name="dismiss" /></button>
            </Tip>
          </span>
        </div>
        <span className="sr" aria-live="polite">{copied === 'done' ? `Copied ${row.customerId}` : ''}</span>
        {copied === 'failed' && <p className="callout warn copy-failed" role="alert"><Icon name="warning" filled size={16} /><span>Could not copy: the browser did not allow it. Select the Customer ID below and copy it.</span></p>}
        <h2 id="insp-title" tabIndex={-1}><span dir="auto">{row.requirementText ?? row.customerTitle ?? row.tfsRequirementText ?? row.tfsTitle}</span></h2>
        <div className="meta">
          <span><bdi className="mono">{row.customerId}</bdi></span>
          {row.row !== undefined && <span>Row {row.row} in the customer file{row.hidden ? ', hidden in Excel' : ''}</span>}
          {row.workItem !== undefined && <span>Work item <span className="mono">{row.workItem}</span></span>}
          {row.rev !== undefined && <span className="with-ic" title="The latest revision, read when you compared"><Icon name="history" size={16} />{revisionText(row)}</span>}
        </div>
      </div>
      {outcome && <OutcomeLine row={row} outcome={outcome} readFailed={readFailed} />}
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
          <Skipped row={row} />
          <button type="button" className="btn primary" disabled={!update.picked.length || update.busy} onClick={update.onUpdate}>
            <Icon name="arrow_sync" />
            Update {update.picked.length} field{update.picked.length === 1 ? '' : 's'} in TFS…
          </button>
          {update.blocked && <p className="note blocked-note" id="update-blocked"><Icon name="info" size={16} /><span>{update.blocked}</span></p>}
        </section>
      )}
      {!update && !outcome && row.skipped.length > 0 && <Skipped row={row} />}
      {row.provisional && <p className="callout warn"><Icon name="warning" filled size={16} /> <span>Provisional: some work items could not be read, so this item may exist in TFS.</span></p>}
      {row.exceptions.map((e, i) => e.kind === 'value-not-allowed' && e.cause ? <AlmBlock key={i} e={e} row={row} /> : (
        <div key={i} className="exc-block">
          <p className="callout warn"><Icon name="warning" filled size={16} /> <span>{e.detail}{e.kind === 'value-not-in-dictionary' && ' Pair it in the dictionary; if TFS has no such value, contact the ALM team.'}</span></p>
          {pairing && e.kind === 'value-not-in-dictionary' && e.field && (e.values ?? []).map((v) => <PairValue key={v} field={e.field!} value={v} pairing={pairing} />)}
        </div>
      ))}
      {oneSide ? (
        // U3: a requirement found on one side only (or not compared at all) shows that side's values as one list.
        <section aria-label={oneSide === 'customer' ? 'In the customer file' : 'In TFS'}>
          <h3 className="group-head">{oneSide === 'customer' ? 'In the customer file' : 'In TFS'}</h3>
          <dl className="one-side">
            {row.fields.map((f) => {
              const v = oneSide === 'customer' ? f.customer : f.html ? plain(f.tfs) : f.tfs;
              return v ? <Fragment key={f.field}><dt>{f.label}</dt><dd dir="auto">{v}</dd></Fragment> : null;
            })}
          </dl>
        </section>
      ) : (
        <>
          <div className="cols-head" aria-hidden="true"><span><Icon name="side-customer" size={16} />Customer</span><span><Icon name="side-tfs" size={16} />TFS</span></div>
          {titleDiffers(row) && (
            <section className="fieldcmp" aria-label="Title">
              <h3><FieldMark mark="differs" label="Title" />Title</h3>
              <ValuePair customer={row.customerTitle} tfs={row.tfsTitle} html={false} differs={!unrelated} />
            </section>
          )}
          {differing.map((f) => field(f, f.mark === 'differs'))}
          {rest.length > 0 && (differing.length > 0 || titleDiffers(row)) && <h3 className="group-head">Other fields</h3>}
          {rest.map((f) => field(f, false))}
        </>
      )}
    </div>
  );
}

/**
 * The confirmation (DEC-085, DEC-100). It opens by asking TFS to check each update without saving it (validateOnly):
 * then it lists what will be updated and what would fail, and only the items that pass are updated. An item TFS
 * refuses here is never sent for real. An item that could not be checked (TFS unreachable) is not a refusal: the PM
 * is told nothing was written and checks again; Update waits until every item has been checked.
 */
function ConfirmUpdate({ items, rows, fileName, onCheck, onCancel, onConfirm }: { items: UpdateItem[]; rows: ViewRow[]; fileName: string; onCheck?: CheckRunner; onCancel: () => void; onConfirm: (pass: UpdateItem[], refused: Refusal[]) => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const headRef = useRef<HTMLHeadingElement>(null);
  const run = useRef<AbortController | null>(null);
  const [checked, setChecked] = useState<Record<string, CheckOutcome>>(() => (onCheck ? {} : Object.fromEntries(items.map((i) => [i.key, { kind: 'ok' } as CheckOutcome]))));
  const done = Object.keys(checked).length;
  const checking = done < items.length;
  /** Checks these items (all of them on opening; the ones not checked on "Check again"). */
  const start = (list: UpdateItem[]) => {
    if (!onCheck) return;
    run.current?.abort();
    const stop = new AbortController();
    run.current = stop;
    onCheck(list, (key, o) => { if (!stop.signal.aborted) setChecked((c) => ({ ...c, [key]: o })); }, stop.signal).catch((err: unknown) => {
      // The check itself failed: what was not checked is not sent, and says why (never stuck on "Checking").
      if (stop.signal.aborted) return;
      const reason = `It could not be checked: ${err instanceof Error ? err.message : String(err)}`;
      setChecked((c) => ({ ...Object.fromEntries(list.map((i) => [i.key, { kind: 'unreachable', reason } as CheckOutcome])), ...c }));
    });
  };
  useEffect(() => {
    const dialog = ref.current;
    const opener = document.activeElement as HTMLElement | null;
    if (dialog && !dialog.open) dialog.showModal();
    start(items);
    return () => {
      run.current?.abort();
      // Close it first (the page behind a modal dialog is inert), then give focus back to the button that opened it.
      if (dialog?.open) dialog.close();
      requestAnimationFrame(() => opener?.focus());
    };
    // The check runs once, for the items the dialog opened with.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // When the check ends, the focus goes to its summary (owner, 2026-12-09): the PM reads the lists, then reaches Update.
  // Checking again replaces the button that had the focus, so the focus goes to the heading meanwhile.
  const rechecking = useRef(false);
  useEffect(() => {
    if (!checking || rechecking.current) headRef.current?.focus();
    if (!checking) rechecking.current = false;
  }, [checking]);
  const pass = items.filter((i) => checked[i.key]?.kind === 'ok');
  const notChecked = items.filter((i) => checked[i.key]?.kind === 'unreachable');
  const fail = items.filter((i) => checked[i.key] && checked[i.key].kind !== 'ok' && checked[i.key].kind !== 'unreachable');
  const fields = pass.reduce((n, i) => n + i.writes.length, 0);
  const many = (n: number) => (n === 1 ? 'work item' : 'work items');
  // One map per dialog: the dialog renders again as each check lands (performance review #8).
  const rowByKey = useMemo(() => new Map(rows.map((x) => [x.key, x])), [rows]);
  const rowOf = (i: UpdateItem) => rowByKey.get(i.key);
  const confirm = () => onConfirm(pass, fail.map((i) => ({ key: i.key, outcome: refusalOutcome(checked[i.key]) })));
  const checkAgain = () => {
    rechecking.current = true;
    setChecked((c) => Object.fromEntries(Object.entries(c).filter(([, o]) => o.kind !== 'unreachable')));
    start(notChecked);
  };
  const title = notChecked.length
    ? notChecked.length === items.length ? 'TFS could not be reached' : `${fmt(notChecked.length)} of ${fmt(items.length)} work items could not be checked`
    : pass.length ? `Update ${fmt(pass.length)} ${many(pass.length)} in TFS?` : `TFS would refuse ${items.length === 1 ? 'this work item' : `all ${fmt(items.length)} work items`}`;
  return (
    <dialog ref={ref} className="confirm-dialog" aria-labelledby="confirm-title" aria-busy={checking} onCancel={(e) => { e.preventDefault(); onCancel(); }}>
      {/* DEC-102: room for the result from the start, so the buttons never move. */}
      <div className="confirm-body" style={{ ['--confirm-rows' as string]: Math.min(items.length, 11) }}>
      {checking ? (
        <>
          <h2 id="confirm-title" ref={headRef} tabIndex={-1}>Checking {fmt(items.length - done)} {many(items.length - done)} with TFS…</h2>
          <p>TFS checks each update against its rules, without saving anything. Then you choose whether to update.</p>
          <p className="callout info check-progress" role="status">
            <span className="bar" aria-hidden="true"><span style={{ width: `${(done / items.length) * 100}%` }} /></span>
            <span>{fmt(done)} of {fmt(items.length)} checked</span>
          </p>
        </>
      ) : (
        <>
          <h2 id="confirm-title" ref={headRef} tabIndex={-1}>{title}</h2>
          {notChecked.length > 0
            ? <p id="check-unreached"><b>Nothing was written to TFS.</b> Azure DevOps did not answer, so {notChecked.length === items.length ? (items.length === 1 ? 'the work item' : `the ${fmt(items.length)} work items`) : 'the work items below'} could not be checked. Check the connection, then check again. Update is available once every work item has been checked.</p>
            : <p>TFS checked each one without saving anything.{pass.length > 0 && ` ${plural(fields, 'field')} will get the customer's values. Each work item gets a new revision and a history note naming ${fileName}.`}</p>}
          {notChecked.length > 0 && (
            <>
              <h3 className="check-group check-unreached"><Icon name="warning" filled size={16} />Not checked ({fmt(notChecked.length)})</h3>
              <ul className="confirm-list" tabIndex={0} aria-label="Work items not checked" id="check-not-checked">
                {notChecked.map((i) => {
                  const o = checked[i.key];
                  return <li key={i.key}><span className="mono">{i.workItem}</span> <bdi className="mono">{rowOf(i)?.customerId}</bdi>: {o.kind === 'unreachable' ? o.reason : ''}</li>;
                })}
              </ul>
            </>
          )}
          {pass.length > 0 && (
            <>
              <h3 className="check-group"><Icon name="checkmark_circle" size={16} />{notChecked.length ? 'Passed the check' : 'Will be updated'} ({fmt(pass.length)})</h3>
              <ul className="confirm-list" tabIndex={0} aria-label="Work items to update">
                {pass.map((i) => {
                  const r = rowOf(i);
                  return <li key={i.key}><span className="mono">{i.workItem}</span> <bdi className="mono">{r?.customerId}</bdi>: {i.writes.map((w) => w.label).join(', ')}{r?.skipped.length ? <span className="muted"> ({r.skipped.map((x) => x.label).join(', ')} left out: TFS would refuse {r.skipped.length === 1 ? 'it' : 'them'})</span> : null}</li>;
                })}
              </ul>
            </>
          )}
          {fail.length > 0 && (
            <>
              <h3 className="check-group check-fail"><Icon name="alm-stop" filled size={16} />Would fail ({fmt(fail.length)}): nothing is sent for {fail.length === 1 ? 'it' : 'these'}</h3>
              <ul className="confirm-list" tabIndex={0} aria-label="Work items TFS would refuse" id="check-fail">
                {fail.map((i) => {
                  const o = checked[i.key];
                  return (
                    <li key={i.key}>
                      <span className="mono">{i.workItem}</span> <bdi className="mono">{rowOf(i)?.customerId}</bdi>:{' '}
                      {o.kind === 'changed' ? `changed in TFS after you compared${o.now ? ` (now revision ${o.now})` : ''}. Compare again to include it.` : o.kind === 'refused' ? <>{o.reason}{o.rule && <> <AlmChip why="A rule in TFS refuses it" /></>}</> : null}
                    </li>
                  );
                })}
              </ul>
            </>
          )}
        </>
      )}
      </div>
      <div className="confirm-actions">
        <button type="button" className="btn" autoFocus={checking} onClick={onCancel}>Cancel</button>
        {!checking && notChecked.length > 0 ? (
          <button type="button" className="btn primary" onClick={checkAgain}><Icon name="arrow_clockwise" />Check again</button>
        ) : (
          <button type="button" className="btn primary" disabled={checking || !pass.length} onClick={confirm}>
            <Icon name="arrow_sync" />{checking ? 'Update work items' : `Update ${fmt(pass.length)} ${many(pass.length)}`}
          </button>
        )}
      </div>
    </dialog>
  );
}

/** A dry-run refusal as the update's outcome: listed with the update's results, never sent. */
function refusalOutcome(o: CheckOutcome): UpdateOutcome {
  return o.kind === 'changed' ? o : { kind: 'failed', reason: o.kind === 'refused' ? o.reason : '', rule: o.kind === 'refused' && o.rule, checked: true };
}

/** The last update, summed up (H5): one line, the items that need a look listed, every item on request. */
function Outcomes({ run, readAgain, onDismiss }: { run: UpdateRun; readAgain?: ReadAgain; onDismiss: () => void }) {
  const { updated, unconfirmed, refused, readFailed, attention, confirmed } = summarizeRun(run.items, run.refresh);
  const line = (i: UpdateRun['items'][number]) => {
    const o = i.outcome;
    return (
      <li key={i.key}>
        <span className="mono">{i.workItem}</span> <bdi className="mono">{i.customerId}</bdi>:{' '}
        {o.kind === 'updated' ? `revision ${o.from} → ${o.to}` : o.kind === 'unconfirmed' ? `unconfirmed: ${o.reason}` : o.kind === 'changed' ? `not updated, it changed in TFS after you compared${o.now ? ` (now revision ${o.now})` : ''}` : <>{`not updated${o.checked ? ', TFS\'s check refused it' : ''}: ${o.reason}`}{o.rule && <> <AlmChip why="A rule in TFS refuses it" /></>}</>}
      </li>
    );
  };
  const sentence = (n: (v: number) => React.ReactNode) => (
    <>
      <b>{n(updated.length)} {updated.length === 1 ? 'work item' : 'work items'} updated</b>
      {unconfirmed.length ? <>, <b>{fmt(unconfirmed.length)} unconfirmed</b></> : ''}
      {refused.length ? <>, <b>{n(refused.length)} not updated</b></> : ''}
      {run.stopped ? ', then stopped as you asked' : ''}.
      {run.refresh === 'read' && ' TFS was read again, so the results show them as they are now.'}
      {readFailed && <> TFS could not be read again, so the results show it from before the update.{readAgain?.error && ` ${readAgain.error}`}</>}
    </>
  );
  return (
    <section className={`callout ${attention ? 'warn' : 'info'} outcomes`} role="status" aria-label="Update results" id="update-results">
      {attention ? <Icon name="warning" filled size={16} /> : <span className={confirmed ? 'fx-done' : undefined}><Icon name="checkmark_circle" filled size={16} /></span>}
      <div>
        {/* The running counts are for the eye; a screen reader gets the sentence once, with the final numbers. */}
        {confirmed ? <><p aria-hidden="true" className="outcome-line">{sentence((v) => <Count value={v} />)}</p><p className="sr">{sentence(fmt)}</p></> : <p>{sentence(fmt)}</p>}
        {unconfirmed.length > 0 && <p>TFS did not answer, so it may or may not have saved {unconfirmed.length === 1 ? 'this update' : 'these updates'}. Nothing was sent again; check {unconfirmed.length === 1 ? 'the work item' : 'each work item'} in TFS before updating again.</p>}
        {unconfirmed.length > 0 && <ul className="confirm-list" tabIndex={0} aria-label="Work items TFS did not confirm">{unconfirmed.map(line)}</ul>}
        {refused.length > 0 && <ul className="confirm-list" tabIndex={0} aria-label="Work items not updated">{refused.map(line)}</ul>}
        {updated.length > 0 && (
          <details>
            <summary>Show each updated item</summary>
            <ul className="confirm-list" tabIndex={0} aria-label="Updated work items">{updated.map(line)}</ul>
          </details>
        )}
      </div>
      {readFailed && readAgain && <button type="button" className="btn small primary" disabled={readAgain.busy} onClick={readAgain.run}><Icon name="arrow_sync" size={16} />Read TFS again</button>}
      <button type="button" className="btn small" onClick={onDismiss}>Dismiss</button>
    </section>
  );
}

/** How the counts add up (DEC-104, 6A): each number with its unit, and the sum of the list written out. */
function Accounting({ view }: { view: RunView }) {
  const a = countsAccounting(view);
  const why: string[] = [];
  if (a.noIdRows) why.push(`${plural(a.noIdRows, 'row')} without an ID`);
  if (a.dupIds) why.push(`${plural(a.dupIds, 'ID')} on ${plural(a.dupRows, 'row')}`);
  const noIdItems = a.queryItems === undefined ? 0 : a.queryItems - a.queryIds;
  const sum = [a.both, a.customerOnly, a.tfsOnly, ...(a.oneSideExceptions ? [a.oneSideExceptions] : [])].map(fmt).join(' + ');
  return (
    <dl className="acct" id="counts-line" aria-label="How the counts add up">
      <div><dt>Customer file</dt><dd><b>{plural(a.fileRows, 'row')}</b> → <b>{plural(a.fileIds, 'Customer ID')}</b>{why.length > 0 && <span className="muted"> ({why.join(', ')}; each an Exception)</span>}</dd></div>
      <div><dt>TFS query</dt><dd>{a.queryItems !== undefined ? <><b>{plural(a.queryItems, 'work item')}</b> → </> : null}<b>{plural(a.queryIds, 'Customer ID')}</b>{noIdItems > 0 && <span className="muted"> ({plural(noIdItems, 'item')} without a Customer ID: a run note, not a row)</span>}</dd></div>
      <div><dt>Matched</dt><dd><b>{plural(a.both, 'ID')}</b> on both sides: {fmt(a.bothBy.matches)} Matches, {fmt(a.bothBy.differs)} Differs, {plural(a.bothBy.exception, 'Exception')}</dd></div>
      <div><dt>One side</dt><dd><b>{fmt(a.customerOnly)}</b> Customer only (not in the selected query), <b>{fmt(a.tfsOnly)}</b> TFS only</dd></div>
      <div className="total"><dt>In the list</dt><dd><b>{plural(a.listRows, 'row')}</b> = {sum} <Info topic="counts" text="Why the file, query and All counts differ." /></dd></div>
    </dl>
  );
}
