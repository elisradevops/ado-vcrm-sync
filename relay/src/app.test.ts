import { describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { createApp } from './app';
import { loadConfig } from './config';
import { createAuthStores, sha256 } from './auth/store';
import type { GraphAuthClient } from './auth/graphAuth';
import { encodeSharingUrl } from '@vcrm-sync/shared/graph';

const baseEnv = {
  RELAY_PUBLIC_URL: 'https://relay.example.com',
  RELAY_ALLOWED_OPENERS: 'https://tfs.example.com',
  OPENWEBUI_BASE_URL: 'https://owui.example.com',
};

function setup(env: Record<string, string> = {}, fetchFn?: typeof fetch) {
  const config = loadConfig({ ...baseEnv, ENTRA_TENANT_ID: 't', ENTRA_CLIENT_ID: 'c', ENTRA_CLIENT_SECRET: 's', ...env });
  const stores = createAuthStores();
  const graph: GraphAuthClient = {
    authUrl: vi.fn(async ({ state }) => `https://login.example/authorize?state=${state}`),
    redeem: vi.fn(async () => ({ homeAccountId: 'acc-1', displayName: 'Dana', userPrincipalName: 'dana@x', nonce: 'WILL_BE_PATCHED' })),
    accessToken: vi.fn(async () => 'graph-token'),
  };
  const app = createApp({ config, graph, stores, fetchFn });
  return { app, stores, graph, config };
}

function signedIn(stores: ReturnType<typeof createAuthStores>) {
  stores.sessions.set(sha256('sess-token'), { homeAccountId: 'acc-1' });
  return 'Bearer sess-token';
}

describe('CORS and probe echo', () => {
  it('reflects an allowed origin and reports what it saw', async () => {
    const { app } = setup();
    const res = await request(app).get('/probe/echo').set('Origin', 'https://tfs.example.com');
    expect(res.headers['access-control-allow-origin']).toBe('https://tfs.example.com');
    expect(res.body).toMatchObject({ origin: 'https://tfs.example.com', allowedAsOpener: true });
  });
  it('ignores the opaque "null" origin unless explicitly allowed', async () => {
    const off = await request(setup().app).get('/probe/echo').set('Origin', 'null');
    expect(off.headers['access-control-allow-origin']).toBeUndefined();
    const on = await request(setup({ RELAY_ALLOW_NULL_OPENER: 'true' }).app).get('/probe/echo').set('Origin', 'null');
    expect(on.headers['access-control-allow-origin']).toBe('*');
  });
  it('answers preflight', async () => {
    const res = await request(setup().app).options('/llm/chat').set('Origin', 'https://tfs.example.com');
    expect(res.status).toBe(204);
    expect(res.headers['access-control-allow-headers']).toContain('X-OpenWebUI-Key');
  });
});

describe('popup sign-in', () => {
  it('rejects an opener outside the allowlist', async () => {
    const res = await request(setup().app).get('/auth/login').query({ opener: 'https://evil.example', rid: 'r1' });
    expect(res.status).toBe(400);
    expect(res.body.error).toBe('invalid_opener_origin');
  });

  it('runs login → callback → exchange, with a single-use handle code', async () => {
    const { app, stores, graph } = setup();
    const login = await request(app).get('/auth/login').query({ opener: 'https://tfs.example.com', rid: 'r1' });
    expect(login.status).toBe(302);
    const state = new URL(login.headers.location).searchParams.get('state')!;
    const cookie = login.headers['set-cookie'][0].split(';')[0];
    const tx = stores.transactions.get(state)!;
    vi.mocked(graph.redeem).mockResolvedValueOnce({ homeAccountId: 'acc-1', displayName: 'Dana', nonce: tx.nonce });

    const cb = await request(app).get('/auth/callback').query({ state, code: 'abc' }).set('Cookie', cookie);
    expect(cb.status).toBe(200);
    expect(cb.headers['content-security-policy']).toMatch(/script-src 'nonce-/);
    const handleCode = /"handleCode\\":\\"([^\\]+)\\"/.exec(cb.text)?.[1];
    expect(handleCode).toBeTruthy();
    expect(cb.text).toContain('"https://tfs.example.com"'); // pinned target origin
    expect(cb.text).not.toContain('graph-token');

    const ex = await request(app).post('/auth/exchange').send({ handleCode });
    expect(ex.status).toBe(200);
    const again = await request(app).post('/auth/exchange').send({ handleCode });
    expect(again.status).toBe(400);

    const me = await request(app).get('/auth/me').set('Authorization', `Bearer ${ex.body.sessionToken}`);
    expect(me.body.displayName).toBe('Dana');
  });

  it('uses "*" as postMessage target only for an allowed null opener', async () => {
    const { app, stores, graph } = setup({ RELAY_ALLOW_NULL_OPENER: 'true' });
    const login = await request(app).get('/auth/login').query({ opener: 'null', rid: 'r2' });
    const state = new URL(login.headers.location).searchParams.get('state')!;
    const cookie = login.headers['set-cookie'][0].split(';')[0];
    vi.mocked(graph.redeem).mockResolvedValueOnce({ homeAccountId: 'a', nonce: stores.transactions.get(state)!.nonce });
    const cb = await request(app).get('/auth/callback').query({ state, code: 'abc' }).set('Cookie', cookie);
    expect(cb.text).toContain('var targetOrigin = "*"');
    expect(cb.text).toContain('r2');
  });

  it('refuses a callback without the pre-auth cookie (login CSRF)', async () => {
    const { app } = setup();
    const login = await request(app).get('/auth/login').query({ opener: 'https://tfs.example.com', rid: 'r1' });
    const state = new URL(login.headers.location).searchParams.get('state')!;
    const cb = await request(app).get('/auth/callback').query({ state, code: 'abc' });
    expect(cb.status).toBe(400);
    expect(cb.body.error).toBe('state_mismatch');
  });

  it('fails closed on an id token nonce mismatch', async () => {
    const { app } = setup();
    const login = await request(app).get('/auth/login').query({ opener: 'https://tfs.example.com', rid: 'r1' });
    const state = new URL(login.headers.location).searchParams.get('state')!;
    const cookie = login.headers['set-cookie'][0].split(';')[0];
    const cb = await request(app).get('/auth/callback').query({ state, code: 'abc' }).set('Cookie', cookie);
    expect(cb.text).toContain('sign_in_failed');
    expect(cb.text).not.toContain('handleCode');
  });

  it('answers 503 when Entra is not configured', async () => {
    const config = loadConfig(baseEnv);
    const app = createApp({ config, graph: null, stores: createAuthStores() });
    expect((await request(app).get('/auth/login')).status).toBe(503);
    expect((await request(app).post('/sp/resolve')).status).toBe(503);
  });
});

describe('SharePoint', () => {
  it('requires a session', async () => {
    const res = await request(setup().app).post('/sp/resolve').send({ url: 'https://contoso.sharepoint.com/x' });
    expect(res.status).toBe(401);
  });

  it('rejects non-SharePoint links, including userinfo smuggling', async () => {
    const { app, stores } = setup();
    const auth = signedIn(stores);
    for (const url of ['https://evil.example/x', 'https://contoso.sharepoint.com@evil.example/x', 'http://contoso.sharepoint.com/x']) {
      const res = await request(app).post('/sp/resolve').set('Authorization', auth).send({ url });
      expect(res.status, url).toBe(400);
    }
  });

  it('resolves a sharing link through /shares with the user token', async () => {
    const fetchFn = vi.fn(async () => Response.json({ id: 'i1', name: 'VCRM.xlsx', parentReference: { driveId: 'd1' } }));
    const { app, stores } = setup({}, fetchFn as unknown as typeof fetch);
    const url = 'https://contoso.sharepoint.com/:x:/s/p/abc';
    const res = await request(app).post('/sp/resolve').set('Authorization', signedIn(stores)).send({ url });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ id: 'i1', driveId: 'd1' });
    const [calledUrl, init] = fetchFn.mock.calls[0] as unknown as [string, RequestInit];
    expect(calledUrl).toContain(`/shares/${encodeSharingUrl(url)}/driveItem`);
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer graph-token');
  });

  it('refuses a downloadUrl outside SharePoint content hosts', async () => {
    const fetchFn = vi.fn(async () => Response.json({ name: 'a.xlsx', size: 10, '@microsoft.graph.downloadUrl': 'https://169.254.169.254/x' }));
    const { app, stores } = setup({}, fetchFn as unknown as typeof fetch);
    const res = await request(app).get('/sp/download').query({ driveId: 'd1', itemId: 'i1' }).set('Authorization', signedIn(stores));
    expect(res.status).toBe(502);
    expect(fetchFn).toHaveBeenCalledTimes(1);
  });

  it('streams the file from a valid downloadUrl', async () => {
    const fetchFn = vi.fn(async (u: string) =>
      u.startsWith('https://graph.microsoft.com')
        ? Response.json({ name: 'V CRM.xlsx', size: 3, '@microsoft.graph.downloadUrl': 'https://contoso.sharepoint.com/dl?x=1' })
        : new Response(new Uint8Array([1, 2, 3])),
    );
    const { app, stores } = setup({}, fetchFn as unknown as typeof fetch);
    const res = await request(app)
      .get('/sp/download')
      .query({ driveId: 'd1', itemId: 'i1' })
      .set('Authorization', signedIn(stores))
      .buffer(true)
      .parse((r, cb) => {
        const chunks: Buffer[] = [];
        r.on('data', (c: Buffer) => chunks.push(c));
        r.on('end', () => cb(null, Buffer.concat(chunks)));
      });
    expect(res.status).toBe(200);
    expect([...(res.body as Buffer)]).toEqual([1, 2, 3]);
    expect(res.headers['x-file-name']).toBe('V%20CRM.xlsx');
  });
});

