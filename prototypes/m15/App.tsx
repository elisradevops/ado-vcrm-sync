// Mockup M15: the visual part of the owner's fix spec on 0.1.1 (plan Phase B). Six scenes, each showing the screen as it
// is now beside the proposal, in the product's own components and tokens: 1 the query list, 2 the setup cards, 3 the
// worksheet choice, 4 the AI review panel, 5 the code and cell review, 6 how the results' counts add up. Where the
// layout is a real choice there are two variants, A and B. Example data only (invented names and codes).
import { useEffect, useMemo, useRef, useState } from 'react';
import { Icon } from '../../web/src/icons/Icon';
import { MotionRoot, ToastProvider } from '../../web/src/fx/fx';
import { QueryPicker } from '../../web/src/workspace/QueryPicker';
import { StatusPill } from '../../web/src/workspace/marks';
import type { QueryEntry } from '../../web/src/workspace/projectCatalog';
import { useTheme, type ThemeChoice } from '../common/useTheme';

type View = 'now' | 'a' | 'b';
const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`;

function Scene({ n, title, view, setView, variants, purpose, children }: {
  n: number; title: string; view: View; setView: (v: View) => void;
  /** The proposal's variants: one ('a' only) or two. */
  variants: { a: string; b?: string };
  purpose: string[]; children: React.ReactNode;
}) {
  const opts: [View, string][] = [['now', 'Now (0.1.1)'], ['a', variants.b ? `A · ${variants.a}` : `Proposed · ${variants.a}`], ...(variants.b ? [['b', `B · ${variants.b}`] as [View, string]] : [])];
  return (
    <section className="m14-scene" aria-labelledby={`sc${n}`} id={`scene-${n}`}>
      <header className="m14-head">
        <h2 id={`sc${n}`}>{n} · {title}</h2>
        <div className="seg m15-views" role="group" aria-label={`${title}: what to show`}>
          {opts.map(([v, label]) => <button key={v} type="button" aria-pressed={view === v} onClick={() => setView(v)}>{label}</button>)}
        </div>
      </header>
      <div className="m14-stage">{children}</div>
      <ul className="m14-purpose" aria-label="What changes, and why">{purpose.map((t) => <li key={t}>{t}</li>)}</ul>
    </section>
  );
}

// 1 · The saved-query list: wider than the input, kept inside the window, names and folders in full.
const QUERIES: QueryEntry[] = [
  ['Sample verification matrix rev C, all items', 'Shared Queries / Sample program / Verification', 'flat'],
  ['Sample verification matrix rev C, open items', 'Shared Queries / Sample program / Verification', 'flat'],
  ['Sample verification matrix rev C, by subsystem', 'Shared Queries / Sample program / Verification', 'tree'],
  ['Sample requirements with linked tests', 'Shared Queries / Sample program / Test planning', 'oneHop'],
  ['My sample requirements', 'My Queries', 'flat'],
].map(([name, folder, queryType], i) => ({ id: `q${i}`, name, folder, path: `${folder.replace(/ \/ /g, '/')}/${name}`, queryType }));

function QueryScene({ view, setView }: { view: View; setView: (v: View) => void }) {
  const [value, setValue] = useState('');
  const box = useRef<HTMLDivElement>(null);
  // The mockup shows the proposed placeholder on the real picker; Phase C changes it in the component.
  useEffect(() => {
    const input = box.current?.querySelector('input');
    if (input) input.placeholder = view === 'now' ? 'Search queries, or paste a link' : 'Search or paste a link';
  }, [view]);
  // The list's room: from the input's left edge to 16 px before the window's right edge, measured on focus and resize.
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const measure = () => el.style.setProperty('--qp-room', `${Math.max(0, innerWidth - el.getBoundingClientRect().left - 16)}px`);
    measure();
    addEventListener('resize', measure);
    el.addEventListener('focusin', measure);
    return () => { removeEventListener('resize', measure); el.removeEventListener('focusin', measure); };
  }, [view]);
  return (
    <Scene n={1} title="Saved-query list" view={view} setView={setView} variants={{ a: 'wide list, full names' }} purpose={[
      'The open list is as wide as it needs (up to 640 px), not as wide as the input, and never wider than the window: a 40-character name in a two-level folder reads in full at 1,250 px and at 125% zoom.',
      'Names and folders wrap instead of being cut, so similar names stay distinguishable without hovering; the folder stays above each name.',
      'The query type moves to the folder line as plain small text, so it no longer takes the name\'s width.',
      'The placeholder is short enough to show whole: "Search or paste a link". Search, arrows, Enter, Escape and scrolling are the product\'s own (this is the real picker).',
    ]}>
      <ol className="step-list two-up m15-qp-stage">
        <li className="step todo">
          <div className="step-mark" aria-hidden="true">1</div>
          <div className="step-clip"><div className="step-body">
            <div className="step-title"><Icon name="text_bullet_list_tree" className="step-icon" /><h2>TFS query</h2></div>
            <div className="inline qp-row">
              <div className={`qp-wrap${view === 'now' ? '' : ' m15-qp'}`} ref={box}>
                <QueryPicker queries={QUERIES} loading={false} error="" cut={false} value={value} onChange={setValue} onPick={(q) => setValue(q.path)} onEnter={() => undefined} />
              </div>
              <button className="btn" type="button" disabled={!value.trim()}>Read the query</button>
            </div>
          </div></div>
        </li>
        <li className="step todo">
          <div className="step-mark" aria-hidden="true">2</div>
          <div className="step-clip"><div className="step-body"><div className="step-title"><Icon name="vcrm-file" className="step-icon" /><h2>Customer file</h2></div><p className="muted">The second card, for the width the list has to work in.</p></div></div>
        </li>
      </ol>
    </Scene>
  );
}

// 2 · The setup cards: one body column, the source tabs inside it, cards of equal height.
function CardScene({ view, setView }: { view: View; setView: (v: View) => void }) {
  const [src, setSrc] = useState<'upload' | 'sp'>('upload');
  const tabs = (
    <div className="seg" role="group" aria-label="Where the customer file comes from">
      <button type="button" aria-pressed={src === 'upload'} onClick={() => setSrc('upload')}><Icon name="arrow_upload" size={16} filled={src === 'upload'} /><span>Upload</span></button>
      <button type="button" aria-pressed={src === 'sp'} onClick={() => setSrc('sp')}><Icon name="cloud" size={16} filled={src === 'sp'} /><span>SharePoint or OneDrive</span></button>
    </div>
  );
  const title = <div className="step-title"><Icon name="vcrm-file" className="step-icon" /><h2>Customer file</h2></div>;
  const body = src === 'upload' ? (
    <label className="drop drop-empty" htmlFor="m15-file"><input id="m15-file" className="sr" type="file" /><Icon name="vcrm-file" size={48} className="drop-ic" /><b>Drop the VCRM workbook here or <u>choose a file</u></b><span>Excel workbook (.xlsx, .xls) or CSV. It is read in this browser and not uploaded anywhere.</span></label>
  ) : (
    <label className="field" htmlFor="m15-sp">Link to the file<input id="m15-sp" type="text" placeholder="https://…" /></label>
  );
  return (
    <Scene n={2} title="Setup cards: alignment" view={view} setView={setView} variants={{ a: 'one column from the card edge', b: 'one column at the title text' }} purpose={[
      'Now the source tabs sit in the heading row, so when the heading wraps they start left of the drop zone, which is indented 28 px more.',
      'A: the tabs become the first row of the body, and every row (tabs, drop zone, notes) starts at the same edge as the heading icon; left and right padding match.',
      'B: the same single column, set at the heading text instead, so the icon hangs to its left; a little more indent, the text edge stays strong.',
      'In both, the two cards side by side take the same height (the row stretches; nothing is clipped, messages can still grow), and they stack below 1,100 px as now.',
    ]}>
      <ol className={`step-list two-up${view === 'now' ? '' : ` m15-cards m15-cards-${view}`}`}>
        <li className="step done">
          <div className="step-mark" aria-hidden="true"><Icon name="checkmark_circle" filled size={24} /></div>
          <div className="step-clip"><div className="step-body">
            <div className="step-head"><div className="step-title"><Icon name="text_bullet_list_tree" className="step-icon" /><h2>TFS query</h2></div><button type="button" className="btn small"><Icon name="edit" size={16} />Change</button></div>
            <p className="summary-line"><b>Sample verification matrix rev C, all items</b> · 28 work items · matched on <b>Customer ref</b></p>
          </div></div>
        </li>
        <li className="step todo">
          <div className="step-mark" aria-hidden="true">2</div>
          <div className="step-clip"><div className="step-body">
            {view === 'now' ? <div className="step-head">{title}{tabs}</div> : <>{title}{tabs}</>}
            {body}
            <p className="note ai-before hang"><Icon name="ai-read" size={16} className="accent-ic" /><span><b>AI reads new layouts.</b> When you add a file whose layout this project has not seen, AI reads its top rows to suggest how to read it.</span></p>
          </div></div>
        </li>
      </ol>
    </Scene>
  );
}

// 3 · The worksheet choice: nothing is read until a sheet is chosen; the chosen sheet stays named beside the file.
const SHEETS = [{ name: 'Sample cover', rows: 3 }, { name: 'Sample requirements', rows: 62 }, { name: 'Sample legend', rows: 3, hidden: true }];
function SheetScene({ view, setView }: { view: View; setView: (v: View) => void }) {
  const [sheet, setSheet] = useState('');
  const label = (s: typeof SHEETS[number]) => `${s.name}${s.hidden ? ' (hidden)' : ''}`;
  const chosen = sheet && (
    <p className="summary-line m15-fileline" role="status"><span className="file-chip"><Icon name="document_table" size={16} />Excel</span><b>sample-multi.xlsx</b> · sheet <b>{sheet}</b> · 62 rows <button type="button" className="link-btn" onClick={() => setSheet('')}>Change sheet</button></p>
  );
  return (
    <Scene n={3} title="Choosing the worksheet" view={view} setView={setView} variants={{ a: 'a list box', b: 'a list of sheets' }} purpose={[
      'Now (built in Phase A, plain): the file name sits in the drop zone and a list box asks for the sheet. Nothing is read, suggested or sent to AI until a sheet is chosen.',
      'A: the same list box, in the card\'s body column under the file, with the question in words; after the choice the summary line names the sheet with "Change sheet".',
      'B: every sheet as a radio row in workbook order, with its size from the workbook\'s own range and "Hidden" as a tag, so a cover or legend is easy to pass over; the same summary line after the choice.',
      'In all three, a new file always asks again, hidden sheets are never chosen silently, and an empty sheet says so and lets you choose another.',
    ]}>
      <div className={view === 'now' ? '' : 'm15-cards m15-cards-a'}>
        <div className="step todo m15-single">
          <div className="step-mark" aria-hidden="true">2</div>
          <div className="step-clip"><div className="step-body">
            <div className="step-title"><Icon name="vcrm-file" className="step-icon" /><h2>Customer file</h2></div>
            {view === 'now' ? (
              <>
                <label className="drop" htmlFor="m15-f3"><input id="m15-f3" className="sr" type="file" /><b className="file-reading">sample-multi.xlsx</b><span>Choose its worksheet below, or another file to replace it.</span></label>
                <label className="field" htmlFor="m15-sheet-now" style={{ maxWidth: 320 }}><span><b>sample-multi.xlsx</b> has 3 worksheets. Which one holds the requirements?</span>
                  <select id="m15-sheet-now" value={sheet} onChange={(e) => setSheet(e.target.value)}><option value="">Choose a worksheet</option>{SHEETS.map((s) => <option key={s.name} value={s.name}>{label(s)}</option>)}</select></label>
                {chosen}
              </>
            ) : sheet ? chosen : (
              <>
                <p className="summary-line m15-fileline"><span className="file-chip"><Icon name="document_table" size={16} />Excel</span><b>sample-multi.xlsx</b> · 3 worksheets</p>
                {view === 'a' ? (
                  <label className="field m15-sheet-a" htmlFor="m15-sheet-a">Which worksheet holds the requirements?
                    <select id="m15-sheet-a" value={sheet} onChange={(e) => setSheet(e.target.value)}><option value="">Choose a worksheet</option>{SHEETS.map((s) => <option key={s.name} value={s.name}>{label(s)}</option>)}</select>
                    <span className="muted">Nothing in the file is read until you choose.</span></label>
                ) : (
                  <fieldset className="m15-sheets">
                    <legend>Which worksheet holds the requirements? <span className="muted">Nothing in the file is read until you choose.</span></legend>
                    {SHEETS.map((s) => (
                      <label key={s.name} className="m15-sheet" htmlFor={`m15-s-${s.name}`}>
                        <input type="radio" name="m15-sheet" id={`m15-s-${s.name}`} checked={sheet === s.name} onChange={() => setSheet(s.name)} />
                        <span className="m15-sheet-name">{s.name}</span>
                        {s.hidden && <span className="tag">Hidden</span>}
                        <span className="muted m15-sheet-rows">{plural(s.rows, 'row')}</span>
                      </label>
                    ))}
                  </fieldset>
                )}
              </>
            )}
          </div></div>
        </div>
      </div>
    </Scene>
  );
}

// 4 · The AI review panel: a short summary, the pairs in stable columns, warnings only where something needs you.
type AiState = 'review' | 'applied' | 'not-compared' | 'not-used';
interface AiRow { column: string; field: string; state: AiState; confidence: 'High' | 'Medium' | 'Low' | ''; why: string; check?: string }
const AI_ROWS: AiRow[] = [
  { column: 'Sample column E', field: 'Sample destination B', state: 'review', confidence: 'High', why: 'The header resembles the field name.', check: 'Only 12% of its 60 filled cells are Sample destination B values or known codes.' },
  { column: 'Comments', field: 'Title', state: 'review', confidence: 'Low', why: 'Short text, perhaps a title.', check: 'AI was not sure of this pair.' },
  { column: 'Requirement', field: 'Description', state: 'applied', confidence: 'High', why: 'Long requirement text, like the Description.' },
  { column: 'Verification code', field: 'Sample method', state: 'applied', confidence: 'High', why: 'Short method codes in every row.' },
  { column: 'Verification stage', field: 'Sample stage', state: 'applied', confidence: 'Medium', why: 'Stage values, several per cell in some rows.' },
  { column: 'Revision', field: '', state: 'not-compared', confidence: '', why: 'Revision letters of the file, not a requirement field.' },
  { column: 'Remarks', field: '', state: 'not-compared', confidence: '', why: 'Free notes. A long multiline explanation: the column holds review remarks from several meetings, references to sample sections and dates, none of which match a field in the query.' },
  { column: 'Owner', field: 'Assigned person', state: 'not-used', confidence: '', why: 'Names in this column.', check: 'Assigned person is not a field in this query.' },
];
const STATE_LABEL: Record<AiState, string> = { review: 'Needs your review', applied: 'Applied', 'not-compared': 'Not compared', 'not-used': 'Not used' };
const STATE_ICON: Record<AiState, 'warning' | 'checkmark_circle' | 'info' | 'dismiss'> = { review: 'warning', applied: 'checkmark_circle', 'not-compared': 'info', 'not-used': 'dismiss' };

function AiState_({ s }: { s: AiState }) {
  return <span className={`m15-state ${s}`}><Icon name={STATE_ICON[s]} filled={s === 'review' || s === 'applied'} size={16} />{STATE_LABEL[s]}</span>;
}
function AiTable({ rows, caption }: { rows: AiRow[]; caption?: string }) {
  return (
    <table className="m15-table">
      {caption && <caption className="sr">{caption}</caption>}
      <thead><tr><th scope="col">Column in the file</th><th scope="col">TFS field</th><th scope="col">State</th><th scope="col">AI's confidence</th><th scope="col">Why</th></tr></thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r.column} className={r.state === 'review' ? 'm15-attn' : undefined}>
            <th scope="row">{r.column}</th>
            <td>{r.field || <span className="muted">none</span>}</td>
            <td><AiState_ s={r.state} /></td>
            <td>{r.confidence || <span className="muted">n/a</span>}</td>
            <td className="m15-why">
              {r.check && <p className={r.state === 'review' ? 'm15-check warn-text' : 'm15-check'}>{r.check}</p>}
              <details><summary>AI's reason</summary><p>{r.why}</p></details>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function AiScene({ view, setView }: { view: View; setView: (v: View) => void }) {
  const by = (s: AiState) => AI_ROWS.filter((r) => r.state === s);
  const summary = (
    <div className="m15-ai-sum">
      <div className="m15-ai-line">
        <Icon name="ai-read" className="accent-ic" />
        <p><b>AI read the layout.</b> {plural(by('applied').length, 'pair')} applied, {by('review').length} need your review, {plural(by('not-compared').length, 'column')} not compared.</p>
        <div className="m15-ai-actions"><button type="button" className="btn small"><Icon name="arrow_undo" size={16} />Undo</button><button type="button" className="btn small"><Icon name="arrow_clockwise" size={16} />Read again</button></div>
      </div>
      <p className="m15-meta">Sample model · 14 s · header row 1 · Customer ID in "Req No." · checked against all 62 rows: "Req No." is filled and unique, every column exists, each choice column holds its field's values or known codes.</p>
      <p className="m15-instr">Review the pairs below before you compare. Pairs you set yourself are never changed by AI.</p>
      <details className="ai-sent"><summary>What AI was sent</summary><p className="note">Rows 1 to 11 of sheet Sample requirements (cells longer than 120 characters cut short), the number of filled and distinct cells per column, and the names of the query's fields. Nothing else from the file left this browser.</p></details>
    </div>
  );
  return (
    <Scene n={4} title="AI layout review panel" view={view} setView={setView} variants={{ a: 'one table with a State column', b: 'grouped by state' }} purpose={[
      'The summary says what happened in one short sentence, with counts that match the table; the model, time and checks are one secondary line; the instruction to review stands on its own.',
      'Undo and Read again sit with the summary, not under the explanations.',
      'Pairs are rows with stable columns: column, TFS field, state, confidence, why. AI\'s own reason is folded under "AI\'s reason"; the app\'s check result (what makes it need review) is always visible.',
      'Amber is kept for what needs you (Needs your review). Applied, Not compared and Not used are neutral, each with its own icon and word, never colour alone.',
      'A: one table, the rows needing review first. B: the same rows grouped under a heading per state with its count; Needs your review is never folded.',
      '"What AI was sent" stays labelled and one click away.',
    ]}>
      {view === 'now' ? (
        <section className="ai-box" aria-label="AI layout reading">
          <div className="ai-result">
            <p className="hang"><Icon name="ai-read" className="accent-ic" /><span>AI read the layout with <b>Sample model</b> in 14 s, checked against all 62 rows: header row 1, Customer ID in "Req No.", 3 column pairs. Check them below before you compare.</span></p>
            <details className="ai-sent"><summary>What AI was sent</summary><p className="note">Rows 1 to 11 of sheet Sample requirements…</p></details>
            <details open><summary>What AI suggested, and why</summary><ul className="problems">{AI_ROWS.filter((r) => r.state !== 'not-used').map((r) => <li key={r.column}>{r.column} → {r.field || 'not compared'} ({(r.confidence || 'high').toLowerCase()}): {r.why}</li>)}</ul></details>
            <p className="warn-text">Not used:</p>
            <ul className="problems"><li>"Owner" was paired with Assigned person, which is not a field in this query; the pair was not used.</li></ul>
            <div className="inline"><button type="button" className="btn small"><Icon name="arrow_undo" size={16} />Undo</button><button type="button" className="btn small"><Icon name="arrow_clockwise" size={16} />Read the layout again</button></div>
          </div>
        </section>
      ) : (
        <section className="ai-box m15-ai" aria-label="AI layout reading">
          {summary}
          {view === 'a' ? <AiTable rows={[...by('review'), ...by('applied'), ...by('not-compared'), ...by('not-used')]} caption="AI's pairs" /> : (
            <div className="m15-groups">
              {(['review', 'applied', 'not-compared', 'not-used'] as AiState[]).map((s) => {
                const head = <><h3><AiState_ s={s} /> <span className="m15-count">{by(s).length}</span></h3><span className="muted">{s === 'review' ? 'Not applied until you pair them below.' : s === 'applied' ? 'Compared as shown.' : s === 'not-compared' ? 'AI suggests leaving these out.' : 'Suggestions the checks refused.'}</span></>;
                // What needs action is never folded away (spec #6); the other groups can be.
                return s === 'review' ? (
                  <section key={s} className={`m15-group ${s}`} aria-label={STATE_LABEL[s]}><div className="m15-group-head">{head}</div><AiTable rows={by(s)} caption={STATE_LABEL[s]} /></section>
                ) : (
                  <details key={s} className={`m15-group ${s}`} open={s === 'applied'}><summary>{head}</summary><AiTable rows={by(s)} caption={STATE_LABEL[s]} /></details>
                );
              })}
            </div>
          )}
        </section>
      )}
    </Scene>
  );
}

// 5 · The code and cell review: one table per field, every code's source, accept or reject per pair, counts that add up.
type Source = 'exact' | 'dictionary' | 'rule' | 'ai' | 'none';
interface CodeRow { field: string; code: string; rows: number; to: string; source: Source; cell?: boolean; note?: string; reason?: string }
const CODES: CodeRow[] = [
  { field: 'Sample method', code: 'METHOD-B', rows: 3, to: 'METHOD-B', source: 'exact' },
  { field: 'Sample method', code: 'M-A', rows: 5, to: 'METHOD-A', source: 'dictionary' },
  { field: 'Sample method', code: 'M-B', rows: 2, to: 'METHOD-B', source: 'rule', reason: 'Its letters appear in this order in one TFS value only.' },
  { field: 'Sample method', code: 'M-B\nSample design review', rows: 1, to: 'METHOD-B', source: 'ai', cell: true, note: 'Sample design review', reason: 'The code line is the value; the rest describes it.' },
  { field: 'Sample method', code: 'T-X', rows: 1, to: '', source: 'none' },
  { field: 'Sample stage', code: 'STG-A', rows: 4, to: 'STAGE-A', source: 'rule', reason: 'Its letters appear in this order in one TFS value only.' },
  { field: 'Sample stage', code: 'Pre-test', rows: 2, to: '', source: 'none' },
];
const SOURCE_LABEL: Record<Source, string> = { exact: 'TFS value', dictionary: 'Saved pair', rule: 'Matching rule', ai: 'AI draft', none: 'No match' };
const LISTS: Record<string, string[]> = { 'Sample method': ['METHOD-A', 'METHOD-B'], 'Sample stage': ['STAGE-A', 'STAGE-B'] };

function CodeScene({ view, setView }: { view: View; setView: (v: View) => void }) {
  const [decided, setDecided] = useState<Record<string, 'accepted' | 'rejected'>>({});
  const [picked, setPicked] = useState<Record<string, string>>({});
  const [tab, setTab] = useState<'codes' | 'cells'>('codes');
  const key = (r: CodeRow) => `${r.field}|${r.code}`;
  const stateOf = (r: CodeRow): 'accepted' | 'proposed' | 'unresolved' => {
    if (r.source === 'exact' || r.source === 'dictionary') return 'accepted';
    if (picked[key(r)]) return 'accepted';
    const d = decided[key(r)];
    if (d === 'accepted') return 'accepted';
    if (d === 'rejected' || r.source === 'none') return 'unresolved';
    return 'proposed';
  };
  const counts = useMemo(() => {
    const c = { accepted: 0, proposed: 0, unresolved: 0 };
    for (const r of CODES) c[stateOf(r)]++;
    return c;
  }, [decided, picked]); // eslint-disable-line react-hooks/exhaustive-deps
  const proposed = CODES.filter((r) => stateOf(r) === 'proposed');
  const rowOf = (r: CodeRow) => {
    const st = stateOf(r);
    const k = key(r);
    return (
      <tr key={k} className={st === 'unresolved' ? 'm15-attn' : undefined}>
        <th scope="row">{r.cell ? <pre className="cell-text m15-cell" dir="auto">{r.code}</pre> : <bdi className="mono">{r.code}</bdi>}</th>
        <td className="num">{r.rows}</td>
        <td>
          {st === 'unresolved' || (picked[k] && r.source !== 'exact') ? (
            <select aria-label={`TFS value for ${r.code.split('\n')[0]}`} value={picked[k] ?? ''} onChange={(e) => setPicked((p) => ({ ...p, [k]: e.target.value }))}>
              <option value="">Choose a TFS value</option>{LISTS[r.field].map((v) => <option key={v}>{v}</option>)}
            </select>
          ) : <>{r.to}{r.note && <span className="muted m15-note-chip"> + note not compared: <bdi dir="auto">{r.note}</bdi></span>}</>}
        </td>
        <td><span className={`m15-src ${r.source}`}>{SOURCE_LABEL[picked[k] ? 'dictionary' : r.source].replace('Saved pair', picked[k] ? 'Your pair' : 'Saved pair')}</span>{r.reason && st === 'proposed' && <span className="muted m15-reason">{r.reason}</span>}</td>
        <td className="m15-act">
          {st === 'proposed' ? (
            <><button type="button" className="btn small" onClick={() => setDecided((d) => ({ ...d, [k]: 'accepted' }))}><Icon name="checkmark_circle" size={16} />Accept</button><button type="button" className="btn small" onClick={() => setDecided((d) => ({ ...d, [k]: 'rejected' }))}><Icon name="dismiss" size={16} />Reject</button></>
          ) : st === 'accepted' ? <span className="m15-state applied"><Icon name="checkmark_circle" filled size={16} />{r.source === 'exact' ? 'Already a TFS value' : 'Accepted'}</span>
            : <span className="m15-state review"><Icon name="warning" filled size={16} />Unresolved</span>}
        </td>
      </tr>
    );
  };
  const table = (rows: CodeRow[], first: string) => (
    <>
      {[...new Set(rows.map((r) => r.field))].map((f) => (
        <table key={f} className="m15-table m15-codes">
          <caption><span className="gfield">{f}</span> <span className="muted">· values from its picklist, {plural(LISTS[f].length, 'value')}</span></caption>
          <thead><tr><th scope="col">{first}</th><th scope="col" className="num">Rows</th><th scope="col">TFS value</th><th scope="col">Source</th><th scope="col"><span className="sr">Decision</span></th></tr></thead>
          <tbody>{rows.filter((r) => r.field === f).map(rowOf)}</tbody>
        </table>
      ))}
    </>
  );
  return (
    <Scene n={5} title="Customer codes and cells to read" view={view} setView={setView} variants={{ a: 'one table per field', b: 'codes and cells as tabs' }} purpose={[
      'Now: a sentence of suggestions with one "Accept N suggestions", each other code as its own amber box, and the cells to read in a third style (Phase A, plain).',
      'Proposed: every value the file uses in a paired choice column is one row, with the rows it covers, its TFS value, and where that value came from: already a TFS value, a saved pair, a matching rule, an AI draft, or no match.',
      'Accept or Reject per row; "Accept all proposed" accepts only rows still valid for the field\'s current list. A rejected or unmatched code stays Unresolved with a TFS value to choose.',
      'The counts line adds up to the rows of the table (accepted + proposed + unresolved) and says what Unresolved means: those rows are Exceptions in that field only; the other fields still compare.',
      'A: codes and cells read by AI share one table per field (a cell shows its whole text and its note). B: the same rows under two tabs, Codes and Cells to read.',
    ]}>
      {view === 'now' ? (
        <div className="step-body">
          <div className="suggest">
            <p className="hang"><Icon name="lightbulb" size={16} className="accent-ic" /><span>Likely TFS values for 2 codes, <b>suggested by matching rules</b> (not AI):</span></p>
            <ul className="suggest-groups"><li><span className="gfield">Sample method</span> <b className="mono">M-B</b> → METHOD-B</li><li><span className="gfield">Sample stage</span> <b className="mono">STG-A</b> → STAGE-A</li></ul>
            <div className="inline"><button type="button" className="btn"><Icon name="checkmark_circle" size={20} />Accept 2 suggestions</button></div>
          </div>
          {['T-X', 'Pre-test'].map((c) => <div key={c} className="ask"><label className="inline"><span><b className="mono">{c}</b> (1 row) has no likely TFS value. It means</span><select><option>Choose a TFS value</option></select></label></div>)}
          <p className="hang"><Icon name="warning" filled size={16} className="warn-ic" /><span><b>1 cell to read</b>, covering 1 row.</span></p>
        </div>
      ) : (
        <div className="m15-codes-box">
          <div className="m15-codes-sum" role="status">
            <p><b>{plural(CODES.length, 'value')}</b> in paired choice columns: <span className="m15-state applied"><Icon name="checkmark_circle" filled size={16} />{counts.accepted} accepted</span> <span className="m15-state proposed"><Icon name="lightbulb" size={16} />{counts.proposed} proposed</span> <span className="m15-state review"><Icon name="warning" filled size={16} />{counts.unresolved} unresolved</span></p>
            <p className="muted">Unresolved values make their rows Exceptions in that field only; the other fields still compare. Pairs are saved with the project's setup when you compare.</p>
            {proposed.length > 0 && <button type="button" className="btn" onClick={() => setDecided((d) => ({ ...d, ...Object.fromEntries(proposed.map((r) => [key(r), 'accepted'])) }))}><Icon name="checkmark_circle" size={16} />Accept all {proposed.length} proposed</button>}
          </div>
          {view === 'a' ? table(CODES, 'Value in the file') : (
            <>
              <div className="seg" role="tablist" aria-label="Codes or cells">
                <button type="button" role="tab" aria-selected={tab === 'codes'} data-on={tab === 'codes'} onClick={() => setTab('codes')}>Codes <span className="cnt">{CODES.filter((r) => !r.cell).length}</span></button>
                <button type="button" role="tab" aria-selected={tab === 'cells'} data-on={tab === 'cells'} onClick={() => setTab('cells')}>Cells to read <span className="cnt">{CODES.filter((r) => r.cell).length}</span></button>
              </div>
              <div role="tabpanel" aria-label={tab === 'codes' ? 'Codes' : 'Cells to read'}>{tab === 'codes' ? table(CODES.filter((r) => !r.cell), 'Code') : table(CODES.filter((r) => r.cell), 'Cell')}</div>
            </>
          )}
        </div>
      )}
    </Scene>
  );
}

// 6 · How the counts add up: file rows, Customer IDs, query items and the rows of the list, in one place.
function CountScene({ view, setView }: { view: View; setView: (v: View) => void }) {
  const ledger = (
    <div className="m15-ledger" role="table" aria-label="Rows (example)">
      <div role="row" className="m15-lrow head"><span role="columnheader">Customer ID</span><span role="columnheader">Requirement</span><span role="columnheader">Status</span><span role="columnheader">TFS</span></div>
      <div role="row" className="m15-lrow"><span role="cell" className="mono">S-6</span><span role="cell">The unit shall limit the output rate.</span><span role="cell"><StatusPill status="customer" /></span><span role="cell" className="missing">{view === 'now' ? 'Not in TFS' : 'Not in the selected query'}</span></div>
      <div role="row" className="m15-lrow"><span role="cell" className="mono">S-2</span><span role="cell">The unit shall show its status on the panel.</span><span role="cell"><StatusPill status="matches" /></span><span role="cell" className="mono">61002</span></div>
    </div>
  );
  return (
    <Scene n={6} title="Results: how the counts add up" view={view} setView={setView} variants={{ a: 'an accounting under the summary', b: 'three steps in one line' }} purpose={[
      'Now: "62 rows" on the file side and "57 items" on the TFS side, and the list holds 68 rows; the sentence under the beam explains sides but not the units.',
      'Proposed: each number says its unit (file rows, Customer IDs, work items, rows in the list), and the path from one to the next is written out: rows without an ID, an ID used twice, items without a Customer ID.',
      'A: a small two-column accounting, always visible under the summary. B: the same three steps on one line, with the details one click away.',
      'The Requirement column shows the file\'s requirement text on Customer only rows (Phase A), and "Not in the selected query" instead of "Not in TFS".',
    ]}>
      <div className="results m15-results">
        <section className="summary" aria-label="Summary">
          <div className="src"><span className="k"><Icon name="side-customer" size={16} />Customer file</span><span className="v">62</span><span className="s">rows · sample-multi.xlsx</span></div>
          <div className="src tfs"><span className="k"><Icon name="side-tfs" size={16} />TFS query</span><span className="v">{view === 'now' ? 57 : 58}</span><span className="s">{view === 'now' ? 'items' : 'work items'} · Sample verification matrix rev C</span></div>
        </section>
        {view === 'now' && <p className="counts-line note">68 rows: 50 on both sides, 11 only in the customer file (8 Customer only, 3 exceptions), 7 only in TFS.</p>}
        {view === 'a' && (
          <dl className="m15-acct" aria-label="How the counts add up">
            <div><dt>Customer file</dt><dd><b>62 rows</b> → <b>58 Customer IDs</b> <span className="muted">(2 rows without an ID, 1 ID on 2 rows: 3 Exceptions)</span></dd></div>
            <div><dt>TFS query</dt><dd><b>58 work items</b> → <b>57 Customer IDs</b> <span className="muted">(1 item without a Customer ID: a run note, not a row)</span></dd></div>
            <div><dt>Matched</dt><dd><b>50 IDs</b> on both sides: 43 Matches, 4 Differs, 3 Exceptions</dd></div>
            <div><dt>One side</dt><dd><b>8</b> Customer only (not in the selected query), <b>7</b> TFS only</dd></div>
            <div className="total"><dt>In the list</dt><dd><b>68 rows</b> = 50 + 8 + 7 + 3</dd></div>
          </dl>
        )}
        {view === 'b' && (
          <div className="m15-flow">
            <p><b>62</b> file rows → <b>58</b> Customer IDs · <b>58</b> work items → <b>57</b> Customer IDs · <b>68</b> rows in the list</p>
            <details><summary>How these add up</summary>
              <ul><li>2 file rows have no Customer ID and 1 ID is on 2 rows: 3 Exception rows.</li><li>1 work item has no Customer ID: a run note, not a row.</li><li>50 IDs are on both sides (43 Matches, 4 Differs, 3 Exceptions); 8 are only in the file (not in the selected query); 7 only in the query.</li><li>50 + 8 + 7 + 3 = 68.</li></ul>
            </details>
          </div>
        )}
        {ledger}
      </div>
    </Scene>
  );
}

export function App() {
  const params = new URLSearchParams(location.search);
  const start = (params.get('v') as View) || 'a';
  const [theme, setTheme] = useState<ThemeChoice>((params.get('t') as ThemeChoice) || '');
  useTheme(theme);
  const [views, setViews] = useState<View[]>(() => Array(6).fill(start));
  const set = (i: number) => (v: View) => setViews((x) => x.map((y, j) => (j === i ? v : y)));
  const all = (v: View) => setViews(Array(6).fill(v));
  return (
    <MotionRoot>
      <ToastProvider>
        <div className="vcrm fx m9 m14 m15">
          <div className="mock" role="region" aria-label="Mockup controls">
            <strong>Mockup M15, not the product.</strong>
            <label htmlFor="m-all">Show every scene as <select id="m-all" onChange={(e) => all(e.target.value as View)} defaultValue={start}><option value="now">Now (0.1.1)</option><option value="a">A</option><option value="b">B</option></select></label>
            <label htmlFor="m-theme">Theme <select id="m-theme" value={theme} onChange={(e) => setTheme(e.target.value as ThemeChoice)}><option value="">Follow system</option><option value="light">Light</option><option value="dark">Dark</option></select></label>
            <span>Example data only: invented names and codes.</span>
          </div>
          <main className="m14-main">
            <h1 className="m14-h1">Fix spec on 0.1.1: the visual part</h1>
            <QueryScene view={views[0] === 'b' ? 'a' : views[0]} setView={set(0)} />
            <CardScene view={views[1]} setView={set(1)} />
            <SheetScene key={`s${views[2]}`} view={views[2]} setView={set(2)} />
            <AiScene view={views[3]} setView={set(3)} />
            <CodeScene key={`c${views[4]}`} view={views[4]} setView={set(4)} />
            <CountScene view={views[5]} setView={set(5)} />
          </main>
        </div>
      </ToastProvider>
    </MotionRoot>
  );
}
