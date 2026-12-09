// Standalone sign-in (requirement DEP-2), as in DocGen: the collection (or
// organization) URL and a personal access token first, then the project, picked
// from the ones the token can see. The sign-in is remembered for 30 days, the
// token encrypted (DEC-086, session/sessionStore.ts); Sign out removes it.
import { useState } from 'react';
import { m } from 'motion/react';
import { EASE, T } from './fx/motion';
import { useShownBusy } from './fx/useShownBusy';
import { BrandMark } from './brand/BrandMark';
import { Icon } from './icons/Icon';
import { Spinner } from './fx/busy';
import { AppFooter } from './workspace/AppFooter';
import './workspace/palette.css';
import './workspace/workspace.css';
import { runtimeConfig } from './runtimeConfig';
import { connectStandalone, type ProjectRef } from './standaloneConnect';
import type { StandaloneSession } from './hostServices';

// The last organization URL, to fill the form in again (no secret).
const LAST_ORG = 'vcrm-sync:last-org';
function lastOrg(): string | null {
  try {
    return localStorage.getItem(LAST_ORG);
  } catch {
    return null;
  }
}
function rememberOrg(url: string) {
  try {
    localStorage.setItem(LAST_ORG, url);
  } catch {
    /* storage blocked */
  }
}

export function StandaloneSignIn({ onConnected, resume, notice, remembers }: {
  onConnected: (s: StandaloneSession, userName: string | undefined, projects: ProjectRef[], remember: boolean) => void;
  /** A remembered sign-in that is still good: open at the project step. */
  resume?: { base: Omit<StandaloneSession, 'project'>; userName?: string; projects: ProjectRef[] } | null;
  /** Why the sign-in page is shown again (expired, signed out, token refused). */
  notice?: string;
  /** Whether this browser can keep the sign-in (DEC-086: https or localhost). */
  remembers: boolean;
}) {
  const [form, setForm] = useState({ relayUrl: resume?.base.relayUrl ?? runtimeConfig.relayUrl, collectionUri: resume?.base.collectionUri ?? lastOrg() ?? runtimeConfig.adoUrl, pat: resume?.base.pat ?? '' });
  const [busy, setBusy] = useState(false);
  // "Remember me" (DEC-086): on by default, as before; off keeps the sign-in for this tab only (a shared computer).
  const [remember, setRemember] = useState(true);
  const connecting = useShownBusy(busy);
  const [error, setError] = useState('');
  const [reason, setReason] = useState<string | undefined>();
  const [found, setFound] = useState<{ projects: ProjectRef[]; userName?: string } | null>(resume ? { projects: resume.projects, userName: resume.userName } : null);
  const [project, setProject] = useState<ProjectRef | null>(null);
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const ready = form.relayUrl && form.collectionUri && form.pat;
  const base = () => ({ relayUrl: form.relayUrl.trim().replace(/\/+$/, ''), collectionUri: form.collectionUri.trim().replace(/\/+$/, ''), pat: form.pat.trim() });

  async function connect(e: React.FormEvent) {
    e.preventDefault();
    if (!ready) return;
    setBusy(true);
    setError('');
    setReason(undefined);
    const r = await connectStandalone(base());
    setBusy(false);
    setReason(r.reason);
    if (!r.ok || !r.projects) return setError(r.message ?? 'Could not connect.');
    setFound({ projects: r.projects, userName: r.userName });
    rememberOrg(base().collectionUri);
    setProject(r.projects.length === 1 ? r.projects[0] : null);
  }

  function open(e: React.FormEvent) {
    e.preventDefault();
    if (project && found) onConnected({ ...base(), project: project.name }, found.userName, found.projects, remember);
  }

  const project_ = found !== null;
  const authFailed = !!error && reason === 'auth';
  return (
    // DEC-101 (mockup M13 B): the workspace's look and controls; steps, words and messages as before.
    <div className="vcrm fx signin">
      <header className="brandbar" aria-label="VCRM Sync">
        <span className="brand"><BrandMark size={28} /><span className="word">VCRM <b>Sync</b></span></span>
        <span className="spacer" />
        <span className="signin-state">{project_ ? `Signed in${found.userName ? ` as ${found.userName}` : ''}` : 'Not signed in'}</span>
      </header>
      <div className="scroll signin-scroll">
        <main className="signin-main">
          {/* The card rises in; the URL-and-token step and the project step slide. */}
          <FxRise>
            <section className="signin-card" aria-labelledby="signin-title">
              <ol className="signin-trail" aria-label="Sign-in steps">
                <li className={project_ ? 'done' : 'on'} aria-current={project_ ? undefined : 'step'}>{project_ && <Icon name="checkmark_circle" filled size={16} />}Connect</li>
                <li className="sep" aria-hidden="true">›</li>
                <li className={project_ ? 'on' : ''} aria-current={project_ ? 'step' : undefined}>Project</li>
              </ol>
              <h1 id="signin-title">{project_ ? 'Choose the project' : 'Connect to Azure DevOps'}</h1>
              <p className="signin-sub">
                {project_
                  ? `Signed in${found.userName ? ` as ${found.userName}` : ''} to ${form.collectionUri.trim()}. ${found.projects.length} ${found.projects.length === 1 ? 'project' : 'projects'} available.`
                  : `Sign in with the address you open Azure DevOps at and a personal access token.${remembers ? '' : ' This page is not on https, so the sign-in is kept only in this tab.'}`}
              </p>
              {notice && !error && <p className="callout info signin-note" role="status"><Icon name="info" size={16} /><span>{notice}</span></p>}
              {error && <p className="callout warn signin-error" role="alert" id="signin-error"><Icon name="warning" filled size={16} /><span>{error}</span></p>}
              <FxSwap k={project_ ? 'project' : 'connect'}>
                {!project_ ? (
                  <form className="signin-form" onSubmit={connect} noValidate>
                    <Field id="collectionUri" label="Collection or organization URL" hint="Azure DevOps Services: https://dev.azure.com/your-org. ADO Server: https://tfs.your-company.com/DefaultCollection">
                      <input id="collectionUri" type="url" inputMode="url" autoComplete="url" placeholder="https://dev.azure.com/your-org" value={form.collectionUri} onChange={set('collectionUri')} required aria-describedby="collectionUri-hint" />
                    </Field>
                    <Field id="pat" label="Personal access token" hint="Create it under User settings › Personal access tokens, with Work Items (Read & write) and Project and Team (Read).">
                      <input id="pat" type="password" autoComplete="off" placeholder="Paste the token you created in Azure DevOps" value={form.pat} onChange={set('pat')} required aria-invalid={authFailed || undefined} aria-describedby={`pat-hint${authFailed ? ' signin-error' : ''}`} />
                    </Field>
                    {!runtimeConfig.relayUrl && (
                      <Field id="relayUrl" label="Relay URL" hint="The VCRM Sync relay's address, from your administrator.">
                        <input id="relayUrl" type="url" inputMode="url" placeholder="https://vcrm-relay.your-company.com" value={form.relayUrl} onChange={set('relayUrl')} required aria-describedby="relayUrl-hint" />
                      </Field>
                    )}
                    {remembers && (
                      <div className="signin-remember">
                        <label htmlFor="remember"><input id="remember" type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} aria-describedby="remember-help" />Remember me on this browser</label>
                        <span className="signin-hint" id="remember-help">{remember ? 'Stays signed in for 30 days, encrypted, until you sign out. Turn off on a shared computer.' : 'Signed in for this tab only: closing it signs you out.'}</span>
                      </div>
                    )}
                    <div className="signin-actions">
                      <button type="submit" className="btn primary" disabled={!ready || busy} aria-busy={busy || undefined}>
                        {connecting ? <Spinner /> : <Icon name="arrow_right" />}{busy ? 'Connecting…' : 'Connect'}
                      </button>
                    </div>
                  </form>
                ) : (
                  <form className="signin-form" onSubmit={open} noValidate>
                    <ProjectPicker projects={found.projects} value={project} onChange={setProject} />
                    <div className="signin-actions">
                      <button type="submit" className="btn primary" disabled={!project}>Open project</button>
                      <button type="button" className="btn" onClick={() => { setFound(null); setProject(null); }}>Use another URL or token</button>
                    </div>
                  </form>
                )}
              </FxSwap>
            </section>
          </FxRise>
        </main>
      </div>
      {/* The build in use (G-046), as on every page. */}
      <AppFooter />
    </div>
  );
}

