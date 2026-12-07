// Mockup M07: the dictionary screen (owner's task 6, 2026-12-07: "user can
// define, edit and save entries for the customer project"). Every saved value
// pair of the project in one place: change a pair's TFS value, remove it
// (with Undo until saved), add one, search; pairs the current file uses show
// how often, pairs it does not use say so, and a code the file uses without a
// pair stands out. Three places for it: A a drawer from the Values step,
// B a second view in the Values step, C a page of its own. Saving is
// simulated; example data from the Orion test files.
import { useEffect, useMemo, useRef, useState } from 'react';
import { BrandMark } from '../../web/src/brand/BrandMark';
import { useTheme, type ThemeChoice } from '../common/useTheme';

type Option = 'a' | 'b' | 'c';
const OPTIONS: Record<Option, string> = { a: 'A · Drawer from Values', b: 'B · Inside the Values step', c: 'C · Dictionary page' };

interface Field {
  ref: string;
  label: string;
  /** Allowed TFS values; `open` means the server accepts others too (a suggested list). */
  allowed: string[];
  open?: boolean;
}
const FIELDS: Field[] = [
  { ref: 'Microsoft.VSTS.CMMI.RequirementType', label: 'Requirement Type', allowed: ['Business Objective', 'Feature', 'Functional', 'Interface', 'Operational', 'Performance', 'Quality of Service', 'Safety', 'Scenario', 'Security'] },
  { ref: 'System.Tags', label: 'Tags', allowed: ['Acceptance', 'Design Review', 'Qualification'], open: true },
];
type Dict = Record<string, Record<string, string>>;
const SAVED: Dict = {
  'Microsoft.VSTS.CMMI.RequirementType': { F: 'Functional', I: 'Interface', O: 'Operational', S: 'Safety', 'Func.': 'Functional', 'Intf.': 'Interface', 'Oper.': 'Operational' },
  'System.Tags': { QT: 'Qualification', AT: 'Acceptance' },
};
/** Codes in the current file (orion-vcrm-classic.xlsx) and how many rows use each. */
const IN_FILE: Record<string, Record<string, number>> = {
  'Microsoft.VSTS.CMMI.RequirementType': { F: 96, I: 61, O: 38, S: 41, X: 2 },
  'System.Tags': { QT: 120, AT: 44 },
};
const FILE = 'orion-vcrm-classic.xlsx';
const PROJECT = 'Orion';
const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`;
const pairCount = (d: Dict) => Object.values(d).reduce((n, p) => n + Object.keys(p).length, 0);

export function App() {
  const params = new URLSearchParams(location.search);
  const [option, setOption] = useState<Option>((params.get('o') as Option) in OPTIONS ? (params.get('o') as Option) : 'a');
  const [theme, setTheme] = useState<ThemeChoice>('');
  useTheme(theme);
  return (
    <div className="vcrm fx m7">
      <div className="mock" role="region" aria-label="Mockup controls">
        <strong>Mockup M07, not the product.</strong>
        <span>The dictionary screen, three places for it. Example data; saving is simulated.</span>
        <label htmlFor="m-option">Option <select id="m-option" value={option} onChange={(e) => setOption(e.target.value as Option)}>{Object.entries(OPTIONS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
        <label htmlFor="m-theme">Theme <select id="m-theme" value={theme} onChange={(e) => setTheme(e.target.value as ThemeChoice)}><option value="">Follow system</option><option value="light">Light</option><option value="dark">Dark</option></select></label>
      </div>
      <header className="brandbar" aria-label="VCRM Sync">
        <span className="brand"><BrandMark size={28} /><span className="word">VCRM <b>Sync</b></span></span>
        <span className="org">dev.azure.com/elisradevops</span>
        <label className="proj" htmlFor="project-choice"><span className="sr">Project</span><select id="project-choice" defaultValue={PROJECT}><option>{PROJECT}</option></select></label>
        <span className="spacer" />
        <span className="signed">Signed in · 30 days</span>
        <span className="avatar" aria-hidden="true" style={{ display: 'grid', placeItems: 'center' }}>EZ</span>
      </header>
      <div className="scroll"><Workspace key={option} option={option} /></div>
    </div>
  );
}

function Workspace({ option }: { option: Option }) {
  const [saved, setSaved] = useState<Dict>(SAVED);
  const [draft, setDraft] = useState<Dict>(SAVED);
  const [removed, setRemoved] = useState<Record<string, string[]>>({});
  const [toast, setToast] = useState('');
  const [page, setPage] = useState<'setup' | 'dictionary'>('setup');
  const [drawer, setDrawer] = useState(false);
  const [view, setView] = useState<'file' | 'all'>('file');
  const changes = useMemo(() => countChanges(saved, draft, removed), [saved, draft, removed]);
  function save() {
    const next: Dict = {};
    for (const f of FIELDS) next[f.ref] = Object.fromEntries(Object.entries(draft[f.ref] ?? {}).filter(([k]) => !(removed[f.ref] ?? []).includes(k)));
    setSaved(next);
    setDraft(next);
    setRemoved({});
    setToast(`Dictionary saved for ${PROJECT}`);
    window.setTimeout(() => setToast(''), 3200);
  }
  function discard() {
    setDraft(saved);
    setRemoved({});
  }
  // Field headings sit one level under the page's heading: h2 on the Dictionary page, h3 under a step or the drawer.
  const editor = <DictEditor level={option === 'c' && page === 'dictionary' ? 2 : 3} draft={draft} setDraft={setDraft} removed={removed} setRemoved={setRemoved} changes={changes} onSave={save} onDiscard={discard} />;
  const live = pairCount(saved);

  return (
    <>
      {option === 'c' && (
        <nav className="m7-tabs" aria-label="Workspace">
          {(['setup', 'dictionary'] as const).map((p) => (
            <button key={p} type="button" aria-current={page === p ? 'page' : undefined} onClick={() => setPage(p)}>
              {p === 'setup' ? 'Setup' : <>Dictionary <span className="cnt">{live}</span></>}
            </button>
          ))}
          <button type="button" disabled title="Compare first">Results</button>
        </nav>
      )}
      {option === 'c' && page === 'dictionary' ? (
        <main className="m7-page">
          <header className="m7-page-head">
            <h1>Dictionary for {PROJECT}</h1>
            <p>Customer codes and the TFS values they mean, for every comparison in this project. The Values step uses the same pairs.</p>
          </header>
          {editor}
        </main>
      ) : (
        <main className="steps">
          <header className="steps-head">
            <h1>Set up the comparison</h1>
            <p>Pick the TFS query and the customer file, check how columns and values pair, then compare.</p>
            <div className="head-status"><p className="muted">Loaded the saved setup for {PROJECT}, saved 2026-12-07 15:38.</p></div>
          </header>
          <ol className="step-list">
            <li className="step done"><div className="step-mark" aria-hidden="true">✓</div><div className="step-clip"><div className="step-body"><h2>TFS query</h2><p className="muted">Shared Queries/VCRM Orion · 247 work items</p></div></div></li>
            <li className="step done"><div className="step-mark" aria-hidden="true">✓</div><div className="step-clip"><div className="step-body"><h2>Customer file</h2><p className="muted">{FILE} · 251 rows</p></div></div></li>
            <li className="step done"><div className="step-mark" aria-hidden="true">✓</div><div className="step-clip"><div className="step-body"><h2>Columns</h2><p className="muted">5 columns paired with TFS fields</p></div></div></li>
            <li className="step attention">
              <div className="step-mark" aria-hidden="true">!</div>
              <div className="step-clip"><div className="step-body">
                <div className="m7-step-head">
                  <h2>Values</h2>
                  {option === 'a' && <button type="button" className="btn" onClick={() => setDrawer(true)}>Dictionary · {plural(live, 'pair')}</button>}
                  {option === 'c' && <button type="button" className="btn" onClick={() => setPage('dictionary')}>Edit the dictionary</button>}
                  {option === 'b' && (
                    <div className="seg" role="group" aria-label="Values shown">
                      <button type="button" aria-pressed={view === 'file'} onClick={() => setView('file')}><span>In this file</span><span className="cnt">7</span></button>
                      <button type="button" aria-pressed={view === 'all'} onClick={() => setView('all')}><span>All saved pairs</span><span className="cnt">{live}</span></button>
                    </div>
                  )}
                </div>
                {option === 'b' && view === 'all' ? editor : <InFile dict={draft} />}
              </div></div>
            </li>
          </ol>
          <div className="actionbar"><span className="ready" role="status"><b className="warn-text">1 value not paired.</b> Rows that use it will show as exceptions.</span><button className="btn primary" type="button">Compare 251 rows</button></div>
        </main>
      )}
      {option === 'a' && drawer && <Drawer onClose={() => setDrawer(false)} changes={changes}>{editor}</Drawer>}
      <div className="fx-toasts" role="status" aria-live="polite">{toast && <div className="fx-toast"><b aria-hidden="true">✓</b> {toast}</div>}</div>
    </>
  );
}

/** Today's Values step: only the codes in the current file. */
function InFile({ dict }: { dict: Dict }) {
  return (
    <>
      <p className="muted">Codes in {FILE} and the TFS values they mean.</p>
      {FIELDS.map((f) => (
        <table className="pairs values" key={f.ref}>
          <caption>{f.label}</caption>
          <tbody>
            {Object.entries(IN_FILE[f.ref]).map(([code, rows]) => (
              <tr key={code} className={dict[f.ref]?.[code] ? undefined : 'unpaired'}>
                <td className="value-code"><b>{code}</b> <span className="muted">· {plural(rows, 'row')}</span></td>
                <td className="arrow" aria-hidden="true">→</td>
                <td><select aria-label={`TFS value for ${code}`} defaultValue={dict[f.ref]?.[code] ?? ''}><option value="">Not paired</option>{f.allowed.map((a) => <option key={a}>{a}</option>)}</select></td>
              </tr>
            ))}
          </tbody>
        </table>
      ))}
    </>
  );
}

function countChanges(saved: Dict, draft: Dict, removed: Record<string, string[]>): number {
  let n = 0;
  for (const f of FIELDS) {
    const s = saved[f.ref] ?? {};
    const d = draft[f.ref] ?? {};
    for (const k of new Set([...Object.keys(s), ...Object.keys(d)])) if (s[k] !== d[k] || (removed[f.ref] ?? []).includes(k)) n++;
  }
  return n;
}

function DictEditor({ level, draft, setDraft, removed, setRemoved, changes, onSave, onDiscard }: {
  level: 2 | 3; draft: Dict; setDraft: (d: Dict) => void; removed: Record<string, string[]>; setRemoved: (r: Record<string, string[]>) => void; changes: number; onSave: () => void; onDiscard: () => void;
}) {
  const [q, setQ] = useState('');
  const term = q.trim().toLowerCase();
  const setPair = (f: string, code: string, to: string) => setDraft({ ...draft, [f]: { ...(draft[f] ?? {}), [code]: to } });
  const toggleRemove = (f: string, code: string) => {
    const cur = removed[f] ?? [];
    setRemoved({ ...removed, [f]: cur.includes(code) ? cur.filter((c) => c !== code) : [...cur, code] });
  };
  const shown = (f: Field) => {
    const codes = new Set([...Object.keys(draft[f.ref] ?? {}), ...Object.keys(IN_FILE[f.ref] ?? {})]);
    return [...codes].filter((c) => !term || c.toLowerCase().includes(term) || (draft[f.ref]?.[c] ?? '').toLowerCase().includes(term) || f.label.toLowerCase().includes(term))
      .sort((a, b) => Number(!!draft[f.ref]?.[a]) - Number(!!draft[f.ref]?.[b]) || (IN_FILE[f.ref]?.[b] ?? 0) - (IN_FILE[f.ref]?.[a] ?? 0) || a.localeCompare(b));
  };
  const any = FIELDS.some((f) => shown(f).length);
  return (
    <div className="m7-dict">
      <div className="m7-tools">
        <label className="search" htmlFor="dict-q"><span className="sr">Search the dictionary</span><input id="dict-q" type="search" placeholder="Search codes or TFS values" value={q} onChange={(e) => setQ(e.target.value)} /></label>
        <span className="muted">{plural(pairCount(draft), 'pair')} in {plural(FIELDS.length, 'field')} · applies to every comparison in {PROJECT}</span>
      </div>
      {!any && <p className="m7-empty" role="status">No code or TFS value matches “{q.trim()}”. <button type="button" className="btn small" onClick={() => setQ('')}>Clear the search</button></p>}
      {FIELDS.map((f) => {
        const codes = shown(f);
        if (!codes.length) return null;
        return (
          <section key={f.ref} className="m7-field" aria-labelledby={`fh-${f.ref}`}>
            <Heading level={level} id={`fh-${f.ref}`}>{f.label} <span className="muted">{f.open ? 'suggested list: other values are accepted' : 'TFS accepts only its listed values'}</span></Heading>
            <table className="pairs m7-table">
              <thead><tr><th scope="col">Customer code</th><th aria-hidden="true" /><th scope="col">TFS value</th><th scope="col">In {FILE}</th><th scope="col"><span className="sr">Actions</span></th></tr></thead>
              <tbody>
                {codes.map((code) => {
                  const to = draft[f.ref]?.[code];
                  const rows = IN_FILE[f.ref]?.[code];
                  const gone = (removed[f.ref] ?? []).includes(code);
                  return (
                    <tr key={code} className={!to ? 'unpaired' : gone ? 'm7-gone' : undefined}>
                      <td className="value-code"><b className="mono">{code}</b></td>
                      <td className="arrow" aria-hidden="true">→</td>
                      <td>
                        <select aria-label={`TFS value for ${code} in ${f.label}`} value={to ?? ''} disabled={gone} onChange={(e) => setPair(f.ref, code, e.target.value)}>
                          <option value="">{to ? 'Choose a value' : 'Not paired'}</option>
                          {f.allowed.map((a) => <option key={a}>{a}</option>)}
                        </select>
                      </td>
                      <td>{rows ? <span className={to ? 'muted' : 'warn-text'}>{plural(rows, 'row')}{to ? '' : ', not paired'}</span> : <span className="tag">not in this file</span>}</td>
                      <td className="m7-act">
                        {to && <button type="button" className="btn small" aria-label={`${gone ? 'Undo removing' : 'Remove'} ${code} → ${to}`} onClick={() => toggleRemove(f.ref, code)}>{gone ? 'Undo' : 'Remove'}</button>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <AddPair field={f} draft={draft} onAdd={(code, to) => setPair(f.ref, code, to)} />
          </section>
        );
      })}
      <div className="m7-save" role="status">
        {changes ? <><b>{plural(changes, 'change')} not saved.</b> <span className="muted">Saved for everyone comparing in {PROJECT}.</span></> : <span className="muted">All changes saved.</span>}
        <span className="spacer" />
        <button type="button" className="btn" disabled={!changes} onClick={onDiscard}>Discard</button>
        <button type="button" className="btn primary" disabled={!changes} onClick={onSave}>Save the dictionary</button>
      </div>
    </div>
  );
}

function Heading({ level, id, children }: { level: 2 | 3; id: string; children: React.ReactNode }) {
  return level === 2 ? <h2 id={id} className="m7-fh">{children}</h2> : <h3 id={id} className="m7-fh">{children}</h3>;
}

function AddPair({ field, draft, onAdd }: { field: Field; draft: Dict; onAdd: (code: string, to: string) => void }) {
  const [code, setCode] = useState('');
  const [to, setTo] = useState('');
  const [error, setError] = useState('');
  const id = field.ref.replace(/\W/g, '-');
  function add() {
    const c = code.trim();
    if (!c) return setError('Type the customer code first.');
    if (draft[field.ref]?.[c]) return setError(`${c} is already paired with ${draft[field.ref][c]}. Change it in the list above.`);
    if (!to) return setError(`Choose the TFS value ${c} means.`);
    onAdd(c, to);
    setCode('');
    setTo('');
    setError('');
  }
  return (
    <div className="m7-add">
      <label htmlFor={`add-code-${id}`} className="sr">New customer code for {field.label}</label>
      <input id={`add-code-${id}`} placeholder="Customer code" value={code} onChange={(e) => { setCode(e.target.value); setError(''); }} onKeyDown={(e) => e.key === 'Enter' && add()} />
      <span className="arrow" aria-hidden="true">→</span>
      <label htmlFor={`add-to-${id}`} className="sr">Its TFS value</label>
      <select id={`add-to-${id}`} value={to} onChange={(e) => { setTo(e.target.value); setError(''); }}>
        <option value="">TFS value</option>
        {field.allowed.map((a) => <option key={a}>{a}</option>)}
      </select>
      <button type="button" className="btn small" onClick={add}>Add pair</button>
      {error && <p className="error" role="alert">{error}</p>}
    </div>
  );
}

function Drawer({ onClose, changes, children }: { onClose: () => void; changes: number; children: React.ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const opener = useRef<Element | null>(null);
  useEffect(() => {
    opener.current = document.activeElement;
    ref.current?.showModal();
    return () => (opener.current as HTMLElement | null)?.focus();
  }, []);
  return (
    <dialog ref={ref} className="m7-drawer" aria-labelledby="drawer-title" onCancel={(e) => { e.preventDefault(); onClose(); }}>
      <header>
        <h2 id="drawer-title">Dictionary for {PROJECT}</h2>
        <button type="button" className="btn small" onClick={onClose}>{changes ? 'Close (changes kept)' : 'Close'}</button>
      </header>
      {children}
    </dialog>
  );
}
