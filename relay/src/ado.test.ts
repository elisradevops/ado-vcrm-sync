import { describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { createApp } from './app';
import { loadConfig } from './config';
import { createAuthStores } from './auth/store';
import { normalizeCollectionUrl, targetUrl } from './routes/ado';

const ORG = 'https://tfs.example.local/DefaultCollection';

function setup(fetchFn: typeof fetch, env: Record<string, string> = {}) {
  const config = loadConfig({
    RELAY_PUBLIC_URL: 'https://relay.example.com',
    RELAY_ALLOWED_OPENERS: 'https://vcrm.example.com',
    ADO_ALLOWED_ORG_URLS: `${ORG}/`,
    ...env,
  });
  return createApp({ config, graph: null, stores: createAuthStores(), fetchFn });
}
const okJson = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

describe('normalizeCollectionUrl / targetUrl', () => {
  it('normalizes case, trailing slashes and rejects credentials or queries', () => {
    expect(normalizeCollectionUrl('HTTPS://TFS.example.local/DefaultCollection/')).toBe('https://tfs.example.local/DefaultCollection');
    expect(normalizeCollectionUrl('https://u:p@tfs/x')).toBeNull();
    expect(normalizeCollectionUrl('https://tfs/x?a=1')).toBeNull();
    expect(normalizeCollectionUrl('ftp://tfs/x')).toBeNull();
  });
  it('keeps the target under the collection', () => {
    expect(targetUrl(ORG, 'P%20One/_apis/wit/wiql', 'api-version=7.0')).toBe(`${ORG}/P%20One/_apis/wit/wiql?api-version=7.0`);
    for (const bad of ['../Other/_apis', '%2e%2e/Other', 'a/../../x', '/etc', 'https://evil.example/x', '//evil.example/x', 'a\\b', '']) {
      expect(targetUrl(ORG, bad, ''), bad).toBeNull();
    }
  });
});

describe('/ado forwarding (standalone variant)', () => {
  it('is off unless ADO_ALLOWED_ORG_URLS is set', async () => {
    const app = setup(vi.fn() as unknown as typeof fetch, { ADO_ALLOWED_ORG_URLS: '' });
    expect((await request(app).get('/ado/_apis/projects')).status).toBe(503);
  });

  it('refuses collection URLs outside the allowlist (no open proxy)', async () => {
    const fetchFn = vi.fn();
    const app = setup(fetchFn as unknown as typeof fetch);
    for (const org of ['https://evil.example/DefaultCollection', 'https://tfs.example.local/OtherCollection', 'https://tfs.example.local@evil.example/DefaultCollection']) {
      const res = await request(app).get('/ado/_apis/projects').set('X-Ado-Org-Url', org).set('X-Ado-PAT', 'p');
      expect(res.status, org).toBe(403);
    }
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it('requires a PAT and rejects escaping paths and other methods', async () => {
    const fetchFn = vi.fn();
    const app = setup(fetchFn as unknown as typeof fetch);
    expect((await request(app).get('/ado/_apis/projects').set('X-Ado-Org-Url', ORG)).status).toBe(401);
    expect((await request(app).get('/ado/%2e%2e/Other/_apis').set('X-Ado-Org-Url', ORG).set('X-Ado-PAT', 'p')).status).toBe(400);
    expect((await request(app).delete('/ado/_apis/wit/workitems/1').set('X-Ado-Org-Url', ORG).set('X-Ado-PAT', 'p')).status).toBe(405);
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it('forwards GET with Basic PAT auth, the raw path and query, and passes the response through', async () => {
    const fetchFn = vi.fn(async () => okJson({ value: [1] }));
    const app = setup(fetchFn as unknown as typeof fetch);
    const res = await request(app)
      .get('/ado/Falcon%20Proj/_apis/wit/queries/Shared%20Queries/VCRM?$expand=all&api-version=7.0')
      .set('X-Ado-Org-Url', `${ORG}/`)
      .set('X-Ado-PAT', 'secret-pat')
      .set('Cookie', 'x=1');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ value: [1] });
    const [url, init] = fetchFn.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(`${ORG}/Falcon%20Proj/_apis/wit/queries/Shared%20Queries/VCRM?$expand=all&api-version=7.0`);
    const headers = init.headers as Record<string, string>;
    expect(headers.Authorization).toBe(`Basic ${Buffer.from(':secret-pat').toString('base64')}`);
    expect(JSON.stringify(headers)).not.toContain('x=1');
    expect(init.redirect).toBe('manual');
  });

  it('gzips a large JSON answer for a client that accepts it, and leaves small ones plain (performance review #6)', async () => {
    const big = { value: Array.from({ length: 400 }, (_, i) => ({ id: i, fields: { 'System.Title': `Requirement ${i}` } })) };
    const fetchFn = vi.fn(async () => okJson(big));
    const app = setup(fetchFn as unknown as typeof fetch);
    const zipped = await request(app).get('/ado/_apis/wit/workitems?ids=1').set('X-Ado-Org-Url', ORG).set('X-Ado-PAT', 'p').set('Accept-Encoding', 'gzip');
    expect(zipped.headers['content-encoding']).toBe('gzip');
    expect(zipped.body).toEqual(big);
    const plain = await request(app).get('/ado/_apis/wit/workitems?ids=1').set('X-Ado-Org-Url', ORG).set('X-Ado-PAT', 'p').set('Accept-Encoding', 'identity');
    expect(plain.headers['content-encoding']).toBeUndefined();
    expect(plain.body).toEqual(big);
    fetchFn.mockImplementation(async () => okJson({ id: 1 }));
    const small = await request(app).get('/ado/_apis/wit/workitems/1').set('X-Ado-Org-Url', ORG).set('X-Ado-PAT', 'p').set('Accept-Encoding', 'gzip');
    expect(small.headers['content-encoding']).toBeUndefined();
  });

  it('forwards a PATCH body with its content type (validateOnly json-patch)', async () => {
    const fetchFn = vi.fn(async () => okJson({ id: 1 }));
    const app = setup(fetchFn as unknown as typeof fetch);
    const patch = JSON.stringify([{ op: 'add', path: '/fields/System.State', value: 'Removed' }]);
    await request(app)
      .patch('/ado/_apis/wit/workitems/1?validateOnly=true&api-version=7.0')
      .set('X-Ado-Org-Url', ORG)
      .set('X-Ado-PAT', 'p')
      .set('Content-Type', 'application/json-patch+json')
      .send(patch);
    const [, init] = fetchFn.mock.calls[0] as unknown as [string, RequestInit];
    expect(init.method).toBe('PATCH');
    expect((init.headers as Record<string, string>)['Content-Type']).toBe('application/json-patch+json');
    expect(Buffer.from(init.body as Buffer).toString()).toBe(patch);
  });

  it('reports a rejected PAT (ADO answers with an HTML sign-in page) as 401', async () => {
    const fetchFn = vi.fn(async () => new Response('<html>sign in</html>', { status: 203, headers: { 'content-type': 'text/html' } }));
    const res = await request(setup(fetchFn as unknown as typeof fetch)).get('/ado/_apis/projects').set('X-Ado-Org-Url', ORG).set('X-Ado-PAT', 'bad');
    expect(res.status).toBe(401);
    expect(res.body.error).toBe('ado_auth_failed');
  });

  it('passes ADO error statuses through and names TLS causes on network failure', async () => {
    const notFound = vi.fn(async () => okJson({ message: 'TF401232: Work item 9 does not exist' }, 404));
    const r1 = await request(setup(notFound as unknown as typeof fetch)).get('/ado/_apis/wit/workitems/9').set('X-Ado-Org-Url', ORG).set('X-Ado-PAT', 'p');
    expect(r1.status).toBe(404);
    expect(r1.body.message).toContain('TF401232');

    const tls = vi.fn(async () => {
      throw Object.assign(new TypeError('fetch failed'), { cause: { code: 'SELF_SIGNED_CERT_IN_CHAIN' } });
    });
    const r2 = await request(setup(tls as unknown as typeof fetch)).get('/ado/_apis/projects').set('X-Ado-Org-Url', ORG).set('X-Ado-PAT', 'p');
    expect(r2.status).toBe(502);
    expect(r2.body).toEqual({ error: 'ado_unreachable', cause: 'SELF_SIGNED_CERT_IN_CHAIN' });
  });

  it('lets the standalone web origin call it (CORS includes the ADO headers and PATCH)', async () => {
    const res = await request(setup(vi.fn() as unknown as typeof fetch)).options('/ado/_apis/projects').set('Origin', 'https://vcrm.example.com');
    expect(res.status).toBe(204);
    expect(res.headers['access-control-allow-headers']).toContain('X-Ado-PAT');
    expect(res.headers['access-control-allow-methods']).toContain('PATCH');
  });
});
