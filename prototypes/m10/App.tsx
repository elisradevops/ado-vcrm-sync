// Mockup M10: iconography (owner, 2026-12-08, DEC-095: "too much text, no visuals"). The pages are the product as built
// after G-037 (Help panel, info marks, visible AI). Three levels of icon use, plus today's page without icons:
// - A, actions and states: icons on buttons, the AI chip, Help, info marks, step states, warnings.
// - B, A plus guidance: an icon per setup step, the file's type and source, empty and waiting states, the dictionary.
// - C, B plus visual comparison: the five status shapes and the Customer and TFS side marks through the summary, the
//   filters, the table and the details panel.
// Icons: Microsoft Fluent (MIT) as copied, and our own drawn on Fluent's grid (icons/SOURCE.md). Example data (Falcon).
import { useState } from 'react';
import { BrandMark } from '../../web/src/brand/BrandMark';
import { useTheme, type ThemeChoice } from '../common/useTheme';
import { Icon, iconSource, type IconName } from './Icon';

type Level = 0 | 1 | 2 | 3;
type Where = 'standalone' | 'ado';
type Screen = 'sheet' | 'before' | 'after' | 'results';
const LEVELS: Record<string, string> = { '0': 'Today: no icons', '1': 'A · Actions and states', '2': 'B · A plus guidance', '3': 'C · B plus status shapes and sides' };
const SCREENS: Record<Screen, string> = { sheet: 'The icon set', before: 'Setup: before the file', after: 'Setup: after reading', results: 'Results and details' };
const MODEL = 'claude-sonnet';

type Status = 'matches' | 'differs' | 'customer' | 'tfs' | 'exception';
const LABEL: Record<Status, string> = { matches: 'Matches', differs: 'Differs', customer: 'Customer only', tfs: 'TFS only', exception: 'Exception' };
const SHAPE: Record<Status, IconName> = { matches: 'status-matches', differs: 'status-differs', customer: 'status-customer', tfs: 'status-tfs', exception: 'status-exception' };
const TIPS: Record<Status, string> = {
  matches: 'On both sides, every compared field the same.',
  differs: 'On both sides, at least one field different.',
  customer: 'In the customer file, with no work item for its Customer ID.',
  tfs: 'A work item in the query whose Customer ID is not in the file.',
  exception: 'Not compared cleanly: no Customer ID, a Customer ID used twice, or a value the dictionary does not cover.',
};
const COUNTS: Record<Status, number> = { customer: 3, differs: 5, exception: 4, matches: 16, tfs: 3 };

interface Ctx { lv: Level }

