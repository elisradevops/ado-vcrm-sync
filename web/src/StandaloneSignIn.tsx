// Standalone sign-in (requirement DEP-2), as in DocGen: ADO collection URL,
// project and a personal access token. The PAT stays in memory only; a
// reload asks for it again.
import { useState } from 'react';
import { Alert, Box, Button, Card, CardContent, Stack, TextField, Typography } from '@mui/material';
import { runtimeConfig } from './runtimeConfig';
import { connectStandalone } from './standaloneConnect';
import type { StandaloneSession } from './hostServices';

export function StandaloneSignIn({ onConnected }: { onConnected: (s: StandaloneSession, userName?: string) => void }) {
  const [form, setForm] = useState({ relayUrl: runtimeConfig.relayUrl, collectionUri: runtimeConfig.adoUrl, project: '', pat: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const ready = form.relayUrl && form.collectionUri && form.project && form.pat;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!ready) return;
    setBusy(true);
    setError('');
    const session: StandaloneSession = {
      relayUrl: form.relayUrl.trim().replace(/\/+$/, ''),
      collectionUri: form.collectionUri.trim().replace(/\/+$/, ''),
      project: form.project.trim(),
      pat: form.pat.trim(),
    };
    const r = await connectStandalone(session);
    setBusy(false);
    if (r.ok) onConnected({ ...session, project: r.projectName ?? session.project }, r.userName);
    else setError(r.message ?? 'Could not connect.');
  }

  return (
    <Box sx={{ p: 2, maxWidth: 560, mx: 'auto', mt: { xs: 2, sm: 8 } }}>
      <Card variant="outlined">
        <CardContent>
          <Stack component="form" spacing={2} onSubmit={submit} noValidate>
            <Stack spacing={0.5}>
              <Typography variant="overline" color="text.secondary">
                VCRM Sync · standalone
              </Typography>
              <Typography variant="h5" component="h1">
                Connect to Azure DevOps
              </Typography>
              <Typography variant="body2" color="text.secondary">
                Use a personal access token with Work Items (Read) and Project and Team (Read). It is kept only in this browser tab.
              </Typography>
            </Stack>
            {error && (
              <Alert severity="error" role="alert">
                {error}
              </Alert>
            )}
            <TextField
              id="collectionUri"
              label="Collection URL"
              placeholder="https://tfs.company.local/DefaultCollection"
              value={form.collectionUri}
              onChange={set('collectionUri')}
              required
              fullWidth
            />
            <TextField id="project" label="Project" value={form.project} onChange={set('project')} required fullWidth />
            <TextField id="pat" label="Personal access token" type="password" value={form.pat} onChange={set('pat')} autoComplete="off" required fullWidth />
            {!runtimeConfig.relayUrl && (
              <TextField id="relayUrl" label="Relay URL" placeholder="https://vcrm-relay.company.local" value={form.relayUrl} onChange={set('relayUrl')} required fullWidth />
            )}
            <Box>
              <Button type="submit" variant="contained" disabled={!ready || busy}>
                {busy ? 'Connecting…' : 'Connect'}
              </Button>
            </Box>
          </Stack>
        </CardContent>
      </Card>
    </Box>
  );
}
