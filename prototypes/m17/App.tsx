// Mockup M17: the details dialog (owner request 2026-12-21). The side panel gets an expand button; it opens a roomy dialog with a
// Beyond Compare style comparison. Two variants of the dialog: A, a field list on the left and the compare pane filling the rest;
// B, one scroll with every field as an aligned row and the compare opening inline. Same header, needs-attention strip and update bar.
// Example data only (invented requirements). The real dialog is built after the owner's pick.
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { Icon } from '../../web/src/icons/Icon';
import { MotionRoot, ToastProvider } from '../../web/src/fx/fx';
import { Tip } from '../../web/src/help/Help';
import { FieldMark, StatusPill } from '../../web/src/workspace/marks';
import { useTheme, type ThemeChoice } from '../common/useTheme';
import { blocksOf, ComparePane } from './ComparePane';
import { ROWS, type MField, type MRow } from './data';

type Variant = 'a' | 'b';
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** The proposed new icon (drawn on Fluent's 20 px grid; the product would add it to `icons/own/`): two corners pulled apart. */
function ExpandIcon() {
  return (
    <svg className="ic" width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 3h5v5M17 3l-5.5 5.5M8 17H3v-5M3 17l5.5-5.5" />
    </svg>
  );
}

const diffCount = (f: MField) => blocksOf(f.rows);
const summary = (f: MField) => {
  const n = diffCount(f);
  return f.mark === 'unpaired' ? 'No pair' : n ? plural(n, 'difference') : f.rows.some((r) => r.kind === 'rules') ? 'Same after rules' : 'Same';
};

// ---- the side panel, as it is, plus the expand button ----------------------------------------------------------------
function Panel({ row, onExpand }: { row: MRow; onExpand: () => void }) {
  const differing = row.fields.filter((f) => f.mark === 'differs' || f.mark === 'unpaired').slice(0, 2);
  return (
    <aside className="m17-panel panel" aria-label="Requirement details (the side panel)">
      <div className={`insp-head ${row.status}`}>
        <div className="insp-top">
          <StatusPill status={row.status} />
          <span className="insp-tools">
            <Tip text="Copy the Customer ID"><button type="button" className="icon-btn" aria-label="Copy the Customer ID"><Icon name="copy" /></button></Tip>
            <Tip text={`Open work item ${row.workItem} in TFS`}><button type="button" className="icon-btn" aria-label={`Open work item ${row.workItem} in TFS`}><Icon name="open" /></button></Tip>
            <span className="m17-new">
              <Tip text="Open the details in a window"><button type="button" className="icon-btn m17-expand" aria-label="Open the details in a window" onClick={onExpand}><ExpandIcon /></button></Tip>
              <span className="m17-new-tag">New</span>
            </span>
            <Tip text="Close the details"><button type="button" className="icon-btn" aria-label="Close the details"><Icon name="dismiss" /></button></Tip>
          </span>
        </div>
        <h2><span dir="auto">{row.title}</span></h2>
        <div className="meta"><span><bdi className="mono">{row.id}</bdi></span>{row.row && <span>Row {row.row} in the customer file</span>}{row.workItem && <span>Work item <span className="mono">{row.workItem}</span></span>}</div>
      </div>
      <div className="m17-panel-body">
        {differing.map((f) => (
          <section className="fieldcmp" key={f.key}>
            <h3><FieldMark mark={f.mark} label={f.label} />{f.label}</h3>
            <div className="pair"><div className="cust" dir="auto">{(f.customer ?? '').slice(0, 90)}{(f.customer ?? '').length > 90 ? '…' : ''}</div><div className="tfs" dir="auto">{(f.tfs ?? '').slice(0, 90)}{(f.tfs ?? '').length > 90 ? '…' : ''}</div></div>
          </section>
        ))}
        <p className="note m17-squeeze">Today: long text is one squeezed paragraph in a panel this wide.</p>
      </div>
    </aside>
  );
}

// ---- the dialog -----------------------------------------------------------------------------------------------------
function Dialog({ variant, index, setIndex }: { variant: Variant; index: number; setIndex: (i: number) => void }) {
  const row = ROWS[index];
  const oneSide = row.status === 'tfs';
  const [scope, setScope] = useState<'diff' | 'all'>('diff');
  const [fold, setFold] = useState(true);
  const [hidden, setHidden] = useState(false);
  const [sel, setSel] = useState(row.fields[0].key);
  const [cur, setCur] = useState(1);
  const [ticks, setTicks] = useState<Set<string>>(() => new Set(row.fields.filter((f) => f.write).map((f) => f.key)));
  const [paired, setPaired] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const frame = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const first = row.fields.find((f) => f.mark === 'differs' || f.mark === 'unpaired') ?? row.fields[0];
    setSel(first.key); setCur(1); setPaired(null); setTicks(new Set(row.fields.filter((f) => f.write).map((f) => f.key)));
  }, [row]);

  const shown = useMemo(() => {
    const order = [...row.fields].sort((a, b) => Number(b.mark === 'differs' || b.mark === 'unpaired') - Number(a.mark === 'differs' || a.mark === 'unpaired'));
    return scope === 'all' || oneSide ? order : order.filter((f) => f.mark === 'differs' || f.mark === 'unpaired');
  }, [row, scope, oneSide]);
  // Difference navigation: A walks the picked field's differences; B walks every shown field's, top to bottom.
  const walk = useMemo(() => (variant === 'a' ? shown.filter((f) => f.key === sel) : shown).flatMap((f) => Array.from({ length: diffCount(f) }, (_, k) => ({ field: f.key, block: k + 1 }))), [variant, shown, sel]);
  const at = Math.min(Math.max(cur, 1), Math.max(walk.length, 1));
  const here = walk[at - 1];
  useEffect(() => { setCur(1); }, [variant, sel, scope, row]);
  const go = (d: 1 | -1) => { if (walk.length) setCur(((at - 1 + d + walk.length) % walk.length) + 1); };
  const goRow = (d: 1 | -1) => setIndex((index + d + ROWS.length) % ROWS.length);
  function onKey(e: KeyboardEvent<HTMLDivElement>) {
    const t = e.target as HTMLElement;
    if (t.closest('input, select, textarea')) return;
    if (e.key === 'n') { e.preventDefault(); go(1); } else if (e.key === 'p') { e.preventDefault(); go(-1); }
    else if (e.key === ']') { e.preventDefault(); goRow(1); } else if (e.key === '[') { e.preventDefault(); goRow(-1); }
  }
  const pane = (f: MField, active: boolean) => <ComparePane rows={f.rows} fold={fold} hidden={hidden} cur={active && here?.field === f.key ? here.block : 0} name={f.label} />;
  const picked = row.fields.find((f) => f.key === sel) ?? row.fields[0];
  const writable = row.fields.filter((f) => f.write);

  const toolbar = (
    <div className="m17-tools" role="toolbar" aria-label="Comparison tools">
      {!oneSide && (
        <span className="m17-navd">
          <Tip text="Previous difference (P)"><button type="button" className="icon-btn" aria-label="Previous difference" disabled={!walk.length} onClick={() => go(-1)}><span className="m17-rot"><Icon name="chevron_down" /></span></button></Tip>
          <Tip text="Next difference (N)"><button type="button" className="icon-btn" aria-label="Next difference" disabled={!walk.length} onClick={() => go(1)}><Icon name="chevron_down" /></button></Tip>
          <b className="m17-count" aria-live="polite">{walk.length ? `Difference ${at} of ${walk.length}` : 'No differences'}</b>
        </span>
      )}
      <label className="m17-check"><input type="checkbox" checked={fold} onChange={(e) => setFold(e.target.checked)} /> Fold identical lines</label>
      <label className="m17-check"><input type="checkbox" checked={hidden} onChange={(e) => setHidden(e.target.checked)} /> Show hidden characters</label>
    </div>
  );
  const scopeSwitch = !oneSide && (
    <div className="seg m17-scope" role="group" aria-label="Which fields to list">
      <button type="button" aria-pressed={scope === 'diff'} onClick={() => setScope('diff')}>Differences</button>
      <button type="button" aria-pressed={scope === 'all'} onClick={() => setScope('all')}>All fields</button>
    </div>
  );

  return (
    <div className={`m17-dialog v-${variant}`} role="dialog" aria-label={`Details of ${row.id}, variant ${variant.toUpperCase()}`} ref={frame} onKeyDown={onKey}>
      <header className={`m17-head insp-head ${row.status}`}>
        <div className="m17-head-main">
          <div className="m17-head-line">
            <StatusPill status={row.status} />
            <bdi className="mono m17-id">{row.id}</bdi>
            <Tip text={copied ? 'Copied' : 'Copy the Customer ID'}><button type="button" className="icon-btn" aria-label="Copy the Customer ID" onClick={() => { setCopied(true); setTimeout(() => setCopied(false), 1500); }}><Icon name={copied ? 'checkmark_circle' : 'copy'} filled={copied} /></button></Tip>
            <span className="m17-meta meta">
              {row.row && <span>Row {row.row} in the customer file</span>}
              {row.workItem && <span>Work item <span className="mono">{row.workItem}</span></span>}
              <span className="with-ic"><Icon name="history" size={16} />{row.rev}</span>
            </span>
          </div>
          <h2 dir="auto">{row.title}</h2>
        </div>
        <div className="m17-head-tools">
          <span className="m17-pos" aria-live="polite">{index + 1} of {ROWS.length}</span>
          <Tip text="Previous requirement ([)"><button type="button" className="icon-btn" aria-label="Previous requirement" onClick={() => goRow(-1)}><span className="m17-flip"><Icon name="arrow_right" /></span></button></Tip>
          <Tip text="Next requirement (])"><button type="button" className="icon-btn" aria-label="Next requirement" onClick={() => goRow(1)}><Icon name="arrow_right" /></button></Tip>
          <Tip text={`Open work item ${row.workItem} in TFS`}><button type="button" className="icon-btn" aria-label={`Open work item ${row.workItem} in TFS`}><Icon name="open" /></button></Tip>
          <Tip text="Close (Esc)"><button type="button" className="icon-btn" aria-label="Close"><Icon name="dismiss" /></button></Tip>
        </div>
      </header>

      {row.attention && (
        <section className="m17-attn" aria-label="Needs attention">
          <h3><Icon name="warning" filled size={16} />Needs attention</h3>
          {row.attention.map((a, i) => (
            <div key={i} className="m17-attn-item">
              <p>{a.text}</p>
              {a.pair && (paired ? <p className="m17-paired"><Icon name="checkmark_circle" filled size={16} />Sim is paired with {paired} for this project. Compare again to apply it.</p> : (
                <div className="pair-value">
                  <span><b className="mono">{a.pair}</b> means</span>
                  <select aria-label={`TFS value for ${a.pair}`} defaultValue=""><option value="" disabled>Choose a TFS value</option><option>Simulation</option><option>Test</option><option>Analysis</option><option>Inspection</option></select>
                  <button type="button" className="btn small" onClick={(e) => setPaired((e.currentTarget.previousSibling as HTMLSelectElement).value || 'Simulation')}>Pair</button>
                </div>
              ))}
            </div>
          ))}
        </section>
      )}

      {variant === 'a' ? (
        <div className="m17-body a">
          <nav className="m17-rail" aria-label="Fields">
            {scopeSwitch}
            <ul className="m17-flist">
              {shown.map((f) => (
                <li key={f.key}>
                  <button type="button" className={`m17-frow${f.key === sel ? ' sel' : ''}`} aria-current={f.key === sel} onClick={() => setSel(f.key)}>
                    <FieldMark mark={f.mark} label={f.label} />
                    <span className="m17-fname">{f.label}</span>
                    <span className="m17-fsum">{summary(f)}</span>
                    <span className="m17-fvals" dir="auto"><span>{f.customer === null ? 'not in the file' : f.customer.split('\n')[0]}</span><span aria-hidden="true">|</span><span>{(f.tfs ?? '').split('\n')[0]}</span></span>
                  </button>
                </li>
              ))}
              {!shown.length && <li className="note">No fields differ. Choose All fields to see them.</li>}
            </ul>
          </nav>
          <section className="m17-main" aria-label={`${picked.label}: comparison`}>
            <div className="m17-fhead">
              <h3><FieldMark mark={picked.mark} label={picked.label} />{picked.label}</h3>
              {picked.note && <p className="m17-fnote">{picked.note}</p>}
            </div>
            {toolbar}
            {pane(picked, true)}
          </section>
        </div>
      ) : (
        <div className="m17-body b">
          <div className="m17-btop">{scopeSwitch}{toolbar}</div>
          <div className="m17-bscroll">
            {shown.map((f) => (
              <section className="m17-fsec" key={f.key} aria-label={f.label}>
                <div className="m17-fhead">
                  <h3><FieldMark mark={f.mark} label={f.label} />{f.label}</h3>
                  <span className="m17-fsum">{summary(f)}</span>
                  {f.note && <p className="m17-fnote">{f.note}</p>}
                </div>
                {pane(f, true)}
              </section>
            ))}
            {!shown.length && <p className="note">No fields differ. Choose All fields to see them.</p>}
          </div>
        </div>
      )}

      <footer className="m17-update" aria-label="Update TFS">
        {writable.length ? (
          <>
            <b>Update work item {row.workItem} in TFS</b>
            <span className="m17-ticks">
              {writable.map((f) => (
                <label key={f.key} className="update-check"><input type="checkbox" checked={ticks.has(f.key)} onChange={() => setTicks((t) => { const n = new Set(t); if (n.has(f.key)) n.delete(f.key); else n.add(f.key); return n; })} /><span>{f.label}</span></label>
              ))}
            </span>
            <button type="button" className="btn primary" disabled={!ticks.size}><Icon name="arrow_sync" />Update {ticks.size} field{ticks.size === 1 ? '' : 's'} in TFS…</button>
          </>
        ) : (
          <span className="muted"><Icon name="info" size={16} /> {row.status === 'exception' ? 'Rows with an exception are never written to TFS. Pair the value, then compare again.' : row.status === 'tfs' ? 'This work item is not in the customer file: nothing to write.' : 'Nothing differs, so there is nothing to update.'}</span>
        )}
      </footer>
    </div>
  );
}

