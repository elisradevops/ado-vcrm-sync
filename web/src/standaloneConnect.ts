// Standalone sign-in, as in DocGen: the collection (or organization) URL and a
// PAT prove the relay, the allowlist and the token, and return the projects the
// token can see; the user then picks one. Each failure becomes a message that
// says what to fix.
import { AdoHttpError, API } from './probe/adoRest';
import { adoRestStandalone, type StandaloneSession } from './hostServices';

export interface ProjectRef {
  id: string;
  name: string;
}

export interface ConnectResult {
  ok: boolean;
  userName?: string;
  /** The projects the token can see, by name. */
  projects?: ProjectRef[];
  message?: string;
  /** 'auth': the token was refused (expired, revoked, wrong); a remembered sign-in is then dropped. */
  reason?: 'auth' | 'other';
}

/** True when Azure DevOps (through the relay) refused the token itself. */
export function isAuthFailure(err: unknown): boolean {
  if (!(err instanceof AdoHttpError)) return false;
  return err.status === 401 || relayError(err.body).error === 'ado_auth_failed';
}

/** Projects are listed in pages; this many per page. */
export const PROJECT_PAGE = 200;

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
    if (err.status === 404) return 'The URL answers, but not as an Azure DevOps collection. Check the collection or organization URL.';
    if (err.status === 403) return 'Your token cannot list projects. It needs at least the Project and Team (Read) and Work Items (Read & write) scopes.';
    return `Azure DevOps answered HTTP ${err.status}.`;
  }
  return `Cannot reach the relay at ${s.relayUrl}. Check the relay URL and that the relay is running.`;
}

/** Signs in without a project and lists the projects the token can see, every page of them. */
export async function connectStandalone(s: Omit<StandaloneSession, 'project'>): Promise<ConnectResult> {
  const session = { ...s, project: '' };
  const ado = adoRestStandalone(session);
  try {
    const conn = await ado.get<{ authenticatedUser?: { providerDisplayName?: string } }>(`_apis/connectionData`);
    const projects: ProjectRef[] = [];
    for (let skip = 0; ; skip += PROJECT_PAGE) {
      const page = await ado.get<{ value?: ProjectRef[] }>(`_apis/projects?$top=${PROJECT_PAGE}&$skip=${skip}&api-version=${API}`);
      const items = page.value ?? [];
      projects.push(...items.map((p) => ({ id: p.id, name: p.name })));
      if (items.length < PROJECT_PAGE) break;
    }
    projects.sort((a, b) => a.name.localeCompare(b.name));
    if (!projects.length) return { ok: false, message: 'The token works, but it can see no projects in this collection.' };
    return { ok: true, userName: conn.authenticatedUser?.providerDisplayName, projects };
  } catch (err) {
    return { ok: false, message: describeConnectError(err, session), reason: isAuthFailure(err) ? 'auth' : 'other' };
  }
}
