// Mockup M16: the results dashboard (owner finding 2, 2026-12-21). "The top part is too large; I want a functional
// at-a-glance summary instead of the bloated mess, icon buttons with tooltips, and to move the column lines." One
// results screen, four ways: Now (0.1.2) and three proposals (A one bar, B the two-sided header kept but small, C the
// table first with the summary on request). Every proposal has the same resizable columns and icon-only actions. The
// table is the product's own look, on the product's tokens; rows are generated through the real comparison core.
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent as RPointerEvent } from 'react';
import { Icon } from '../../web/src/icons/Icon';
import type { IconName } from '../../web/src/icons/iconSet';
import { MotionRoot, ToastProvider } from '../../web/src/fx/fx';
import { Tip } from '../../web/src/help/Help';
import { StatusPill } from '../../web/src/workspace/marks';
import { STATUS_ICON, STATUS_LABEL } from '../../web/src/workspace/model';
import { applyFilter, countBy, generate, type Filter, type ViewRow, type ViewStatus } from '../common/model';
import { useTheme, type ThemeChoice } from '../common/useTheme';

type View = 'now' | 'a' | 'b' | 'c';
const fmt = (n: number) => n.toLocaleString('en-US');
const ORDER: ViewStatus[] = ['differs', 'customer', 'tfs', 'exception', 'matches'];
const BEAM_ORDER: ViewStatus[] = ['customer', 'differs', 'exception', 'matches', 'tfs'];

/** Example facts for the mock: left-out and several-ID rows exist in the file, as the findings of 2026-12-21 add them. */
const LEFT_OUT = 1;
const SEVERAL_IDS = 1;
const NOTE_TEXT = 'The query returned the server\'s limit of results, so Customer only results are provisional.';

// ---- the columns: widths in px, moved by their borders -------------------------------------------------------------
type ColKey = 'id' | 'req' | 'cmp' | 'tfs';
const COLS: { key: ColKey; label: string; icon?: IconName; min: number; start: number }[] = [
  { key: 'id', label: 'Customer ID', min: 90, start: 140 },
  { key: 'req', label: 'Requirement', icon: 'side-customer', min: 180, start: 420 },
  { key: 'cmp', label: 'Comparison', min: 150, start: 230 },
  { key: 'tfs', label: 'In TFS', icon: 'side-tfs', min: 140, start: 260 },
];
const startWidths = () => Object.fromEntries(COLS.map((c) => [c.key, c.start])) as Record<ColKey, number>;
const MAX_COL = 900;
const STEP = 16;

function useColumns() {
  const [w, setW] = useState<Record<ColKey, number>>(startWidths);
  const set = (key: ColKey, next: number) => setW((x) => ({ ...x, [key]: Math.max(COLS.find((c) => c.key === key)!.min, Math.min(MAX_COL, Math.round(next))) }));
  const reset = (key?: ColKey) => setW((x) => (key ? { ...x, [key]: COLS.find((c) => c.key === key)!.start } : startWidths()));
  const changed = COLS.some((c) => w[c.key] !== c.start);
  return { w, set, reset, changed };
}
type Columns = ReturnType<typeof useColumns>;

function Handle({ col, cols }: { col: (typeof COLS)[number]; cols: Columns }) {
  const w = cols.w[col.key];
  function onDown(e: RPointerEvent<HTMLDivElement>) {
    e.preventDefault();
    const x0 = e.clientX; const w0 = w;
    const move = (ev: PointerEvent) => cols.set(col.key, w0 + ev.clientX - x0);
    const up = () => { removeEventListener('pointermove', move); removeEventListener('pointerup', up); };
    addEventListener('pointermove', move); addEventListener('pointerup', up);
  }
  function onKey(e: KeyboardEvent<HTMLDivElement>) {
    const d = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0;
    if (d) { e.preventDefault(); cols.set(col.key, w + d * (e.shiftKey ? STEP * 3 : STEP)); }
    else if (e.key === 'Home' || e.key === 'Enter') { e.preventDefault(); cols.reset(col.key); }
  }
  return <div role="separator" tabIndex={0} className="m16-handle" aria-orientation="vertical" aria-label={`Resize the ${col.label} column`} aria-valuemin={col.min} aria-valuemax={MAX_COL} aria-valuenow={w} onPointerDown={onDown} onKeyDown={onKey} onDoubleClick={() => cols.reset(col.key)} title="Drag to resize; double-click to reset" />;
}

