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
  it('still rejects a malformed value that is present', () => {
    expect(() => loadConfig({ RELAY_PUBLIC_URL: 'http://localhost:8787', OPENWEBUI_BASE_URL: 'not a url' })).toThrow();
  });
});
