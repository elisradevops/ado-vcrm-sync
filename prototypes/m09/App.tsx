// Mockup M09: help and AI made visible (owner, 2026-12-08, DEC-094). Three
// directions for the help, one AI treatment shared by all three:
// - A, DocGen-style: a round guide button in the corner opens the guide for
//   this screen (as docgen-frontend's MainTabs guide button).
// - B, help that fits ADO: a Help button in the header (the title row inside
//   ADO) opens the same guide as a side panel; an info mark next to each term
//   opens its topic.
// - C, first-use tour: four steps on the first visit, then the Help button.
// AI: the model in use is always in view (a chip that opens AI settings);
// what AI reads is said before it runs; reading shows its stages; each column
// pair says where it came from (AI, saved, you); code suggestions say they
// come from matching rules, not AI. Inside ADO the page wears ADO's blue,
// font and flat panels (DEC-094). Example data (Falcon); nothing is read.
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { BrandMark } from '../../web/src/brand/BrandMark';
import { useTheme, type ThemeChoice } from '../common/useTheme';

type Dir = 'A' | 'B' | 'C';
type Where = 'standalone' | 'ado';
type Screen = 'before' | 'reading' | 'after' | 'results';
type Ai = 'on' | 'off' | 'none';
const DIRS: Record<Dir, string> = { A: 'A · Guide button (DocGen)', B: 'B · Help panel and info marks', C: 'C · First-use tour' };
const SCREENS: Record<Screen, string> = { before: 'Setup: before the file', reading: 'Setup: AI reading the file', after: 'Setup: after reading', results: 'Results' };
const AIS: Record<Ai, string> = { on: 'Set up', off: 'Not set up', none: 'Not on this server' };
const MODEL = 'claude-sonnet';
const MODELS = ['claude-sonnet', 'claude-haiku', 'gpt-4.1'];

