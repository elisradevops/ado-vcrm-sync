// Port of docgen-api-gate/src/util/graphUrlGuard.ts: host allowlists for
// every outbound URL that comes from user input or a Graph response body.
const GRAPH_HOSTNAME = 'graph.microsoft.com';
const CONTENT_HOST_SUFFIXES = ['sharepoint.com', 'sharepointonline.com', 'sharepoint.us', 'onedrive.com', 'onedrive.live.com'];

function isPrivateOrLoopbackHost(hostname: string): boolean {
  const h = hostname.toLowerCase();
  return (
    h === 'localhost' ||
    h === '::1' ||
    /^127\./.test(h) ||
    /^10\./.test(h) ||
    /^172\.(1[6-9]|2\d|3[0-1])\./.test(h) ||
    /^192\.168\./.test(h) ||
    /^169\.254\./.test(h)
  );
}

function parse(url: string, label: string): URL {
  try {
    return new URL(url);
  } catch {
    throw new Error(`Refusing a malformed ${label}`);
  }
}

// Always check .hostname (never a substring of the raw string): that defeats
// userinfo smuggling such as https://sharepoint.com@evil.example/.
function isContentHost(hostname: string): boolean {
  const h = hostname.toLowerCase();
  return CONTENT_HOST_SUFFIXES.some((s) => h === s || h.endsWith(`.${s}`));
}

export function assertGraphApiUrl(url: string): void {
  const u = parse(url, 'Graph URL');
  if (u.protocol !== 'https:' || u.hostname.toLowerCase() !== GRAPH_HOSTNAME) {
    throw new Error('Refusing a Graph URL outside graph.microsoft.com');
  }
}

/** A sharing link or file URL the user pasted. */
export function assertSharePointLink(url: string): void {
  const u = parse(url, 'SharePoint link');
  if (u.protocol !== 'https:' || isPrivateOrLoopbackHost(u.hostname) || !isContentHost(u.hostname)) {
    throw new Error('Only https SharePoint Online or OneDrive links are supported');
  }
}

/** A pre-authenticated @microsoft.graph.downloadUrl from a Graph response. */
export function assertDownloadUrl(url: string): void {
  const u = parse(url, 'download URL');
  if (u.protocol !== 'https:' || isPrivateOrLoopbackHost(u.hostname) || !isContentHost(u.hostname)) {
    throw new Error('Refusing a download URL outside SharePoint/OneDrive content hosts');
  }
}

/** Graph /shares id for a sharing URL: "u!" + unpadded base64url. */
export function encodeSharingUrl(url: string): string {
  return `u!${Buffer.from(url, 'utf8').toString('base64url')}`;
}
