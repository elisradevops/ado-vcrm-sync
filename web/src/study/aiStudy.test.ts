// The AI study client (task 5, DEC-083): what goes to the relay, and plain
// messages when Open WebUI or the relay refuses.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { explainLlmError, relayAi, relayHasAi, runStudy } from './aiStudy';
import { aiRouteFor, DIRECT_UNREACHABLE, listModels } from './aiStudy';
import { readWorkbook, type SheetGrid } from '@vcrm-sync/shared';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const grid: SheetGrid = readWorkbook(readFileSync(resolve(dirname(fileURLToPath(import.meta.url)), '../../../fixtures/vcrm/falcon-rev-c.xlsx'))).grid('VCRM');
const fields = [{ referenceName: 'System.Title', name: 'Title' }, { referenceName: 'System.Description', name: 'Description' }, { referenceName: 'Custom.CustomerID', name: 'Customer ID' }];

afterEach(() => vi.unstubAllGlobals());

describe('runStudy', () => {
  it('sends the study with the key in a header and the model family’s parameters, then checks the answer', async () => {
    const calls: { url: string; init: RequestInit }[] = [];
    vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
      calls.push({ url, init });
      const content = 'Sure:\n```json\n{"headerRow":3,"idColumn":"Req ID","pairs":[{"header":"Title","field":"System.Title","confidence":"high","reason":"Same name."},{"header":"Title","field":"System.Description","confidence":"low","reason":"x"}]}\n```';
      return new Response(JSON.stringify({ choices: [{ message: { content } }] }), { status: 200 });
    });
    const r = await runStudy({ route: { kind: 'relay', relayUrl: 'https://relay/' }, key: 'k-1' }, 'claude-sonnet-5-5', grid, fields, 'Custom.CustomerID');
    expect(calls[0].url).toBe('https://relay/llm/chat');
    expect((calls[0].init.headers as Record<string, string>)['X-OpenWebUI-Key']).toBe('k-1');
    const body = JSON.parse(String(calls[0].init.body));
    expect(body).toMatchObject({ model: 'claude-sonnet-5-5', max_tokens: 4000, temperature: 1 });
    expect(body.response_format).toBeUndefined(); // plain JSON in text: works on every production family
    expect(r).toMatchObject({ headerRow: 3, idColumn: 'Req ID', model: 'claude-sonnet-5-5' });
    expect(r.pairs.map((p) => p.field)).toEqual(['System.Title']);
  });
});

describe('explainLlmError', () => {
  it('names the cause and the fix', () => {
    expect(explainLlmError(401, '{"detail":"Invalid API key"}')).toMatch(/did not accept the key/);
    expect(explainLlmError(503, '{"error":"llm_not_configured"}')).toMatch(/not set up on the relay/);
    expect(explainLlmError(400, '{"error":"model_not_allowed","model":"x"}')).toMatch(/not allowed here/);
    expect(explainLlmError(504, '{"error":"openwebui_timeout"}')).toMatch(/took too long/);
    expect(explainLlmError(429, '')).toMatch(/limiting requests/);
  });
});

describe('relayHasAi', () => {
  it('asks the relay status route: not set up, set up, or unknown', async () => {
    vi.stubGlobal('fetch', async () => Response.json({ configured: false }));
    expect(await relayHasAi('https://relay')).toBe(false);
    vi.stubGlobal('fetch', async () => Response.json({ configured: true }));
    expect(await relayHasAi('https://relay')).toBe(true);
    vi.stubGlobal('fetch', async () => new Response('Not found', { status: 404 })); // an older relay
    expect(await relayHasAi('https://relay')).toBe('unknown');
    vi.stubGlobal('fetch', async () => { throw new TypeError('Failed to fetch'); });
    expect(await relayHasAi('https://relay')).toBe('unknown');
  });
  it('also gives the address people open Open WebUI at, only an http(s) one', async () => {
    vi.stubGlobal('fetch', async () => Response.json({ configured: true, url: 'https://ai.example.com' }));
    expect(await relayAi('https://relay')).toEqual({ configured: true, url: 'https://ai.example.com' });
    vi.stubGlobal('fetch', async () => Response.json({ configured: true, url: 'javascript:alert(1)' }));
    expect(await relayAi('https://relay')).toEqual({ configured: true });
    vi.stubGlobal('fetch', async () => Response.json({ configured: true }));
    expect(await relayAi('https://relay')).toEqual({ configured: true });
  });
});

describe('direct to Open WebUI (DEC-097)', () => {
  const route = { kind: 'direct' as const, url: 'https://ai.example.com', allowed: ['claude-sonnet-5-5'] };
  it('goes direct when an Open WebUI address is set, else through the relay, else nowhere', () => {
    expect(aiRouteFor({ openWebUiUrl: 'https://ai.example.com', allowedModels: [] }, 'http://relay')).toEqual({ kind: 'direct', url: 'https://ai.example.com', allowed: [] });
    expect(aiRouteFor({ openWebUiUrl: '', allowedModels: [] }, 'http://relay')).toEqual({ kind: 'relay', relayUrl: 'http://relay' });
    expect(aiRouteFor({ openWebUiUrl: '', allowedModels: [] })).toBeNull();
  });
  it('sends the key as a Bearer token to Open WebUI itself, without streaming', async () => {
    const calls: { url: string; init: RequestInit }[] = [];
    vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
      calls.push({ url, init });
      return new Response(JSON.stringify({ choices: [{ message: { content: '{"headerRow":3,"idColumn":"Req ID","pairs":[]}' } }] }), { status: 200 });
    });
    await runStudy({ route, key: 'k-1' }, 'claude-sonnet-5-5', grid, fields, 'Custom.CustomerID');
    expect(calls[0].url).toBe('https://ai.example.com/api/chat/completions');
    expect((calls[0].init.headers as Record<string, string>).Authorization).toBe('Bearer k-1');
    expect((calls[0].init.headers as Record<string, string>)['X-OpenWebUI-Key']).toBeUndefined();
    expect(JSON.parse(String(calls[0].init.body)).stream).toBe(false);
  });
  it('offers only the allowed models, and refuses another before calling', async () => {
    const fetchFn = vi.fn(async () => Response.json({ data: [{ id: 'gpt-x' }, { id: 'claude-sonnet-5-5' }] }));
    vi.stubGlobal('fetch', fetchFn);
    expect(await listModels({ route, key: 'k' })).toEqual(['claude-sonnet-5-5']);
    fetchFn.mockClear();
    await expect(runStudy({ route, key: 'k' }, 'gpt-x', grid, fields, 'Custom.CustomerID')).rejects.toThrow('not allowed here');
    expect(fetchFn).not.toHaveBeenCalled();
  });
  it('says Open WebUI could not be reached from this page (CORS, certificate or network), naming what to check', async () => {
    vi.stubGlobal('fetch', async () => { throw new TypeError('Failed to fetch'); });
    await expect(listModels({ route, key: 'k' })).rejects.toThrow(DIRECT_UNREACHABLE);
    expect(DIRECT_UNREACHABLE).toMatch(/CORS/);
  });
  it("passes the user's cancel through as a cancel", async () => {
    vi.stubGlobal('fetch', (_u: string, init: RequestInit) => new Promise((_r, reject) => init.signal?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')))));
    const stop = new AbortController();
    const p = runStudy({ route, key: 'k' }, 'claude-sonnet-5-5', grid, fields, 'Custom.CustomerID', stop.signal);
    stop.abort();
    await expect(p).rejects.toMatchObject({ name: 'AbortError' });
  });
});
