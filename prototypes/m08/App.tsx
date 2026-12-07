// Mockup M08: a calmer setup page (owner, 2026-12-07: "overwhelming, not
// welcoming"; direction A). One page that shrinks as you go (PF-01, not a
// wizard):
// - a short promise and only the two inputs that matter, side by side;
// - finished parts collapse to one summary line with Change (GOV.UK "check
//   answers");
// - what the app worked out is said as a sentence, and only what needs a
//   person is asked (NN/g EAS: eliminate, automate, simplify);
// - likely value pairs are offered to accept, never applied silently (NN/g:
//   users rarely change defaults);
// - advanced parts (all column pairs, AI, file details) stay one click away
//   (NN/g progressive disclosure);
// - the Compare bar always names the single next step.
// A returning user sees the last comparison first. Example data (Falcon);
// reading is simulated.
import { useState } from 'react';
import { BrandMark } from '../../web/src/brand/BrandMark';
import { useTheme, type ThemeChoice } from '../common/useTheme';

type Who = 'new' | 'returning';
const WHO: Record<Who, string> = { new: 'First comparison in a project', returning: 'Returning (a saved setup)' };

const QUERIES = ['Shared Queries/VCRM Falcon', 'Shared Queries/VCRM Falcon (rev B)', 'My Queries/Falcon open requirements'];
const COLUMNS = [
  { header: 'Title', field: 'Title', example: 'The system shall record every fault with a time stamp' },
  { header: 'Requirement', field: '', example: 'The system shall record every fault with a time stamp within 50 ms', suggest: 'Description' },
  { header: 'Verification Method', field: 'Verification Method', example: 'A' },
  { header: 'Test Phase', field: 'Test Phase', example: 'QT' },
  { header: 'Verification Level', field: 'Verification Level', example: 'Subsystem' },
];
const FIELDS = ['Title', 'Description', 'Verification Method', 'Test Phase', 'Verification Level'];
interface Code { field: string; code: string; rows: number; suggest?: string; allowed: string[] }
const VM = ['Test', 'Analysis', 'Inspection', 'Demonstration'];
const TP = ['Qualification', 'Acceptance', 'Factory acceptance'];
const CODES: Code[] = [
  { field: 'Verification Method', code: 'A', rows: 8, suggest: 'Analysis', allowed: VM },
  { field: 'Verification Method', code: 'I', rows: 7, suggest: 'Inspection', allowed: VM },
  { field: 'Verification Method', code: 'D', rows: 6, suggest: 'Demonstration', allowed: VM },
  { field: 'Verification Method', code: 'T', rows: 5, suggest: 'Test', allowed: VM },
  { field: 'Test Phase', code: 'QT', rows: 28, suggest: 'Qualification', allowed: TP },
  { field: 'Test Phase', code: 'ATP', rows: 11, suggest: 'Acceptance', allowed: TP },
  { field: 'Verification Method', code: 'Sim', rows: 1, allowed: VM },
];
const key = (c: Code) => `${c.field}|${c.code}`;
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export function App() {
  const params = new URLSearchParams(location.search);
  const [who, setWho] = useState<Who>(params.get('who') === 'returning' ? 'returning' : 'new');
  const [theme, setTheme] = useState<ThemeChoice>('');
  useTheme(theme);
  return (
    <div className="vcrm fx m8">
      <div className="mock" role="region" aria-label="Mockup controls">
        <strong>Mockup M08, not the product.</strong>
        <span>A calmer setup page (direction A). Example data; reading is simulated.</span>
        <label htmlFor="m-who">User <select id="m-who" value={who} onChange={(e) => setWho(e.target.value as Who)}>{Object.entries(WHO).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
        <label htmlFor="m-theme">Theme <select id="m-theme" value={theme} onChange={(e) => setTheme(e.target.value as ThemeChoice)}><option value="">Follow system</option><option value="light">Light</option><option value="dark">Dark</option></select></label>
      </div>
      <header className="brandbar" aria-label="VCRM Sync">
        <span className="brand"><BrandMark size={28} /><span className="word">VCRM <b>Sync</b></span></span>
        <span className="org">dev.azure.com/elisradevops</span>
        <label className="proj" htmlFor="project-choice"><span className="sr">Project</span><select id="project-choice" defaultValue="Falcon"><option>Falcon</option></select></label>
        <span className="spacer" />
        <span className="signed">Signed in · 30 days</span>
        <span className="avatar" aria-hidden="true" style={{ display: 'grid', placeItems: 'center' }}>EZ</span>
      </header>
      <div className="scroll"><Setup key={who} who={who} /></div>
    </div>
  );
}

function Setup({ who }: { who: Who }) {
  const [query, setQuery] = useState<string | null>(null);
  const [queryText, setQueryText] = useState(who === 'returning' ? QUERIES[0] : '');
  const [file, setFile] = useState<string | null>(null);
  const [editing, setEditing] = useState<'' | 'query' | 'file'>('');
  const [pairs, setPairs] = useState<Record<string, string>>(Object.fromEntries(COLUMNS.map((c) => [c.header, c.field])));
  const [values, setValues] = useState<Record<string, string>>({});
  const [toast, setToast] = useState('');
  const [compared, setCompared] = useState(false);

  const readQuery = (q = queryText) => { setQuery(q || QUERIES[0]); setEditing(''); };
  const chooseFile = () => { setFile('falcon-rev-c.xlsx'); setEditing(''); };
  const compareAgain = () => { setQuery(QUERIES[0]); setFile('falcon-rev-c.xlsx'); setValues(Object.fromEntries(CODES.filter((c) => c.suggest).map((c) => [key(c), c.suggest!]))); };

  const unpairedColumn = COLUMNS.find((c) => c.suggest && !pairs[c.header]);
  const suggestions = CODES.filter((c) => c.suggest && !values[key(c)]);
  const needYou = CODES.filter((c) => !c.suggest && !values[key(c)]);
  const showQueryForm = !query || editing === 'query';
  const showFileForm = !file || editing === 'file';
  const next = !query ? 'Next: choose the TFS query.' : !file ? 'Next: choose the customer file.'
    : unpairedColumn ? `Next: pair the ${unpairedColumn.header} column, or leave it out.`
    : suggestions.length ? `Next: check ${plural(suggestions.length, 'suggested value pair')}.`
    : needYou.length ? `${plural(needYou.length, 'value')} without a pair: rows that use ${needYou.length === 1 ? 'it' : 'them'} show as exceptions.` : 'Ready.';
  const ready = !!query && !!file;

  return (
    <main className="steps m8-steps">
      <header className="steps-head m8-head">
        <h1>Compare a customer VCRM with TFS</h1>
        <p>See what matches, what changed, and what is only on one side. TFS changes only if you choose to update it.</p>
      </header>

      {who === 'returning' && !query && !file && (
        <section className="m8-again" aria-labelledby="again-title">
          <div>
            <h2 id="again-title">Pick up where you left off</h2>
            <p className="muted">Last time in Falcon: <b>VCRM Falcon</b> with <b>falcon-rev-c.xlsx</b> from SharePoint, 2 days ago · 5 Differs.</p>
          </div>
          <button type="button" className="btn primary" onClick={compareAgain}>Compare again with the latest file</button>
        </section>
      )}

      {/* The two inputs: side by side while open, a summary line each when done. */}
      <div className={showQueryForm && showFileForm ? 'm8-inputs' : 'm8-inputs m8-stack'}>
        {showQueryForm ? (
          <section className="m8-card" aria-labelledby="q-title">
            <h2 id="q-title"><span className="m8-n" aria-hidden="true">1</span> TFS query</h2>
            <p className="muted">The saved query that lists the requirements.</p>
            <label className="field" htmlFor="m8-query">Saved query
              <input id="m8-query" type="search" list="m8-queries" placeholder="Search the project's queries, or paste a link" value={queryText} onChange={(e) => setQueryText(e.target.value)} />
            </label>
            <datalist id="m8-queries">{QUERIES.map((q) => <option key={q} value={q} />)}</datalist>
            <div><button type="button" className="btn" onClick={() => readQuery()}>Read the query</button></div>
          </section>
        ) : (
          <Summary label="TFS query" onChange={() => setEditing('query')}>
            <b>VCRM Falcon</b> · 28 work items · matched on <b>Customer ID</b>
          </Summary>
        )}
        {showFileForm ? (
          <section className="m8-card" aria-labelledby="f-title">
            <h2 id="f-title"><span className="m8-n" aria-hidden="true">2</span> Customer file</h2>
            <p className="muted">The customer's VCRM. It is read in this browser and not uploaded.</p>
            <button type="button" className="drop m8-drop" onClick={chooseFile}>
              <b>Drop the workbook here or <u>choose a file</u></b>
              <span>Excel or CSV</span>
            </button>
            <p className="note">Or <button type="button" className="m8-link" onClick={chooseFile}>read it from SharePoint or OneDrive</button></p>
          </section>
        ) : (
          <Summary label="Customer file" onChange={() => setEditing('file')}>
            <b>falcon-rev-c.xlsx</b> · 33 rows, sheet VCRM
            <details className="m8-details"><summary>File details</summary><p className="note">1 hidden row (compared anyway) · 1 formula without a saved value (not compared) · 1 other sheet: Notes.</p></details>
          </Summary>
        )}
      </div>

      {query && file && (
        <>
          <section className="m8-card" aria-labelledby="read-title">
            <h2 id="read-title">How we read the file</h2>
            <p>Headers on <b>row 3</b>, Customer ID in <b>Req ID</b>, <b>{COLUMNS.filter((c) => pairs[c.header]).length} of {COLUMNS.length}</b> columns paired with TFS fields.</p>
            {unpairedColumn ? (
              <div className="m8-ask" role="group" aria-labelledby="ask-col">
                <p id="ask-col"><b>{unpairedColumn.header}</b> isn't paired yet. Its text looks like <b>{unpairedColumn.suggest}</b>.</p>
                <div className="m8-row">
                  <button type="button" className="btn primary" onClick={() => setPairs({ ...pairs, [unpairedColumn.header]: unpairedColumn.suggest! })}>Pair with {unpairedColumn.suggest}</button>
                  <button type="button" className="btn" onClick={() => setPairs({ ...pairs, [unpairedColumn.header]: '—' })}>Leave it out</button>
                </div>
              </div>
            ) : null}
            <details className="m8-details">
              <summary>Review every column, the header row, or ask AI</summary>
              <table className="pairs">
                <thead><tr><th scope="col">Customer column</th><th aria-hidden="true" /><th scope="col">TFS field</th><th scope="col">Example</th></tr></thead>
                <tbody>
                  {COLUMNS.map((c) => (
                    <tr key={c.header}>
                      <td>{c.header}</td><td className="arrow" aria-hidden="true">→</td>
                      <td><select aria-label={`TFS field for ${c.header}`} value={pairs[c.header] === '—' ? '' : pairs[c.header]} onChange={(e) => setPairs({ ...pairs, [c.header]: e.target.value })}><option value="">Not compared</option>{FIELDS.map((f) => <option key={f}>{f}</option>)}</select></td>
                      <td className="sample">{c.example}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="note">Header row 3 and Customer ID column Req ID can be changed here too. <button type="button" className="m8-link">Ask AI to read the layout</button></p>
            </details>
          </section>

          <section className="m8-card" aria-labelledby="val-title">
            <h2 id="val-title">Customer codes</h2>
            {suggestions.length > 0 && (
              <div className="m8-suggest">
                <p>Likely TFS values for {plural(suggestions.length, 'code')}:</p>
                <ul className="m8-groups">
                  {[...new Set(suggestions.map((c) => c.field))].map((field) => (
                    <li key={field}><span className="m8-gfield">{field}</span> {suggestions.filter((c) => c.field === field).map((c, i) => <span key={c.code}>{i ? ', ' : ''}<b className="mono">{c.code}</b> → {c.suggest}</span>)}</li>
                  ))}
                </ul>
                <div className="m8-row">
                  <button type="button" className={unpairedColumn ? 'btn' : 'btn primary'} onClick={() => { setValues({ ...values, ...Object.fromEntries(suggestions.map((c) => [key(c), c.suggest!])) }); setToast(`${plural(suggestions.length, 'pair')} added`); window.setTimeout(() => setToast(''), 2500); }}>Accept {plural(suggestions.length, 'suggestion')}</button>
                  <details className="m8-details m8-inline"><summary>Choose each one, or open the Dictionary</summary><p className="note">Each code with its rows and its own TFS value, as today: {suggestions.map((c) => `${c.code} ${plural(c.rows, 'row')}`).join(', ')}. <button type="button" className="m8-link">Dictionary · every saved pair</button></p></details>
                </div>
              </div>
            )}
            {needYou.map((c) => (
              <div key={key(c)} className="m8-ask" role="group" aria-labelledby={`code-${c.code}`}>
                <p id={`code-${c.code}`}><b className="mono">{c.code}</b> in {c.field} ({plural(c.rows, 'row')}) has no likely TFS value.</p>
                <label className="m8-row" htmlFor={`code-sel-${c.code}`}>
                  <span className="muted">It means</span>
                  <select id={`code-sel-${c.code}`} value="" onChange={(e) => setValues({ ...values, [key(c)]: e.target.value })}><option value="">Not paired</option>{c.allowed.map((a) => <option key={a}>{a}</option>)}</select>
                </label>
              </div>
            ))}
            {!suggestions.length && !needYou.length && <p className="muted">Every code in the file has a TFS value.</p>}
          </section>
        </>
      )}

      <div className="actionbar">
        <span className="ready" role="status">{compared ? 'Comparing… (simulated)' : next}</span>
        {/* Primary only when nothing above is waiting: one primary action on screen at a time. */}
        <button className={ready && !unpairedColumn && !suggestions.length ? 'btn primary' : 'btn'} type="button" disabled={!ready} onClick={() => setCompared(true)}>{ready ? 'Compare 29 rows' : 'Compare'}</button>
      </div>
      <div className="fx-toasts" role="status" aria-live="polite">{toast && <div className="fx-toast"><b aria-hidden="true">✓</b> {toast}</div>}</div>
    </main>
  );
}

function Summary({ label, onChange, children }: { label: string; onChange: () => void; children: React.ReactNode }) {
  return (
    <section className="m8-summary" aria-label={label}>
      <span className="m8-tick" aria-hidden="true">✓</span>
      <span className="m8-sum-label">{label}</span>
      <div className="m8-sum-value">{children}</div>
      <button type="button" className="btn small" onClick={onChange}>Change<span className="sr"> the {label.toLowerCase()}</span></button>
    </section>
  );
}
