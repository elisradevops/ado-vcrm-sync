// The top of the results (owner finding 2, 2026-12-21; mockup M16, direction A, DEC-109): one bar in place of the summary,
// the counts line, the notes and the filters. The status chips are the filters and the summary, over the thin beam that
// shows the same numbers as a bar; the file and the query are one short line each, with the full accounting one info
// click away; actions are icon buttons that name themselves in a tooltip; what needs a look is one quiet line.
import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { Info, Tip } from '../help/Help';
import { Icon } from '../icons/Icon';
import type { IconName } from '../icons/iconSet';
import type { Columns } from './columns';
import { countsAccounting, STATUS_ICON, STATUS_LABEL, STATUS_TIP, type Filter, type RunView, type ViewStatus } from './model';

/** Rows are listed, and the chips run, with what needs a look first. */
export const ORDER: ViewStatus[] = ['differs', 'customer', 'tfs', 'exception', 'matches'];
const fmt = (n: number) => n.toLocaleString('en-US');
const plural = (n: number, one: string, many = `${one}s`) => `${fmt(n)} ${n === 1 ? one : many}`;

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

export interface TopBarProps {
  view: RunView;
  fileName: string;
  queryPath: string;
  comparedAt: Date;
  counts: Record<Filter, number>;
  filter: Filter;
  /** A chip was pressed: the filter it stands for, or all when it was the one already on. */
  onPickFilter: (f: ViewStatus) => void;
  segRef: RefObject<HTMLDivElement | null>;
  query: string;
  onQuery: (s: string) => void;
  fieldFilter: string;
  onField: (s: string) => void;
  fieldOptions: { field: string; label: string; count: number }[];
  shownLine: string;
  shownSaid: string;
  shownPulse: number;
  savedText?: string;
  /** The results are out of date: Compare again is the one primary action (DEC-091, DEC-096), so Export is not filled. */
  stale: boolean;
  exportAction: { label: string; disabled: boolean; onClick: () => void };
  update?: { label: string; count: number; disabled: boolean; onClick: () => void };
  onNewComparison?: () => void;
  onChangeSetup: () => void;
  cols: Columns;
}

function IconAction({ icon, label, id, primary, badge, disabled, onClick }: { icon: IconName; label: string; id?: string; primary?: boolean; badge?: string; disabled?: boolean; onClick?: () => void }) {
  return (
    <Tip text={label}>
      <button type="button" id={id} className={`icon-btn tb-act${primary ? ' primary' : ''}`} aria-label={label} disabled={disabled} onClick={onClick}>
        <Icon name={icon} />{badge && <span className="tb-badge" aria-hidden="true">{badge}</span>}
      </button>
    </Tip>
  );
}

/** The accounting behind one info button: opens on click, closes on Escape or a click elsewhere; kept inside the window. */
function FactsPop({ view, fileName, queryPath }: { view: RunView; fileName: string; queryPath: string }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLSpanElement>(null);
  const pop = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = pop.current;
    if (!open || !el) return;
    el.style.transform = '';
    const r = el.getBoundingClientRect();
    const m = 12;
    const dx = r.right > window.innerWidth - m ? window.innerWidth - m - r.right : 0;
    el.style.transform = `translateX(${Math.round(r.left + dx < m ? m - r.left : dx)}px)`;
  }, [open]);
  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener('mousedown', away);
    return () => window.removeEventListener('mousedown', away);
  }, [open]);
  return (
    <span
      className={`tb-pop${open ? ' open' : ''}`} ref={box}
      onKeyDown={(e) => {
        if (e.key === 'Escape' && open) {
          e.stopPropagation();
          setOpen(false);
          box.current?.querySelector('button')?.focus();
        }
      }}
    >
      <Tip text="How these counts add up">
        <button type="button" id="counts-info" className="icon-btn tb-info" aria-label="How the counts add up" aria-expanded={open} aria-controls="tb-facts" onClick={() => setOpen((o) => !o)}><Icon name="info" size={16} filled={open} /></button>
      </Tip>
      {open && (
        <div id="tb-facts" ref={pop} role="dialog" aria-label="How the counts add up" className="tb-popbox">
          <p className="tb-src"><Icon name="side-customer" size={16} /><span dir="auto">{fileName}</span></p>
          <p className="tb-src tfs"><Icon name="side-tfs" size={16} /><span dir="auto">{queryPath}</span></p>
          <Accounting view={view} />
        </div>
      )}
    </span>
  );
}

