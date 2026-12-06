import { afterEach, describe, expect, it, vi } from 'vitest';
import { connectStandalone } from './standaloneConnect';

const session = { relayUrl: 'https://relay', collectionUri: 'https://tfs/Coll', project: 'Falcon', pat: 'p' };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

afterEach(() => vi.unstubAllGlobals());

describe('connectStandalone', () => {
  it('signs in through the relay and returns the user and project', async () => {
    const fetchMock = vi.fn(async (url: string) =>
      url.includes('connectionData') ? json({ authenticatedUser: { providerDisplayName: 'Dana Levi' } }) : json({ name: 'Falcon' }),
    );
    vi.stubGlobal('fetch', fetchMock);
    expect(await connectStandalone(session)).toEqual({ ok: true, userName: 'Dana Levi', projectName: 'Falcon' });
    expect(fetchMock.mock.calls[0][0]).toBe('https://relay/ado/_apis/connectionData');
  });

  it.each([
    [{ error: 'ado_url_not_allowed' }, 403, /does not allow https:\/\/tfs\/Coll/],
    [{ error: 'ado_auth_failed' }, 401, /rejected the personal access token/],
    [{ error: 'ado_unreachable', cause: 'SELF_SIGNED_CERT_IN_CHAIN' }, 502, /NODE_EXTRA_CA_CERTS/],
    [{ error: 'standalone_not_configured' }, 503, /ADO_ALLOWED_ORG_URLS/],
  ])('explains relay error %j', async (body, status, msg) => {
    vi.stubGlobal('fetch', vi.fn(async () => json(body, status)));
    const r = await connectStandalone(session);
    expect(r.ok).toBe(false);
    expect(r.message).toMatch(msg);
  });

  it('explains a missing project and an unreachable relay', async () => {
    vi.stubGlobal('fetch', vi.fn(async (url: string) => (url.includes('connectionData') ? json({}) : json({ message: 'TF200016' }, 404))));
    expect((await connectStandalone(session)).message).toBe('Project "Falcon" was not found in this collection.');
    vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('Failed to fetch'); }));
    expect((await connectStandalone(session)).message).toMatch(/Cannot reach the relay at https:\/\/relay/);
  });
});