// ---- the table ---------------------------------------------------------------------------------------------------
function Ledger({ rows, cols, onVisible }: { rows: ViewRow[]; cols: Columns; onVisible: (n: number) => void }) {
  const scroller = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const measure = () => onVisible(Math.max(0, Math.floor((el.clientHeight - 40) / 56)));
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [onVisible]);
  const template = `${cols.w.id}px ${cols.w.req}px ${cols.w.cmp}px minmax(${cols.w.tfs}px, 1fr)`;
  const [sel, setSel] = useState<string | null>(null);
  return (
    <div className="scroller m16-scroller" ref={scroller}>
      <div className="grid m16-grid" role="grid" aria-label="Requirements (example)" aria-rowcount={rows.length + 1} style={{ ['--cols' as string]: template }}>
        <div className="hrow" role="row">
          {COLS.map((c) => (
            <div key={c.key} role="columnheader" className={`c ${c.key} m16-hc`}>
              {c.icon && <Icon name={c.icon} size={16} />}{c.label}
              <Handle col={c} cols={cols} />
            </div>
          ))}
        </div>
        {rows.map((r, i) => {
          const changed = r.fields.filter((f) => f.mark === 'differs' || f.mark === 'unpaired').map((f) => f.label);
          const text = r.customerTitle ?? r.tfsTitle ?? '';
          return (
            <div key={r.key} role="row" className={`drow m16-row ${r.status}`} aria-rowindex={i + 2} aria-selected={sel === r.key} tabIndex={i === 0 ? 0 : -1} onClick={() => setSel(r.key)}>
              <div role="gridcell" className="c id"><bdi className="mono" title={r.customerId}>{r.customerId}</bdi></div>
              <div role="gridcell" className="c ctitle">
                <span dir="auto" title={text}>{text}</span>
                {r.customerTitle === null && <span className="tag" title="This text is the work item's; the customer file has no row for it">from TFS</span>}
              </div>
              <div role="gridcell" className="c seam"><StatusPill status={r.status} />{changed.length > 0 && <span className="chips" title={changed.join(', ')}>{changed.join(', ')}</span>}</div>
              <div role="gridcell" className="c tfs">{r.workItem === undefined ? <span className="missing">Not in the selected query</span> : <><span className="mono wi">{r.workItem}</span><span className="alt" dir="auto">{r.tfsTitle}</span></>}</div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ---- small parts the variants share --------------------------------------------------------------------------------
function IconAction({ icon, label, primary, badge, disabled, onClick }: { icon: IconName; label: string; primary?: boolean; badge?: string; disabled?: boolean; onClick?: () => void }) {
  return (
    <Tip text={label}>
      <button type="button" className={`icon-btn m16-act${primary ? ' primary' : ''}`} aria-label={label} disabled={disabled} onClick={onClick}>
        <Icon name={icon} />{badge && <span className="m16-badge" aria-hidden="true">{badge}</span>}
      </button>
    </Tip>
  );
}

function Actions({ shown, total, differs, cols }: { shown: number; total: number; differs: number; cols: Columns }) {
  const filtered = shown !== total;
  return (
    <div className="m16-actions" role="group" aria-label="Actions">
      <IconAction icon="arrow_download" primary label={filtered ? `Export ${fmt(shown)} shown to Excel` : 'Export all to Excel'} />
      <IconAction icon="arrow_sync" label={differs ? `Update ${fmt(differs)} Differs in TFS…` : 'No Differs left to update'} badge={differs ? fmt(differs) : undefined} disabled={!differs} />
      <IconAction icon="vcrm-file" label="New comparison" />
      <IconAction icon="edit" label="Change setup" />
      <span className="m16-sep" aria-hidden="true" />
      <IconAction icon="arrow_undo" label={cols.changed ? 'Reset column widths' : 'Column widths are the default'} disabled={!cols.changed} onClick={() => cols.reset()} />
    </div>
  );
}

function Beam({ c, thin }: { c: Record<Filter, number>; thin?: boolean }) {
  const both = c.all - c.customer - c.tfs;
  return (
    <div className={`beam${thin ? ' m16-thin' : ''}`} aria-hidden="true">
      <span className="b-cust" style={{ flexGrow: c.customer }} />
      <span className="b-both" style={{ flexGrow: both }}><span className="b-diff" style={{ flexGrow: c.differs }} /><span className="b-exc" style={{ flexGrow: c.exception }} /><span className="b-match" style={{ flexGrow: c.matches }} /></span>
      <span className="b-tfs" style={{ flexGrow: c.tfs }} />
    </div>
  );
}

/** The status chips: a filter each, with its count and the status's own shape and colour (the beam's key). */
function Chips({ c, filter, setFilter, withAll }: { c: Record<Filter, number>; filter: Filter; setFilter: (f: Filter) => void; withAll?: boolean }) {
  return (
    <div className="seg m16-chips" role="group" aria-label="Filter by status">
      {(withAll ? (['all', ...ORDER] as Filter[]) : ORDER).map((f) => (
        <button key={f} type="button" className={f} aria-pressed={filter === f} onClick={() => setFilter(filter === f && f !== 'all' ? 'all' : f)}>
          {f !== 'all' && <Icon name={STATUS_ICON[f]} size={16} filled={filter === f} />}<span>{f === 'all' ? 'All' : STATUS_LABEL[f]}</span><span className="cnt">{fmt(c[f])}</span>
        </button>
      ))}
    </div>
  );
}

function Search({ q, setQ, field, setField, shown, total, compact }: { q: string; setQ: (s: string) => void; field: string; setField: (s: string) => void; shown: number; total: number; compact?: boolean }) {
  return (
    <div className="m16-find">
      <label className="field-filter" htmlFor="m16-field"><Icon name="filter" size={16} /><span className={compact ? 'sr' : undefined}>Changed field</span>
        <select id="m16-field" value={field} onChange={(e) => setField(e.target.value)}><option value="">Any changed field</option><option value="Custom.VerificationMethod">Verification Method (12)</option><option value="Custom.TestPhase">Test Phase (7)</option><option value="System.Description">Description (9)</option></select>
      </label>
      <span className="shown-count" aria-live="polite">{fmt(shown)} of {fmt(total)} shown</span>
      <label className="search" htmlFor="m16-q"><span className="sr">Search by ID or title</span><span className="search-box"><Icon name="search" size={16} /><input id="m16-q" type="search" placeholder="ID or title" value={q} onChange={(e) => setQ(e.target.value)} /></span></label>
    </div>
  );
}

/** C only: the changed-field filter as one icon that opens a small menu; the icon is filled with a mark while a field is chosen. */
function FieldMenu({ field, setField }: { field: string; setField: (s: string) => void }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    addEventListener('mousedown', away);
    return () => removeEventListener('mousedown', away);
  }, [open]);
  return (
    <span className={`m16-pop${open ? ' open' : ''}`} ref={box} onKeyDown={(e) => { if (e.key === 'Escape' && open) { e.stopPropagation(); setOpen(false); (box.current?.querySelector('button') as HTMLElement | null)?.focus(); } }}>
      <Tip text={field ? 'Filtered by a changed field' : 'Filter by changed field'}>
        <button type="button" className={`icon-btn m16-act${field ? ' on' : ''}`} aria-label={field ? 'Filter by changed field (one chosen)' : 'Filter by changed field'} aria-expanded={open} aria-controls="m16-fieldbox" onClick={() => setOpen((o) => !o)}><Icon name="filter" filled={!!field} />{field && <span className="m16-dot" aria-hidden="true" />}</button>
      </Tip>
      {open && (
        <div id="m16-fieldbox" role="dialog" aria-label="Changed field" className="m16-popbox m16-small">
          <label className="field-filter" htmlFor="m16-field-c"><span>Changed field</span>
            <select id="m16-field-c" value={field} onChange={(e) => setField(e.target.value)}><option value="">Any changed field</option><option value="Custom.VerificationMethod">Verification Method (12)</option><option value="Custom.TestPhase">Test Phase (7)</option><option value="System.Description">Description (9)</option></select>
          </label>
        </div>
      )}
    </span>
  );
}

interface Facts { fileRows: number; fileIds: number; queryItems: number; queryIds: number; both: number; bothBy: Record<'matches' | 'differs' | 'exception', number>; customerOnly: number; tfsOnly: number; oneSideExc: number; list: number }
function factsOf(rows: ViewRow[]): Facts {
  const both = rows.filter((r) => r.row !== undefined && r.workItem !== undefined);
  const by = (s: ViewStatus) => both.filter((r) => r.status === s).length;
  const customerOnly = rows.filter((r) => r.status === 'customer').length;
  const tfsOnly = rows.filter((r) => r.status === 'tfs').length;
  const fileIds = rows.filter((r) => r.row !== undefined).length;
  const queryIds = rows.filter((r) => r.workItem !== undefined).length;
  return { fileRows: fileIds + LEFT_OUT, fileIds, queryItems: queryIds + 1, queryIds, both: both.length, bothBy: { matches: by('matches'), differs: by('differs'), exception: by('exception') }, customerOnly, tfsOnly, oneSideExc: rows.length - both.length - customerOnly - tfsOnly, list: rows.length };
}
/** The full accounting (as in 0.1.2, with the two new lines of 2026-12-21): what the popover and the drawer hold. */
function Accounting({ f, c }: { f: Facts; c: Record<Filter, number> }) {
  return (
    <dl className="acct m16-acct" aria-label="How the counts add up">
      <div><dt>Customer file</dt><dd><b>{fmt(f.fileRows)} rows</b> → <b>{fmt(f.fileIds)} Customer IDs</b><span className="muted"> ({LEFT_OUT} left out, below; {SEVERAL_IDS} row listing several IDs; each an Exception)</span></dd></div>
      <div><dt>Left out</dt><dd><b>{LEFT_OUT} row</b> with no Customer ID and no data in any paired column: not compared, not in the list.</dd></div>
      <div><dt>TFS query</dt><dd><b>{fmt(f.queryItems)} work items</b> → <b>{fmt(f.queryIds)} Customer IDs</b><span className="muted"> (1 item without a Customer ID: a run note, not a row)</span></dd></div>
      <div><dt>Matched</dt><dd><b>{fmt(f.both)} IDs</b> on both sides: {fmt(f.bothBy.matches)} Matches, {fmt(f.bothBy.differs)} Differs, {fmt(f.bothBy.exception)} Exceptions</dd></div>
      <div><dt>One side</dt><dd><b>{fmt(f.customerOnly)}</b> Customer only (not in the selected query), <b>{fmt(f.tfsOnly)}</b> TFS only</dd></div>
      <div className="total"><dt>In the list</dt><dd><b>{fmt(f.list)} rows</b> = {fmt(f.both)} + {fmt(f.customerOnly)} + {fmt(f.tfsOnly)} + {fmt(f.oneSideExc)} <span className="muted">(All {fmt(c.all)})</span></dd></div>
    </dl>
  );
}

/** The accounting behind one info button: opens on click or Enter, closes on Escape or a click elsewhere. */
function FactsPop({ f, c, label }: { f: Facts; c: Record<Filter, number>; label: string }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLSpanElement>(null);
  const pop = useRef<HTMLDivElement>(null);
  // Measured on open, then shifted to stay inside the window (as the tooltips are).
  useLayoutEffect(() => {
    const el = pop.current;
    if (!open || !el) return;
    el.style.transform = '';
    const r = el.getBoundingClientRect();
    const m = 12;
    const dx = r.right > innerWidth - m ? innerWidth - m - r.right : 0;
    el.style.transform = `translateX(${Math.round(r.left + dx < m ? m - r.left : dx)}px)`;
  }, [open]);
  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    addEventListener('mousedown', away);
    return () => removeEventListener('mousedown', away);
  }, [open]);
  return (
    <span className={`m16-pop${open ? ' open' : ''}`} ref={box} onKeyDown={(e) => { if (e.key === 'Escape' && open) { e.stopPropagation(); setOpen(false); (box.current?.querySelector('button') as HTMLElement | null)?.focus(); } }}>
      <Tip text="How these counts add up"><button type="button" className="icon-btn m16-info" aria-label={label} aria-expanded={open} aria-controls="m16-facts" onClick={() => setOpen((o) => !o)}><Icon name="info" size={16} filled={open} /></button></Tip>
      {open && <div id="m16-facts" ref={pop} role="dialog" aria-label="How the counts add up" className="m16-popbox"><Accounting f={f} c={c} /></div>}
    </span>
  );
}

/** What the file and the query hold, in one line: rows → IDs, items → IDs; the two new notes as links to their rows. */
function Flow({ f }: { f: Facts }) {
  return (
    <span className="m16-flow">
      <span className="m16-side cust"><Icon name="side-customer" size={16} /><b>{fmt(f.fileRows)}</b> rows → <b>{fmt(f.fileIds)}</b> IDs</span>
      <span className="m16-side tfs"><Icon name="side-tfs" size={16} /><b>{fmt(f.queryItems)}</b> items → <b>{fmt(f.queryIds)}</b> IDs</span>
    </span>
  );
}

/** A single quiet line for what needs a look (incomplete run, left out): never a band per message. */
function Notices({ on, f }: { on: boolean; f: Facts }) {
  const items = [`${LEFT_OUT} row left out (no ID, no data)`, `${SEVERAL_IDS} row lists several IDs`, ...(on ? ['run incomplete: Customer only is provisional'] : [])];
  return (
    <p className={`m16-notes${on ? ' warn' : ''}`} role="status">
      <Icon name={on ? 'warning' : 'info'} size={16} filled={on} />
      <span>{items.join(' · ')}</span>
      {on && <Tip text="Read the unread work items again"><button type="button" className="icon-btn" aria-label="Retry the TFS read"><Icon name="arrow_clockwise" size={16} /></button></Tip>}
      <span className="sr">{NOTE_TEXT} {f.list}</span>
    </p>
  );
}

// ---- the four screens ----------------------------------------------------------------------------------------------
interface Ctl { rows: ViewRow[]; shown: ViewRow[]; c: Record<Filter, number>; f: Facts; filter: Filter; setFilter: (x: Filter) => void; q: string; setQ: (s: string) => void; field: string; setField: (s: string) => void; notices: boolean; cols: Columns }

function Now({ x }: { x: Ctl }) {
  return (
    <>
      <section className="summary" aria-label="Summary">
        <div className="src"><span className="k"><Icon name="side-customer" size={16} />Customer file</span><span className="v">{fmt(x.f.fileRows)}</span><span className="s">rows · falcon-rev-c.xlsx</span></div>
        <div className="src tfs"><span className="k"><Icon name="side-tfs" size={16} />TFS query</span><span className="v">{fmt(x.f.queryItems)}</span><span className="s">work items · Shared Queries/VCRM Falcon</span></div>
        <div className="sum-beam"><Beam c={x.c} /><ul className="beam-legend" aria-label="Rows by status">{BEAM_ORDER.map((s) => <li key={s}><span className={`st ${s}`}><Icon name={STATUS_ICON[s]} size={16} /></span>{STATUS_LABEL[s]} <b>{fmt(x.c[s])}</b></li>)}</ul><span className="s"><Icon name="save" size={16} />Setup saved for Falcon</span></div>
        <div className="sum-actions">
          <button type="button" className="btn primary"><Icon name="arrow_download" />Export to Excel</button>
          <button type="button" className="btn"><Icon name="arrow_sync" />Update all {fmt(x.c.differs)} Differs in TFS…</button>
          <button type="button" className="btn"><Icon name="vcrm-file" />New comparison</button>
          <button type="button" className="btn"><Icon name="edit" />Change setup</button>
        </div>
      </section>
      <Accounting f={x.f} c={x.c} />
      {x.notices && <p className="callout warn" role="alert"><Icon name="warning" filled size={16} /><span><b>The query returned the server&apos;s limit of results.</b> Some work items may be missing, so Customer only results are provisional.</span></p>}
      <p className="callout info"><Icon name="info" size={16} /><span>1 work item in the query has no Customer ID and was not compared.</span></p>
      <div className="filters">
        <Chips c={x.c} filter={x.filter} setFilter={x.setFilter} withAll />
        <Search q={x.q} setQ={x.setQ} field={x.field} setField={x.setField} shown={x.shown.length} total={x.rows.length} />
      </div>
    </>
  );
}

/** A · One bar: the filters are the summary. Chips carry the counts and filter; the beam is the bar's top edge. */
function BarA({ x }: { x: Ctl }) {
  return (
    <section className="m16-bar" aria-label="Summary and filters">
      <Beam c={x.c} thin />
      <div className="m16-line">
        <Chips c={x.c} filter={x.filter} setFilter={x.setFilter} />
        <Flow f={x.f} />
        <FactsPop f={x.f} c={x.c} label="How the counts add up: file rows, work items, left out" />
        <span className="m16-grow" />
        <Actions shown={x.shown.length} total={x.rows.length} differs={x.c.differs} cols={x.cols} />
      </div>
      <div className="m16-line second">
        <Notices on={x.notices} f={x.f} />
        <span className="m16-grow" />
        <Search q={x.q} setQ={x.setQ} field={x.field} setField={x.setField} shown={x.shown.length} total={x.rows.length} compact />
      </div>
    </section>
  );
}

/** B · The two-sided header kept, small: the two totals flank the beam (the product's signature), chips below it. */
function BarB({ x }: { x: Ctl }) {
  return (
    <section className="m16-bar m16-b" aria-label="Summary and filters">
      <div className="m16-b-top">
        <div className="m16-tot cust"><span className="k"><Icon name="side-customer" size={16} />Customer file</span><span className="v">{fmt(x.f.fileRows)}</span><span className="s">rows → {fmt(x.f.fileIds)} IDs</span></div>
        <div className="m16-b-mid"><Beam c={x.c} /><Chips c={x.c} filter={x.filter} setFilter={x.setFilter} /></div>
        <div className="m16-tot tfs"><span className="k"><Icon name="side-tfs" size={16} />TFS query</span><span className="v">{fmt(x.f.queryItems)}</span><span className="s">items → {fmt(x.f.queryIds)} IDs</span></div>
        <div className="m16-b-act"><Actions shown={x.shown.length} total={x.rows.length} differs={x.c.differs} cols={x.cols} /></div>
      </div>
      <div className="m16-line second">
        <FactsPop f={x.f} c={x.c} label="How the counts add up: file rows, work items, left out" />
        <Notices on={x.notices} f={x.f} />
        <span className="m16-grow" />
        <Search q={x.q} setQ={x.setQ} field={x.field} setField={x.setField} shown={x.shown.length} total={x.rows.length} compact />
      </div>
    </section>
  );
}

/** C · The table first: one toolbar over the table; the summary opens on request and closes again. */
function BarC({ x }: { x: Ctl }) {
  const [open, setOpen] = useState(false);
  return (
    <section className="m16-bar m16-c" aria-label="Filters and summary">
      <Beam c={x.c} thin />
      <div className="m16-line m16-main">
        <Chips c={x.c} filter={x.filter} setFilter={x.setFilter} withAll />
        {x.shown.length !== x.rows.length && <span className="shown-count" aria-live="polite">{fmt(x.shown.length)} of {fmt(x.rows.length)} shown</span>}
        <label className="search m16-search-c" htmlFor="m16-q"><span className="sr">Search by ID or title</span><span className="search-box"><Icon name="search" size={16} /><input id="m16-q" type="search" placeholder="ID or title" value={x.q} onChange={(e) => x.setQ(e.target.value)} /></span></label>
        <FieldMenu field={x.field} setField={x.setField} />
        <span className="m16-grow" />
        <Tip text={open ? 'Hide the summary' : 'Show the summary: the file and the query, side by side'}>
          <button type="button" className={`icon-btn m16-act${open ? ' on' : ''}`} aria-label={open ? 'Hide the summary' : 'Show the summary'} aria-expanded={open} aria-controls="m16-sum" onClick={() => setOpen((o) => !o)}><Icon name="text_bullet_list_tree" filled={open} /></button>
        </Tip>
        <Actions shown={x.shown.length} total={x.rows.length} differs={x.c.differs} cols={x.cols} />
      </div>
      {x.notices && <div className="m16-line second"><Notices on f={x.f} /></div>}
      {open && (
        <div id="m16-sum" className="m16-drawer">
          <div className="m16-tot cust"><span className="k"><Icon name="side-customer" size={16} />Customer file</span><span className="v">{fmt(x.f.fileRows)}</span><span className="s">rows → {fmt(x.f.fileIds)} IDs</span></div>
          <div className="m16-b-mid"><Beam c={x.c} /></div>
          <div className="m16-tot tfs"><span className="k"><Icon name="side-tfs" size={16} />TFS query</span><span className="v">{fmt(x.f.queryItems)}</span><span className="s">items → {fmt(x.f.queryIds)} IDs</span></div>
          <Accounting f={x.f} c={x.c} />
        </div>
      )}
    </section>
  );
}

// ---- the page --------------------------------------------------------------------------------------------------------
const PURPOSE: Record<View, string[]> = {
  now: [
    'Now (0.1.2): the summary, the accounting, the notes, the filters and four text buttons stack above the table; the count under the window says how few rows are left for it.',
    'The column borders cannot be moved; the one border you can move is the details panel\'s.',
  ],
  a: [
    'One bar. The status chips are the filters and the summary: each has its shape, colour and count, and the thin beam above them is the same numbers as a bar.',
    'The file and the query are one line each ("31 rows → 27 IDs"); the full accounting is behind the info button. Search and the changed-field filter share the second line with the notices.',
    'Actions are icon buttons with tooltips and names; Export is the one filled button; Update shows its count as a badge.',
  ],
  b: [
    'Keeps the product\'s signature, the two-sided header: the Customer total, the beam with the chips under it, the TFS total, on one short row.',
    'Actions sit at the right as icons. The accounting is behind the info button; notices and search share the second line.',
  ],
  c: [
    'The table first: one toolbar over the table holds the filters, search and actions. The summary (totals, beam, accounting) opens from one button and closes again.',
    'Most rows on screen. The thin beam is still the toolbar\'s top edge, so the proportions are never hidden.',
  ],
};
const VIEW_LABEL: Record<View, string> = { now: 'Now (0.1.2)', a: 'A · One bar', b: 'B · Two-sided header, small', c: 'C · Table first' };

function Scene({ view, setView, notices, height }: { view: View; setView: (v: View) => void; notices: boolean; height: number }) {
  const data = useMemo(() => generate(260, false), []);
  const rows = data.rows;
  const [filter, setFilter] = useState<Filter>('all');
  const [q, setQ] = useState('');
  const [field, setField] = useState('');
  const cols = useColumns();
  const [visible, setVisible] = useState(0);
  const c = useMemo(() => countBy(rows), [rows]);
  const f = useMemo(() => factsOf(rows), [rows]);
  const shown = useMemo(() => applyFilter(rows, filter, q).sort((a, b) => ORDER.indexOf(a.status) - ORDER.indexOf(b.status)), [rows, filter, q]);
  const x: Ctl = { rows, shown, c, f, filter, setFilter, q, setQ, field, setField, notices, cols };
  return (
    <section className="m14-scene" aria-labelledby="sc1" id="scene-1">
      <header className="m14-head">
        <h2 id="sc1">Results: the top of the screen and the table</h2>
        <div className="seg m16-views" role="group" aria-label="What to show">
          {(['now', 'a', 'b', 'c'] as View[]).map((v) => <button key={v} type="button" aria-pressed={view === v} onClick={() => setView(v)}>{VIEW_LABEL[v]}</button>)}
        </div>
      </header>
      <div className="m14-stage m16-stage">
        <div className="results m16-frame" style={{ height }}>
          {view === 'now' && <Now x={x} />}
          {view === 'a' && <BarA x={x} />}
          {view === 'b' && <BarB x={x} />}
          {view === 'c' && <BarC x={x} />}
          <div className="work m16-work" style={{ ['--insp' as string]: '320px' }}>
            <section className="matrix panel" aria-label="Requirements"><Ledger rows={shown} cols={cols} onVisible={setVisible} /></section>
            <div className="m16-gap" aria-hidden="true" />
            <aside className="insp panel" aria-label="Requirement details"><p className="note">Select a requirement to see its fields side by side.</p></aside>
          </div>
        </div>
      </div>
      <p className="m16-measure" id="m16-measure" role="status">The table shows <b>{visible}</b> rows without scrolling, in this {height} px window.</p>
      <ul className="m14-purpose" aria-label="What changes, and why">{PURPOSE[view].map((t) => <li key={t}>{t}</li>)}{view !== 'now' && <li>Columns: drag a header border, or focus it and use the arrow keys (Shift for bigger steps); double-click or Home resets that column; the Reset icon resets all. The widths are kept per person in the browser.</li>}</ul>
    </section>
  );
}

export function App() {
  const params = new URLSearchParams(location.search);
  const [view, setView] = useState<View>((params.get('v') as View) || 'a');
  const [theme, setTheme] = useState<ThemeChoice>((params.get('t') as ThemeChoice) || '');
  const [notices, setNotices] = useState(params.get('n') === '1');
  const [height, setHeight] = useState(Number(params.get('h')) || 720);
  useTheme(theme);
  return (
    <MotionRoot>
      <ToastProvider>
        <div className="vcrm fx m9 m14 m16">
          <div className="mock" role="region" aria-label="Mockup controls">
            <strong>Mockup M16, not the product.</strong>
            <label htmlFor="m-theme">Theme <select id="m-theme" value={theme} onChange={(e) => setTheme(e.target.value as ThemeChoice)}><option value="">Follow system</option><option value="light">Light</option><option value="dark">Dark</option></select></label>
            <label htmlFor="m-h">Window height <select id="m-h" value={height} onChange={(e) => setHeight(Number(e.target.value))}><option value={600}>600 px</option><option value={720}>720 px</option><option value={900}>900 px</option></select></label>
            <label htmlFor="m-n"><input id="m-n" type="checkbox" checked={notices} onChange={(e) => setNotices(e.target.checked)} /> Show an incomplete-run notice</label>
            <span>Example data only: 260 generated rows through the real comparison core.</span>
          </div>
          <main className="m14-main">
            <h1 className="m14-h1">Owner finding 2: the results dashboard</h1>
            <Scene view={view} setView={setView} notices={notices} height={height} />
          </main>
        </div>
      </ToastProvider>
    </MotionRoot>
  );
}