export function App() {
  const params = new URLSearchParams(location.search);
  const [theme, setTheme] = useState<ThemeChoice>((params.get('t') as ThemeChoice) || '');
  const [show, setShow] = useState<'both' | Variant>((params.get('v') as Variant) || 'both');
  const [index, setIndex] = useState(Number(params.get('r')) || 0);
  useTheme(theme);
  return (
    <MotionRoot>
      <ToastProvider>
        <div className="vcrm fx m9 m14 m17">
          <div className="mock" role="region" aria-label="Mockup controls">
            <strong>Mockup M17, not the product.</strong>
            <label htmlFor="m-show">Show <select id="m-show" value={show} onChange={(e) => setShow(e.target.value as 'both' | Variant)}><option value="both">A and B</option><option value="a">A only</option><option value="b">B only</option></select></label>
            <label htmlFor="m-row">Requirement <select id="m-row" value={index} onChange={(e) => setIndex(Number(e.target.value))}>{ROWS.map((r, i) => <option key={r.id} value={i}>{r.id}: {r.status === 'differs' ? 'Differs' : r.status === 'tfs' ? 'TFS only' : 'Exception'}{i === 1 ? ' (Hebrew)' : ''}</option>)}</select></label>
            <label htmlFor="m-theme">Theme <select id="m-theme" value={theme} onChange={(e) => setTheme(e.target.value as ThemeChoice)}><option value="">Follow system</option><option value="light">Light</option><option value="dark">Dark</option></select></label>
            <span>Example data only. Keys in a dialog: N and P next and previous difference, [ and ] previous and next requirement.</span>
          </div>
          <main className="m17-main-page">
            <h1 className="m14-h1">Row details: a window to compare in</h1>
            <section className="m14-scene" aria-labelledby="s0">
              <h2 id="s0" className="m17-h2">1 · The side panel gets an expand button</h2>
              <div className="m14-stage m17-s0">
                <Panel row={ROWS[index]} onExpand={() => document.getElementById('m17-a')?.scrollIntoView({ behavior: 'smooth' })} />
                <ul className="m14-purpose">
                  <li>The panel stays as it is. One new icon button, beside Copy and Open in TFS, opens the same requirement in a window.</li>
                  <li>Also: double-click a row in the ledger, or press E on it. The icon is drawn on Fluent&apos;s 20 px grid (the product&apos;s set has none for this).</li>
                  <li>In the window, Esc closes it and the focus returns to the row. Previous and next move through the ledger&apos;s own list.</li>
                </ul>
              </div>
            </section>
            {(show === 'both' || show === 'a') && (
              <section className="m14-scene" id="m17-a" aria-labelledby="s1">
                <h2 id="s1" className="m17-h2">2A · Field list on the left, the comparison filling the window</h2>
                <div className="m14-stage"><Dialog variant="a" index={index} setIndex={setIndex} /></div>
                <ul className="m14-purpose"><li>Like Beyond Compare&apos;s folder view over its text view: pick a field on the left, read it side by side on the right.</li><li>Best when you work through fields one at a time; the long Description gets the whole pane.</li></ul>
              </section>
            )}
            {(show === 'both' || show === 'b') && (
              <section className="m14-scene" id="m17-b" aria-labelledby="s2">
                <h2 id="s2" className="m17-h2">2B · One scroll, every field as an aligned row</h2>
                <div className="m14-stage"><Dialog variant="b" index={index} setIndex={setIndex} /></div>
                <ul className="m14-purpose"><li>Every differing field is open in one column, one after another; Next difference walks through all of them.</li><li>Best when you want to see everything about a requirement at once, without choosing.</li></ul>
              </section>
            )}
          </main>
        </div>
      </ToastProvider>
    </MotionRoot>
  );
}