// The guide's topics, by screen. Written from what the product does today.
interface Topic { id: string; title: string; body: React.ReactNode }
const SETUP_TOPICS: Topic[] = [
  { id: 'what', title: 'What VCRM Sync does', body: <><p>It compares the requirements in a customer VCRM with the work items a TFS query returns, matched on the Customer ID.</p><p>You see what matches, what differs and what is only on one side. TFS changes only when you choose Update and confirm.</p></> },
  { id: 'query', title: 'The TFS query', body: <><p>Pick any saved query: flat, tree or direct links. The work items it returns are compared, and <b>its columns are the fields compared</b>. To compare another field, add it as a column to the query in ADO.</p><p>The Customer ID field is found by itself; change it under Query details if the project uses another one.</p></> },
  { id: 'file', title: 'The customer file', body: <><p>An Excel workbook (.xlsx, .xls) or a CSV, uploaded or picked from SharePoint or OneDrive. It is read in this browser.</p><p>Hidden rows are compared; a formula with no saved value is not, and both are listed under File details.</p></> },
  { id: 'ai', title: 'How AI helps, and what it sees', body: <><p>When a file has a layout the project has not seen, AI reads it: which row holds the headers, which column is the Customer ID, and which column goes with which TFS field.</p><p><b>AI gets the header rows and 10 sample rows</b>, sent with your own Open WebUI key to the model you chose. The rest of the file stays in this browser.</p><p>The app checks AI's answer against the whole sheet and drops what does not hold. Every pair it made is marked <span className="m9-src ai">AI</span>, and you confirm them before you compare.</p><p>The model and the key are in AI settings (the AI chip at the top).</p></> },
  { id: 'codes', title: 'Customer codes and the dictionary', body: <><p>Customers write codes such as A, T or QT where TFS has Analysis, Test or Qualification. The dictionary pairs each code with a TFS value, per ADO project.</p><p>Likely pairs are suggested by <b>matching rules</b>, not AI: a code that starts a value, or whose letters appear in it in order. You accept them; nothing is applied by itself.</p></> },
  { id: 'saved', title: 'What is saved', body: <p>After a comparison, the query, the column pairs, the value pairs and this file's layout are saved for the ADO project. The next file with the same layout opens ready to compare, without AI.</p> },
];
const RESULT_TOPICS: Topic[] = [
  { id: 'status', title: 'What each status means', body: <dl className="m9-dl"><dt><span className="pill matches">Matches</span></dt><dd>On both sides, every compared field the same.</dd><dt><span className="pill differs">Differs</span></dt><dd>On both sides, at least one field different. The fields are named in the row.</dd><dt><span className="pill customer">Customer only</span></dt><dd>In the customer file, with no work item for its Customer ID.</dd><dt><span className="pill tfs">TFS only</span></dt><dd>A work item in the query whose Customer ID is not in the file.</dd><dt><span className="pill exception">Exception</span></dt><dd>Could not be compared cleanly: no Customer ID, a Customer ID used twice, or a value the dictionary does not cover.</dd></dl> },
  { id: 'counts', title: 'Why the numbers differ', body: <><p>The file count is the rows below the header. The query count is work items with a Customer ID; one without is listed above the table and not compared.</p><p><b>All</b> counts each Customer ID once: in both, Customer only, TFS only, plus customer rows with no Customer ID.</p></> },
  { id: 'bar', title: 'The summary bar', body: <p>One segment per status, in the order Customer only, Differs, Exception, Matches, TFS only; the legend under it names each one. Grey is the customer side, blue the TFS side, red Differs, amber Exception, green Matches.</p> },
  { id: 'field', title: 'Changed field', body: <p>Shows only the rows where the chosen field differs, for example only Test Phase changes. Export then writes just those rows.</p> },
  { id: 'update', title: 'Updating TFS', body: <p>From a Differs row, tick the fields to take from the customer file and choose Update. You confirm first; the write checks the work item has not changed since you compared, and adds a history note naming the file.</p> },
  { id: 'export', title: 'Export to Excel', body: <p>Writes the rows shown (all, or the filtered ones) to a workbook with the summary, the differences, the one-side rows and the exceptions.</p> },
];

export function App() {
  const params = new URLSearchParams(location.search);
  const [dir, setDir] = useState<Dir>((params.get('d') as Dir) || 'B');
  const [where, setWhere] = useState<Where>(params.get('w') === 'ado' ? 'ado' : 'standalone');
  const [screen, setScreen] = useState<Screen>((params.get('s') as Screen) || 'after');
  const [ai, setAi] = useState<Ai>((params.get('ai') as Ai) || 'on');
  const [theme, setTheme] = useState<ThemeChoice>((params.get('t') as ThemeChoice) || '');
  useTheme(theme);
  const [help, setHelp] = useState<string | null>(null); // null closed, '' open at the top, or a topic id
  const [tour, setTour] = useState(dir === 'C' && params.get('tour') !== '0' ? 0 : -1);
  const [aiOpen, setAiOpen] = useState(false);
  const [model, setModel] = useState(MODEL);
  const firstDir = useRef(true);
  useEffect(() => { if (firstDir.current) { firstDir.current = false; return; } setHelp(null); setTour(dir === 'C' ? 0 : -1); }, [dir]);
  const topics = screen === 'results' ? RESULT_TOPICS : SETUP_TOPICS;
  const ctx: Ctx = { dir, ai, model, screen, openTopic: (id) => setHelp(id), openAi: () => setAiOpen(true) };
  const helpButton = dir !== 'A' && <button type="button" className={`btn small m9-helpbtn ${where === 'standalone' ? 'on-bar' : ''}`} aria-expanded={help !== null} aria-controls="m9-guide" onClick={() => setHelp(help === null ? '' : null)}>Help</button>;
  const page = screen === 'results' ? <Results ctx={ctx} /> : <Setup ctx={ctx} />;

  return (
    <div className={`vcrm fx m9 ${where === 'ado' ? 'm9-ado' : ''}`}>
      <div className="mock" role="region" aria-label="Mockup controls">
        <strong>Mockup M09, not the product.</strong>
        <label htmlFor="m-dir">Help <select id="m-dir" value={dir} onChange={(e) => setDir(e.target.value as Dir)}>{Object.entries(DIRS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
        <label htmlFor="m-where">Where <select id="m-where" value={where} onChange={(e) => setWhere(e.target.value as Where)}><option value="standalone">Standalone</option><option value="ado">Inside ADO (approximation)</option></select></label>
        <label htmlFor="m-screen">Screen <select id="m-screen" value={screen} onChange={(e) => setScreen(e.target.value as Screen)}>{Object.entries(SCREENS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
        <label htmlFor="m-ai">AI <select id="m-ai" value={ai} onChange={(e) => setAi(e.target.value as Ai)}>{Object.entries(AIS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
        <label htmlFor="m-theme">Theme <select id="m-theme" value={theme} onChange={(e) => setTheme(e.target.value as ThemeChoice)}><option value="">Follow system</option><option value="light">Light</option><option value="dark">Dark</option></select></label>
        {dir === 'C' && <button type="button" className="btn small" onClick={() => setTour(0)}>Replay the tour</button>}
      </div>
      {where === 'standalone' ? (
        <>
          <header className="brandbar" aria-label="VCRM Sync">
            <span className="brand"><BrandMark size={28} /><span className="word">VCRM <b>Sync</b></span></span>
            <span className="org">tfs.example.local/DefaultCollection</span>
            <label className="proj" htmlFor="project-choice"><span className="sr">Project</span><select id="project-choice" defaultValue="Falcon"><option>Falcon</option></select></label>
            <span className="spacer" />
            <AiChip ctx={ctx} onBar />
            {helpButton}
            <span className="signed">Signed in · 30 days</span>
            <span className="avatar" aria-hidden="true" style={{ display: 'grid', placeItems: 'center' }}>EZ</span>
          </header>
          <div className="scroll">{page}</div>
        </>
      ) : (
        <>
          <div className="m9-adohead" aria-hidden="true"><span className="m9-adologo" /><b>Azure DevOps</b><span>DefaultCollection / Falcon / Boards / VCRM Sync</span><span className="spacer" /><span className="m9-adosearch">Search</span><span className="m9-adoavatar" /></div>
          <div className="m9-adobody">
            <nav className="m9-adonav" aria-label="ADO navigation (mock)">{['Overview', 'Boards', 'Work items', 'Backlogs', 'Queries', 'VCRM Sync', 'Repos', 'Pipelines', 'Test Plans'].map((t) => <span key={t} className={t === 'VCRM Sync' ? 'on' : ''}>{t}</span>)}</nav>
            <div className="m9-adomain">
              <header className="titlerow" aria-label="VCRM Sync">
                <BrandMark size={20} /><b>VCRM Sync</b><span className="muted">Compare a customer VCRM with a TFS query</span>
                <span className="spacer" /><AiChip ctx={ctx} />{helpButton}
              </header>
              <div className="scroll">{page}</div>
            </div>
          </div>
        </>
      )}
      {dir === 'A' && help === null && (
        <button type="button" className="m9-fab" aria-label="Open the guide" title="Guide" aria-controls="m9-guide" aria-expanded="false" onClick={() => setHelp('')}>
          <svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true"><path d="M4 5.5C4 4.7 4.7 4 5.5 4H11v15H5.5c-.8 0-1.5.4-1.5 1V5.5Zm16 0c0-.8-.7-1.5-1.5-1.5H13v15h5.5c.8 0 1.5.4 1.5 1V5.5Z" fill="currentColor" /></svg>
        </button>
      )}
      {help !== null && <Guide topics={topics} at={help} screen={screen} dir={dir} onClose={() => setHelp(null)} onTour={() => { setHelp(null); setTour(0); }} />}
      {aiOpen && <AiSettings ai={ai} model={model} setModel={setModel} onClose={() => setAiOpen(false)} />}
      {tour >= 0 && <Tour step={tour} where={where} setStep={setTour} />}
    </div>
  );
}

interface Ctx { dir: Dir; ai: Ai; model: string; screen: Screen; openTopic: (id: string) => void; openAi: () => void }

/** The AI chip: the model in use, always in view; opens AI settings. */
function AiChip({ ctx, onBar }: { ctx: Ctx; onBar?: boolean }) {
  if (ctx.ai === 'none') return null;
  const label = ctx.ai === 'off' ? 'AI: not set up' : ctx.screen === 'reading' ? `AI reading · ${ctx.model}` : `AI · ${ctx.model}`;
  return (
    <button type="button" id="m9-aichip" className={`m9-aichip ${onBar ? 'on-bar' : ''} ${ctx.ai === 'off' ? 'off' : ''}`} onClick={ctx.openAi} aria-label={`${label}. Open AI settings`}>
      {ctx.ai === 'on' && <span className="m9-aiok" aria-hidden="true">✓</span>}{label}
    </button>
  );
}

/** An info mark next to a term: opens its topic (direction B); a tooltip in every direction. */
function Info({ ctx, topic, tip }: { ctx: Ctx; topic: string; tip: string }) {
  if (ctx.dir !== 'B') return <Tip text={tip}><span className="m9-info" tabIndex={0} aria-label={tip}>i</span></Tip>;
  return <Tip text={tip}><button type="button" className="m9-info" aria-label={`About this: ${tip}`} onClick={() => ctx.openTopic(topic)}>i</button></Tip>;
}

/** A tooltip on hover and keyboard focus; Escape hides it (WCAG 1.4.13). */
function Tip({ text, children }: { text: string; children: React.ReactNode }) {
  const [hidden, setHidden] = useState(false);
  const id = useRef(`tip-${Math.random().toString(36).slice(2, 8)}`).current;
  return (
    <span className={`m9-tipwrap ${hidden ? 'm9-tip-hidden' : ''}`} onMouseLeave={() => setHidden(false)} onBlur={() => setHidden(false)} onKeyDown={(e) => e.key === 'Escape' && setHidden(true)} aria-describedby={id}>
      {children}<span role="tooltip" id={id} className="m9-tip">{text}</span>
    </span>
  );
}

function Guide({ topics, at, screen, dir, onClose, onTour }: { topics: Topic[]; at: string; screen: Screen; dir: Dir; onClose: () => void; onTour: () => void }) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = at ? ref.current?.querySelector<HTMLDetailsElement>(`#topic-${at}`) : null;
    if (el) { el.open = true; el.scrollIntoView({ block: 'nearest' }); el.querySelector('summary')?.focus(); } else ref.current?.querySelector<HTMLElement>('h2')?.focus();
  }, [at]);
  return (
    <aside id="m9-guide" ref={ref} className="m9-guide" aria-labelledby="m9-guide-title" onKeyDown={(e) => e.key === 'Escape' && onClose()}>
      <div className="m9-guide-head">
        <h2 id="m9-guide-title" tabIndex={-1}>{screen === 'results' ? 'Guide: reading the results' : 'Guide: setting up a comparison'}</h2>
        <button type="button" className="btn small" onClick={onClose}>Close</button>
      </div>
      <div className="m9-guide-body">
        {topics.map((t, i) => (
          <details key={t.id} id={`topic-${t.id}`} className="m9-topic" open={t.id === at || (!at && i === 0)}>
            <summary>{t.title}</summary>
            <div className="m9-topic-body">{t.body}</div>
          </details>
        ))}
        {dir === 'C' && <button type="button" className="btn small" onClick={onTour}>Take the tour again</button>}
      </div>
    </aside>
  );
}

function AiSettings({ ai, model, setModel, onClose }: { ai: Ai; model: string; setModel: (m: string) => void; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { ref.current?.showModal(); }, []);
  return (
    <dialog ref={ref} className="ai-dialog" aria-labelledby="m9-ai-title" onClose={onClose}>
      <h2 id="m9-ai-title">AI settings</h2>
      {ai === 'on' ? <p className="ai-state ok">✓ Working. Default model: <b>{model}</b>.</p> : <p className="muted">AI is not set up. Paste your Open WebUI key to choose a model.</p>}
      <p className="muted">AI reads only new file layouts: the header rows and 10 sample rows, sent with your key to the model below. It never changes TFS.</p>
      {ai === 'on' && <label className="field" htmlFor="m9-model">Default model<select id="m9-model" value={model} onChange={(e) => setModel(e.target.value)}>{MODELS.map((m) => <option key={m}>{m}</option>)}</select></label>}
      <label className="field" htmlFor="m9-key">{ai === 'on' ? 'Replace the Open WebUI key' : 'Open WebUI key'}<input id="m9-key" type="password" placeholder={ai === 'on' ? 'A key is stored. Paste a new one to replace it.' : 'Paste your key, for example sk-…'} /></label>
      <div className="ai-actions"><span className="spacer" /><button type="button" className="btn primary" onClick={() => ref.current?.close()}>Done</button></div>
    </dialog>
  );
}

// ---- Setup ----
const PAIRS = [
  { header: 'Title', field: 'Title', src: 'ai', why: 'Same name as the field.' },
  { header: 'Requirement', field: 'Description', src: 'ai', why: 'Long requirement text, like the Description.' },
  { header: 'Verification Method', field: 'Verification Method', src: 'ai', why: 'Codes A, I, D and T.' },
  { header: 'Test Phase', field: 'Test Phase', src: 'ai', why: 'Same name as the field.' },
  { header: 'Verification Level', field: 'Verification Level', src: 'ai', why: 'Values System, Subsystem and Unit.' },
];
const SRC: Record<string, string> = { ai: 'AI', saved: 'Saved', you: 'You' };

function Setup({ ctx }: { ctx: Ctx }) {
  const { screen, ai } = ctx;
  const hasFile = screen !== 'before';
  return (
    <main className="setup m9-setup">
      <div className="m9-head">
        <h1>Compare a customer VCRM with TFS</h1>
        <p className="muted">See what matches, what changed, and what is only on one side. TFS changes only if you choose to update it.</p>
      </div>
      <section className="m9-card" id="m9-query" aria-labelledby="q-title">
        <h2 id="q-title"><span className="m9-tick" aria-hidden="true">✓</span>TFS query <Info ctx={ctx} topic="query" tip="The work items it returns are compared; its columns are the fields compared." /></h2>
        <p><b>VCRM Falcon</b> · 28 work items · matched on <b>Customer ID</b></p>
      </section>
      <section className="m9-card" id="m9-file" aria-labelledby="f-title">
        <h2 id="f-title">{hasFile ? <span className="m9-tick" aria-hidden="true">✓</span> : <span className="m9-n" aria-hidden="true">2</span>}Customer file <Info ctx={ctx} topic="file" tip="An Excel workbook or CSV, read in this browser." /></h2>
        {hasFile ? <p><b>falcon-rev-c.xlsx</b> · 30 rows below the header, sheet VCRM</p> : (
          <>
            <div className="drop"><b>Drop the VCRM workbook here or <span className="m9-linkish">choose a file</span></b><span className="note">Excel workbook (.xlsx, .xls) or CSV. It is read in this browser and not uploaded anywhere.</span></div>
            <AiBefore ctx={ctx} />
          </>
        )}
      </section>
      {hasFile && (
        <section className="m9-card" id="m9-read" aria-labelledby="r-title">
          <h2 id="r-title">{screen === 'reading' ? <span className="m9-n" aria-hidden="true">3</span> : <span className="m9-tick" aria-hidden="true">✓</span>}How we read the file <Info ctx={ctx} topic="ai" tip="Which row holds the headers, which column is the Customer ID, and which column is which TFS field." /></h2>
          {screen === 'reading' && ai === 'on' ? <AiReading model={ctx.model} /> : (
            <>
              {ai === 'on' && <p>AI (<b>{ctx.model}</b>) read the layout in 14 s, and the app checked it against all 30 rows: headers on row 3, Customer ID in <b>Req ID</b>, 5 of 5 columns paired. <b>Check the pairs before you compare.</b></p>}
              {ai !== 'on' && <p>Headers on row 3, Customer ID in <b>Req ID</b>, 2 of 5 columns paired by name. <b>Pair the other 3 below.</b></p>}
              {ai === 'off' && <p className="m9-ailine">AI could pair the rest for you. <button type="button" className="btn small" onClick={ctx.openAi}>Set up AI</button></p>}
              {ai === 'none' && <p className="note">AI is not set up on this server, so columns are paired by name and by you. An administrator can add the Open WebUI address to the relay.</p>}
              <table className="m9-pairs">
                <caption className="sr">Column pairs</caption>
                <thead><tr><th scope="col">Column in the file</th><th scope="col">TFS field</th><th scope="col">Paired by</th></tr></thead>
                <tbody>
                  {PAIRS.map((p, i) => {
                    const src = ai === 'on' ? p.src : i === 0 || i === 3 ? 'you' : '';
                    return (
                      <tr key={p.header}>
                        <td>{p.header}</td>
                        <td>{src ? p.field : <span className="muted">Not paired yet</span>}</td>
                        <td>{src === 'ai' ? <Tip text={`AI's reason: ${p.why}`}><span className={`m9-src ai`} tabIndex={0}>AI</span></Tip> : src ? <span className="m9-src">{src === 'you' ? 'By name' : SRC[src]}</span> : null}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              {ai === 'on' && (
                <details className="m9-details">
                  <summary>What AI was sent</summary>
                  <p className="note">Rows 1 to 3 (the headers) and 10 sample rows (4 to 13) of sheet VCRM, to {ctx.model} with your Open WebUI key, on 2026-12-08 at 10:42. Nothing else from the file left this browser.</p>
                </details>
              )}
            </>
          )}
        </section>
      )}
      {(screen === 'after') && (
        <section className="m9-card" aria-labelledby="c-title">
          <h2 id="c-title"><span className="m9-n warn" aria-hidden="true">!</span>Customer codes <Info ctx={ctx} topic="codes" tip="Codes in the file paired with TFS values, saved per ADO project." /></h2>
          <p>Likely TFS values for 6 codes, <b>suggested by matching rules</b> (not AI):</p>
          <ul className="m9-groups"><li><span className="m9-gfield">Verification Method</span>A → Analysis, I → Inspection, D → Demonstration, T → Test</li><li><span className="m9-gfield">Test Phase</span>QT → Qualification, ATP → Acceptance</li></ul>
          <div className="m9-row"><button type="button" className="btn primary">Accept 6 suggestions</button><span className="note">Sim has no likely value; you choose it after.</span></div>
        </section>
      )}
      <div className="actionbar m9-actionbar" id="m9-compare">
        <span className="ready">{screen === 'before' ? 'Next: choose the customer file.' : screen === 'reading' ? 'AI is reading the layout. You can wait or pair the columns yourself.' : 'Next: check 6 suggested value pairs.'}</span>
        <button type="button" className="btn" disabled={screen !== 'after'}>Compare 29 rows</button>
      </div>
    </main>
  );
}

/** Before a file: what AI will do with it, said once, where the file goes. */
function AiBefore({ ctx }: { ctx: Ctx }) {
  if (ctx.ai === 'on') return <p className="note m9-ai-note"><b>AI reads new layouts.</b> When you add a file whose layout this project has not seen, {ctx.model} reads its header rows and 10 sample rows to suggest how to read it. The rest stays in this browser. <button type="button" className="m9-linkbtn" onClick={() => ctx.openTopic('ai')}>How AI helps</button></p>;
  if (ctx.ai === 'off') return <p className="note m9-ai-note">AI can read a new file's layout for you. <button type="button" className="m9-linkbtn" onClick={ctx.openAi}>Set up AI</button></p>;
  return null;
}

function AiReading({ model }: { model: string }) {
  return (
    <div className="m9-reading" role="status">
      <ol className="m9-stages">
        <li className="done"><span aria-hidden="true">✓</span> Found the sheet and 30 rows below the header</li>
        <li className="now"><span className="m9-spin" aria-hidden="true" /> Sent the header rows and 10 sample rows to <b>{model}</b>; waiting for its answer · 12 s</li>
        <li><span aria-hidden="true">○</span> Check the answer against all 30 rows</li>
      </ol>
      <div className="m9-row"><button type="button" className="btn small">Cancel</button><span className="note">Usually 10 to 60 s, depending on the model.</span></div>
    </div>
  );
}

// ---- Results ----
const ROWS: { id: string; title: string; status: 'differs' | 'customer' | 'tfs' | 'exception' | 'matches'; what: string; wi: string }[] = [
  { id: 'FAL-2.1', title: 'The system shall store the last 200 events in memory', status: 'differs', what: 'Description', wi: '51014' },
  { id: 'FAL-2.2', title: 'The system shall reject commands with an invalid checksum', status: 'differs', what: 'Verification Method', wi: '51015' },
  { id: 'FAL-3.1', title: 'The system shall report built-in test results to the operator', status: 'customer', what: '', wi: '' },
  { id: 'FAL-3.3', title: 'The system shall show the current mode on the display', status: 'tfs', what: '', wi: '51019' },
  { id: 'FAL-4.1', title: 'The system shall limit the update rate of the position output', status: 'exception', what: 'Verification Method value not in the dictionary: Sim', wi: '51021' },
  { id: 'FAL-1.1', title: 'The system shall start within 30 seconds of power on', status: 'matches', what: '', wi: '51001' },
];
const LABEL = { matches: 'Matches', differs: 'Differs', customer: 'Customer only', tfs: 'TFS only', exception: 'Exception' } as const;
const TIPS = {
  matches: 'On both sides, every compared field the same.',
  differs: 'On both sides, at least one field different.',
  customer: 'In the customer file, with no work item for its Customer ID.',
  tfs: 'A work item in the query whose Customer ID is not in the file.',
  exception: 'Not compared cleanly: no Customer ID, a Customer ID used twice, or a value the dictionary does not cover.',
} as const;
const COUNTS = { customer: 3, differs: 5, exception: 4, matches: 16, tfs: 3 };

function Results({ ctx }: { ctx: Ctx }) {
  return (
    <main className="results m9-results">
      <h1 className="sr">Comparison results</h1>
      <section className="summary" aria-label="Summary">
        <div className="src"><span className="k">Customer file</span><span className="v">28</span><span className="s">rows · falcon-rev-c.xlsx</span></div>
        <div className="src tfs"><span className="k">TFS query</span><span className="v">27</span><span className="s">items · VCRM Falcon</span></div>
        <div className="sum-beam">
          <div className="beam" aria-hidden="true">{(['customer', 'differs', 'exception', 'matches', 'tfs'] as const).map((s) => <span key={s} className={{ customer: 'b-cust', differs: 'b-diff', exception: 'b-exc', matches: 'b-match', tfs: 'b-tfs' }[s]} style={{ flexGrow: COUNTS[s] }} />)}</div>
          <ul className="beam-legend" aria-label="Rows by status">{(['customer', 'differs', 'exception', 'matches', 'tfs'] as const).map((s) => <li key={s}><i className={`k-${s}`} aria-hidden="true" />{LABEL[s]} <b>{COUNTS[s]}</b></li>)}</ul>
        </div>
        <div className="sum-actions"><button type="button" className="btn primary">Export to Excel</button><button type="button" className="btn">Update all 5 Differs in TFS…</button></div>
      </section>
      <p className="m9-counts note" id="m9-counts">31 rows: 24 on both sides, 3 Customer only, 3 TFS only, and 1 customer row with no Customer ID. <Info ctx={ctx} topic="counts" tip="Why the file, query and All counts differ." /></p>
      <div className="m9-filters">
        <div className="seg" role="group" aria-label="Filter by status">
          <button type="button" aria-pressed="true">All <span className="cnt">31</span></button>
          {(['differs', 'customer', 'tfs', 'exception', 'matches'] as const).map((s) => <Tip key={s} text={TIPS[s]}><button type="button" aria-pressed="false" className={s}>{LABEL[s]} <span className="cnt">{COUNTS[s]}</span></button></Tip>)}
        </div>
        <Info ctx={ctx} topic="status" tip="What each status means." />
        <label className="m9-field" htmlFor="m9-changed">Changed field <select id="m9-changed"><option>Any changed field</option><option>Description</option><option>Test Phase</option></select></label>
        <Info ctx={ctx} topic="field" tip="Only rows where this field differs." />
      </div>
      <div className="panel m9-table-wrap">
        <table className="m9-table">
          <thead><tr><th scope="col">Customer ID</th><th scope="col">Requirement</th><th scope="col">Comparison</th><th scope="col">In TFS</th></tr></thead>
          <tbody>
            {ROWS.map((r) => (
              <tr key={r.id}>
                <td className="mono">{r.id}</td>
                <td><span className="m9-clip" title={r.title}>{r.title}</span></td>
                <td><Tip text={TIPS[r.status]}><span className={`pill ${r.status}`} tabIndex={0}>{LABEL[r.status]}</span></Tip> {r.what && <span className="m9-clip muted" title={r.what}>{r.what}</span>}</td>
                <td className="mono">{r.wi || <i className="muted">Not in TFS</i>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </main>
  );
}

// ---- Tour (direction C) ----
const STEPS = [
  { target: '#m9-query', title: '1 of 4 · The TFS query', text: 'The work items to compare. Its columns are the fields compared.', screen: 'setup' },
  { target: '#m9-file', title: '2 of 4 · The customer file', text: 'The VCRM from the customer. It is read in this browser.', screen: 'setup' },
  { target: '#m9-aichip', title: '3 of 4 · AI', text: 'The model in use. AI reads only new layouts, from the header rows and 10 sample rows. Click to change the model.', screen: 'setup' },
  { target: '#m9-compare', title: '4 of 4 · Compare', text: 'Always says the next step. Nothing in TFS changes until you choose Update and confirm. Help is at the top any time.', screen: 'setup' },
];

function Tour({ step, setStep }: { step: number; where: Where; setStep: (n: number) => void }) {
  const [rect, setRect] = useState<DOMRect | null>(null);
  const card = useRef<HTMLDivElement>(null);
  const s = STEPS[step];
  useLayoutEffect(() => {
    const el = document.querySelector(s?.target ?? '') ?? document.querySelector('#m9-compare');
    el?.scrollIntoView({ block: 'center' });
    setRect(el?.getBoundingClientRect() ?? null);
    card.current?.focus();
  }, [step, s]);
  if (!s) return null;
  const top = rect ? Math.min(rect.bottom + 12, innerHeight - 200) : 120;
  const left = rect ? Math.max(16, Math.min(rect.left, innerWidth - 376)) : 16;
  return (
    <div className="m9-tour" onKeyDown={(e) => e.key === 'Escape' && setStep(-1)}>
      {rect && <div className="m9-ring" style={{ top: rect.top - 6, left: rect.left - 6, width: rect.width + 12, height: rect.height + 12 }} aria-hidden="true" />}
      <div ref={card} className="m9-tourcard" role="dialog" aria-modal="false" aria-labelledby="m9-tour-title" tabIndex={-1} style={{ top, left }}>
        <h2 id="m9-tour-title">{s.title}</h2>
        <p>{s.text}</p>
        <div className="m9-row">
          <button type="button" className="btn small" onClick={() => setStep(-1)}>Skip the tour</button>
          <span className="spacer" />
          {step > 0 && <button type="button" className="btn small" onClick={() => setStep(step - 1)}>Back</button>}
          <button type="button" className="btn small primary" onClick={() => setStep(step + 1 < STEPS.length ? step + 1 : -1)}>{step + 1 < STEPS.length ? 'Next' : 'Done'}</button>
        </div>
      </div>
    </div>
  );
}