export function App() {
  const params = new URLSearchParams(location.search);
  const [lv, setLv] = useState<Level>(Number(params.get('l') ?? 2) as Level);
  const [where, setWhere] = useState<Where>(params.get('w') === 'ado' ? 'ado' : 'standalone');
  const [screen, setScreen] = useState<Screen>((params.get('s') as Screen) || 'results');
  const [theme, setTheme] = useState<ThemeChoice>((params.get('t') as ThemeChoice) || '');
  useTheme(theme);
  const ctx: Ctx = { lv };
  // The icon sheet has no controls, so its scroll area takes keyboard focus itself (axe scrollable-region-focusable).
  const scrollProps = screen === 'sheet' ? { tabIndex: 0 } : {};
  const page = screen === 'sheet' ? <Sheet /> : screen === 'results' ? <Results ctx={ctx} /> : <Setup ctx={ctx} screen={screen} />;
  const help = <button type="button" className={`btn small m9-helpbtn m10-iconbtn ${where === 'standalone' ? 'on-bar' : ''}`}>{lv > 0 && <Icon name="question_circle" />}Help</button>;
  const chip = <button type="button" className={`m9-aichip ${where === 'standalone' ? 'on-bar' : ''}`} aria-label={`AI · ${MODEL}. Open AI settings`}>{lv > 0 ? <Icon name="ai-read" size={16} /> : <span className="m9-aiok" aria-hidden="true">✓</span>}AI · {MODEL}</button>;

  return (
    <div className={`vcrm fx m9 m10 ${lv >= 2 ? 'lv2' : ''} ${where === 'ado' ? 'm9-ado' : ''}`}>
      <div className="mock" role="region" aria-label="Mockup controls">
        <strong>Mockup M10, not the product.</strong>
        <label htmlFor="m-lv">Icons <select id="m-lv" value={lv} onChange={(e) => setLv(Number(e.target.value) as Level)}>{Object.entries(LEVELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
        <label htmlFor="m-screen">Screen <select id="m-screen" value={screen} onChange={(e) => setScreen(e.target.value as Screen)}>{Object.entries(SCREENS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
        <label htmlFor="m-where">Where <select id="m-where" value={where} onChange={(e) => setWhere(e.target.value as Where)}><option value="standalone">Standalone</option><option value="ado">Inside ADO (approximation)</option></select></label>
        <label htmlFor="m-theme">Theme <select id="m-theme" value={theme} onChange={(e) => setTheme(e.target.value as ThemeChoice)}><option value="">Follow system</option><option value="light">Light</option><option value="dark">Dark</option></select></label>
      </div>
      {where === 'standalone' ? (
        <>
          <header className="brandbar" aria-label="VCRM Sync">
            <span className="brand"><BrandMark size={28} /><span className="word">VCRM <b>Sync</b></span></span>
            <span className="org">tfs.example.local/DefaultCollection</span>
            <label className="proj" htmlFor="project-choice"><span className="sr">Project</span><select id="project-choice" defaultValue="Falcon"><option>Falcon</option></select></label>
            <span className="spacer" />
            {chip}{help}
            <span className="signed">Signed in · 30 days</span>
            <span className="avatar" aria-hidden="true" style={{ display: 'grid', placeItems: 'center' }}>EZ</span>
          </header>
          <div className="scroll" {...scrollProps}>{page}</div>
        </>
      ) : (
        <>
          <div className="m9-adohead" aria-hidden="true"><span className="m9-adologo" /><b>Azure DevOps</b><span>DefaultCollection / Falcon / Boards / VCRM Sync</span><span className="spacer" /><span className="m9-adosearch">Search</span><span className="m9-adoavatar" /></div>
          <div className="m9-adobody">
            <nav className="m9-adonav" aria-label="ADO navigation (mock)">{['Overview', 'Boards', 'Work items', 'Backlogs', 'Queries', 'VCRM Sync', 'Repos', 'Pipelines', 'Test Plans'].map((t) => <span key={t} className={t === 'VCRM Sync' ? 'on' : ''}>{t}</span>)}</nav>
            <div className="m9-adomain">
              <header className="titlerow" aria-label="VCRM Sync">
                <BrandMark size={20} /><b>VCRM Sync</b><span className="muted">Compare a customer VCRM with a TFS query</span>
                <span className="spacer" />{chip}{help}
              </header>
              <div className="scroll" {...scrollProps}>{page}</div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

/** An info mark: today the letter i in a ring; with icons, Fluent's info icon. Opens its guide topic. */
function Info({ ctx, topic, tip }: { ctx: Ctx; topic: string; tip: string }) {
  return (
    <Tip text={tip}>
      <button type="button" className={ctx.lv > 0 ? 'm10-info' : 'm9-info'} aria-label={`Help: ${topic}`}>{ctx.lv > 0 ? <Icon name="info" /> : 'i'}</button>
    </Tip>
  );
}

function Tip({ text, children }: { text: string; children: React.ReactNode }) {
  const [hidden, setHidden] = useState(false);
  return (
    <span className={`m9-tipwrap ${hidden ? 'm9-tip-hidden' : ''}`} onMouseLeave={() => setHidden(false)} onBlur={() => setHidden(false)} onKeyDown={(e) => e.key === 'Escape' && setHidden(true)}>
      {children}<span role="tooltip" className="m9-tip" aria-hidden="true">{text}</span>
    </span>
  );
}

/** A button that may carry an icon from level `from` on. */
function Btn({ ctx, icon, from = 1, kind = '', children, small }: { ctx: Ctx; icon: IconName; from?: Level; kind?: string; children: React.ReactNode; small?: boolean }) {
  return <button type="button" className={`btn ${small ? 'small' : ''} ${kind} m10-iconbtn`}>{ctx.lv >= from && <Icon name={icon} size={small ? 16 : 20} />}{children}</button>;
}

/** The mark before a step's title: today a tick, a ! or the number; with icons, Fluent's checkmark and warning. */
function StepMark({ ctx, state, n }: { ctx: Ctx; state: 'done' | 'attention' | 'todo'; n: number }) {
  if (ctx.lv === 0 || state === 'todo') return state === 'done' ? <span className="m9-tick" aria-hidden="true">✓</span> : <span className={`m9-n ${state === 'attention' ? 'warn' : ''}`} aria-hidden="true">{state === 'attention' ? '!' : n}</span>;
  return state === 'done' ? <Icon name="checkmark_circle" filled size={24} className="m10-done" /> : <Icon name="warning" filled size={24} className="m10-warn" />;
}

/** The step's own icon (B and C). */
function StepIcon({ ctx, name }: { ctx: Ctx; name: IconName }) {
  return ctx.lv >= 2 ? <Icon name={name} className="m10-stepicon" /> : null;
}

function StatusIcon({ ctx, s, filled, size = 16 }: { ctx: Ctx; s: Status; filled?: boolean; size?: 16 | 20 }) {
  return ctx.lv >= 3 ? <Icon name={SHAPE[s]} filled={filled} size={size} /> : null;
}

// ---- Setup ----
const PAIRS = [
  { header: 'Title', field: 'Title', why: 'Same name as the field.' },
  { header: 'Requirement', field: 'Description', why: 'Long requirement text, like the Description.' },
  { header: 'Verification Method', field: 'Verification Method', why: 'Codes A, I, D and T.' },
  { header: 'Test Phase', field: 'Test Phase', why: 'Same name as the field.' },
  { header: 'Verification Level', field: 'Verification Level', why: 'Values System, Subsystem and Unit.' },
];

function Setup({ ctx, screen }: { ctx: Ctx; screen: 'before' | 'after' }) {
  const { lv } = ctx;
  const hasFile = screen === 'after';
  return (
    <main className="setup m9-setup">
      <div className="m9-head">
        <h1>Compare a customer VCRM with TFS</h1>
        <p className="muted">See what matches, what changed, and what is only on one side. TFS changes only if you choose to update it.</p>
      </div>
      <section className="m9-card" aria-labelledby="q-title">
        <div className="m10-stephead">
          <StepMark ctx={ctx} state="done" n={1} /><StepIcon ctx={ctx} name="text_bullet_list_tree" />
          <h2 id="q-title">TFS query</h2><Info ctx={ctx} topic="The TFS query" tip="The work items it returns are compared; its columns are the fields compared." />
          <span className="spacer" /><Btn ctx={ctx} icon="edit" small>Change</Btn>
        </div>
        <p className="m10-indent"><b>VCRM Falcon</b> · 28 work items · matched on <b>Customer ID</b></p>
      </section>
      <section className="m9-card" aria-labelledby="f-title">
        <div className="m10-stephead">
          <StepMark ctx={ctx} state={hasFile ? 'done' : 'todo'} n={2} /><StepIcon ctx={ctx} name="vcrm-file" />
          <h2 id="f-title">Customer file</h2><Info ctx={ctx} topic="The customer file" tip="An Excel workbook or CSV, read in this browser." />
          <span className="spacer" />{hasFile && <Btn ctx={ctx} icon="edit" small>Change</Btn>}
        </div>
        {hasFile ? (
          <p className="m10-indent m10-line">{lv >= 2 && <span className="m10-filechip"><Icon name="document_table" size={16} />XLSX</span>}<b>falcon-rev-c.xlsx</b> · 33 rows on sheet VCRM, 29 requirement rows below the header</p>
        ) : (
          <div className="m10-indent m10-stack">
            <div className="seg" role="group" aria-label="Where the file comes from">
              <button type="button" aria-pressed="true" className="m10-iconbtn">{lv >= 2 && <Icon name="arrow_upload" size={16} filled />}Upload</button>
              <button type="button" aria-pressed="false" className="m10-iconbtn">{lv >= 2 && <Icon name="cloud" size={16} />}SharePoint / OneDrive</button>
            </div>
            <div className={`drop ${lv >= 2 ? 'm10-drop' : ''}`}>
              {lv >= 2 && <Icon name="vcrm-file" size={48} className="m10-dropicon" />}
              <b>Drop the VCRM workbook here or <span className="m9-linkish">choose a file</span></b>
              <span className="note">Excel workbook (.xlsx, .xls) or CSV. It is read in this browser and not uploaded anywhere.</span>
            </div>
            <p className="note m9-ai-note m10-hang">{lv >= 1 && <Icon name="ai-read" size={16} className="m10-accent" />}<span><b>AI reads new layouts.</b> When you add a file whose layout Falcon has not seen, {MODEL} reads its top rows (down to 10 below the header). The rest stays in this browser. <button type="button" className="m9-linkbtn">How AI helps</button></span></p>
          </div>
        )}
      </section>
      {hasFile && (
        <section className="m9-card" aria-labelledby="r-title">
          <div className="m10-stephead">
            <StepMark ctx={ctx} state="done" n={3} /><StepIcon ctx={ctx} name="column-pair" />
            <h2 id="r-title">How we read the file</h2><Info ctx={ctx} topic="How AI helps" tip="Which row holds the headers, which column is the Customer ID, and which column is which TFS field." />
          </div>
          <div className="m10-indent m10-stack">
            <div className="m10-aibox">
              <p className="m10-hang">{lv >= 1 && <Icon name="ai-read" size={20} className="m10-accent" />}<span>AI read the layout with <b>{MODEL}</b> in 14 s, checked against all 33 rows: header row 3, Customer ID in "Req ID", 5 column pairs. Check them below before you compare.</span></p>
              <details className="m9-details"><summary>What AI was sent</summary><p className="note">Rows 1 to 13 of sheet VCRM, the number of filled and distinct cells per column, and the names of the query's fields.</p></details>
              <div className="m9-row"><Btn ctx={ctx} icon="arrow_undo" small>Undo</Btn><Btn ctx={ctx} icon="arrow_clockwise" small>Read the layout again</Btn></div>
            </div>
            <table className="m9-pairs">
              <caption className="sr">Column pairs</caption>
              <thead><tr><th scope="col">{lv >= 3 && <Icon name="side-customer" size={16} className="m10-th" />}Customer column</th><th scope="col"><span className="sr">Paired with</span></th><th scope="col">{lv >= 3 && <Icon name="side-tfs" size={16} className="m10-th" />}TFS field</th><th scope="col">Paired by</th></tr></thead>
              <tbody>
                {PAIRS.map((p) => (
                  <tr key={p.header}>
                    <td>{p.header}</td>
                    <td className="muted" aria-hidden="true">{lv >= 1 ? <Icon name="arrow_right" size={16} /> : '→'}</td>
                    <td>{p.field}</td>
                    <td><Tip text={`AI's reason: ${p.why}`}><span className="m9-src ai m10-tag" tabIndex={0}>{lv >= 1 && <Icon name="ai-read" size={16} />}AI</span></Tip></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
      {hasFile && (
        <section className="m9-card" aria-labelledby="c-title">
          <div className="m10-stephead">
            <StepMark ctx={ctx} state="attention" n={4} /><StepIcon ctx={ctx} name="book_letter" />
            <h2 id="c-title">Customer codes</h2><Info ctx={ctx} topic="Customer codes and the dictionary" tip="Codes in the file paired with TFS values, saved per ADO project." />
            <span className="spacer" /><Btn ctx={ctx} icon="book_letter" from={2} small>Dictionary · 0 pairs</Btn>
          </div>
          <div className="m10-indent m10-stack">
            <p className="m10-hang">{lv >= 2 && <Icon name="lightbulb" size={16} className="m10-accent" />}<span>Likely TFS values for 6 codes, <b>suggested by matching rules</b> (not AI):</span></p>
            <ul className="m9-groups"><li><span className="m9-gfield">Verification Method</span>A → Analysis, I → Inspection, D → Demonstration, T → Test</li><li><span className="m9-gfield">Test Phase</span>QT → Qualification, ATP → Acceptance</li></ul>
            <div className="m9-row"><Btn ctx={ctx} icon="checkmark_circle" kind="primary">Accept 6 suggestions</Btn><span className="note">Sim has no likely value; you choose it after.</span></div>
          </div>
        </section>
      )}
      <div className="actionbar m9-actionbar">
        <span className="ready">{hasFile ? 'Next: check 6 suggested value pairs.' : 'Next: choose the customer file.'}</span>
        <button type="button" className="btn m10-iconbtn" disabled={!hasFile}>{lv >= 1 && <Icon name="arrow_swap" />}Compare 29 rows</button>
      </div>
    </main>
  );
}

// ---- Results ----
const ROWS: { id: string; title: string; status: Status; what: string; wi: string }[] = [
  { id: 'FAL-2.1', title: 'The system shall store the last 200 events in memory', status: 'differs', what: 'Description', wi: '51014' },
  { id: 'FAL-2.2', title: 'The system shall reject commands with an invalid checksum', status: 'differs', what: 'Verification Method', wi: '51015' },
  { id: 'FAL-3.1', title: 'The system shall report built-in test results to the operator', status: 'customer', what: '', wi: '' },
  { id: 'FAL-3.3', title: 'The system shall show the current mode on the display', status: 'tfs', what: '', wi: '51019' },
  { id: 'FAL-4.1', title: 'The system shall limit the update rate of the position output', status: 'exception', what: 'Value not in the dictionary: Sim', wi: '51021' },
  { id: 'FAL-1.1', title: 'The system shall start within 30 seconds of power on', status: 'matches', what: '', wi: '51001' },
  { id: 'FAL-1.2', title: 'The system shall keep its configuration after a power loss', status: 'matches', what: '', wi: '51002' },
];

function Pill({ ctx, s }: { ctx: Ctx; s: Status }) {
  return <Tip text={TIPS[s]}><span className={`pill ${s} m10-pill`} tabIndex={0}><StatusIcon ctx={ctx} s={s} />{LABEL[s]}</span></Tip>;
}

function Results({ ctx }: { ctx: Ctx }) {
  const { lv } = ctx;
  const order: Status[] = ['customer', 'differs', 'exception', 'matches', 'tfs'];
  return (
    <main className="results m9-results">
      <h1 className="sr">Comparison results</h1>
      <section className="summary" aria-label="Summary">
        <div className="src"><span className="k m10-line">{lv >= 3 && <Icon name="side-customer" size={16} />}Customer file</span><span className="v">29</span><span className="s">rows · falcon-rev-c.xlsx</span></div>
        <div className="src tfs"><span className="k m10-line">{lv >= 3 && <Icon name="side-tfs" size={16} />}TFS query</span><span className="v">27</span><span className="s">items · VCRM Falcon</span></div>
        <div className="sum-beam">
          <div className="beam" aria-hidden="true">{order.map((s) => <span key={s} className={{ customer: 'b-cust', differs: 'b-diff', exception: 'b-exc', matches: 'b-match', tfs: 'b-tfs' }[s]} style={{ flexGrow: COUNTS[s] }} />)}</div>
          <ul className="beam-legend" aria-label="Rows by status">{order.map((s) => <li key={s} className="m10-legend">{lv >= 3 ? <span className={`m10-st ${s}`}><Icon name={SHAPE[s]} size={16} /></span> : <i className={`k-${s}`} aria-hidden="true" />}{LABEL[s]} <b>{COUNTS[s]}</b></li>)}</ul>
          <p className="note m10-line">{lv >= 2 && <Icon name="save" size={16} />}Setup saved for Falcon</p>
        </div>
        <div className="sum-actions"><Btn ctx={ctx} icon="arrow_download" kind="primary">Export to Excel</Btn><Btn ctx={ctx} icon="arrow_sync">Update all 5 Differs in TFS…</Btn><Btn ctx={ctx} icon="edit">Change setup</Btn></div>
      </section>
      <p className="m9-counts note">31 rows: 24 on both sides, 4 only in the customer file (3 Customer only, 1 exception), 3 only in TFS. <Info ctx={ctx} topic="Why the numbers differ" tip="Why the file, query and All counts differ." /></p>
      <p className="note m10-line">{lv >= 1 ? <Icon name="warning" size={16} className="m10-warn" /> : null}1 work item in the query has no Customer ID and was not compared. Work item 51027.</p>
      <div className="m9-filters">
        <div className="seg" role="group" aria-label="Filter by status">
          <button type="button" aria-pressed="true">All <span className="cnt">31</span></button>
          {(['differs', 'customer', 'tfs', 'exception', 'matches'] as const).map((s) => <Tip key={s} text={TIPS[s]}><button type="button" aria-pressed="false" className={`${s} m10-iconbtn`}><StatusIcon ctx={ctx} s={s} />{LABEL[s]} <span className="cnt">{COUNTS[s]}</span></button></Tip>)}
        </div>
        <Info ctx={ctx} topic="What each status means" tip="What each status means." />
        <label className="m9-field m10-line" htmlFor="m10-changed">{lv >= 1 && <Icon name="filter" size={16} />}Changed field <select id="m10-changed"><option>Any changed field</option><option>Description</option><option>Test Phase</option></select></label>
        <span className="spacer" />
        <label className="m10-search" htmlFor="m10-search">{lv >= 1 && <Icon name="search" size={16} />}<span className="sr">Search</span><input id="m10-search" type="search" placeholder="Search ID or title" /></label>
      </div>
      <div className="m10-split">
        <div className="panel m9-table-wrap">
          <table className="m9-table">
            <thead><tr><th scope="col">Customer ID</th><th scope="col"><span className="m10-line">{lv >= 3 && <Icon name="side-customer" size={16} />}Requirement</span></th><th scope="col">Comparison</th><th scope="col"><span className="m10-line">{lv >= 3 && <Icon name="side-tfs" size={16} />}In TFS</span></th></tr></thead>
            <tbody>
              {ROWS.map((r, i) => (
                <tr key={r.id} className={i === 0 ? 'm10-sel' : ''} aria-selected={i === 0}>
                  <td className="mono">{r.id}</td>
                  <td><span className="m9-clip" title={r.title}>{r.title}</span></td>
                  <td><Pill ctx={ctx} s={r.status} /> {r.what && <span className="m9-clip muted" title={r.what}>{r.what}</span>}</td>
                  <td className="mono">{r.wi || <i className="muted">Not in TFS</i>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Details ctx={ctx} />
      </div>
    </main>
  );
}

function Details({ ctx }: { ctx: Ctx }) {
  const { lv } = ctx;
  const icon = (name: IconName, label: string, text: string) => lv >= 1
    ? <Tip text={label}><button type="button" className="m10-iconly" aria-label={label}><Icon name={name} /></button></Tip>
    : <button type="button" className="btn small">{text}</button>;
  return (
    <aside className="panel m10-details" aria-label="Details of FAL-2.1">
      <div className="m10-dhead">
        <div className="m10-line"><b className="mono">FAL-2.1</b><Pill ctx={ctx} s="differs" /></div>
        <span className="spacer" />
        {icon('copy', 'Copy the Customer ID', 'Copy ID')}{icon('open', 'Open work item 51014 in TFS', 'Open in TFS')}{icon('dismiss', 'Close the details', 'Close')}
      </div>
      <p className="note m10-line">{lv >= 2 && <Icon name="history" size={16} />}Work item 51014 · revision 7, 2026-11-30</p>
      <div className="m10-sides">
        <div className="m10-sidehead"><span className="m10-line">{lv >= 3 && <Icon name="side-customer" size={16} />}Customer file</span><span className="m10-line">{lv >= 3 && <Icon name="side-tfs" size={16} />}TFS</span></div>
        <div className="m10-field">
          <div className="m10-fname m10-line">{lv >= 3 && <span className="m10-st differs"><Icon name="status-differs" size={16} /></span>}Description <span className="muted">differs</span></div>
          <div className="m10-pair">
            <p>The system shall store the last <del>100</del> events in <del>non-volatile</del> memory.</p>
            <p>The system shall store the last <ins>200</ins> events in memory.</p>
          </div>
          <label className="m10-line note" htmlFor="take-desc"><input id="take-desc" type="checkbox" /> Take the customer's Description</label>
        </div>
        <div className="m10-field">
          <div className="m10-fname m10-line">{lv >= 3 && <span className="m10-st matches"><Icon name="status-matches" size={16} /></span>}Verification Method <span className="muted">same</span></div>
          <div className="m10-pair"><p>T</p><p>Test</p></div>
        </div>
      </div>
      <div className="m9-row"><Btn ctx={ctx} icon="arrow_sync" kind="primary" small>Update 1 field in TFS…</Btn></div>
    </aside>
  );
}

// ---- The icon set ----
const SET: { name: IconName; meaning: string; where: string; from: Level; reason: string }[] = [
  { name: 'status-matches', meaning: 'Matches', where: 'Pills, filters, legend, fields in details, Excel "="', from: 3, reason: 'A status must read without colour (R-25); "=" is the plainest sign for same.' },
  { name: 'status-differs', meaning: 'Differs', where: 'Same places; Excel "≠"', from: 3, reason: '"≠" is the counterpart of "=", so the pair is learnt as one.' },
  { name: 'status-customer', meaning: 'Customer only', where: 'Same places; Excel "◐"', from: 3, reason: 'Half filled on the left, as the customer side sits on the left everywhere (the pairing motif).' },
  { name: 'status-tfs', meaning: 'TFS only', where: 'Same places; Excel "◑"', from: 3, reason: 'The mirror of Customer only: the TFS side is on the right.' },
  { name: 'status-exception', meaning: 'Exception', where: 'Same places; Excel "!"', from: 3, reason: 'A diamond, so it is not mistaken for the app\'s own warnings (Fluent\'s triangle).' },
  { name: 'side-customer', meaning: 'The customer side', where: 'Summary, table and pairs headers, details panel', from: 3, reason: 'Names the left side of every pair at a glance (DESIGN.md identity motif).' },
  { name: 'side-tfs', meaning: 'The TFS side', where: 'Same places, on the right', from: 3, reason: 'A work-item card with ADO\'s colour bar: what TFS rows are.' },
  { name: 'vcrm-file', meaning: 'The customer\'s VCRM', where: 'File step, the empty drop zone', from: 2, reason: 'A verification matrix, not a generic Excel file: the thing the customer sends.' },
  { name: 'column-pair', meaning: 'Column paired with a field', where: '"How we read the file" step', from: 2, reason: 'The step\'s job in one picture: a column, an arrow, a field.' },
  { name: 'ai-read', meaning: 'AI reading the layout', where: 'AI chip, AI note and result, "AI" tags', from: 1, reason: 'Shows what AI does here (reads the sheet), instead of sparkles (R-04).' },
  { name: 'question_circle', meaning: 'Help', where: 'Header Help button', from: 1, reason: 'Fluent\'s and ADO\'s help glyph.' },
  { name: 'info', meaning: 'More about this', where: 'Info marks', from: 1, reason: 'Replaces the hand-made "i" ring with ADO\'s own.' },
  { name: 'checkmark_circle', meaning: 'Done / accept', where: 'Done steps, Accept suggestions', from: 1, reason: 'State of a step at a glance.' },
  { name: 'warning', meaning: 'Needs attention', where: 'Steps to check, the "no Customer ID" note', from: 1, reason: 'Fluent\'s warning, kept for the app\'s own warnings only.' },
  { name: 'edit', meaning: 'Change', where: 'Change on steps and setup', from: 1, reason: 'Standard edit glyph.' },
  { name: 'arrow_swap', meaning: 'Compare', where: 'Compare button', from: 1, reason: 'Two directions: the file and the query compared both ways.' },
  { name: 'arrow_download', meaning: 'Export', where: 'Export to Excel', from: 1, reason: 'A file comes down to you.' },
  { name: 'arrow_sync', meaning: 'Update TFS', where: 'Update buttons', from: 1, reason: 'Brings TFS in step with the file.' },
  { name: 'arrow_undo', meaning: 'Undo', where: 'AI result', from: 1, reason: 'Standard.' },
  { name: 'arrow_clockwise', meaning: 'Read again', where: 'AI result', from: 1, reason: 'Standard redo or refresh.' },
  { name: 'arrow_right', meaning: 'Paired with', where: 'Pairs table', from: 1, reason: 'Replaces the → character with a drawn arrow of the same weight.' },
  { name: 'filter', meaning: 'Filter', where: 'Changed field', from: 1, reason: 'Standard.' },
  { name: 'search', meaning: 'Search', where: 'Search box', from: 1, reason: 'Standard.' },
  { name: 'copy', meaning: 'Copy', where: 'Details: copy the Customer ID (icon only)', from: 1, reason: 'Small repeated control with a standard meaning (DEC-095).' },
  { name: 'open', meaning: 'Open in TFS', where: 'Details (icon only)', from: 1, reason: 'Same.' },
  { name: 'dismiss', meaning: 'Close', where: 'Details (icon only)', from: 1, reason: 'Same.' },
  { name: 'text_bullet_list_tree', meaning: 'The TFS query', where: 'Query step', from: 2, reason: 'A tree list, as ADO\'s tree queries.' },
  { name: 'book_letter', meaning: 'The dictionary', where: 'Codes step, Dictionary button', from: 2, reason: 'A book of terms: customer codes and their TFS values.' },
  { name: 'lightbulb', meaning: 'Suggested by rules', where: 'Code suggestions', from: 2, reason: 'A suggestion to accept, not a fact.' },
  { name: 'document_table', meaning: 'Excel or CSV file', where: 'File type chip', from: 2, reason: 'The file format, next to its name.' },
  { name: 'arrow_upload', meaning: 'Upload', where: 'File source', from: 2, reason: 'Standard.' },
  { name: 'cloud', meaning: 'SharePoint / OneDrive', where: 'File source', from: 2, reason: 'Files in the cloud.' },
  { name: 'save', meaning: 'Saved', where: '"Setup saved for Falcon"', from: 2, reason: 'Standard.' },
  { name: 'history', meaning: 'Revision', where: 'Details: the work item\'s revision', from: 2, reason: 'Standard.' },
];

function Sheet() {
  return (
    <main className="m10-sheet">
      <h1>The icon set (DEC-095)</h1>
      <p className="muted">Ours are drawn on Fluent's 20 px grid; Fluent's are Microsoft's, unchanged (MIT). Outline is the default; filled marks what is active or selected. Shown at 20 and 16 px.</p>
      <table className="m9-table">
        <caption className="sr">Icons, where they are used and why</caption>
        <thead><tr><th scope="col">Outline</th><th scope="col">Filled</th><th scope="col">16 px</th><th scope="col">Name</th><th scope="col">Means</th><th scope="col">Used in</th><th scope="col">From</th><th scope="col">Why this icon</th></tr></thead>
        <tbody>
          {SET.map((i) => (
            <tr key={i.name}>
              <td><Icon name={i.name} /></td><td><Icon name={i.name} filled /></td><td><Icon name={i.name} size={16} /></td>
              <td className="mono">{i.name}<br /><span className={`m10-srcbadge ${iconSource(i.name)}`}>{iconSource(i.name) === 'own' ? 'Ours' : 'Fluent'}</span></td>
              <td>{i.meaning}</td><td>{i.where}</td><td>{['', 'A', 'B', 'C'][i.from]}</td><td>{i.reason}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <h2>In the Excel report</h2>
      <p>The Status column starts with a text symbol of the same shape, in the status colour: <span className="m10-st matches">= Matches</span>, <span className="m10-st differs">≠ Differs</span>, <span className="m10-st customer">◐ Customer only</span>, <span className="m10-st tfs">◑ TFS only</span>, <span className="m10-st exception">! Exception</span>.</p>
    </main>
  );
}