export function TopBar(p: TopBarProps) {
  const a = countsAccounting(p.view);
  const notes = [a.leftOut > 0 && `${plural(a.leftOut, 'row')} left out (no ID, no data)`, a.severalIdRows > 0 && `${plural(a.severalIdRows, 'row')} listing several IDs`].filter(Boolean) as string[];
  return (
    <section className="topbar" aria-label="Summary and filters">
      <Beam key={p.comparedAt.getTime()} counts={p.counts} />
      <div className="tb-line">
        <div className="seg tb-chips" role="group" aria-label="Filter by status" ref={p.segRef}>
          {ORDER.map((f) => (
            <Tip key={f} text={p.filter === f ? `${STATUS_TIP[f]} Press again to show all.` : STATUS_TIP[f]}>
              <button type="button" aria-pressed={p.filter === f} data-filter={f} className={f} onClick={() => p.onPickFilter(f)}>
                {p.filter === f && <span className="fx-seg-bg" aria-hidden="true" />}
                <Icon name={STATUS_ICON[f]} size={16} filled={p.filter === f} /><span>{STATUS_LABEL[f]}</span><span className="cnt">{fmt(p.counts[f])}</span>
              </button>
            </Tip>
          ))}
        </div>
        <Info topic="status" text="What each status means." />
        <span className="tb-facts">
        <span className="tb-flow">
          <span className="tb-side cust" title={p.fileName}><Icon name="side-customer" size={16} /><b>{fmt(a.fileRows)}</b> rows → <b>{fmt(a.fileIds)}</b> IDs</span>
          <span className="tb-side tfs" title={p.queryPath}><Icon name="side-tfs" size={16} />{a.queryItems !== undefined ? <><b>{fmt(a.queryItems)}</b> items → <b>{fmt(a.queryIds)}</b> IDs</> : <><b>{fmt(a.queryIds)}</b> IDs</>}</span>
        </span>
        <FactsPop view={p.view} fileName={p.fileName} queryPath={p.queryPath} />
        </span>
        <span className="tb-grow" />
        <div className="tb-actions" role="group" aria-label="Actions">
          <IconAction icon="arrow_download" primary={!p.stale} label={p.exportAction.label} disabled={p.exportAction.disabled} onClick={p.exportAction.onClick} />
          {p.update && <IconAction icon="arrow_sync" label={p.update.label} badge={p.update.count ? fmt(p.update.count) : undefined} disabled={p.update.disabled} onClick={p.update.onClick} />}
          {p.onNewComparison && <IconAction icon="vcrm-file" id="new-comparison" label="New comparison" onClick={p.onNewComparison} />}
          <IconAction icon="edit" label="Change setup" onClick={p.onChangeSetup} />
          <span className="tb-sep" aria-hidden="true" />
          <IconAction icon="arrow_undo" id="reset-columns" label={p.cols.changed ? 'Reset column widths' : 'Column widths are the default'} disabled={!p.cols.changed} onClick={() => p.cols.reset()} />
        </div>
      </div>
      <div className="tb-line second">
        {(notes.length > 0 || p.savedText) && (
          <p className="tb-notes" role="status">
            {notes.length > 0 && <><Icon name="info" size={16} /><span id="tb-left-out">{notes.join(' · ')}</span></>}
            {p.savedText && <span id="save-note" title={p.savedText.startsWith('Setup saved') ? "Value pairs, column pairs, the query and this file's layout" : 'The VCRM Sync extension is not installed in this collection, so setups are not saved'}><Icon name="save" size={16} />{p.savedText}</span>}
          </p>
        )}
        <span className="tb-grow" />
        <label className="field-filter" htmlFor="field-filter">
          <Icon name="filter" size={16} /><span>Changed field</span>
          <select id="field-filter" value={p.fieldFilter} onChange={(e) => p.onField(e.target.value)}>
            <option value="">Any changed field</option>
            {p.fieldOptions.map((o) => <option key={o.field} value={o.field}>{o.label} ({fmt(o.count)})</option>)}
          </select>
        </label>
        <Info topic="field" text="Only the rows where this field differs." />
        <span key={p.shownPulse} className={`shown-count${p.shownPulse ? ' emph' : ''}`} id="shown-count">{p.shownLine}</span>
        <span className="sr" aria-live="polite">{p.shownSaid}</span>
        <label className="search" htmlFor="q">
          {/* VCD-06: what search takes stays visible while typing, not only as a placeholder. */}
          <span className="sr">Search{' '}</span><span className="search-what">ID or title</span>
          <span className="search-box"><Icon name="search" size={16} /><input id="q" type="search" value={p.query} onChange={(e) => p.onQuery(e.target.value)} /></span>
        </label>
      </div>
    </section>
  );
}


