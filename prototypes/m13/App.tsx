// Mockup M13: the standalone sign-in in the workspace's own look (component review VCD-07; DEC-031: the standalone
// theme follows the OS). Today the sign-in uses MUI: white in dark mode, Roboto, floating outlined fields. Every
// direction keeps the same steps, words, field hints and error messages, and uses the workspace's tokens, Manrope,
// form controls and focus ring:
// - A, the same card: today's layout and order, restyled;
// - B, the product bar: the workspace's blue bar on top, so sign-in and workspace read as one product, and the two
//   steps named as a trail on the card (Connect › Project);
// - C, form and checklist: the fields on the left; on the right what you need before you start (the address, a token
//   with its two scopes, the relay), so the long hints become one list instead of small print under each field.
// States: empty, the token refused, connecting, and the project step. Example values only.
import { useState } from 'react';
import { BrandMark } from '../../web/src/brand/BrandMark';
import { Icon } from '../../web/src/icons/Icon';
import { useTheme, type ThemeChoice } from '../common/useTheme';

type Dir = 'a' | 'b' | 'c' | 'all';
type State = 'empty' | 'error' | 'connecting' | 'project';
const DIRS: Record<Exclude<Dir, 'all'>, string> = { a: 'A · Same card, workspace look', b: 'B · Product bar and steps', c: 'C · Form and checklist' };
const STATES: Record<State, string> = { empty: 'Empty', error: 'Token refused', connecting: 'Connecting', project: 'Project step' };
const ORG_HINT = 'Azure DevOps Services: https://dev.azure.com/your-org. ADO Server: https://tfs.your-company.com/DefaultCollection';
const PAT_HINT = 'Create it under User settings › Personal access tokens, with Work Items (Read & write) and Project and Team (Read).';
const RELAY_HINT = "The VCRM Sync relay's address, from your administrator.";
const AUTH_ERROR = 'Azure DevOps rejected the personal access token. Check that it is valid and not expired.';
const ORG = 'https://tfs.example.local/DefaultCollection';

function Word() {
  return <span className="m13-word"><BrandMark size={28} /><span>VCRM <b>Sync</b></span></span>;
}

/** The fields, in the workspace's controls; hints under each field unless the direction lists them beside it (C). */
function Fields({ id, state, hints }: { id: string; state: State; hints: boolean }) {
  const filled = state !== 'empty';
  const bad = state === 'error';
  return (
    <>
      <label className="field m13-field" htmlFor={`${id}-org`}>Collection or organization URL
        <input id={`${id}-org`} type="url" inputMode="url" placeholder="https://dev.azure.com/your-org" defaultValue={filled ? ORG : ''} aria-describedby={hints ? `${id}-org-h` : undefined} />
        {hints && <span className="m13-hint" id={`${id}-org-h`}>{ORG_HINT}</span>}
      </label>
      <label className="field m13-field" htmlFor={`${id}-pat`}>Personal access token
        <input id={`${id}-pat`} type="password" placeholder="Paste the token you created in Azure DevOps" defaultValue={filled ? 'example-token-value' : ''} aria-invalid={bad || undefined} aria-describedby={[hints ? `${id}-pat-h` : '', bad ? `${id}-err` : ''].filter(Boolean).join(' ') || undefined} />
        {hints && <span className="m13-hint" id={`${id}-pat-h`}>{PAT_HINT}</span>}
      </label>
      <label className="field m13-field" htmlFor={`${id}-relay`}>Relay URL
        <input id={`${id}-relay`} type="url" inputMode="url" placeholder="https://vcrm-relay.your-company.com" defaultValue={filled ? 'https://vcrm-relay.example.local' : ''} aria-describedby={hints ? `${id}-relay-h` : undefined} />
        {hints && <span className="m13-hint" id={`${id}-relay-h`}>{RELAY_HINT}</span>}
      </label>
      <div className="m13-remember">
        <label htmlFor={`${id}-rem`}><input id={`${id}-rem`} type="checkbox" defaultChecked /> Remember me on this browser</label>
        <span className="m13-hint">Stays signed in for 30 days, encrypted, until you sign out. Turn off on a shared computer.</span>
      </div>
    </>
  );
}

function Actions({ state }: { state: State }) {
  const busy = state === 'connecting';
  return (
    <div className="m13-actions">
      <button type="button" className="btn primary" disabled={state === 'empty' || busy} aria-busy={busy || undefined}>
        {busy ? <span className="m13-spin" aria-hidden="true" /> : <Icon name="arrow_right" size={16} />}{busy ? 'Connecting…' : 'Connect'}
      </button>
    </div>
  );
}

function ProjectStep({ id }: { id: string }) {
  return (
    <>
      <label className="field m13-field" htmlFor={`${id}-proj`}>Project
        <input id={`${id}-proj`} role="combobox" aria-expanded="false" placeholder="Type to filter 2 projects" />
      </label>
      <div className="m13-actions">
        <button type="button" className="btn primary" disabled>Open project</button>
        <button type="button" className="btn">Use another URL or token</button>
      </div>
    </>
  );
}

function Head({ state }: { state: State }) {
  const project = state === 'project';
  return (
    <>
      <h1 className="m13-h1">{project ? 'Choose the project' : 'Connect to Azure DevOps'}</h1>
      <p className="m13-sub">{project ? `Signed in as Stub User to ${ORG}. 2 projects available.` : 'Sign in with the address you open Azure DevOps at and a personal access token.'}</p>
    </>
  );
}

