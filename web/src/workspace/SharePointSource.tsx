// The customer file from a SharePoint or OneDrive link (task 13, DEC-089):
// paste the link, give access (Microsoft sign-in through the relay when its
// Entra app is set up, or a Graph Explorer token), read the latest version.
// The token and the sign-in live in the workspace's memory for this tab only
// (they survive going to the results and back), never in storage.
import { useEffect, useState } from 'react';
import { Spinner } from '../fx/busy';
import { useShownBusy } from '../fx/useShownBusy';
import { cleanGraphToken, describeGraphToken, downloadFile, GRAPH_EXPLORER_URL, relayHasSignIn, resolveLink, signIn, type SpAuth, type SpFile } from '../source/sharepoint';

const time = (d: Date) => d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });

export interface SpAccess {
  token: string;
  session: (SpAuth & { kind: 'session' }) | null;
}

export function SharePointSource({ relayUrl, link, setLink, access, setAccess, onFile }: {
  /** Only for the Microsoft sign-in (the Entra app); a pasted token goes straight to Graph (DEC-097). */
  relayUrl?: string;
  link: string;
  setLink: (link: string) => void;
  access: SpAccess;
  setAccess: (a: SpAccess) => void;
  onFile: (file: SpFile, bytes: ArrayBuffer) => Promise<void>;
}) {
  const [canSignIn, setCanSignIn] = useState(false);
  const { token, session } = access;
  const setSession = (s: SpAccess['session']) => setAccess({ ...access, session: s });
  const setToken = (t: string) => setAccess({ ...access, token: t });
  const [busy, setBusy] = useState<'' | 'signing-in' | 'reading'>('');
  const [error, setError] = useState('');
  const shown = useShownBusy(busy === 'reading');
  useEffect(() => {
    let live = true;
    if (relayUrl) void relayHasSignIn(relayUrl).then((ok) => live && setCanSignIn(ok));
    return () => {
      live = false;
    };
  }, [relayUrl]);

  const tokenInfo = token ? describeGraphToken(token) : null;
  const auth: SpAuth | null = session ?? (token && !tokenInfo?.expired ? { kind: 'token', token } : null);
  const ready = !!link.trim() && !!auth && !busy;

  async function doSignIn() {
    setError('');
    setBusy('signing-in');
    try {
      if (relayUrl) setSession(await signIn(relayUrl));
    } catch (err) {
      setError((err as Error).message);
    }
    setBusy('');
  }
  async function read() {
    if (!auth) return;
    setError('');
    setBusy('reading');
    try {
      const file = await resolveLink(relayUrl, auth, link);
      await onFile(file, await downloadFile(relayUrl, auth, file));
    } catch (err) {
      setError((err as Error).message);
      if (session && /sign in with microsoft again/i.test((err as Error).message)) setSession(null);
    }
    setBusy('');
  }

  return (
    <div className="sp-source">
      <label className="field" htmlFor="sp-link">Link to the file</label>
      <input id="sp-link" type="url" inputMode="url" placeholder="https://contoso.sharepoint.com/:x:/s/…" value={link} onChange={(e) => { setLink(e.target.value); setError(''); }} />
      <div className="sp-access">
        {canSignIn && (
          session ? <p className="muted" role="status">Signed in to Microsoft{session.name ? ` as ${session.name}` : ''}.</p>
            : <button type="button" className="btn" disabled={!!busy} onClick={() => void doSignIn()}>{busy === 'signing-in' && <Spinner />}Sign in with Microsoft</button>
        )}
        {!session && (
          <div className="sp-token">
            <label className="field" htmlFor="sp-token">{canSignIn ? 'Or a Graph Explorer access token' : 'Graph Explorer access token'}</label>
            <input id="sp-token" type="password" autoComplete="off" spellCheck={false} value={token} onChange={(e) => { setToken(cleanGraphToken(e.target.value)); setError(''); }} aria-describedby="sp-token-help" />
            <p className="note" id="sp-token-help">
              <a href={GRAPH_EXPLORER_URL} target="_blank" rel="noopener noreferrer">Open Graph Explorer ↗</a>, sign in, consent to Files.Read.All under "Modify permissions", then copy the token from "Access token". It lasts about an hour and is kept only in this tab.
            </p>
            {tokenInfo && (
              <p className={tokenInfo.expired ? 'warn-text' : 'muted'} role="status" id="sp-token-status">
                {tokenInfo.expired
                  ? `This token expired at ${time(tokenInfo.expiresAt!)}. Copy a new one from Graph Explorer.`
                  : `Token${tokenInfo.account ? ` for ${tokenInfo.account}` : ''}${tokenInfo.expiresAt ? `, valid until ${time(tokenInfo.expiresAt)}` : ''}.`}
              </p>
            )}
          </div>
        )}
      </div>
      <div className="inline">
        <button type="button" className="btn" disabled={!ready} onClick={() => void read()}>{shown && <Spinner />}{busy === 'reading' ? 'Reading the file…' : 'Read the file'}</button>
        {!auth && link.trim() && <span className="muted">{canSignIn ? 'Sign in, or paste a token, to read it.' : 'Paste a token to read it.'}</span>}
      </div>
      {error && <p className="error" role="alert">{error}</p>}
    </div>
  );
}
