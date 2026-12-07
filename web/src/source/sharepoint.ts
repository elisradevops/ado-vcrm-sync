// The customer file from SharePoint or OneDrive (owner's task 13, DEC-089):
// a link is resolved and the latest version downloaded through the relay's
// /sp routes, with the user's own Microsoft token. The token comes from the
// relay sign-in (the Entra app, when it is registered) or from Graph
// Explorer: the user pastes it, it stays in this tab's memory, and it is sent
// per request in X-Graph-Token, never stored or logged.
import { openSignInPopup, waitForAuthMessage } from '../probe/relayProbes';

export const GRAPH_EXPLORER_URL = 'https://developer.microsoft.com/en-us/graph/graph-explorer';

export type SpAuth = { kind: 'token'; token: string } | { kind: 'session'; sessionToken: string; name?: string };

export interface SpFile {
  driveId: string;
  itemId: string;
  name: string;
  size?: number;
  lastModified?: string;
  modifiedBy?: string;
  webUrl?: string;
}

const trim = (u: string) => u.replace(/\/+$/, '');
const headersFor = (auth: SpAuth): Record<string, string> => (auth.kind === 'token' ? { 'X-Graph-Token': auth.token } : { Authorization: `Bearer ${auth.sessionToken}` });

/** A pasted token as Graph Explorer shows it, without "Bearer ", quotes or line breaks. */
export function cleanGraphToken(raw: string): string {
  return raw.trim().replace(/^bearer\s+/i, '').replace(/^["']|["']$/g, '').replace(/\s+/g, '');
}

/**
 * What the token says about itself (a JWT's payload is readable without its
 * key): who it is for and when it expires, so the page can say so. Nothing is
 * verified here; Graph checks the token. Null for an opaque token.
 */
export function describeGraphToken(token: string, now = Date.now()): { account?: string; expiresAt?: Date; expired: boolean } | null {
  const part = token.split('.')[1];
  if (!part) return null;
  try {
    const json = JSON.parse(atob(part.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(part.length / 4) * 4, '='))) as { exp?: number; upn?: string; unique_name?: string; preferred_username?: string };
    const expiresAt = typeof json.exp === 'number' ? new Date(json.exp * 1000) : undefined;
    return { account: json.upn ?? json.preferred_username ?? json.unique_name, expiresAt, expired: !!expiresAt && expiresAt.getTime() <= now };
  } catch {
    return null;
  }
}

/** The cause and the fix, in plain words, for a failed SharePoint step. */
export function explainSpError(status: number, code: string | undefined, auth: SpAuth['kind']): string {
  const retoken = auth === 'token' ? 'Copy a new token from Graph Explorer (it lasts about an hour) and try again.' : 'Sign in with Microsoft again.';
  if (code === 'invalid_link') return 'Paste a link to the file in SharePoint or OneDrive, as "Copy link" or the browser shows it (https://….sharepoint.com/…).';
  if (code === 'invalid_graph_token') return 'That is not an access token. In Graph Explorer, open "Access token" and copy the whole token.';
  if (code === 'sign_in_not_configured') return 'Microsoft sign-in is not set up on the relay. Use a Graph Explorer token instead.';
  if (code === 'not_signed_in') return 'The sign-in has ended. Sign in with Microsoft again.';
  if (code === 'file_too_large') return 'The file is larger than 50 MB. Save a smaller copy, or download it and upload it here.';
  if (status === 401) return `Microsoft did not accept the token: it has expired or is not valid. ${retoken}`;
  if (status === 403) {
    return auth === 'token'
      ? 'Access was refused. In Graph Explorer, open "Modify permissions" and consent to Files.Read.All, then copy a new token. If it is still refused, you do not have access to this file.'
      : 'Access was refused: you do not have access to this file, or the sign-in lacks permission to read files.';
  }
  if (status === 404) return 'The file was not found. Check the link, and that the file is shared with you.';
  return `SharePoint could not be reached through the relay (${status}${code ? ` ${code}` : ''}). Try again; if it keeps failing, give your administrator this code.`;
}

async function failure(res: Response, auth: SpAuth['kind']): Promise<Error> {
  let code: string | undefined;
  try {
    code = ((await res.json()) as { error?: string }).error;
  } catch {
    /* not JSON */
  }
  return new Error(explainSpError(res.status, code, auth));
}

async function call(fetchFn: typeof fetch, url: string, init: RequestInit): Promise<Response> {
  try {
    return await fetchFn(url, init);
  } catch {
    throw new Error('The relay could not be reached. Check the network connection, then try again.');
  }
}

/** The file a sharing link or file link points to, at its latest version. */
export async function resolveLink(relayUrl: string, auth: SpAuth, link: string, fetchFn: typeof fetch = fetch): Promise<SpFile> {
  const res = await call(fetchFn, `${trim(relayUrl)}/sp/resolve`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headersFor(auth) }, body: JSON.stringify({ url: link.trim() }) });
  if (!res.ok) throw await failure(res, auth.kind);
  const item = (await res.json()) as { id: string; driveId?: string; name: string; size?: number; lastModifiedDateTime?: string; lastModifiedBy?: { user?: { displayName?: string } }; webUrl?: string; file?: unknown };
  if (!item.driveId || !item.id) throw new Error('The link points to something SharePoint could not name as a file. Use a link to the workbook itself.');
  if (!item.file) throw new Error('The link points to a folder, not a file. Use a link to the workbook itself.');
  return { driveId: item.driveId, itemId: item.id, name: item.name, size: item.size, lastModified: item.lastModifiedDateTime, modifiedBy: item.lastModifiedBy?.user?.displayName, webUrl: item.webUrl };
}

