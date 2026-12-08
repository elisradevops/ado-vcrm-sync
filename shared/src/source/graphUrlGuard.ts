// Checks on every SharePoint/OneDrive and Microsoft Graph address that comes from what the user pasted or from a Graph
// answer (DEC-089, DEC-097). Browser-safe, for the direct calls inside ADO; ported from the relay's graphUrlGuard
// (itself a port of DocGen's). The relay's /sp route uses this same copy (@vcrm-sync/shared/graph, which loads nothing
// else from shared/, so not SheetJS).
export const GRAPH_BASE = 'https://graph.microsoft.com/v1.0';
const CONTENT_HOST_SUFFIXES = ['sharepoint.com', 'sharepointonline.com', 'sharepoint.us', 'onedrive.com', 'onedrive.live.com'];
/** A Graph drive or item id. */
export const GRAPH_ID_PATTERN = /^[A-Za-z0-9!._-]{1,256}$/;
/** The largest customer file read from SharePoint. */
export const MAX_SHAREPOINT_FILE_BYTES = 50 * 1024 * 1024;

function isPrivateOrLoopbackHost(hostname: string): boolean {
  const h = hostname.toLowerCase();
  return h === 'localhost' || h === '::1' || h === '[::1]' || /^127\./.test(h) || /^10\./.test(h) || /^172\.(1[6-9]|2\d|3[0-1])\./.test(h) || /^192\.168\./.test(h) || /^169\.254\./.test(h);
}

function parse(url: string, label: string): URL {
  try {
    return new URL(url);
  } catch {
    throw new Error(`Refusing a malformed ${label}`);
  }
}

// Always the parsed hostname, never a substring of the raw text: that defeats https://sharepoint.com@evil.example/.
function isContentHost(hostname: string): boolean {
  const h = hostname.toLowerCase();
  return CONTENT_HOST_SUFFIXES.some((s) => h === s || h.endsWith(`.${s}`));
}

/** A sharing link or file address the user pasted. */
export function assertSharePointLink(url: string): void {
  const u = parse(url, 'SharePoint link');
  if (u.protocol !== 'https:' || isPrivateOrLoopbackHost(u.hostname) || !isContentHost(u.hostname)) {
    throw new Error('Only https SharePoint Online or OneDrive links are supported');
  }
}

/** A pre-authenticated @microsoft.graph.downloadUrl from a Graph answer. */
export function assertDownloadUrl(url: string): void {
  const u = parse(url, 'download URL');
  if (u.protocol !== 'https:' || isPrivateOrLoopbackHost(u.hostname) || !isContentHost(u.hostname)) {
    throw new Error('Refusing a download URL outside SharePoint/OneDrive content hosts');
  }
}

/** Graph's /shares id for a sharing URL: "u!" + unpadded base64url of its UTF-8 bytes. */
export function encodeSharingUrl(url: string): string {
  let bin = '';
  for (const b of new TextEncoder().encode(url)) bin += String.fromCharCode(b);
  return `u!${btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')}`;
}
