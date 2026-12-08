// Mockup M11: navigation (DEC-096; owner, 2026-12-08: "the navigating for new requests ... its not that straight
// forward"). The pages are the product as built after G-039 (icons, level C), with the proposed navigation added:
// - a "Setup › Results" trail on both pages;
// - "New comparison" on the results: keeps the query, column pairs and dictionary, asks for the next file;
// - out-of-date results after a setup change, marked on the results, the trail and the setup's back button;
// - the returning user's two choices, Continue or Start fresh;
// - a question before switching project with results on screen.
// Two variants where the layout is a real choice: where "New comparison" sits, and the shape of the returning-user
// choice. Example data (Falcon); the results table is shortened, as navigation is what is shown here.
import { useEffect, useRef, useState } from 'react';
import { BrandMark } from '../../web/src/brand/BrandMark';
import { Icon, type IconName } from '../../web/src/icons/Icon';
import { useTheme, type ThemeChoice } from '../common/useTheme';

type Where = 'standalone' | 'ado';
type Screen = 'results' | 'newfile' | 'stale' | 'setup-stale' | 'pickup' | 'switch';
type Variant = 'a' | 'b';
const SCREENS: Record<Screen, string> = {
  results: '1 Results',
  newfile: '2 After "New comparison"',
  stale: '3 Results out of date',
  'setup-stale': '3b Setup after a change',
  pickup: '4 Returning user',
  switch: '5 Switching project',
};
const SAVED = '2026-12-08 09:34';

type Status = 'matches' | 'differs' | 'customer' | 'tfs' | 'exception';
const LABEL: Record<Status, string> = { matches: 'Matches', differs: 'Differs', customer: 'Customer only', tfs: 'TFS only', exception: 'Exception' };
const SHAPE: Record<Status, IconName> = { matches: 'status-matches', differs: 'status-differs', customer: 'status-customer', tfs: 'status-tfs', exception: 'status-exception' };
const COUNTS: Record<Status, number> = { customer: 3, differs: 5, exception: 1, matches: 19, tfs: 3 };
const ROWS: { id: string; text: string; status: Status; wi?: number; note?: string }[] = [
  { id: 'FAL-1.1', text: 'The system shall record every fault with a time stamp', status: 'differs', wi: 51000, note: 'Verification Method' },
  { id: 'FAL-1.2', text: 'The system shall show the current mode on the main display', status: 'matches', wi: 51001 },
  { id: 'FAL-3.1', text: 'The system shall report built-in test results to the operator', status: 'customer' },
  { id: 'FAL-3.4', text: 'The system shall show the current mode on the main display', status: 'tfs', wi: 51020 },
  { id: 'FAL-5.2', text: 'The system shall log every operator command', status: 'differs', wi: 51025, note: 'Test Phase' },
];

