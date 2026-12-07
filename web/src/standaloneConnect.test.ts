import { afterEach, describe, expect, it, vi } from 'vitest';
import { connectStandalone, PROJECT_PAGE } from './standaloneConnect';

const session = { relayUrl: 'https://relay', collectionUri: 'https://tfs/Coll', pat: 'p' };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

afterEach(() => vi.unstubAllGlobals());

describe('connectStandalone', () => {
  it('signs in with the URL and token only, and lists the projects, sorted', async () => {
    const fetchMock = vi.fn(async (url: string) =>
      url.includes('connectionData') ? json({ authenticatedUser: { providerDisplayName: 'Dana Levi' } }) : json({ value: [{ id: '2', name: 'Orion' }, { id: '1', name: 'Falcon' }] }),
    );
    vi.stubGlobal('fetch', fetchMock);
    expect(await connectStandalone(session)).toEqual({ ok: true, userName: 'Dana Levi', projects: [{ id: '1', name: 'Falcon' }, { id: '2', name: 'Orion' }] });
    expect(fetchMock.mock.calls[0][0]).toBe('https://relay/ado/_apis/connectionData');
    expect(fetchMock.mock.calls[1][0]).toMatch(/^https:\/\/relay\/ado\/_apis\/projects\?\$top=200&\$skip=0&api-version=/);
  });

  it('reads every page of projects', async () => {
    const all = Array.from({ length: PROJECT_PAGE + 3 }, (_, i) => ({ id: String(i), name: `P${String(i).padStart(4, '0')}` }));
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      if (url.includes('connectionData')) return json({});
      const skip = Number(/\$skip=(\d+)/.exec(url)![1]);
      return json({ value: all.slice(skip, skip + PROJECT_PAGE) });
    }));
    expect((await connectStandalone(session)).projects).toHaveLength(PROJECT_PAGE + 3);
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

  it('explains no visible projects and an unreachable relay', async () => {
    vi.stubGlobal('fetch', vi.fn(async (url: string) => (url.includes('connectionData') ? json({}) : json({ value: [] }))));
    expect((await connectStandalone(session)).message).toBe('The token works, but it can see no projects in this collection.');
    vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('Failed to fetch'); }));
    expect((await connectStandalone(session)).message).toMatch(/Cannot reach the relay at https:\/\/relay/);
  });
});