/** A labelled field with its hint under it, read with the field (aria-describedby on the input). */
function Field({ id, label, hint, children }: { id: string; label: string; hint: string; children: React.ReactNode }) {
  return (
    <div className="signin-field">
      <label htmlFor={id}>{label}</label>
      {children}
      <span className="signin-hint" id={`${id}-hint`}>{hint}</span>
    </div>
  );
}

/** The project, typed to filter the ones the token can see (as the saved-query picker works). */
function ProjectPicker({ projects, value, onChange }: { projects: ProjectRef[]; value: ProjectRef | null; onChange: (p: ProjectRef | null) => void }) {
  const [text, setText] = useState(value?.name ?? '');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const shown = projects.filter((p) => p.name.toLowerCase().includes(text.trim().toLowerCase()) || (value && text === value.name));
  const pick = (p: ProjectRef) => { onChange(p); setText(p.name); setOpen(false); };
  return (
    <div className="signin-field qp">
      <label htmlFor="project">Project</label>
      <div className="qp-box">
        <input
          id="project" type="text" role="combobox" aria-expanded={open} aria-controls="project-list" aria-autocomplete="list" autoComplete="off" autoFocus required
          aria-activedescendant={open && shown[active] ? `project-opt-${active}` : undefined}
          placeholder={`Type to filter ${projects.length} ${projects.length === 1 ? 'project' : 'projects'}`}
          value={text}
          onChange={(e) => { setText(e.target.value); onChange(null); setOpen(true); setActive(0); }}
          onClick={() => setOpen(true)}
          onBlur={() => setOpen(false)}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); setOpen(true); setActive((a) => Math.max(0, Math.min(shown.length - 1, a + (e.key === 'ArrowDown' ? 1 : -1)))); }
            else if (e.key === 'Enter' && open && shown[active]) { e.preventDefault(); pick(shown[active]); }
            else if (e.key === 'Escape' && open) { e.preventDefault(); setOpen(false); }
          }}
        />
        <button type="button" className="qp-toggle" tabIndex={-1} aria-label={open ? 'Hide the projects' : 'Show the projects'} onMouseDown={(e) => e.preventDefault()} onClick={() => setOpen((o) => !o)}><Icon name="chevron_down" size={16} /></button>
        {open && (
          <ul className="qp-list" role="listbox" id="project-list" aria-label="Projects">
            {shown.map((p, i) => (
              <li key={p.id} id={`project-opt-${i}`} role="option" aria-selected={i === active} className={i === active ? 'active' : undefined} onMouseDown={(e) => e.preventDefault()} onMouseEnter={() => setActive(i)} onClick={() => pick(p)}>
                <span className="qp-name">{p.name}</span>
              </li>
            ))}
            {!shown.length && <li className="qp-note" role="option" aria-disabled="true" aria-selected="false">No project matches.</li>}
          </ul>
        )}
      </div>
    </div>
  );
}

function FxRise({ children }: { children: React.ReactNode }) {
  return <m.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: T.mod2, ease: EASE.enter }}>{children}</m.div>;
}

function FxSwap({ k, children }: { k: string; children: React.ReactNode }) {
  return (
    // The next part slides in at once; it never waits for the previous one to leave.
    <m.div key={k} initial={{ opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: T.mod2, ease: EASE.enter }}>{children}</m.div>
  );
}