/** The file's bytes, latest version. */
export async function downloadFile(relayUrl: string, auth: SpAuth, file: SpFile, fetchFn: typeof fetch = fetch): Promise<ArrayBuffer> {
  const q = new URLSearchParams({ driveId: file.driveId, itemId: file.itemId });
  const res = await call(fetchFn, `${trim(relayUrl)}/sp/download?${q}`, { headers: headersFor(auth) });
  if (!res.ok) throw await failure(res, auth.kind);
  return res.arrayBuffer();
}

/** Whether the relay has Microsoft sign-in set up (an Entra app), from its keyless /health. */
export async function relayHasSignIn(relayUrl: string, fetchFn: typeof fetch = fetch): Promise<boolean> {
  try {
    const res = await fetchFn(`${trim(relayUrl)}/health`);
    return res.ok && ((await res.json()) as { signIn?: unknown }).signIn === true;
  } catch {
    return false;
  }
}

/** Microsoft sign-in through the relay's popup (call from a click), then the one-time code exchanged for a session. */
export async function signIn(relayUrl: string, fetchFn: typeof fetch = fetch): Promise<SpAuth & { kind: 'session' }> {
  const { popup, requestId } = openSignInPopup(relayUrl);
  if (!popup) throw new Error('The sign-in window was blocked. Allow pop-ups for this page, then try again.');
  const msg = await waitForAuthMessage(relayUrl, popup, requestId);
  if (!msg.ok || !msg.handleCode) throw new Error(`Microsoft sign-in did not finish${msg.error ? ` (${msg.error})` : ''}. Try again.`);
  const res = await call(fetchFn, `${trim(relayUrl)}/auth/exchange`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ handleCode: msg.handleCode }) });
  if (!res.ok) throw new Error('Microsoft sign-in did not finish (the code was refused). Try again.');
  const { sessionToken } = (await res.json()) as { sessionToken: string };
  let name: string | undefined;
  try {
    const me = await fetchFn(`${trim(relayUrl)}/auth/me`, { headers: { Authorization: `Bearer ${sessionToken}` } });
    if (me.ok) name = ((await me.json()) as { displayName?: string }).displayName;
  } catch {
    /* the name is only for display */
  }
  return { kind: 'session', sessionToken, name };
}