export function App() {
  const params = new URLSearchParams(location.search);
  const [where, setWhere] = useState<Where>(params.get('w') === 'ado' ? 'ado' : 'standalone');
  const [screen, setScreen] = useState<Screen>((params.get('s') as Screen) || 'results');
  const [v, setV] = useState<Variant>(params.get('v') === 'b' ? 'b' : 'a');
  const [theme, setTheme] = useState<ThemeChoice>((params.get('t') as ThemeChoice) || '');
  useTheme(theme);
  const ado = where === 'ado';
  const variantLabel = screen === 'pickup' ? ['One card, two buttons', 'Two choices side by side'] : ['In the summary actions', 'Beside the trail'];
  const page =
    screen === 'newfile' ? <NewFile />
    : screen === 'setup-stale' ? <SetupStale />
    : screen === 'pickup' ? <Pickup v={v} project="Falcon" />
    : <Results v={v} stale={screen === 'stale'} />;

  return (
    <div className={`vcrm fx m9 m11 ${ado ? 'm9-ado in-ado' : ''}`}>
      <div className="mock" role="region" aria-label="Mockup controls">
        <strong>Mockup M11, not the product.</strong>
        <label htmlFor="m-screen">Screen <select id="m-screen" value={screen} onChange={(e) => setScreen(e.target.value as Screen)}>{Object.entries(SCREENS).map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select></label>
        <label htmlFor="m-v">Variant <select id="m-v" value={v} onChange={(e) => setV(e.target.value as Variant)}><option value="a">A · {variantLabel[0]}</option><option value="b">B · {variantLabel[1]}</option></select></label>
        <label htmlFor="m-where">Where <select id="m-where" value={where} onChange={(e) => setWhere(e.target.value as Where)}><option value="standalone">Standalone</option><option value="ado">Inside ADO (approximation)</option></select></label>
        <label htmlFor="m-theme">Theme <select id="m-theme" value={theme} onChange={(e) => setTheme(e.target.value as ThemeChoice)}><option value="">Follow system</option><option value="light">Light</option><option value="dark">Dark</option></select></label>
      </div>
      {!ado ? (
        <>
          <header className="brandbar" aria-label="VCRM Sync">
            <span className="brand"><BrandMark size={28} /><span className="word">VCRM <b>Sync</b></span></span>
            <span className="org">tfs.example.local/DefaultCollection</span>
            <label className="proj" htmlFor="project-choice"><span className="sr">Project</span><select id="project-choice" defaultValue="Falcon"><option>Falcon</option><option>Kestrel</option></select></label>
            <span className="spacer" />
            <span className="signed">Signed in · 30 days</span>
            <span className="avatar" aria-hidden="true" style={{ display: 'grid', placeItems: 'center' }}>EZ</span>
          </header>
          <div className="scroll">{page}</div>
          {screen === 'switch' && <SwitchProject />}
        </>
      ) : (
        <>
          <div className="m9-adohead" aria-hidden="true"><span className="m9-adologo" /><b>Azure DevOps</b><span>DefaultCollection / Falcon / Boards / VCRM Sync</span><span className="spacer" /><span className="m9-adosearch">Search</span><span className="m9-adoavatar" /></div>
          <div className="m9-adobody">
            <nav className="m9-adonav" aria-label="ADO navigation (mock)">{['Overview', 'Boards', 'Work items', 'Backlogs', 'Queries', 'VCRM Sync', 'Repos', 'Pipelines', 'Test Plans'].map((t) => <span key={t} className={t === 'VCRM Sync' ? 'on' : ''}>{t}</span>)}</nav>
            <div className="m9-adomain">
              <header className="titlerow" aria-label="VCRM Sync">
                <BrandMark size={20} /><b>VCRM Sync</b><span className="muted">Compare a customer VCRM with a TFS query</span>
              </header>
              <div className="scroll">{page}</div>
            </div>
          </div>
          {/* Inside ADO the project is ADO's own choice: leaving it is ADO's navigation, so no question from us. */}
          {screen === 'switch' && <p className="m11-mocknote">Inside ADO the project is changed in ADO's own menu, which reloads the hub; the browser's "leave this page?" question covers it.</p>}
        </>
      )}
    </div>
  );
}

/** Where you are: Setup › Results. Results can't be chosen before the first comparison; marked when out of date. */
function Trail({ at, results, action }: { at: 'setup' | 'results'; results: 'none' | 'current' | 'stale'; action?: React.ReactNode }) {
  return (
    <div className="m11-trailrow">
      <nav className="m11-trail" aria-label="Where you are">
        <ol>
          <li>{at === 'setup' ? <span aria-current="page">Setup</span> : <button type="button" className="link-btn">Setup</button>}</li>
          <li aria-hidden="true" className="sep">›</li>
          <li>
            {at === 'results' ? <span aria-current="page">Results</span>
              : results === 'none' ? <span className="off">Results<span className="sr"> (after the first comparison)</span></span>
              : <button type="button" className="link-btn">Results</button>}
            {results === 'stale' && <span className="m11-tag"><Icon name="history" size={16} />out of date</span>}
          </li>
        </ol>
      </nav>
      {action}
    </div>
  );
}

function Beam() {
  const order: Status[] = ['customer', 'differs', 'exception', 'matches', 'tfs'];
  const bg: Record<Status, string> = { customer: 'var(--bar-neutral)', differs: 'var(--differs)', exception: 'color-mix(in srgb, var(--warn-edge) 85%, var(--surface))', matches: 'var(--match)', tfs: 'var(--tfs-accent)' };
  return (
    <>
      <div className="beam" aria-hidden="true">{order.map((s) => <span key={s} style={{ flexGrow: COUNTS[s], background: bg[s] }} />)}</div>
      <ul className="beam-legend" aria-label="Rows by status">{order.map((s) => <li key={s}><span className={`st ${s}`}><Icon name={SHAPE[s]} size={16} /></span>{LABEL[s]} <b>{COUNTS[s]}</b></li>)}</ul>
    </>
  );
}

function Results({ v, stale }: { v: Variant; stale: boolean }) {
  const newBtn = <button type="button" className="btn"><Icon name="vcrm-file" />New comparison</button>;
  return (
    <main className="results">
      <h1 className="sr">Comparison results</h1>
      <Trail at="results" results={stale ? 'stale' : 'current'} action={v === 'b' ? newBtn : undefined} />
      <section className="summary" aria-label="Summary">
        <div className="src"><span className="k"><Icon name="side-customer" size={16} />Customer file</span><span className="v">29</span><span className="s">rows · falcon-rev-c.xlsx</span></div>
        <div className="src tfs"><span className="k"><Icon name="side-tfs" size={16} />TFS query</span><span className="v">28</span><span className="s">items · Shared Queries/VCRM Falcon</span></div>
        <div className="sum-beam"><Beam /><span className="s"><span id="save-note"><Icon name="save" size={16} />Setup saved for Falcon</span></span></div>
        <div className="sum-actions">
          {/* Out of date: Compare again is the one primary action, and nothing is written to TFS from the earlier setup (PF-04). */}
          <button type="button" className={stale ? 'btn' : 'btn primary'}><Icon name="arrow_download" />Export to Excel</button>
          <button type="button" className="btn" disabled={stale} title={stale ? 'Compare again first: these results are from the earlier setup' : undefined}><Icon name="arrow_sync" />{stale ? 'Compare again to update TFS' : 'Update all 5 Differs in TFS…'}</button>
          {v === 'a' && newBtn}
          <button type="button" className="btn"><Icon name="edit" />Change setup</button>
        </div>
      </section>
      {stale && (
        <p className="callout warn" role="status" id="stale-note">
          <Icon name="warning" filled size={16} />
          <span><b>The setup changed after this comparison:</b> the Test Phase column is now left out. These results are from 10:12, with the earlier setup.</span>
          <button type="button" className="btn small primary"><Icon name="arrow_swap" size={16} />Compare again</button>
        </p>
      )}
      <table className="m11-table">
        <caption className="sr">Requirements (shortened in this mockup)</caption>
        <thead><tr><th scope="col">Customer ID</th><th scope="col">Requirement</th><th scope="col">Comparison</th><th scope="col">In TFS</th></tr></thead>
        <tbody>
          {ROWS.map((r) => (
            <tr key={r.id}>
              <td className="mono">{r.id}</td>
              <td>{r.status === 'tfs' ? <i className="muted">Not in the customer file</i> : r.text}</td>
              <td><span className={`pill ${r.status}`}><Icon name={SHAPE[r.status]} size={16} />{LABEL[r.status]}</span>{r.note && <span className="muted"> {r.note}</span>}</td>
              <td>{r.wi ? <span className="mono">{r.wi}</span> : <i className="muted">Not in TFS</i>}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </main>
  );
}

function Head({ status }: { status?: React.ReactNode }) {
  return (
    <header className="steps-head">
      <h1>Compare a customer VCRM with TFS</h1>
      <p>See what matches, what changed, and what is only on one side. TFS changes only if you choose to update it.</p>
      <div className="head-status">{status}</div>
    </header>
  );
}

function Step({ n, icon, state, title, summary, action, children }: { n: number; icon: IconName; state: 'done' | 'attention' | 'todo'; title: string; summary?: React.ReactNode; action?: React.ReactNode; children?: React.ReactNode }) {
  const mark = state === 'done' ? <Icon name="checkmark_circle" filled size={24} /> : state === 'attention' ? <Icon name="warning" filled size={24} /> : String(n);
  const heading = <div className="step-title"><Icon name={icon} className="step-icon" /><h2>{title}</h2></div>;
  return (
    <li className={`step ${state}${summary ? ' step-summary' : ''}`}>
      <div className="step-mark" aria-hidden="true">{mark}</div>
      <div className="step-clip"><div className="step-body">
        {summary ? <div className="step-head">{heading}<button type="button" className="btn small"><Icon name="edit" size={16} />Change<span className="sr"> the {title.toLowerCase()}</span></button></div> : action ? <div className="step-head">{heading}{action}</div> : heading}
        {summary ?? children}
      </div></div>
    </li>
  );
}

const QueryDone = () => (
  <Step n={1} icon="text_bullet_list_tree" state="done" title="TFS query"
    summary={<p className="summary-line"><b>VCRM Falcon</b> · 28 work items · matched on <b>Customer ID</b></p>} />
);

const SourceSeg = () => (
  <div className="seg" role="group" aria-label="Where the customer file comes from">
    <button type="button" aria-pressed="true"><span className="fx-seg-bg" aria-hidden="true" /><Icon name="arrow_upload" size={16} filled /><span>Upload</span></button>
    <button type="button" aria-pressed="false"><Icon name="cloud" size={16} /><span>SharePoint / OneDrive</span></button>
  </div>
);

function FileOpen({ kept }: { kept?: boolean }) {
  return (
    <Step n={2} icon="vcrm-file" state="todo" title="Customer file" action={<SourceSeg />}>
      {kept && <p className="m11-was"><span>Last compared:</span><span className="file-chip"><Icon name="document_table" size={16} />XLSX</span><span><b>falcon-rev-c.xlsx</b>. Choose the next revision.</span></p>}
      <label className="drop drop-empty" htmlFor="vcrm-file">
        <input id="vcrm-file" className="sr" type="file" />
        <Icon name="vcrm-file" size={48} className="drop-ic" />
        <b>Drop the VCRM workbook here or <u>choose a file</u></b>
        <span>Excel workbook (.xlsx, .xls) or CSV. It is read in this browser and not uploaded anywhere.</span>
      </label>
    </Step>
  );
}

/** Screen 2: after "New comparison". What is kept, said once; the file step open; a way back. */
function NewFile() {
  return (
    <main className="steps">
      <Trail at="setup" results="current" />
      <Head />
      <section className="m11-kept" aria-labelledby="kept-title">
        <div>
          <h2 id="kept-title"><Icon name="vcrm-file" />New comparison</h2>
          <p>Kept from the last one: the query <b>VCRM Falcon</b>, <b>5 column pairs</b> and the <b>dictionary</b> (6 value pairs). Choose the customer file to compare.</p>
        </div>
        <button type="button" className="btn">Keep the current results</button>
      </section>
      <ol className="step-list">
        <QueryDone />
        <FileOpen kept />
      </ol>
      <div className="actionbar">
        <span className="ready" role="status">Next: choose the customer file.</span>
        <button type="button" className="btn primary" disabled><Icon name="arrow_swap" />Compare</button>
      </div>
    </main>
  );
}

/** Screen 3b: the setup after a change that keeps the same file: the earlier results are still there, marked. */
function SetupStale() {
  return (
    <main className="steps">
      <Trail at="setup" results="stale" />
      <Head />
      <ol className="step-list">
        <QueryDone />
        <Step n={2} icon="vcrm-file" state="done" title="Customer file"
          summary={<p className="summary-line"><span className="file-chip"><Icon name="document_table" size={16} />XLSX</span><b>falcon-rev-c.xlsx</b> · 33 rows on sheet VCRM, 29 requirement rows below the header</p>} />
        <Step n={3} icon="column-pair" state="done" title="How we read the file"
          summary={<p className="summary-line">Headers on row <b>3</b>, Customer ID in <b>Req ID</b>, <b>4 of 5</b> columns paired with TFS fields. <span className="m11-changed">Changed: Test Phase left out</span></p>} />
      </ol>
      <div className="actionbar">
        <span className="ready" role="status"><b>The setup changed</b> after the last comparison. Compare again to see results for it.</span>
        <button type="button" className="btn"><Icon name="history" />Back to the earlier results</button>
        <button type="button" className="btn primary"><Icon name="arrow_swap" />Compare 29 rows</button>
      </div>
    </main>
  );
}

/** Screen 4: the returning user. Two clear starts; the steps appear once one is chosen. */
function Pickup({ v, project }: { v: Variant; project: string }) {
  return (
    <main className="steps">
      <Trail at="setup" results="none" />
      <Head />
      {v === 'a' ? (
        <section className="pickup m11-pickup" aria-labelledby="pickup-title">
          <div>
            <h2 id="pickup-title">Pick up where you left off</h2>
            <p className="muted">Last setup in {project}: <b>VCRM Falcon</b>, saved {SAVED}.</p>
            <ul className="m11-keeps" aria-label="What Continue brings back">
              <li><Icon name="text_bullet_list_tree" size={16} />Query VCRM Falcon</li>
              <li><Icon name="column-pair" size={16} />5 column pairs</li>
              <li><Icon name="book_letter" size={16} />Dictionary, 6 pairs</li>
            </ul>
            <p className="note">Then add the new customer file. Start fresh keeps {project}'s dictionary and deletes nothing.</p>
          </div>
          <div className="m11-pickup-actions">
            <button type="button" className="btn">Start fresh</button>
            <button type="button" className="btn primary">Continue with VCRM Falcon</button>
          </div>
        </section>
      ) : (
        <section className="m11-choose" aria-labelledby="choose-title">
          <h2 id="choose-title">How do you want to start?</h2>
          <div className="m11-options">
            <button type="button" className="m11-option primary-option">
              <span className="m11-opt-title"><Icon name="history" />Continue with VCRM Falcon</span>
              <span className="muted">Last setup in {project}, saved {SAVED}.</span>
              <span className="m11-keeps-inline"><Icon name="text_bullet_list_tree" size={16} />The query <Icon name="column-pair" size={16} />5 column pairs <Icon name="book_letter" size={16} />Dictionary, 6 pairs</span>
              <span className="note">Then add the new customer file.</span>
            </button>
            <button type="button" className="m11-option">
              <span className="m11-opt-title"><Icon name="vcrm-file" />Start fresh</span>
              <span className="muted">Choose any query and file.</span>
              <span className="note">{project}'s dictionary still applies. The saved setup is kept.</span>
            </button>
          </div>
        </section>
      )}
    </main>
  );
}

/** Screen 5: standalone, switching project while results are on screen. */
function SwitchProject() {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
  }, []);
  return (
    <dialog ref={ref} className="confirm-dialog" aria-labelledby="switch-title">
      <h2 id="switch-title">Switch to Kestrel?</h2>
      <p>The results for Falcon are cleared. Falcon's setup is saved, so Continue brings it back next time.</p>
      <div className="confirm-actions">
        <button type="button" className="btn" autoFocus>Stay in Falcon</button>
        <button type="button" className="btn primary">Switch project</button>
      </div>
    </dialog>
  );
}
