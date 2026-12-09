// Chooses the mode: inside Azure DevOps (SDK token, direct calls) or
// standalone (sign-in screen, calls forwarded by the relay). The workspace is
// the default view; the platform probe stays reachable at #probe.
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BrandMark } from './brand/BrandMark';
import { useAiControls } from './study/aiContext';
import { AiChip } from './study/AiChip';
import { HelpButton } from './help/Help';
import { ShellSkeleton } from './fx/busy';
import { adoRestInAdo, adoRestStandalone, detectHost, type HostInfo, type StandaloneSession } from './hostServices';
import { StandaloneSignIn } from './StandaloneSignIn';
// The probe page (MUI) loads only when it is opened.
const ProbePage = lazy(() => import('./ProbePage'));
import { runtimeConfig } from './runtimeConfig';
import { WorkspaceApp } from './workspace/WorkspaceApp';
import { connectStandalone, type ProjectRef } from './standaloneConnect';
import { canRemember, createSessionStore, SESSION_DAYS } from './session/sessionStore';
import { AdoHttpError, type AdoRest } from './probe/adoRest';
import { useTheme, type ThemeChoice } from './workspace/hostTheme';
import { Icon } from './icons/Icon';
import { clearAllResults } from './workspace/resultStore';

const wantsProbe = () => location.hash === '#probe';