describe('SharePoint with a Graph Explorer token', () => {
  const token = 'eyJ0eXAiOiJKV1QiLCJub25jZSI6Ik.payload-part_1~2.signature-part';
  const url = 'https://contoso.sharepoint.com/:x:/s/Programs/EaBcD?e=1';
  it('uses the pasted token as the Graph bearer, without a relay sign-in and without Entra configured', async () => {
    const fetchFn = vi.fn(async () => Response.json({ id: 'i1', name: 'VCRM.xlsx', parentReference: { driveId: 'd1' } }));
    const app = createApp({ config: loadConfig(baseEnv), graph: null, stores: createAuthStores(), fetchFn: fetchFn as unknown as typeof fetch });
    const res = await request(app).post('/sp/resolve').set('X-Graph-Token', token).send({ url });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ name: 'VCRM.xlsx', driveId: 'd1' });
    const [, init] = fetchFn.mock.calls[0] as unknown as [string, RequestInit];
    expect((init.headers as Record<string, string>).Authorization).toBe(`Bearer ${token}`);
  });
  it('refuses a malformed token before calling Graph', async () => {
    const fetchFn = vi.fn();
    const app = createApp({ config: loadConfig(baseEnv), graph: null, stores: createAuthStores(), fetchFn: fetchFn as unknown as typeof fetch });
    const res = await request(app).post('/sp/resolve').set('X-Graph-Token', 'Bearer not a real token').send({ url });
    expect(res.status).toBe(400);
    expect(res.body.error).toBe('invalid_graph_token');
    expect(fetchFn).not.toHaveBeenCalled();
  });
  it('passes on an expired token as 401, so the page can ask for a new one', async () => {
    const fetchFn = vi.fn(async () => Response.json({ error: { code: 'InvalidAuthenticationToken' } }, { status: 401 }));
    const app = createApp({ config: loadConfig(baseEnv), graph: null, stores: createAuthStores(), fetchFn: fetchFn as unknown as typeof fetch });
    const res = await request(app).post('/sp/resolve').set('X-Graph-Token', token).send({ url });
    expect(res.status).toBe(401);
    expect(res.body.error).toBe('InvalidAuthenticationToken');
  });
  it('allows the header from an allowed opener (CORS)', async () => {
    const res = await request(setup().app).options('/sp/resolve').set('Origin', 'https://tfs.example.com');
    expect(res.headers['access-control-allow-headers']).toContain('X-Graph-Token');
  });
});