function ErrorLine({ id, state }: { id: string; state: State }) {
  if (state !== 'error') return null;
  return <p className="callout warn m13-error" role="alert" id={`${id}-err`}><Icon name="warning" filled size={16} /><span>{AUTH_ERROR}</span></p>;
}

const Footer = () => <footer className="m13-foot" aria-label="Version">VCRM Sync 0.1.0 · build example · 2026-12-09</footer>;

function DirA({ state }: { state: State }) {
  return (
    <main className="m13-page m13-a" aria-label="Direction A">
      <section className="m13-card">
        <Word />
        <Head state={state} />
        <ErrorLine id="a" state={state} />
        {state === 'project' ? <ProjectStep id="a" /> : <><Fields id="a" state={state} hints /><Actions state={state} /></>}
      </section>
      <Footer />
    </main>
  );
}

function DirB({ state }: { state: State }) {
  const project = state === 'project';
  return (
    <main className="m13-page m13-b" aria-label="Direction B">
      <header className="brandbar m13-bar" aria-label="VCRM Sync">
        <span className="brand"><BrandMark size={28} /><span className="word">VCRM <b>Sync</b></span></span>
        <span className="spacer" />
        <span className="m13-bar-note">Not signed in</span>
      </header>
      <section className="m13-card">
        <ol className="m13-trail" aria-label="Sign-in steps">
          <li aria-current={project ? undefined : 'step'} className={project ? 'done' : 'on'}>{project && <Icon name="checkmark_circle" filled size={16} />}Connect</li>
          <li aria-hidden="true" className="sep">›</li>
          <li aria-current={project ? 'step' : undefined} className={project ? 'on' : ''}>Project</li>
        </ol>
        <Head state={state} />
        <ErrorLine id="b" state={state} />
        {project ? <ProjectStep id="b" /> : <><Fields id="b" state={state} hints /><Actions state={state} /></>}
      </section>
      <Footer />
    </main>
  );
}

function DirC({ state }: { state: State }) {
  const project = state === 'project';
  return (
    <main className="m13-page m13-c" aria-label="Direction C">
      <section className="m13-card m13-split">
        <div className="m13-form">
          <Word />
          <Head state={state} />
          <ErrorLine id="c" state={state} />
          {project ? <ProjectStep id="c" /> : <><Fields id="c" state={state} hints={false} /><Actions state={state} /></>}
        </div>
        <aside className="m13-need" aria-labelledby="c-need">
          <h2 id="c-need">What you need</h2>
          <ol>
            <li><b>The address</b> you open Azure DevOps at. Services: <span className="mono">dev.azure.com/your-org</span>. Server: <span className="mono">tfs.your-company.com/DefaultCollection</span>.</li>
            <li><b>A personal access token</b>, from User settings › Personal access tokens, with these scopes:
              <ul className="m13-scopes">
                <li className={state === 'error' ? 'bad' : ''}><Icon name={state === 'error' ? 'warning' : 'checkmark_circle'} size={16} filled />Work Items: Read &amp; write</li>
                <li className={state === 'error' ? 'bad' : ''}><Icon name={state === 'error' ? 'warning' : 'checkmark_circle'} size={16} filled />Project and Team: Read</li>
              </ul>
            </li>
            <li><b>The relay&apos;s address</b>, from your administrator.</li>
          </ol>
          {state === 'error' && <p className="m13-need-note">Azure DevOps refused the token: check both scopes and its expiry date.</p>}
        </aside>
      </section>
      <Footer />
    </main>
  );
}

export function App() {
  const params = new URLSearchParams(location.search);
  const [dir, setDir] = useState<Dir>((params.get('d') as Dir) || 'all');
  const [state, setState] = useState<State>((params.get('s') as State) || 'empty');
  const [theme, setTheme] = useState<ThemeChoice>((params.get('t') as ThemeChoice) || '');
  useTheme(theme);
  const one = (d: Exclude<Dir, 'all'>) => (d === 'a' ? <DirA state={state} /> : d === 'b' ? <DirB state={state} /> : <DirC state={state} />);
  return (
    <div className="vcrm fx m9 m13">
      <div className="mock" role="region" aria-label="Mockup controls">
        <strong>Mockup M13, not the product.</strong>
        <label htmlFor="m-d">Direction <select id="m-d" value={dir} onChange={(e) => setDir(e.target.value as Dir)}><option value="all">All three side by side</option>{Object.entries(DIRS).map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select></label>
        <label htmlFor="m-s">State <select id="m-s" value={state} onChange={(e) => setState(e.target.value as State)}>{Object.entries(STATES).map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select></label>
        <label htmlFor="m-theme">Theme <select id="m-theme" value={theme} onChange={(e) => setTheme(e.target.value as ThemeChoice)}><option value="">Follow system</option><option value="light">Light</option><option value="dark">Dark</option></select></label>
        <span>Example values only.</span>
      </div>
      {dir === 'all' ? (
        <div className="m13-row">
          {(['a', 'b', 'c'] as const).map((d) => <div key={d} className="m13-col"><p className="m13-label">{DIRS[d]}</p>{one(d)}</div>)}
        </div>
      ) : one(dir)}
    </div>
  );
}
