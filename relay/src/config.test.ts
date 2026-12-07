import { describe, expect, it } from 'vitest';
import { loadConfig } from './config';

describe('loadConfig', () => {
  it('treats empty settings as absent (compose/Helm pass blanks)', () => {
    const c = loadConfig({
      RELAY_PUBLIC_URL: 'http://localhost:8787',
      OPENWEBUI_BASE_URL: '',
      ENTRA_CLIENT_ID: '',
      ADO_ALLOWED_ORG_URLS: '',
      LLM_ALLOWED_MODELS: ' ',
    });
    expect(c.OPENWEBUI_BASE_URL).toBeUndefined();
    expect(c.entraEnabled).toBe(false);
    expect(c.ADO_ALLOWED_ORG_URLS).toEqual([]);
    expect(c.LLM_ALLOWED_MODELS).toEqual([]);
  });
  it('fills defaults for what is absent, and splits lists (zod 4: defaults apply to the parsed value)', () => {
    const c = loadConfig({ RELAY_PUBLIC_URL: 'http://localhost:8787', GRAPH_SCOPES: '' });
    expect(c.GRAPH_SCOPES).toEqual(['Files.Read.All']);
    expect(c.PORT).toBe(8787);
    expect(c.RELAY_ALLOW_NULL_OPENER).toBe(false);
    expect(c.LLM_REQUEST_TIMEOUT_MS).toBe(600_000);
    const d = loadConfig({ RELAY_PUBLIC_URL: 'http://localhost:8787', GRAPH_SCOPES: 'Files.Read, Sites.Selected', RELAY_ALLOW_NULL_OPENER: 'true', PORT: '9000' });
    expect(d.GRAPH_SCOPES).toEqual(['Files.Read', 'Sites.Selected']);
    expect(d.RELAY_ALLOW_NULL_OPENER).toBe(true);
    expect(d.PORT).toBe(9000);
  });
  it('still rejects a malformed value that is present', () => {
    expect(() => loadConfig({ RELAY_PUBLIC_URL: 'http://localhost:8787', OPENWEBUI_BASE_URL: 'not a url' })).toThrow();
  });
});