export default function App() {
  const [host, setHost] = useState<HostInfo | null>(null);
  // `remembered`: kept encrypted on this browser ("Remember me", DEC-086), or for this tab only.
  const [session, setSession] = useState<{ s: StandaloneSession; userName?: string; projects: ProjectRef[]; remembered: boolean } | null>(null);
  const [probe, setProbe] = useState(wantsProbe());
  const [theme, setTheme] = useState<ThemeChoice>('');
  useTheme(host?.isAdo ?? false, theme);

  // Standalone sign-in is remembered, encrypted, for 30 days (DEC-086); not on plain http.
  const sessions = useMemo(() => (canRemember() ? createSessionStore() : null), []);
  const [resuming, setResuming] = useState(true);
  const [resume, setResume] = useState<{ base: Omit<StandaloneSession, 'project'>; userName?: string; projects: ProjectRef[] } | null>(null);
  const [notice, setNotice] = useState('');
  // Switching project clears the workspace: with results on screen, ask first (DEC-096).
  const hasResults = useRef(false);
  const onResultsChange = useCallback((has: boolean) => { hasResults.current = has; }, []);
  const [switchTo, setSwitchTo] = useState<string | null>(null);
  function signOut(message = '') {
    void sessions?.clear();
    clearAllResults(); // the last comparison kept for this tab (DEC-096)
    setSession(null);
    setResume(null);
    setNotice(message);
  }
  function open(s: StandaloneSession, userName: string | undefined, projects: ProjectRef[], remember: boolean) {
    const remembered = !!sessions && remember;
    setSession({ s, userName, projects, remembered });
    setNotice('');
    if (!sessions) return;
    // "Remember me" off: nothing is kept, and an earlier remembered sign-in is removed. The last project (no secret) is kept either way.
    if (remembered) void sessions.save({ relayUrl: s.relayUrl, collectionUri: s.collectionUri, pat: s.pat, userName }).catch(() => undefined);
    else void sessions.clear();
    sessions.rememberProject(s.collectionUri, s.project);
  }

  // One client per host or session, so a re-render (a theme change) does not reload what depends on it.
  // Standalone: a token Azure DevOps stops accepting while you work signs you out with the reason (as DocGen does).
  const ado = useMemo((): AdoRest | null => {
    if (host?.isAdo) return adoRestInAdo(host);
    if (!session) return null;
    const inner = adoRestStandalone(session.s);
    const guard = <T,>(p: Promise<T>) =>
      p.catch((err: unknown) => {
        if (err instanceof AdoHttpError && err.status === 401) signOut('Azure DevOps no longer accepts your token (it expired or was revoked). Sign in again.');
        throw err;
      });
    return { ...inner, get: (path) => guard(inner.get(path)), send: (m, path, body, type) => guard(inner.send(m, path, body, type)) };
  }, [host, session]); // eslint-disable-line react-hooks/exhaustive-deps

  // On start (standalone): resume the remembered sign-in, check it, and open the last project for that org.
  useEffect(() => {
    if (!host || host.isAdo) return;
    if (!sessions) return setResuming(false);
    let live = true;
    void (async () => {
      const stored = await sessions.load();
      if (!('session' in stored)) {
        if (live && stored.none === 'expired') setNotice('Your sign-in was remembered for 30 days and has expired. Sign in again.');
        return live && setResuming(false);
      }
      const base = { relayUrl: stored.session.relayUrl, collectionUri: stored.session.collectionUri, pat: stored.session.pat };
      const r = await connectStandalone(base);
      if (!live) return;
      if (!r.ok || !r.projects) {
        if (r.reason === 'auth') {
          await sessions.clear();
          setNotice('Azure DevOps no longer accepts your saved token (it expired or was revoked). Sign in again.');
        } else setNotice(`Your saved sign-in could not be checked: ${r.message}`);
        return setResuming(false);
      }
      const last = sessions.lastProject(base.collectionUri);
      if (last && r.projects.some((p) => p.name === last)) setSession({ s: { ...base, project: last }, userName: r.userName ?? stored.session.userName, projects: r.projects, remembered: true });
      else setResume({ base, userName: r.userName, projects: r.projects }); // the project step, already signed in
      setResuming(false);
    })();
    return () => {
      live = false;
    };
  }, [host, sessions]);

  useEffect(() => {
    void detectHost().then(setHost);
    const onHash = () => setProbe(wantsProbe());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  if (!host) {
    return <ShellSkeleton label="Loading VCRM Sync" />;
  }
  if (host.isAdo && ado) {
    return probe ? <Suspense fallback={<ShellSkeleton label="Loading the probe" />}><ProbePage host={host} ado={ado} initialRelayUrl={runtimeConfig.relayUrl} /></Suspense> : <WorkspaceApp ado={ado} project={host.project} relayUrl={runtimeConfig.relayUrl} />;
  }
  if (resuming && !session) {
    return <ShellSkeleton label="Signing you in" />;
  }
  if (!session || !ado) {
    return <StandaloneSignIn key={resume ? 'resume' : 'new'} resume={resume} notice={notice} remembers={!!sessions} onConnected={open} />;
  }
  if (probe) {
    return (
      <Suspense fallback={<ShellSkeleton label="Loading the probe" />}>
        <ProbePage
          host={{ isAdo: false, collectionUri: session.s.collectionUri, project: session.s.project }}
          ado={ado}
          initialRelayUrl={session.s.relayUrl}
          connectedAs={session.userName}
          onSignOut={() => signOut()}
        />
      </Suspense>
    );
  }
  const current = session;
  function switchProject(project: string) {
    setSwitchTo(null);
    hasResults.current = false;
    clearAllResults(); // the results of the project left behind are cleared, as the question said
    setSession({ ...current, s: { ...current.s, project } });
    sessions?.rememberProject(current.s.collectionUri, project);
  }
  const who = session.userName ?? 'Signed in';
  const initials = who.split(/[\s@.]+/).filter(Boolean).map((w) => w[0]).filter((c) => /\p{L}/u.test(c)).slice(0, 2).join('').toUpperCase() || '?';
  const bar = (
    // The product header (owner, 2026-12-07; M06): mark and wordmark, where you are, and the account menu.
    <header className="brandbar" aria-label="VCRM Sync">
      <span className="brand"><BrandMark size={28} /><span className="word">VCRM <b>Sync</b></span></span>
      <span className="org" title={session.s.collectionUri}>{session.s.collectionUri.replace(/^https?:\/\//, '')}</span>
      <label className="proj" htmlFor="project-choice">
        <span className="sr">Project</span>
        <select id="project-choice" value={session.s.project} onChange={(e) => (hasResults.current ? setSwitchTo(e.target.value) : switchProject(e.target.value))}>
          {session.projects.map((p) => <option key={p.id} value={p.name}>{p.name}</option>)}
        </select>
      </label>
      <span className="spacer" />
      <AiChip onBar />
      <HelpButton onBar />
      <span className="signed" title={session.remembered ? `Remembered in this browser for ${SESSION_DAYS} days, encrypted, until you sign out` : sessions ? 'Not remembered: "Remember me" was off, so closing this tab signs you out' : 'Not remembered: this browser cannot keep it safely'}>
        {session.remembered ? `Signed in · ${SESSION_DAYS} days` : 'Signed in for this tab'}
      </span>
      <button type="button" className="avatar" popoverTarget="account-menu" aria-label={`${who}: account menu`}>{initials}</button>
      <div id="account-menu" className="account-menu" popover="auto" role="dialog" aria-label="Account">
        <p className="acct"><b>{who}</b><span>{session.s.collectionUri}</span></p>
        <label htmlFor="theme-choice">
          Theme
          <select id="theme-choice" value={theme} onChange={(e) => setTheme(e.target.value as ThemeChoice)}>
            <option value="">Follow system</option>
            <option value="light">Light</option>
            <option value="dark">Dark</option>
          </select>
        </label>
        <AiSettingsItem />
        <button type="button" className="btn small" onClick={() => signOut('Signed out. The saved sign-in was removed from this browser.')}>Sign out</button>
      </div>
    </header>
  );
  // A new project starts a fresh workspace: its own saved setup, query and results.
  return (
    <>
      <WorkspaceApp key={session.s.project} ado={ado} project={session.s.project} relayUrl={session.s.relayUrl} standaloneBar={bar} onResultsChange={onResultsChange} />
      {switchTo && <ConfirmSwitch from={session.s.project} to={switchTo} onStay={() => setSwitchTo(null)} onSwitch={() => switchProject(switchTo)} />}
    </>
  );
}

/** "AI settings" in the account menu (DEC-090), when the relay has AI. The menu is rendered inside the workspace, which opens the dialog. */
function AiSettingsItem() {
  const ai = useAiControls();
  if (!ai.available) return null;
  return (
    <button type="button" className="btn small" onClick={() => { document.getElementById('account-menu')?.hidePopover(); ai.openSettings(); }}>
      AI settings
    </button>
  );
}

/** Before switching project with results on screen (DEC-096, M11): the safe choice has focus; Escape stays. */
function ConfirmSwitch({ from, to, onStay, onSwitch }: { from: string; to: string; onStay: () => void; onSwitch: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
    return () => {
      if (d?.open) d.close();
      document.getElementById('project-choice')?.focus();
    };
  }, []);
  return (
    <div className="vcrm">
      <dialog ref={ref} className="confirm-dialog" aria-labelledby="switch-title" id="switch-dialog" onCancel={(e) => { e.preventDefault(); onStay(); }}>
        <h2 id="switch-title">Switch to {to}?</h2>
        <p>The results for {from} are cleared. The setup of {from} is saved, so Continue brings it back next time.</p>
        <div className="confirm-actions">
          <button type="button" className="btn" autoFocus onClick={onStay}>Stay in {from}</button>
          <button type="button" className="btn primary" onClick={onSwitch}><Icon name="arrow_swap" />Switch project</button>
        </div>
      </dialog>
    </div>
  );
}
