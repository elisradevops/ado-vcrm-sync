// Mockup M14: interaction feedback (the component review's proposal; Pass 3 of the follow-up). Five interactions in
// the product's own components and motion tokens (--fx-t1..t5, fx-in, fx-pop, the beam's settle, the toast), each with
// its states and a one-line purpose for every motion. Ledger rows never move; focus rings are instant; reduced motion
// leaves the words and icons and drops the movement. One real choice, for the owner: how a confirmed result is
// acknowledged. A, quiet: the result fades in (220 ms). B, lively: the same, plus the success mark pops once (340 ms)
// and the counts run up (800 ms, as the summary's numbers do). Example data only; every wait is simulated.
import { useEffect, useRef, useState } from 'react';
import { Icon } from '../../web/src/icons/Icon';
import { Spinner } from '../../web/src/fx/busy';
import { Count, MotionRoot, ToastProvider } from '../../web/src/fx/fx';
import { useToast } from '../../web/src/fx/toast';
import { useTheme, type ThemeChoice } from '../common/useTheme';

type Variant = 'a' | 'b';
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`;

function Purpose({ items }: { items: string[] }) {
  return <ul className="m14-purpose" aria-label="What each motion is for">{items.map((t) => <li key={t}>{t}</li>)}</ul>;
}

function Scene({ n, title, purpose, children, controls }: { n: number; title: string; purpose: string[]; children: React.ReactNode; controls: React.ReactNode }) {
  return (
    <section className="m14-scene" aria-labelledby={`sc${n}`}>
      <header className="m14-head"><h2 id={`sc${n}`}>{n} · {title}</h2><div className="m14-ctl" role="group" aria-label={`${title} controls`}>{controls}</div></header>
      <div className="m14-stage">{children}</div>
      <Purpose items={purpose} />
    </section>
  );
}

/** A confirmed result's mark: B pops it once. */
const Done = ({ v }: { v: Variant }) => <span className={`m14-done${v === 'b' ? ' pop' : ''}`}><Icon name="checkmark_circle" filled size={16} /></span>;
const Num = ({ v, n }: { v: Variant; n: number }) => (v === 'b' ? <Count value={n} /> : <>{n}</>);

// 1 · Updating TFS: the confirmation stays put while the check moves on; the result shows once TFS has answered.
type Check = 'checking' | 'ready' | 'unreached';
type Run = null | { done: number; total: number } | 'confirmed' | 'unconfirmed' | 'refresh-failed';
function UpdateScene({ v }: { v: Variant }) {
  const [open, setOpen] = useState(true);
  const [check, setCheck] = useState<Check>('checking');
  const [done, setDone] = useState(0);
  const [outage, setOutage] = useState(false);
  const [run, setRun] = useState<Run>(null);
  const [ending, setEnding] = useState<'confirmed' | 'unconfirmed' | 'refresh-failed'>('confirmed');
  const head = useRef<HTMLHeadingElement>(null);
  const token = useRef(0);
  async function start() {
    const me = ++token.current;
    setOpen(true); setRun(null); setCheck('checking'); setDone(0);
    for (let i = 1; i <= 5; i++) { await wait(380); if (token.current !== me) return; setDone(i); }
    setCheck(outage ? 'unreached' : 'ready');
    requestAnimationFrame(() => head.current?.focus()); // owner's pick (G-049): the focus goes to the check's summary
  }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { void start(); }, [outage]);
  async function update() {
    setOpen(false);
    for (let i = 1; i <= 4; i++) { setRun({ done: i - 1, total: 4 }); await wait(420); }
    setRun({ done: 4, total: 4 });
    await wait(500); // reading TFS again
    setRun(ending);
  }
  const title = check === 'checking' ? `Checking ${5 - done} work items with TFS…` : check === 'ready' ? 'Update 4 work items in TFS?' : 'TFS could not be reached';
  return (
    <Scene n={1} title="Updating TFS" controls={<>
      <label htmlFor="m-out"><input id="m-out" type="checkbox" checked={outage} onChange={(e) => setOutage(e.target.checked)} /> TFS unreachable during the check</label>
      <label htmlFor="m-end">After the write <select id="m-end" value={ending} onChange={(e) => setEnding(e.target.value as typeof ending)}><option value="confirmed">Confirmed, read again</option><option value="unconfirmed">No answer (unconfirmed)</option><option value="refresh-failed">Confirmed, reading again failed</option></select></label>
      <button type="button" className="btn small" onClick={() => void start()}><Icon name="arrow_clockwise" size={16} />Replay</button>
    </>} purpose={[
      'The heading and buttons hold their place: the body keeps the room the result will need from the start, so nothing jumps under the pointer.',
      'Each group (Will be updated, Would fail, Not checked) fades in over 220 ms when the check decides it: it marks what is new.',
      'The progress bar fills per item while writing: the work is real and has an end.',
      'The result appears only after TFS answers and the query is read again. ' + (v === 'b' ? 'B: the check mark pops once and the counts run up.' : 'A: it fades in.'),
      'Unconfirmed and "could not be refreshed" (Pass 1) keep their own words and warning icon; they never get the success mark.',
    ]}>
      {open ? (
        <div className="m14-dialog" aria-labelledby="m14-ct" aria-busy={check === 'checking'}>
          <h3 id="m14-ct" ref={head} tabIndex={-1}>{title}</h3>
          {/* The body keeps the room the result will need (one line per group and its items), so the buttons never move. */}
          <div className="m14-body">
          <div className="m14-line" aria-live="polite">
            {check === 'checking' && <span className="m14-progress"><Spinner /> {done} of 5 checked. Nothing is written yet.</span>}
            {check === 'ready' && <span>TFS checked each item. Nothing is written until you choose Update.</span>}
            {check === 'unreached' && <span>Nothing was written to TFS, so the 5 work items could not be checked. Check again when TFS answers.</span>}
          </div>
          {check === 'ready' && (
            <div className="m14-groups">
              <div className="m14-group fx-reveal"><b><Icon name="checkmark_circle" size={16} />Will be updated (4)</b><span className="mono">51014 · 51015 · 51016 · 51018</span></div>
              <div className="m14-group warn fx-reveal"><b><Icon name="warning" filled size={16} />Would fail (1)</b><span><span className="mono">51017</span> changed in TFS after you compared.</span></div>
            </div>
          )}
          {check === 'unreached' && <div className="m14-group warn fx-reveal"><b><Icon name="warning" filled size={16} />Not checked (5)</b><span>TFS did not answer.</span></div>}
          </div>
          <div className="m14-actions">
            <button type="button" className="btn" onClick={() => setOpen(false)}>Cancel</button>
            {check === 'unreached'
              ? <button type="button" className="btn primary" onClick={() => void start()}><Icon name="arrow_sync" />Check again</button>
              : <button type="button" className="btn primary" disabled={check !== 'ready'} onClick={() => void update()}><Icon name="arrow_sync" />{check === 'ready' ? 'Update 4 work items' : 'Update work items'}</button>}
          </div>
        </div>
      ) : run && typeof run === 'object' ? (
        <div className="callout info" role="status"><Icon name="arrow_sync" size={16} /><span>{run.done < run.total ? `Updating ${run.done + 1} of ${run.total} work items…` : 'Reading TFS again, so the results show it as it is now…'}</span><span className="bar" aria-hidden="true"><span style={{ width: `${(run.done / run.total) * 100}%` }} /></span></div>
      ) : run === 'confirmed' ? (
        <section className="callout info outcomes fx-reveal" role="status" aria-label="Update results"><Done v={v} /><p><b><Num v={v} n={4} /> work items updated</b>, <b><Num v={v} n={1} /> not updated</b>. TFS was read again, so the results show them as they are now.</p></section>
      ) : run === 'unconfirmed' ? (
        <section className="callout warn outcomes fx-reveal" role="status" aria-label="Update results"><Icon name="warning" filled size={16} /><p><b>3 work items updated</b>, <b>1 unconfirmed</b>, <b>1 not updated</b>. TFS did not answer for <span className="mono">51018</span>, so it may or may not have saved it. Nothing was sent again.</p></section>
      ) : run === 'refresh-failed' ? (
        <section className="callout warn outcomes fx-reveal" role="status" aria-label="Update results"><Icon name="warning" filled size={16} /><p><b>4 work items updated</b>, <b>1 not updated</b>. The results could not be refreshed, so they show TFS from before the update.</p><button type="button" className="btn small primary"><Icon name="arrow_sync" size={16} />Read TFS again</button></section>
      ) : <p className="muted">Cancelled. Nothing was written. <button type="button" className="btn small" onClick={() => void start()}>Open the confirmation again</button></p>}
    </Scene>
  );
}

// 2 · The dictionary: the edited cell is marked, Unsaved stays until the save succeeds, Remove becomes Undo in place.
function DictScene({ v }: { v: Variant }) {
  const saved: Record<string, string> = { QT: 'Qualification', T: 'Test', A: 'Analysis' };
  const [pairs, setPairs] = useState(saved);
  const [base, setBase] = useState(saved);
  const [removed, setRemoved] = useState<string[]>([]);
  const [flash, setFlash] = useState<{ code: string; n: number } | null>(null);
  const [state, setState] = useState<'idle' | 'saving' | 'saved' | 'failed'>('idle');
  const [fail, setFail] = useState(false);
  const changes = Object.keys(pairs).filter((c) => pairs[c] !== base[c]).length + removed.length;
  const edit = (code: string, to: string) => { setPairs((p) => ({ ...p, [code]: to })); setFlash((f) => ({ code, n: (f?.n ?? 0) + 1 })); setState('idle'); };
  async function save() {
    setState('saving');
    await wait(700);
    if (fail) return setState('failed');
    const next = Object.fromEntries(Object.entries(pairs).filter(([c]) => !removed.includes(c)));
    setBase(next); setPairs(next); setRemoved([]); setState('saved');
  }
  return (
    <Scene n={2} title="Dictionary" controls={<>
      <label htmlFor="m-dfail"><input id="m-dfail" type="checkbox" checked={fail} onChange={(e) => setFail(e.target.checked)} /> The save fails</label>
      <button type="button" className="btn small" onClick={() => { setPairs(saved); setBase(saved); setRemoved([]); setState('idle'); setFlash(null); }}><Icon name="arrow_clockwise" size={16} />Reset</button>
    </>} purpose={[
      'The edited cell takes the selection tint and lets it go over 1.2 s: it shows which pair you just changed. The row stays still.',
      '"N changes not saved" stays in the footer until the project save succeeds; a failed save keeps it (Pass 1).',
      'Remove turns into Undo in the same place and width; the focus stays on it, so Enter undoes.',
      'A successful save is confirmed in the footer, beside the buttons you used. ' + (v === 'b' ? 'B: its check mark pops once.' : 'A: it fades in.'),
    ]}>
      <div className="m14-dict">
        <table className="pairs">
          <thead><tr><th scope="col">Customer code</th><th scope="col">TFS value in Test Phase</th><th scope="col"><span className="sr">Action</span></th></tr></thead>
          <tbody>
            {Object.keys(pairs).map((code) => {
              const gone = removed.includes(code);
              return (
                <tr key={code} className={gone ? 'm14-gone' : undefined}>
                  <td className="mono">{code}</td>
                  <td key={flash?.code === code ? `f${flash.n}` : 'c'} className={flash?.code === code ? 'm14-edited' : undefined}>
                    <select aria-label={`TFS value for ${code}`} value={pairs[code]} disabled={gone} onChange={(e) => edit(code, e.target.value)}>{['Qualification', 'Acceptance', 'Test', 'Analysis', 'Inspection'].map((o) => <option key={o}>{o}</option>)}</select>
                  </td>
                  <td><button type="button" className="btn small m14-undo" aria-label={`${gone ? 'Undo removing' : 'Remove'} ${code}`} onClick={() => setRemoved((r) => (gone ? r.filter((x) => x !== code) : [...r, code]))}>{gone ? <><Icon name="arrow_undo" size={16} />Undo</> : 'Remove'}</button></td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <div className="dict-save" role="status">
          {state === 'failed' && changes ? <span className="warn-text"><Icon name="warning" filled size={16} /> <b>{plural(changes, 'change')} not saved.</b> Azure DevOps could not be reached. Your pairs apply to this session only.</span>
            : changes ? <><span className="tag m14-unsaved">Unsaved</span><b>{plural(changes, 'change')} not saved.</b></>
              : state === 'saved' ? <span className="m14-saved fx-reveal"><Done v={v} />Dictionary saved for Falcon.</span>
                : <span className="muted">All changes saved.</span>}
          <span className="spacer" />
          <button type="button" className="btn" disabled={!changes || state === 'saving'} onClick={() => { setPairs(base); setRemoved([]); setState('idle'); }}>Discard</button>
          <button type="button" className="btn primary" disabled={!changes || state === 'saving'} onClick={() => void save()}>{state === 'saving' ? <><Spinner />Saving…</> : 'Save the dictionary'}</button>
        </div>
      </div>
    </Scene>
  );
}

// 3 · Filters and search: the count says at once how many are shown; it is the same number the actions use.
const STATUSES = [['all', 'All', 31], ['differs', 'Differs', 5], ['customer', 'Customer only', 3], ['tfs', 'TFS only', 3], ['exception', 'Exception', 4], ['matches', 'Matches', 16]] as const;
const IDS = Array.from({ length: 31 }, (_, i) => `FAL-${Math.floor(i / 8) + 1}.${(i % 8) + 1}`);
function FilterScene({ v }: { v: Variant }) {
  const [f, setF] = useState<(typeof STATUSES)[number][0]>('all');
  const [q, setQ] = useState('');
  const [said, setSaid] = useState('');
  const [pulse, setPulse] = useState(0);
  const segRef = useRef<HTMLDivElement>(null);
  const [glide, setGlide] = useState<{ left: number; width: number } | null>(null);
  const base = STATUSES.find((s) => s[0] === f)![2];
  const shown = q.trim() ? Math.max(0, Math.min(base, IDS.filter((id) => id.toLowerCase().includes(q.trim().toLowerCase())).length * base / 31 + (base && q ? 1 : 0)) | 0) : base;
  const filtered = f !== 'all' || !!q.trim();
  const line = `${shown} of 31 shown`;
  // Announced once typing pauses (500 ms), never per key.
  useEffect(() => { const id = setTimeout(() => setSaid(line), 500); return () => clearTimeout(id); }, [line]);
  useEffect(() => {
    const b = segRef.current?.querySelector<HTMLElement>(`[data-f="${f}"]`);
    if (b) setGlide({ left: b.offsetLeft, width: b.offsetWidth });
  }, [f]);
  return (
    <Scene n={3} title="Filters and search" controls={<span className="muted">Click a filter, or type in the search.</span>} purpose={[
      'The selection glides to the new filter (existing, 340 ms): it shows where the choice moved.',
      `"${line}" changes at once with every filter and key; it is the count Export and Update act on.` + (v === 'b' ? ' B: a filter click gives the count a 400 ms colour emphasis; typing never does.' : ''),
      'The focus stays in the filter or the search; nothing moves it.',
      'The screen reader hears the count once typing pauses for 500 ms, not on every key.',
    ]}>
      <div className="m14-filters">
        <div className="seg m14-seg" role="group" aria-label="Filter by status" ref={segRef}>
          {glide && <span className="m14-glide" aria-hidden="true" style={{ transform: `translateX(${glide.left - 3}px)`, width: glide.width }} />}
          {STATUSES.map(([k, t, n]) => <button key={k} type="button" data-f={k} aria-pressed={f === k} onClick={() => { setF(k); setPulse((p) => p + 1); }}><span>{t}</span><span className="cnt">{n}</span></button>)}
        </div>
        <label className="search" htmlFor="m14-q"><span className="sr">Search </span><span className="search-what">ID or title</span><span className="search-box"><Icon name="search" size={16} /><input id="m14-q" type="search" value={q} onChange={(e) => setQ(e.target.value)} /></span></label>
      </div>
      <div className="m14-countrow">
        <span key={v === 'b' ? pulse : 0} className={`m14-count${v === 'b' && pulse ? ' emph' : ''}`}>{line}</span>
        <span className="sr" aria-live="polite">{said}</span>
        <span className="spacer" />
        <button type="button" className="btn"><Icon name="arrow_download" />{filtered ? `Export ${shown} shown` : 'Export'}</button>
        <button type="button" className="btn"><Icon name="arrow_sync" />{filtered ? `Update ${Math.min(shown, 5)} shown…` : 'Update 5 in TFS…'}</button>
      </div>
    </Scene>
  );
}

// 4 · The file and Compare: the name stays in place while its state changes; the summary's beam acknowledges the run.
type FileState = 'reading' | 'ready' | 'review' | 'unreadable';
function FileScene() {
  const [outcome, setOutcome] = useState<Exclude<FileState, 'reading'>>('ready');
  const [st, setSt] = useState<FileState>('ready');
  const [ran, setRan] = useState(0);
  const [grown, setGrown] = useState(false);
  const h = useRef<HTMLHeadingElement>(null);
  async function choose() { setRan(0); setSt('reading'); await wait(900); setSt(outcome); }
  async function compare() { setGrown(false); setRan((r) => r + 1); requestAnimationFrame(() => requestAnimationFrame(() => setGrown(true))); requestAnimationFrame(() => h.current?.focus()); }
  const g = (n: number) => ({ flexGrow: grown ? n : 0 });
  return (
    <Scene n={4} title="Customer file and Compare" controls={<>
      <label htmlFor="m-file">The file turns out <select id="m-file" value={outcome} onChange={(e) => setOutcome(e.target.value as typeof outcome)}><option value="ready">Layout ready</option><option value="review">Needs review</option><option value="unreadable">Not a workbook</option></select></label>
      <button type="button" className="btn small" onClick={() => void choose()}><Icon name="arrow_upload" size={16} />Choose the file again</button>
    </>} purpose={[
      'The file name stays where it is; only its state beside it changes (Reading workbook, then Layout ready, Needs review or the error), so the eye does not have to find it again.',
      'The state fades in over 220 ms when it arrives; the spinner is the only moving part while reading.',
      'Compare: the beam grows into place once (existing, 450 ms), the acknowledgement that a new run is on screen.',
      'The focus goes to the results heading after an explicit Compare (shown here as a visible heading).',
    ]}>
      <div className="m14-file">
        <span className="m14-fname"><Icon name="vcrm-file" size={16} /><b>falcon-rev-c.xlsx</b></span>
        <span className="m14-fstate" aria-live="polite">
          {st === 'reading' && <span><Spinner /> Reading workbook…</span>}
          {st === 'ready' && <span className="ok fx-reveal"><Icon name="checkmark_circle" filled size={16} />Layout ready: header in row 3, 29 requirement rows</span>}
          {st === 'review' && <span className="warn fx-reveal"><Icon name="warning" filled size={16} />Needs review: 2 columns not paired yet</span>}
          {st === 'unreadable' && <span className="bad fx-reveal" role="alert"><Icon name="warning" filled size={16} />falcon-rev-c.xlsx is not an Excel workbook. The current results stay.</span>}
        </span>
        <span className="spacer" />
        <button type="button" className="btn primary" disabled={st !== 'ready'} onClick={() => void compare()}><Icon name="arrow_swap" />Compare 29 rows</button>
      </div>
      {ran > 0 && (
        <div className="m14-results">
          <h3 ref={h} tabIndex={-1}>Comparison results</h3>
          <div className="summary m14-sum">
            <div className="sum-beam">
              <div className="beam" aria-hidden="true">
                <span className="b-cust" style={g(3)} />
                <span className="b-both" style={g(25)}><span className="b-diff" style={g(5)} /><span className="b-exc" style={g(4)} /><span className="b-match" style={g(16)} /></span>
                <span className="b-tfs" style={g(3)} />
              </div>
              <span className="s">Customer only 3 · Differs 5 · Exception 4 · Matches 16 · TFS only 3</span>
            </div>
          </div>
        </div>
      )}
    </Scene>
  );
}

// 5 · Copy and export: a check after the clipboard says yes; an error in words when it says no; the export names its scope.
function CopyScene() {
  const toast = useToast();
  const [blocked, setBlocked] = useState(false);
  const [copy, setCopy] = useState<'idle' | 'done' | 'failed'>('idle');
  const timer = useRef<number>(0);
  function doCopy() {
    window.clearTimeout(timer.current);
    if (blocked) { setCopy('failed'); return; }
    setCopy('done');
    timer.current = window.setTimeout(() => setCopy('idle'), 1500);
  }
  return (
    <Scene n={5} title="Copy and export" controls={<label htmlFor="m-clip"><input id="m-clip" type="checkbox" checked={blocked} onChange={(e) => { setBlocked(e.target.checked); setCopy('idle'); }} /> The browser blocks the clipboard</label>} purpose={[
      'Copy: the icon turns into a check for 1.5 s after the clipboard accepted it, and its name says "Copied"; it marks that the copy really happened.',
      'A refused copy stays as words beside the button until the next try: errors are never only an icon or a toast.',
      'Export: the toast names the scope of the file made ("1 shown requirement" or "all 31 requirements") once the file exists; the same in A and B.',
    ]}>
      <div className="m14-copy">
        <span className="mono">FAL-2.1</span>
        <button type="button" className={`icon-btn m14-copybtn${copy === 'done' ? ' done' : ''}`} aria-label={copy === 'done' ? 'Copied' : 'Copy the Customer ID'} onClick={doCopy}>
          <Icon name={copy === 'done' ? 'checkmark_circle' : 'copy'} filled={copy === 'done'} size={16} />
        </button>
        <span className="sr" aria-live="polite">{copy === 'done' ? 'Copied FAL-2.1' : ''}</span>
        {copy === 'failed' && <span className="warn-text m14-copyerr" role="alert"><Icon name="warning" filled size={16} /> Could not copy: the browser did not allow it. Select the ID and copy it.</span>}
        <span className="spacer" />
        <button type="button" className="btn" onClick={() => toast('Exported 1 shown requirement · vcrm-comparison-falcon-rev-c-2026-12-09.xlsx')}><Icon name="arrow_download" />Export 1 shown</button>
        <button type="button" className="btn" onClick={() => toast('Exported all 31 requirements · vcrm-comparison-falcon-rev-c-2026-12-09.xlsx')}><Icon name="arrow_download" />Export to Excel</button>
      </div>
    </Scene>
  );
}

export function App() {
  const params = new URLSearchParams(location.search);
  const [v, setV] = useState<Variant>(params.get('v') === 'b' ? 'b' : 'a');
  const [theme, setTheme] = useState<ThemeChoice>((params.get('t') as ThemeChoice) || '');
  const [reduce, setReduce] = useState(params.get('rm') === '1');
  useTheme(theme);
  return (
    <MotionRoot>
      <ToastProvider>
        <div className={`vcrm fx m9 m14${reduce ? ' m14-reduce' : ''}`}>
          <div className="mock" role="region" aria-label="Mockup controls">
            <strong>Mockup M14, not the product.</strong>
            <label htmlFor="m-v">Acknowledging a result <select id="m-v" value={v} onChange={(e) => setV(e.target.value as Variant)}><option value="a">A · Quiet: fades in</option><option value="b">B · Lively: pop and counts run up</option></select></label>
            <label htmlFor="m-rm"><input id="m-rm" type="checkbox" checked={reduce} onChange={(e) => setReduce(e.target.checked)} /> Reduced motion</label>
            <label htmlFor="m-theme">Theme <select id="m-theme" value={theme} onChange={(e) => setTheme(e.target.value as ThemeChoice)}><option value="">Follow system</option><option value="light">Light</option><option value="dark">Dark</option></select></label>
            <span>Example data only; waits are simulated.</span>
          </div>
          <main className="m14-main">
            <h1 className="m14-h1">Interaction feedback</h1>
            <UpdateScene v={v} />
            <DictScene v={v} />
            <FilterScene v={v} />
            <FileScene />
            <CopyScene />
          </main>
        </div>
      </ToastProvider>
    </MotionRoot>
  );
}
