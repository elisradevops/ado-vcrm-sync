// Chooses the mode: inside Azure DevOps (SDK token, direct calls) or
// standalone (sign-in screen, calls forwarded by the relay). The workspace is
// the default view; the platform probe stays reachable at #probe.
import { useEffect, useMemo, useState } from 'react';
import { Box, CircularProgress } from '@mui/material';
import { adoRestInAdo, adoRestStandalone, detectHost, type HostInfo, type StandaloneSession } from './hostServices';
import { StandaloneSignIn } from './StandaloneSignIn';
import { ProbePage } from './ProbePage';
import { runtimeConfig } from './runtimeConfig';
import { WorkspaceApp } from './workspace/WorkspaceApp';
import { useTheme, type ThemeChoice } from './workspace/hostTheme';

const wantsProbe = () => location.hash === '#probe';

export default function App() {
  const [host, setHost] = useState<HostInfo | null>(null);
  const [session, setSession] = useState<{ s: StandaloneSession; userName?: string } | null>(null);
  const [probe, setProbe] = useState(wantsProbe());
  const [theme, setTheme] = useState<ThemeChoice>('');
  useTheme(host?.isAdo ?? false, theme);
  // One client per host or session, so a re-render (a theme change) does not reload what depends on it.
  const ado = useMemo(() => (host?.isAdo ? adoRestInAdo(host) : session ? adoRestStandalone(session.s) : null), [host, session]);

  useEffect(() => {
    void detectHost().then(setHost);
    const onHash = () => setProbe(wantsProbe());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  if (!host) {
    return (
      <Box sx={{ display: 'grid', placeItems: 'center', minHeight: 200 }} role="status" aria-label="Loading">
        <CircularProgress size={28} />
      </Box>
    );
  }
  if (host.isAdo && ado) {
    return probe ? <ProbePage host={host} ado={ado} initialRelayUrl={runtimeConfig.relayUrl} /> : <WorkspaceApp ado={ado} project={host.project} relayUrl={runtimeConfig.relayUrl} />;
  }
  if (!session || !ado) {
    return <StandaloneSignIn onConnected={(s, userName) => setSession({ s, userName })} />;
  }
  if (probe) {
    return (
      <ProbePage
        host={{ isAdo: false, collectionUri: session.s.collectionUri, project: session.s.project }}
        ado={ado}
        initialRelayUrl={session.s.relayUrl}
        connectedAs={session.userName}
        onSignOut={() => setSession(null)}
      />
    );
  }
  const bar = (
    <div className="standalone-bar" role="region" aria-label="Standalone session">
      <span>Standalone · {session.s.collectionUri}{session.userName ? ` · ${session.userName}` : ''}</span>
      <span className="spacer" />
      <label htmlFor="theme-choice">
        Theme{' '}
        <select id="theme-choice" value={theme} onChange={(e) => setTheme(e.target.value as ThemeChoice)}>
          <option value="">Follow system</option>
          <option value="light">Light</option>
          <option value="dark">Dark</option>
        </select>
      </label>
      <button type="button" className="btn small" onClick={() => setSession(null)}>Sign out</button>
    </div>
  );
  return <WorkspaceApp ado={ado} project={session.s.project} relayUrl={session.s.relayUrl} standaloneBar={bar} />;
}
