// Phase 0 probe page. Each card runs one checklist item from the plan and
// records steps + a verdict; "Copy report" produces the JSON the ADR is
// written from. Secrets typed here (PAT, Open WebUI key) live only in
// component state and are never stored or included in the report.
import { useState, type ReactNode } from 'react';
import {
  CssBaseline,
  ThemeProvider,
  createTheme,
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  Divider,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import { PROBE_ITEMS, type ProbeItemId, type ProbeReport, type ProbeResult, type ProbeVerdict } from '@vcrm-sync/shared';
import { extensionDataManager, type HostInfo } from './hostServices';
import { runtimeConfig } from './runtimeConfig';
import { cleanGraphToken } from './source/sharepoint';
import type { AdoRest } from './probe/adoRest';
import {
  openSignInPopup,
  runGraphDirectProbe,
  runGraphProbe,
  runIframeProbe,
  runOpenWebUiProbe,
  runSignInProbe,
  tryOpenBlankPopup,
} from './probe/relayProbes';
import { runExtDataProbe } from './probe/extDataProbe';
import { runProcessProbe } from './probe/processProbe';
import { runRevisionsProbe } from './probe/revisionsProbe';
import { runCustomerIdProbe } from './probe/customerIdProbe';
import { runColumnTypesProbe, runQueryProbe, type QueryColumn } from './probe/queryProbe';
import { runIntegrityProbe } from './probe/integrityProbe';
import { downloadResult, triggerDownload, PROBE_FILE_NAME, type DownloadMethod } from './probe/downloadProbe';

/** Darker fills than MUI's own green, orange and light blue, so white labels keep 4.5:1 (WCAG 1.4.3). */
const CHIP_FILL: Partial<Record<string, string>> = { success: '#1e6b34', warning: '#8a4500', info: '#01579b' };

const VERDICT_LABEL: Record<ProbeVerdict, { label: string; color: 'default' | 'success' | 'warning' | 'error' | 'info' }> = {
  not_run: { label: 'Not run', color: 'default' },
  running: { label: 'Running…', color: 'info' },
  works: { label: '✓ Works', color: 'success' },
  works_with_change: { label: '! Works with a change', color: 'warning' },
  blocked: { label: '⊘ Blocked', color: 'error' },
  error: { label: '⊘ Error', color: 'error' },
};

const thirtyDaysAgo = () => new Date(Date.now() - 30 * 86_400_000).toISOString().slice(0, 19) + 'Z';

interface ProbePageProps {
  host: HostInfo;
  ado: AdoRest;
  initialRelayUrl: string;
  connectedAs?: string;
  onSignOut?: () => void;
}

// The probe page is the only MUI screen: its theme and baseline load with it, never with the workspace or sign-in.
const probeTheme = createTheme({ palette: { primary: { main: '#1B458F' }, secondary: { main: '#FDE134', contrastText: '#1c2024' } }, typography: { fontSize: 13 } });

export default function ProbePageThemed(props: ProbePageProps) {
  return (
    <ThemeProvider theme={probeTheme}>
      <CssBaseline />
      <ProbePage {...props} />
    </ThemeProvider>
  );
}

export function ProbePage({ host, ado, initialRelayUrl, connectedAs, onSignOut }: ProbePageProps) {
  const [results, setResults] = useState<Partial<Record<ProbeItemId, ProbeResult>>>({});
  const [sessionToken, setSessionToken] = useState<string>('');
  const [copied, setCopied] = useState('');
  const [queryColumns, setQueryColumns] = useState<QueryColumn[]>([]);
  const [downloads, setDownloads] = useState<{ method: DownloadMethod; triggered: { ok: boolean; detail: string }; userSawFile?: boolean }[]>([]);
  const [inputs, setInputs] = useState({
    relayUrl: initialRelayUrl,
    workItemType: 'Requirement',
    workItemId: '',
    asOf: thirtyDaysAgo(),
    sharingLink: '',
    openWebUiKey: '',
    openWebUiUrl: runtimeConfig.openWebUiUrl,
    graphToken: '',
    models: '',
    queryRef: '',
    hiddenItemId: '',
  });

  const set = (key: keyof typeof inputs) => (e: React.ChangeEvent<HTMLInputElement>) => setInputs((s) => ({ ...s, [key]: e.target.value }));
  const workItemId = inputs.workItemId ? Number(inputs.workItemId) : undefined;

  async function run(id: ProbeItemId, job: () => Promise<ProbeResult>) {
    setResults((r) => ({ ...r, [id]: { id, verdict: 'running', summary: '', steps: [] } }));
    try {
      const result = await job();
      setResults((r) => ({ ...r, [id]: result }));
    } catch (err) {
      setResults((r) => ({ ...r, [id]: { id, verdict: 'error', summary: (err as Error).message, steps: [] } }));
    }
  }

  const needRelay = !inputs.relayUrl;

  const report: ProbeReport = {
    app: 'ado-vcrm-sync-probe',
    version: '0.0.1',
    host: {
      collectionUri: host.collectionUri,
      project: host.project,
      userAgent: navigator.userAgent,
    },
    results: PROBE_ITEMS.map((p) => results[p.id] ?? { id: p.id, verdict: 'not_run' as const, summary: '', steps: [] }),
  };
  const reportJson = JSON.stringify(report, null, 2);

  async function copyReport() {
    try {
      await navigator.clipboard.writeText(reportJson);
      setCopied('Report copied to the clipboard.');
    } catch {
      setCopied('The clipboard is blocked in this frame. Select the text below and copy it by hand.');
    }
  }

  function tryDownload(method: DownloadMethod) {
    const triggered = triggerDownload(method); // synchronous, inside the click
    const next = [...downloads.filter((d) => d.method !== method), { method, triggered }];
    setDownloads(next);
    setResults((r) => ({ ...r, download: downloadResult(next) }));
  }
  function confirmDownload(method: DownloadMethod, userSawFile: boolean) {
    const next = downloads.map((d) => (d.method === method ? { ...d, userSawFile } : d));
    setDownloads(next);
    setResults((r) => ({ ...r, download: downloadResult(next) }));
  }
  const pendingDownload = downloads.find((d) => d.triggered.ok && d.userSawFile === undefined);

  const cards: Record<ProbeItemId, { fields?: ReactNode; action: ReactNode }> = {
    iframe: {
      action: (
        <Button
          variant="contained"
          disabled={needRelay}
          onClick={() => {
            const popupOpened = tryOpenBlankPopup(); // must stay synchronous inside the click
            void run('iframe', () => runIframeProbe({ relayUrl: inputs.relayUrl, popupOpened }));
          }}
        >
          Check this frame
        </Button>
      ),
    },
    signin: {
      action: (
        <Button
          variant="contained"
          disabled={needRelay}
          onClick={() => {
            const { popup, requestId } = openSignInPopup(inputs.relayUrl); // synchronous, before any await
            void run('signin', async () => {
              const out = await runSignInProbe({ relayUrl: inputs.relayUrl, popup, requestId });
              if (out.sessionToken) setSessionToken(out.sessionToken);
              return out.result;
            });
          }}
        >
          Sign in with Microsoft
        </Button>
      ),
    },
    graph: {
      fields: (
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1}>
          <TextField size="small" fullWidth label="SharePoint sharing link to a VCRM" value={inputs.sharingLink} onChange={set('sharingLink')} />
          <TextField size="small" type="password" label="Or a Graph Explorer token (direct, no relay)" value={inputs.graphToken} onChange={set('graphToken')} autoComplete="off" sx={{ minWidth: 260 }} />
        </Stack>
      ),
      action: (
        <Stack direction="row" spacing={1}>
          <Button
            variant="contained"
            disabled={!inputs.graphToken || !inputs.sharingLink}
            onClick={() => void run('graph', () => runGraphDirectProbe({ token: cleanGraphToken(inputs.graphToken), link: inputs.sharingLink }))}
          >
            Resolve and download directly
          </Button>
          <Button
            variant="outlined"
            disabled={needRelay || !sessionToken || !inputs.sharingLink}
            onClick={() => void run('graph', () => runGraphProbe({ relayUrl: inputs.relayUrl, sessionToken, link: inputs.sharingLink }))}
          >
            {sessionToken ? 'Through the relay' : 'Through the relay (sign in first, item 2)'}
          </Button>
        </Stack>
      ),
    },
    openwebui: {
      fields: (
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1}>
          <TextField size="small" label="Open WebUI address (direct; empty = through the relay)" value={inputs.openWebUiUrl} onChange={set('openWebUiUrl')} sx={{ minWidth: 280 }} />
          <TextField size="small" type="password" label="Your Open WebUI API key" value={inputs.openWebUiKey} onChange={set('openWebUiKey')} autoComplete="off" sx={{ minWidth: 260 }} />
          <TextField size="small" fullWidth label="Models to try (comma-separated; empty = first 3 listed)" value={inputs.models} onChange={set('models')} />
        </Stack>
      ),
      action: (
        <Button
          variant="contained"
          disabled={(needRelay && !inputs.openWebUiUrl.trim()) || !inputs.openWebUiKey}
          onClick={() =>
            void run('openwebui', () =>
              runOpenWebUiProbe({
                relayUrl: inputs.relayUrl,
                directUrl: inputs.openWebUiUrl.trim() || undefined,
                userKey: inputs.openWebUiKey,
                models: inputs.models.split(',').map((m) => m.trim()).filter(Boolean),
              }),
            )
          }
        >
          Try models
        </Button>
      ),
    },
    extdata: {
      action: (
        <Button variant="contained" disabled={!host.isAdo} onClick={() => void run('extdata', () => runExtDataProbe(() => extensionDataManager(host)))}>
          {host.isAdo ? 'Measure limits' : 'Only inside Azure DevOps'}
        </Button>
      ),
    },
    process: {
      action: (
        <Button
          variant="contained"
          onClick={() => void run('process', async () => (await runProcessProbe({ ado, workItemType: inputs.workItemType, workItemId })).result)}
        >
          Read process metadata
        </Button>
      ),
    },
    revisions: {
      fields: <TextField size="small" label="As of (UTC, ISO 8601)" value={inputs.asOf} onChange={set('asOf')} sx={{ minWidth: 260 }} />,
      action: (
        <Button
          variant="contained"
          disabled={!inputs.asOf}
          onClick={() => void run('revisions', () => runRevisionsProbe({ ado, workItemType: inputs.workItemType, asOfIso: inputs.asOf, workItemId }))}
        >
          Run as-of queries
        </Button>
      ),
    },
    query: {
      fields: (
        <TextField
          size="small"
          fullWidth
          label="Saved query: path or ID"
          placeholder="Shared Queries/VCRM/Customer requirements"
          value={inputs.queryRef}
          onChange={set('queryRef')}
        />
      ),
      action: (
        <Button
          variant="contained"
          disabled={!inputs.queryRef}
          onClick={() =>
            void run('query', async () => {
              const out = await runQueryProbe({ ado, queryRef: inputs.queryRef });
              setQueryColumns(out.columns);
              return out.result;
            })
          }
        >
          Read and run the query
        </Button>
      ),
    },
    download: {
      fields: pendingDownload && (
        <Alert
          severity="info"
          action={
            <Stack direction="row" spacing={1}>
              <Button size="small" onClick={() => confirmDownload(pendingDownload.method, true)}>
                Yes, it arrived
              </Button>
              <Button size="small" onClick={() => confirmDownload(pendingDownload.method, false)}>
                No
              </Button>
            </Stack>
          }
        >
          Did your browser save or open <b>{PROBE_FILE_NAME}</b>?
        </Alert>
      ),
      action: (
        <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
          <Button variant="contained" onClick={() => tryDownload('anchor')}>
            Download a test file
          </Button>
          <Button variant="outlined" onClick={() => tryDownload('newTab')}>
            Open it in a new tab instead
          </Button>
        </Stack>
      ),
    },
    columnTypes: {
      action: (
        <Button
          variant="contained"
          disabled={queryColumns.length === 0}
          onClick={() => void run('columnTypes', async () => (await runColumnTypesProbe({ ado, columns: queryColumns })).result)}
        >
          {queryColumns.length ? `Classify ${queryColumns.length} column(s)` : 'Run check 9 first'}
        </Button>
      ),
    },
    integrity: {
      fields: (
        <TextField
          size="small"
          label="Deleted or unreadable work item ID (optional)"
          value={inputs.hiddenItemId}
          onChange={set('hiddenItemId')}
          sx={{ minWidth: 320 }}
        />
      ),
      action: (
        <Button
          variant="contained"
          disabled={!inputs.queryRef}
          onClick={() =>
            void run('integrity', () =>
              runIntegrityProbe({ ado, queryRef: inputs.queryRef, hiddenItemId: inputs.hiddenItemId ? Number(inputs.hiddenItemId) : undefined }),
            )
          }
        >
          {inputs.queryRef ? 'Read the whole query' : 'Enter the saved query in check 9 first'}
        </Button>
      ),
    },
    customerId: {
      action: (
        <Button
          variant="contained"
          onClick={() => void run('customerId', async () => (await runCustomerIdProbe({ ado, workItemType: inputs.workItemType })).result)}
        >
          Find the Customer ID field
        </Button>
      ),
    },
  };

  return (
    <Box component="main" sx={{ p: 2, maxWidth: 1100, mx: 'auto', display: 'flex', flexDirection: 'column', gap: 2 }}>
      <Stack spacing={0.5}>
        <Typography variant="overline" color="text.secondary">
          VCRM Sync · Phase 0
        </Typography>
        <Typography variant="h5" component="h1">
          Platform probe
        </Typography>
        <Typography color="text.secondary">
          Run each check on this server, then copy the report. Checks marked Future belong to features moved out of version 1 and can be skipped. Nothing here writes to work items: the Removed check uses validateOnly, and the
          Extension Data check deletes what it writes.
        </Typography>
      </Stack>

      <Alert
        severity={host.isAdo ? 'success' : 'info'}
        action={
          onSignOut && (
            <Button color="inherit" size="small" onClick={onSignOut}>
              Sign out
            </Button>
          )
        }
      >
        {host.isAdo
          ? `Running inside Azure DevOps · ${host.collectionUri} · project "${host.project}"`
          : `Standalone · ${host.collectionUri} · project "${host.project}"${connectedAs ? ` · signed in as ${connectedAs}` : ''}. Calls to Azure DevOps go through the relay.`}
      </Alert>

      <Card variant="outlined">
        <CardContent>
          <Stack spacing={1.5}>
            <Typography variant="subtitle2" component="h2">Settings</Typography>
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1}>
              <TextField size="small" fullWidth label="Relay URL" placeholder="https://vcrm-relay.example.com" value={inputs.relayUrl} onChange={set('relayUrl')} />
              <TextField size="small" label="Work item type" value={inputs.workItemType} onChange={set('workItemType')} />
              <TextField size="small" label="Test work item ID (optional)" value={inputs.workItemId} onChange={set('workItemId')} />
            </Stack>
          </Stack>
        </CardContent>
      </Card>

      {PROBE_ITEMS.map((item) => {
        const r = results[item.id];
        const v = VERDICT_LABEL[r?.verdict ?? 'not_run'];
        return (
          <Card key={item.id} variant="outlined" component="section" aria-labelledby={`h-${item.id}`}>
            <CardContent>
              <Stack spacing={1.25}>
                <Stack direction="row" justifyContent="space-between" alignItems="center" flexWrap="wrap" gap={1}>
                  <Typography id={`h-${item.id}`} variant="subtitle1" component="h2">
                    {item.title}
                  </Typography>
                  <Stack direction="row" spacing={1}>
                    {item.future && <Chip size="small" label="Future, not needed for version 1" variant="outlined" />}
                    <Chip size="small" label={v.label} color={v.color} variant={r ? 'filled' : 'outlined'} sx={r && CHIP_FILL[v.color] ? { bgcolor: CHIP_FILL[v.color], color: '#fff' } : undefined} />
                  </Stack>
                </Stack>
                {cards[item.id].fields}
                <Box>{cards[item.id].action}</Box>
                {r?.summary && (
                  <Typography variant="body2" role="status">
                    {r.summary}
                  </Typography>
                )}
                {!!r?.steps.length && (
                  <Box component="ul" sx={{ m: 0, pl: 2.5, fontFamily: 'ui-monospace, Menlo, monospace', fontSize: 12 }}>
                    {r.steps.map((s, i) => (
                      <li key={i} style={{ color: s.ok ? undefined : '#b4232c', overflowWrap: 'anywhere' }}>
                        {s.ok ? '✓' : '✗'} {s.name}: {s.detail}
                      </li>
                    ))}
                  </Box>
                )}
              </Stack>
            </CardContent>
          </Card>
        );
      })}

      <Divider />
      <Stack spacing={1}>
        <Stack direction="row" spacing={1} alignItems="center">
          <Button variant="outlined" onClick={() => void copyReport()}>
            Copy report
          </Button>
          {copied && (
            <Typography variant="body2" role="status">
              {copied}
            </Typography>
          )}
        </Stack>
        <TextField multiline minRows={6} maxRows={16} value={reportJson} slotProps={{ input: { readOnly: true } }} label="Report (JSON)" />
      </Stack>
    </Box>
  );
}
