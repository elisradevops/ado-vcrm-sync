import { afterEach, describe, expect, it } from 'vitest';
import { readRuntimeConfig, sharePointOn } from './runtimeConfig';

describe('runtime config (DEC-097)', () => {
  afterEach(() => { delete (globalThis as { APP_CONFIG?: unknown }).APP_CONFIG; });
  it('reads the Open WebUI address and allowed models from config.js', () => {
    (globalThis as { APP_CONFIG?: unknown }).APP_CONFIG = { OPENWEBUI_URL: 'https://ai.example.com/', LLM_ALLOWED_MODELS: ' a, b ,,' };
    expect(readRuntimeConfig()).toMatchObject({ openWebUiUrl: 'https://ai.example.com', allowedModels: ['a', 'b'] });
  });
  it('ignores an address that is not http(s)', () => {
    (globalThis as { APP_CONFIG?: unknown }).APP_CONFIG = { OPENWEBUI_URL: 'javascript:alert(1)' };
    expect(readRuntimeConfig().openWebUiUrl).toBe('');
  });
  it('offers SharePoint when asked for, never when "off", and by default only with a relay', () => {
    expect(sharePointOn('on')).toBe(true);
    expect(sharePointOn('off', 'http://relay')).toBe(false);
    expect(sharePointOn('', 'http://relay')).toBe(true);
    expect(sharePointOn('')).toBe(false);
  });
});
