// The stored AI settings (DEC-090): encrypted, per relay, kept until the key stops working.
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { KeyStore } from '../session/sessionStore';
import { checkAiSettings, createAiSettingsStore } from './aiSettings';

const memoryKeys = (): KeyStore & { key: CryptoKey | null } => {
  const k = { key: null as CryptoKey | null, async get() { return k.key; }, async put(c: CryptoKey) { k.key = c; }, async clear() { k.key = null; } };
  return k;
};
const settings = { key: 'sk-owui-secret-123', model: 'gpt-4.1' };
afterEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  vi.unstubAllGlobals();
});

describe('createAiSettingsStore', () => {
  it('keeps the key and model encrypted, per relay, and reads them back', async () => {
    const store = createAiSettingsStore(memoryKeys(), localStorage, sessionStorage);
    await store.save('https://relay.example.com/', settings);
    const raw = Object.values({ ...localStorage }).join(' ');
    expect(raw).not.toContain('sk-owui-secret-123');
    expect(raw).not.toContain('gpt-4.1');
    expect(await store.load('https://relay.example.com')).toEqual({ settings });
    expect(await store.load('https://other-relay.example.com')).toEqual({ none: 'none' });
  });
  it('an entry that cannot be decrypted is unreadable and removed', async () => {
    const keys = memoryKeys();
    const store = createAiSettingsStore(keys, localStorage, sessionStorage);
    await store.save('https://relay', settings);
    keys.key = null; // another profile, or the key was cleared
    expect(await store.load('https://relay')).toEqual({ none: 'unreadable' });
    expect(await store.load('https://relay')).toEqual({ none: 'none' });
  });
  it('remove clears it; "Not now" lasts for the tab and saving ends it', async () => {
    const store = createAiSettingsStore(memoryKeys(), localStorage, sessionStorage);
    await store.save('https://relay', settings);
    store.clear('https://relay');
    expect(await store.load('https://relay')).toEqual({ none: 'none' });
    store.later();
    expect(store.askedLater()).toBe(true);
    await store.save('https://relay', settings);
    expect(store.askedLater()).toBe(false);
  });
});

describe('checkAiSettings', () => {
  const models = (ids: string[]) => vi.fn(async () => Response.json({ data: ids.map((id) => ({ id })) }));
  it('works when the key is accepted and the default model is offered', async () => {
    vi.stubGlobal('fetch', models(['gpt-4.1', 'claude-sonnet']));
    expect(await checkAiSettings({ kind: 'relay', relayUrl: 'https://relay' }, settings)).toEqual({ ok: true, models: ['claude-sonnet', 'gpt-4.1'] });
  });
  it('a refused key (expired, rotated, revoked) asks for a new one', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{"detail":"invalid"}', { status: 401 })));
    expect(await checkAiSettings({ kind: 'relay', relayUrl: 'https://relay' }, settings)).toMatchObject({ ok: false, reason: 'refused' });
  });
  it('a default model that is gone asks for another, with the list', async () => {
    vi.stubGlobal('fetch', models(['claude-sonnet']));
    expect(await checkAiSettings({ kind: 'relay', relayUrl: 'https://relay' }, settings)).toMatchObject({ ok: false, reason: 'model-gone', models: ['claude-sonnet'] });
  });
  it('an unreachable relay is said as such', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('Failed to fetch'); }));
    expect(await checkAiSettings({ kind: 'relay', relayUrl: 'https://relay' }, settings)).toMatchObject({ ok: false, reason: 'unreachable' });
  });
});
