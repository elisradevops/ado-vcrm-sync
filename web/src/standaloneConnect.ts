// Standalone sign-in check: proves the relay, the allowlist, the PAT and the
// project in one go, and turns each failure into a message that says what to fix.
import { AdoHttpError, API } from './probe/adoRest';
import { adoRestStandalone, type StandaloneSession } from './hostServices';

export interface ConnectResult {
  ok: boolean;
  userName?: string;
  projectName?: string;
  message?: string;
}

function relayError(body: string): { error?: string; cause?: string | null } {
  try {
    return JSON.parse(body) as { error?: string; cause?: string | null };
  } catch {
    return {};
  }
}

export function describeConnectError(err: unknown, s: StandaloneSession): string {
  if (err instanceof AdoHttpError) {
    const { error, cause } = relayError(err.body);
    if (error === 'standalone_not_configured') return 'The relay is not set up for standalone use. Ask the tool admin to set ADO_ALLOWED_ORG_URLS.';
    if (error === 'ado_url_not_allowed') return `The relay does not allow ${s.collectionUri}. Check the URL, or ask the tool admin to add it to ADO_ALLOWED_ORG_URLS.`;
    if (error === 'missing_pat') return 'Enter a personal access token.';
    if (error === 'ado_auth_failed' || err.status === 401) return 'Azure DevOps rejected the personal access token. Check that it is valid and not expired.';
    if (error === 'ado_unreachable')
      return cause && /CERT|SELF_SIGNED|UNABLE_TO_VERIFY/.test(cause)
        ? `The relay does not trust the Azure DevOps certificate (${cause}). The tool admin can add the company CA with NODE_EXTRA_CA_CERTS.`
        : `The relay cannot reach Azure DevOps${cause ? ` (${cause})` : ''}. Check the collection URL.`;
    if (error === 'ado_timeout') return 'Azure DevOps did not answer in time. Try again.';
    if (err.status === 404) return `Project "${s.project}" was not found in this collection.`;
    if (err.status === 403) return 'Your token does not have access to this project. It needs at least the Work Items (Read) and Project (Read) scopes.';
    return `Azure DevOps answered HTTP ${err.status}.`;
  }
  return `Cannot reach the relay at ${s.relayUrl}. Check the relay URL and that the relay is running.`;
}

export async function connectStandalone(s: StandaloneSession): Promise<ConnectResult> {
  const ado = adoRestStandalone(s);
  try {
    const conn = await ado.get<{ authenticatedUser?: { providerDisplayName?: string } }>(`_apis/connectionData`);
    const project = await ado.get<{ name: string }>(`_apis/projects/${encodeURIComponent(s.project)}?api-version=${API}`);
    return { ok: true, userName: conn.authenticatedUser?.providerDisplayName, projectName: project.name };
  } catch (err) {
    return { ok: false, message: describeConnectError(err, s) };
  }
}
