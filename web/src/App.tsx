// Chooses the mode: inside Azure DevOps (SDK token, direct calls) or
// standalone (sign-in screen, calls forwarded by the relay).
import { useEffect, useState } from 'react';
import { Box, CircularProgress } from '@mui/material';
import { adoRestInAdo, adoRestStandalone, detectHost, type HostInfo, type StandaloneSession } from './hostServices';
import { StandaloneSignIn } from './StandaloneSignIn';
import { ProbePage } from './ProbePage';
import { runtimeConfig } from './runtimeConfig';

export default function App() {
  const [host, setHost] = useState<HostInfo | null>(null);
  const [session, setSession] = useState<{ s: StandaloneSession; userName?: string } | null>(null);

  useEffect(() => {
    void detectHost().then(setHost);
  }, []);

  if (!host) {
    return (
      <Box sx={{ display: 'grid', placeItems: 'center', minHeight: 200 }} role="status" aria-label="Loading">
        <CircularProgress size={28} />
      </Box>
    );
  }
  if (host.isAdo) {
    return <ProbePage host={host} ado={adoRestInAdo(host)} initialRelayUrl={runtimeConfig.relayUrl} />;
  }
  if (!session) {
    return <StandaloneSignIn onConnected={(s, userName) => setSession({ s, userName })} />;
  }
  return (
    <ProbePage
      host={{ isAdo: false, collectionUri: session.s.collectionUri, project: session.s.project }}
      ado={adoRestStandalone(session.s)}
      initialRelayUrl={session.s.relayUrl}
      connectedAs={session.userName}
      onSignOut={() => setSession(null)}
    />
  );
}