describe('Open WebUI relay', () => {
  it('says whether AI is set up, without a key, with the address people open Open WebUI at', async () => {
    const on = await request(setup().app).get('/llm/status');
    expect([on.status, on.body]).toEqual([200, { configured: true, url: 'https://owui.example.com' }]);
    const pub = await request(setup({ OPENWEBUI_BASE_URL: 'http://open-webui:8080', OPENWEBUI_PUBLIC_URL: 'https://ai.example.com/' }).app).get('/llm/status');
    expect(pub.body).toEqual({ configured: true, url: 'https://ai.example.com' });
    const off = await request(setup({ OPENWEBUI_BASE_URL: '' }).app).get('/llm/status');
    expect(off.body).toEqual({ configured: false });
  });

  it('requires the user key and never needs a relay session', async () => {
    const res = await request(setup().app).get('/llm/models');
    expect(res.status).toBe(401);
    expect(res.body.error).toBe('missing_openwebui_key');
  });

  it('forwards the user key as bearer and passes the upstream status through', async () => {
    const fetchFn = vi.fn(async () => new Response('{"detail":"Model not found"}', { status: 400, headers: { 'content-type': 'application/json' } }));
    const { app } = setup({}, fetchFn as unknown as typeof fetch);
    const res = await request(app)
      .post('/llm/chat')
      .set('X-OpenWebUI-Key', 'sk-user')
      .send({ model: 'm1', messages: [], response_format: { type: 'json_schema' } });
    expect(res.status).toBe(400);
    expect(res.body.detail).toBe('Model not found');
    const [url, init] = fetchFn.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://owui.example.com/api/chat/completions');
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer sk-user');
    expect(JSON.parse(String(init.body))).toMatchObject({ model: 'm1', stream: false, response_format: { type: 'json_schema' } });
  });

  it('filters models and rejects chat with a model outside LLM_ALLOWED_MODELS', async () => {
    const fetchFn = vi.fn(async () => Response.json({ data: [{ id: 'm1' }, { id: 'm2' }] }));
    const { app } = setup({ LLM_ALLOWED_MODELS: 'm2' }, fetchFn as unknown as typeof fetch);
    const models = await request(app).get('/llm/models').set('X-OpenWebUI-Key', 'k');
    expect(models.body.data).toEqual([{ id: 'm2' }]);
    const chat = await request(app).post('/llm/chat').set('X-OpenWebUI-Key', 'k').send({ model: 'm1', messages: [] });
    expect(chat.status).toBe(400);
  });
});
