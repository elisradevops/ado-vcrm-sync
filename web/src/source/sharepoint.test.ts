// The SharePoint/OneDrive source (task 13, DEC-089) against a fake relay.
import { describe, expect, it, vi } from 'vitest';
import { cleanGraphToken, describeGraphToken, downloadFile, explainSpError, relayHasSignIn, resolveLink, type SpAuth } from './sharepoint';

const b64url = (o: object) => btoa(JSON.stringify(o)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const jwt = (claims: object) => `${b64url({ typ: 'JWT' })}.${b64url(claims)}.signature`;
const token: SpAuth = { kind: 'token', token: 'tok.en.value' };
const link = 'https://contoso.sharepoint.com/:x:/s/Programs/EaBcD?e=1';

describe('Graph Explorer tokens', () => {
  it('takes a token pasted with "Bearer", quotes or line breaks', () => {
    expect(cleanGraphToken('  Bearer eyJ0.ab\n cd.sig  ')).toBe('eyJ0.abcd.sig');
    expect(cleanGraphToken('"eyJ0.ab.sig"')).toBe('eyJ0.ab.sig');
  });
  it('reads who the token is for and when it expires, without trusting it', () => {
    const t = jwt({ upn: 'dana@contoso.com', exp: 2_000_000_000 });
    expect(describeGraphToken(t, 1_000_000_000_000)).toEqual({ account: 'dana@contoso.com', expiresAt: new Date(2_000_000_000_000), expired: false });
    expect(describeGraphToken(t, 2_000_000_001_000)?.expired).toBe(true);
    expect(describeGraphToken('opaque-token')).toBeNull();
  });
});

describe('resolveLink and downloadFile', () => {
  it('sends the token in X-Graph-Token and returns the file with who changed it last', async () => {
    const fetchFn = vi.fn(async () => Response.json({ id: 'i1', driveId: 'd1', name: 'VCRM.xlsx', size: 2048, file: {}, lastModifiedDateTime: '2026-12-01T10:05:00Z', lastModifiedBy: { user: { displayName: 'Dana' } }, webUrl: 'https://contoso.sharepoint.com/x' }));
    const f = await resolveLink('https://relay/', token, ` ${link} `, fetchFn as unknown as typeof fetch);
    expect(f).toEqual({ driveId: 'd1', itemId: 'i1', name: 'VCRM.xlsx', size: 2048, lastModified: '2026-12-01T10:05:00Z', modifiedBy: 'Dana', webUrl: 'https://contoso.sharepoint.com/x' });
    const [url, init] = fetchFn.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://relay/sp/resolve');
    expect((init.headers as Record<string, string>)['X-Graph-Token']).toBe('tok.en.value');
    expect(JSON.parse(init.body as string)).toEqual({ url: link });
  });
  it('uses the relay session after a Microsoft sign-in', async () => {
    const fetchFn = vi.fn(async () => new Response(new Uint8Array([1, 2, 3])));
    const bytes = await downloadFile('https://relay', { kind: 'session', sessionToken: 's1' }, { driveId: 'd1', itemId: 'i1', name: 'a.xlsx' }, fetchFn as unknown as typeof fetch);
    expect(new Uint8Array(bytes)).toEqual(new Uint8Array([1, 2, 3]));
    const [url, init] = fetchFn.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://relay/sp/download?driveId=d1&itemId=i1');
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer s1');
  });
  it('a folder link is refused with the fix', async () => {
    const fetchFn = vi.fn(async () => Response.json({ id: 'f1', driveId: 'd1', name: 'Programs', folder: {} }));
    await expect(resolveLink('https://relay', token, link, fetchFn as unknown as typeof fetch)).rejects.toThrow('points to a folder');
  });
  it('an expired token says to copy a new one', async () => {
    const fetchFn = vi.fn(async () => Response.json({ error: 'InvalidAuthenticationToken' }, { status: 401 }));
    await expect(resolveLink('https://relay', token, link, fetchFn as unknown as typeof fetch)).rejects.toThrow('Copy a new token from Graph Explorer');
  });
  it('a network failure says the relay could not be reached', async () => {
    const fetchFn = vi.fn(async () => { throw new TypeError('Failed to fetch'); });
    await expect(resolveLink('https://relay', token, link, fetchFn as unknown as typeof fetch)).rejects.toThrow('The relay could not be reached');
  });
});

describe('explainSpError', () => {
  it('gives the cause and the fix for each failure', () => {
    expect(explainSpError(403, 'accessDenied', 'token')).toContain('consent to Files.Read.All');
    expect(explainSpError(403, 'accessDenied', 'session')).toContain('do not have access');
    expect(explainSpError(404, 'itemNotFound', 'token')).toContain('shared with you');
    expect(explainSpError(400, 'invalid_link', 'token')).toContain('sharepoint.com');
    expect(explainSpError(413, 'file_too_large', 'token')).toContain('50 MB');
    expect(explainSpError(503, 'sign_in_not_configured', 'session')).toContain('Graph Explorer token');
  });
});

describe('relayHasSignIn', () => {
  it('reads the keyless health route; no answer means no', async () => {
    expect(await relayHasSignIn('https://relay', (async () => Response.json({ signIn: true })) as unknown as typeof fetch)).toBe(true);
    expect(await relayHasSignIn('https://relay', (async () => Response.json({ signIn: false })) as unknown as typeof fetch)).toBe(false);
    expect(await relayHasSignIn('https://relay', (async () => { throw new Error('down'); }) as unknown as typeof fetch)).toBe(false);
  });
});
