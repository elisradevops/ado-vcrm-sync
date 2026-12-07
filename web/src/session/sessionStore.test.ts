// The remembered standalone sign-in (DEC-086): encrypted, expiring, cleared on sign-out.
import { describe, expect, it } from 'vitest';
import { createSessionStore, orgSlug, SESSION_DAYS, type KeyStore } from './sessionStore';

const memoryKeys = (): KeyStore & { key: CryptoKey | null } => {
  const k = { key: null as CryptoKey | null, async get() { return k.key; }, async put(c: CryptoKey) { k.key = c; }, async clear() { k.key = null; } };
  return k;
};
const session = { relayUrl: 'https://relay', collectionUri: 'https://dev.azure.com/org', pat: 'secret-pat-123', userName: 'Dana' };

describe('createSessionStore', () => {
  it('keeps the session, with the token encrypted at rest, and reads it back', async () => {
    const store = createSessionStore(memoryKeys(), localStorage);
    await store.save(session);
    const raw = localStorage.getItem('vcrm-sync:session')!;
    expect(raw).not.toContain('secret-pat-123');
    expect(JSON.parse(raw)).toMatchObject({ collectionUri: 'https://dev.azure.com/org', userName: 'Dana' });
    expect(await store.load()).toEqual({ session });
  });
  it('expires after the set days and removes itself', async () => {
    let t = 1_000;
    const store = createSessionStore(memoryKeys(), localStorage, () => t);
    await store.save(session);
    t += SESSION_DAYS * 86_400_000 + 1;
    expect(await store.load()).toEqual({ none: 'expired' });
    expect(localStorage.getItem('vcrm-sync:session')).toBeNull();
  });
  it('a session that cannot be decrypted (key gone, another profile) is unreadable and removed', async () => {
    const keys = memoryKeys();
    const store = createSessionStore(keys, localStorage);
    await store.save(session);
    keys.key = null; // e.g. the key was cleared, or this is another browser profile
    expect(await store.load()).toEqual({ none: 'unreadable' });
    expect(localStorage.getItem('vcrm-sync:session')).toBeNull();
  });
  it('sign out removes the session and the key; nothing stored is none', async () => {
    const keys = memoryKeys();
    const store = createSessionStore(keys, localStorage);
    await store.save(session);
    await store.clear();
    expect([localStorage.getItem('vcrm-sync:session'), keys.key]).toEqual([null, null]);
    expect(await store.load()).toEqual({ none: 'none' });
  });
  it('remembers the last project per organization', () => {
    const store = createSessionStore(memoryKeys(), localStorage);
    store.rememberProject('https://dev.azure.com/org/', 'Orion');
    store.rememberProject('https://tfs.local/DefaultCollection', 'Falcon');
    expect([store.lastProject('https://dev.azure.com/org'), store.lastProject('https://tfs.local/DefaultCollection'), store.lastProject('https://other')]).toEqual(['Orion', 'Falcon', null]);
    expect(orgSlug('https://Dev.Azure.com/Org/')).toBe('dev.azure.com/org');
  });
});
