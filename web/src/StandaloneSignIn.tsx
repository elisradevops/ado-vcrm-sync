// Standalone sign-in (requirement DEP-2), as in DocGen: the collection (or
// organization) URL and a personal access token first, then the project, picked
// from the ones the token can see. The sign-in is remembered for 30 days, the
// token encrypted (DEC-086, session/sessionStore.ts); Sign out removes it.
import { useState } from 'react';
import { m } from 'motion/react';
import { EASE, T } from './fx/motion';
import { useShownBusy } from './fx/useShownBusy';
import { BrandMark } from './brand/BrandMark';
import { FX } from './fx/flag';
import { Alert, Autocomplete, Box, Button, Card, CardContent, CircularProgress, Stack, TextField, Typography } from '@mui/material';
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
  onConnected: (s: StandaloneSession, userName: string | undefined, projects: ProjectRef[]) => void;
  /** A remembered sign-in that is still good: open at the project step. */
  resume?: { base: Omit<StandaloneSession, 'project'>; userName?: string; projects: ProjectRef[] } | null;
  /** Why the sign-in page is shown again (expired, signed out, token refused). */
  notice?: string;
  /** Whether this browser can keep the sign-in (DEC-086: https or localhost). */
  remembers: boolean;
}) {
  const [form, setForm] = useState({ relayUrl: resume?.base.relayUrl ?? runtimeConfig.relayUrl, collectionUri: resume?.base.collectionUri ?? lastOrg() ?? runtimeConfig.adoUrl, pat: resume?.base.pat ?? '' });
  const [busy, setBusy] = useState(false);
  const connecting = useShownBusy(busy);
  const [error, setError] = useState('');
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
    const r = await connectStandalone(base());
    setBusy(false);
    if (!r.ok || !r.projects) return setError(r.message ?? 'Could not connect.');
    setFound({ projects: r.projects, userName: r.userName });
    rememberOrg(base().collectionUri);
    setProject(r.projects.length === 1 ? r.projects[0] : null);
  }

  function open(e: React.FormEvent) {
    e.preventDefault();
    if (project && found) onConnected({ ...base(), project: project.name }, found.userName, found.projects);
  }

  return (
    <Box component="main" sx={{ p: 2, maxWidth: 560, mx: 'auto', mt: { xs: 2, sm: 8 } }}>
      {/* Preview: the card rises in; the URL-and-token step and the project step slide. */}
      <FxRise>
      <Card variant="outlined">
        <CardContent>
          <Stack spacing={2}>
            <Stack spacing={0.5}>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25, mb: 1 }}>
                <BrandMark size={30} />
                <Typography component="span" sx={{ fontSize: 20, fontWeight: 800, letterSpacing: '-.01em' }}>
                  VCRM <Box component="span" sx={{ color: 'primary.main' }}>Sync</Box>
                </Typography>
              </Box>
              <Typography variant="h5" component="h1">
                {found ? 'Choose the project' : 'Connect to Azure DevOps'}
              </Typography>
              <Typography variant="body2" color="text.secondary">
                {found
                  ? `Signed in${found.userName ? ` as ${found.userName}` : ''} to ${form.collectionUri.trim()}. ${found.projects.length} ${found.projects.length === 1 ? 'project' : 'projects'} available.`
                  : `Use a personal access token with Work Items (Read & write) and Project and Team (Read). ${remembers ? 'You stay signed in on this browser for 30 days, encrypted, until you sign out.' : 'This page is not on https, so the sign-in is kept only in this tab.'}`}
              </Typography>
            </Stack>
            {notice && !error && (
              <Alert severity="info" role="status">
                {notice}
              </Alert>
            )}
            {error && (
              <Alert severity="error" role="alert">
                {error}
              </Alert>
            )}
            <FxSwap k={found ? 'project' : 'connect'}>
            {!found ? (
              <Stack component="form" spacing={2} onSubmit={connect} noValidate>
                <TextField
                  id="collectionUri"
                  label="Collection or organization URL"
                  placeholder="https://tfs.company.local/DefaultCollection or https://dev.azure.com/org"
                  value={form.collectionUri}
                  onChange={set('collectionUri')}
                  required
                  fullWidth
                />
                <TextField id="pat" label="Personal access token" type="password" value={form.pat} onChange={set('pat')} autoComplete="off" required fullWidth />
                {!runtimeConfig.relayUrl && (
                  <TextField id="relayUrl" label="Relay URL" placeholder="https://vcrm-relay.company.local" value={form.relayUrl} onChange={set('relayUrl')} required fullWidth />
                )}
                <Box>
                  <Button type="submit" variant="contained" disabled={!ready || busy} startIcon={connecting ? <CircularProgress size={14} color="inherit" aria-hidden="true" /> : undefined}>
                    {busy ? 'Connecting…' : 'Connect'}
                  </Button>
                </Box>
              </Stack>
            ) : (
              <Stack component="form" spacing={2} onSubmit={open} noValidate>
                <Autocomplete
                  id="project"
                  options={found.projects}
                  value={project}
                  onChange={(_, v) => setProject(v)}
                  getOptionLabel={(p) => p.name}
                  isOptionEqualToValue={(a, b) => a.id === b.id}
                  autoHighlight
                  disablePortal
                  slotProps={{ popper: { placement: 'bottom-start', modifiers: [{ name: 'flip', enabled: false }] } }}
                  renderInput={(params) => <TextField {...params} label="Project" autoFocus required />}
                />
                <Stack direction="row" spacing={1}>
                  <Button type="submit" variant="contained" disabled={!project}>
                    Open project
                  </Button>
                  <Button type="button" onClick={() => { setFound(null); setProject(null); }}>
                    Use another URL or token
                  </Button>
                </Stack>
              </Stack>
            )}
            </FxSwap>
          </Stack>
        </CardContent>
      </Card>
      </FxRise>
    </Box>
  );
}

function FxRise({ children }: { children: React.ReactNode }) {
  if (!FX) return <>{children}</>;
  return <m.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: T.mod2, ease: EASE.enter }}>{children}</m.div>;
}

function FxSwap({ k, children }: { k: string; children: React.ReactNode }) {
  if (!FX) return <>{children}</>;
  return (
    // The next part slides in at once; it never waits for the previous one to leave.
    <m.div key={k} initial={{ opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: T.mod2, ease: EASE.enter }}>{children}</m.div>
  );
}
