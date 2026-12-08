// The customer file from SharePoint or OneDrive (owner's task 13, DEC-089): a link is resolved and the latest version
// downloaded with the user's own Microsoft token, which stays in this tab's memory and is never stored or logged.
// - A token pasted from Graph Explorer goes straight to Microsoft Graph from the browser (DEC-097: inside ADO there
//   is no server), checked by the shared address guards.
// - A relay sign-in (the Entra app, when it is registered) uses the relay's /sp routes.
import { assertDownloadUrl, assertSharePointLink, encodeSharingUrl, GRAPH_BASE, GRAPH_ID_PATTERN, MAX_SHAREPOINT_FILE_BYTES } from '@vcrm-sync/shared';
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
  return `SharePoint answered with an error (${status}${code ? ` ${code}` : ''}). Try again; if it keeps failing, give your administrator this code.`;
}

async function failure(res: Response, auth: SpAuth['kind']): Promise<Error> {
  let code: string | undefined;
  try {
    // The relay answers { error: "code" }; Graph answers { error: { code, message } }.
    const e = ((await res.json()) as { error?: string | { code?: string } }).error;
    code = typeof e === 'string' ? e : e?.code;
  } catch {
    /* not JSON */
  }
  return new Error(explainSpError(res.status, code, auth));
}

/** A failed network call to Graph or SharePoint itself: unreachable, or refused by the browser. */
export const GRAPH_UNREACHABLE = 'Microsoft Graph could not be reached from this page. Check the network connection; if it keeps failing, your administrator should check that this network reaches SharePoint Online.';
const ITEM_SELECT = 'id,name,size,createdDateTime,lastModifiedDateTime,webUrl,parentReference,file,folder,lastModifiedBy';

async function graphGet(fetchFn: typeof fetch, path: string, token: string): Promise<Response> {
  try {
    return await fetchFn(`${GRAPH_BASE}${path}`, { headers: { Authorization: `Bearer ${token}` } });
  } catch {
    throw new Error(GRAPH_UNREACHABLE);
  }
}

async function call(fetchFn: typeof fetch, url: string, init: RequestInit): Promise<Response> {
  try {
    return await fetchFn(url, init);
  } catch {
    throw new Error('The relay could not be reached. Check the network connection, then try again.');
  }
}

/** The file a sharing link or file link points to, at its latest version. A pasted token goes to Graph directly. */
export async function resolveLink(relayUrl: string | undefined, auth: SpAuth, link: string, fetchFn: typeof fetch = fetch): Promise<SpFile> {
  let res: Response;
  if (auth.kind === 'token') {
    try {
      assertSharePointLink(link.trim());
    } catch {
      throw new Error(explainSpError(400, 'invalid_link', auth.kind));
    }
    res = await graphGet(fetchFn, `/shares/${encodeSharingUrl(link.trim())}/driveItem?$select=${ITEM_SELECT}`, auth.token);
  } else {
    res = await call(fetchFn, `${trim(relayUrl ?? '')}/sp/resolve`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headersFor(auth) }, body: JSON.stringify({ url: link.trim() }) });
  }
  if (!res.ok) throw await failure(res, auth.kind);
  const raw = (await res.json()) as { id: string; driveId?: string; parentReference?: { driveId?: string }; name: string; size?: number; lastModifiedDateTime?: string; lastModifiedBy?: { user?: { displayName?: string } }; webUrl?: string; file?: unknown };
  const item = { ...raw, driveId: raw.driveId ?? raw.parentReference?.driveId };
  if (!item.driveId || !item.id) throw new Error('The link points to something SharePoint could not name as a file. Use a link to the workbook itself.');
  if (!item.file) throw new Error('The link points to a folder, not a file. Use a link to the workbook itself.');
  return { driveId: item.driveId, itemId: item.id, name: item.name, size: item.size, lastModified: item.lastModifiedDateTime, modifiedBy: item.lastModifiedBy?.user?.displayName, webUrl: item.webUrl };
}

/** The file's bytes, latest version. A pasted token goes to Graph directly, then to the pre-authenticated download address. */
export async function downloadFile(relayUrl: string | undefined, auth: SpAuth, file: SpFile, fetchFn: typeof fetch = fetch): Promise<ArrayBuffer> {
  if (auth.kind === 'token') {
    if (!GRAPH_ID_PATTERN.test(file.driveId) || !GRAPH_ID_PATTERN.test(file.itemId)) throw new Error('SharePoint named the file in an unexpected way. Paste the link again.');
    const meta = await graphGet(fetchFn, `/drives/${file.driveId}/items/${file.itemId}?$select=id,name,size,@microsoft.graph.downloadUrl`, auth.token);
    if (!meta.ok) throw await failure(meta, auth.kind);
    const item = (await meta.json()) as { size?: number; '@microsoft.graph.downloadUrl'?: string };
    if ((item.size ?? 0) > MAX_SHAREPOINT_FILE_BYTES) throw new Error(explainSpError(413, 'file_too_large', auth.kind));
    const downloadUrl = item['@microsoft.graph.downloadUrl'] ?? '';
    try {
      assertDownloadUrl(downloadUrl);
    } catch {
      throw new Error('SharePoint gave a download address outside SharePoint and OneDrive, so the file was not read. Give your administrator this message.');
    }
    let bytes: Response;
    try {
      bytes = await fetchFn(downloadUrl); // pre-authenticated and short-lived: no token is sent with it
    } catch {
      throw new Error(GRAPH_UNREACHABLE);
    }
    if (!bytes.ok) throw new Error(explainSpError(bytes.status, 'download_failed', auth.kind));
    return bytes.arrayBuffer();
  }
  const q = new URLSearchParams({ driveId: file.driveId, itemId: file.itemId });
  const res = await call(fetchFn, `${trim(relayUrl ?? '')}/sp/download?${q}`, { headers: headersFor(auth) });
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
