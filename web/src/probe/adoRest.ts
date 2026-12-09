// Minimal ADO REST helper for the probe. Raw fetch (not the typed clients)
// on purpose: the probe must record exact HTTP statuses and payload shapes.
// In the hub, auth is the SDK access token; in standalone dev, a PAT.

export const API = '7.0';

export class AdoHttpError extends Error {
  constructor(
    readonly status: number,
    readonly url: string,
    readonly body: string,
  ) {
    super(`HTTP ${status} for ${url.replace(/\?.*$/, '')}`);
  }
}

/** The request never got an answer (the browser's fetch failed): network, DNS, CORS, a blocked mixed-content call. */
export class AdoNetworkError extends TypeError {
  constructor(readonly url: string, cause: unknown) {
    super(`No answer from ${url.replace(/\?.*$/, '')}: ${cause instanceof Error ? cause.message : String(cause)}`);
  }
}

export interface AdoRest {
  collectionUri: string;
  project: string;
  /** GET relative to the collection; prefix with `{project}/` for project scope. */
  get<T>(path: string): Promise<T>;
  send<T>(method: 'POST' | 'PATCH', path: string, body: unknown, contentType?: string): Promise<T>;
}

export interface AdoRestOptions {
  /** Where requests go: the collection URL (extension) or `<relay>/ado/` (standalone). */
  baseUrl: string;
  /** The ADO collection the user works in (shown in reports). Defaults to baseUrl. */
  collectionUri?: string;
  project: string;
  /** Per-request auth headers: SDK bearer token in the extension, X-Ado-Org-Url + X-Ado-PAT via the relay standalone. */
  headers: () => Promise<Record<string, string>>;
  fetchFn?: typeof fetch;
}

export function createAdoRest(opts: AdoRestOptions): AdoRest {
  const withSlash = (u: string) => (u.endsWith('/') ? u : `${u}/`);
  const base = withSlash(opts.baseUrl);
  const fetchFn = opts.fetchFn ?? ((...a: Parameters<typeof fetch>) => fetch(...a));
  const url = (path: string) => base + path.replace(/^\//, '').replace('{project}', encodeURIComponent(opts.project));

  async function call<T>(method: string, path: string, body?: unknown, contentType = 'application/json'): Promise<T> {
    const target = url(path);
    const init = {
      method,
      headers: {
        ...(await opts.headers()),
        Accept: 'application/json',
        ...(body === undefined ? {} : { 'Content-Type': contentType }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    };
    let res: Response;
    try {
      res = await fetchFn(target, init);
    } catch (err) {
      throw new AdoNetworkError(target, err);
    }
    const text = await res.text();
    if (!res.ok) throw new AdoHttpError(res.status, target, text.slice(0, 2000));
    return (text ? JSON.parse(text) : undefined) as T;
  }

  return {
    collectionUri: withSlash(opts.collectionUri ?? opts.baseUrl),
    project: opts.project,
    get: (path) => call('GET', path),
    send: (method, path, body, contentType) => call(method, path, body, contentType),
  };
}

export const describeError = (err: unknown): string =>
  err instanceof AdoHttpError ? `${err.message}: ${err.body.slice(0, 300)}` : err instanceof Error ? err.message : String(err);

/**
 * Status and TF/VS code of a failed call, without the message text, which can
 * name items or paths (DEC-063). E.g. "404 TF401232".
 */
export const adoErrorCode = (err: unknown): string => {
  if (!(err instanceof AdoHttpError)) return 'network error';
  const code = /\b(TF|VS)\d{5,6}\b/.exec(err.body)?.[0];
  return code ? `${err.status} ${code}` : String(err.status);
};