/** How the counts add up (DEC-104, 6A): each number with its unit, and the sum of the list written out. */
export function Accounting({ view }: { view: RunView }) {
  const a = countsAccounting(view);
  const why: string[] = [];
  if (a.noIdRows) why.push(`${plural(a.noIdRows, 'row')} without an ID`);
  if (a.severalIdRows) why.push(`${plural(a.severalIdRows, 'row')} listing several IDs`);
  if (a.dupIds) why.push(`${plural(a.dupIds, 'ID')} on ${plural(a.dupRows, 'row')}`);
  const noIdItems = a.queryItems === undefined ? 0 : a.queryItems - a.queryIds;
  const sum = [a.both, a.customerOnly, a.tfsOnly, ...(a.oneSideExceptions ? [a.oneSideExceptions] : [])].map(fmt).join(' + ');
  return (
    <dl className="acct" id="counts-line" aria-label="How the counts add up">
      <div><dt>Customer file</dt><dd><b>{plural(a.fileRows, 'row')}</b> → <b>{plural(a.fileIds, 'Customer ID')}</b>{a.leftOut > 0 && <span className="muted"> ({fmt(a.leftOut)} left out, below)</span>}{why.length > 0 && <span className="muted"> ({why.join(', ')}; each an Exception)</span>}</dd></div>
      {a.leftOut > 0 && (
        <div id="left-out"><dt>Left out</dt><dd><b>{plural(a.leftOut, 'row')}</b> with no Customer ID and no data in any paired column: not compared, not in the list or the report's rows. <details><summary>Row numbers</summary>{(view.leftOut ?? []).join(', ')}</details></dd></div>
      )}
      <div><dt>TFS query</dt><dd>{a.queryItems !== undefined ? <><b>{plural(a.queryItems, 'work item')}</b> → </> : null}<b>{plural(a.queryIds, 'Customer ID')}</b>{noIdItems > 0 && <span className="muted"> ({plural(noIdItems, 'item')} without a Customer ID: a run note, not a row)</span>}</dd></div>
      <div><dt>Matched</dt><dd><b>{plural(a.both, 'ID')}</b> on both sides: {fmt(a.bothBy.matches)} Matches, {fmt(a.bothBy.differs)} Differs, {plural(a.bothBy.exception, 'Exception')}</dd></div>
      <div><dt>One side</dt><dd><b>{fmt(a.customerOnly)}</b> Customer only (not in the selected query), <b>{fmt(a.tfsOnly)}</b> TFS only</dd></div>
      <div className="total"><dt>In the list</dt><dd><b>{plural(a.listRows, 'row')}</b> = {sum} <Info topic="counts" text="Why the file, query and All counts differ." /></dd></div>
    </dl>
  );
}
