// The remembered standalone sign-in (DEC-086): like DocGen (the org URL and
// the token are kept, so a reload or return visit skips sign-in, and the last
// project per org is remembered), but the token is encrypted, as DocGen's own
// secureStorage does for SharePoint credentials: AES-GCM with a
// non-extractable key kept in IndexedDB (ported from
// docgen-frontend/src/utils/secureStorage.js and indexedDbKeyStore.js). The
// session expires after 30 days; Sign out removes it and the key.
//
// Posture, stated as DocGen states it: the key and the ciphertext are both at
// rest in this browser profile until sign-out or expiry. That is weaker than
// keeping the token in memory only (the earlier rule, DEC-R05), and was chosen
// by the owner for standalone use. Inside ADO nothing is stored: the SDK
// provides the token.

export const SESSION_DAYS = 30;
const SESSION_KEY = 'vcrm-sync:session';
const PROJECT_KEY = (org: string) => `vcrm-sync:project:${orgSlug(org)}`;
const DB_NAME = 'vcrm-sync-auth';
const STORE = 'keys';

export interface StoredSession {
  relayUrl: string;
  collectionUri: string;
  pat: string;
  userName?: string;
}

/** Where the encryption key lives; IndexedDB in the browser, in memory in tests. */
export interface KeyStore {
  get(): Promise<CryptoKey | null>;
  put(key: CryptoKey): Promise<void>;
  clear(): Promise<void>;
}

export function orgSlug(url: string): string {
  try {
    const u = new URL(url);
    return `${u.host}${u.pathname}`.replace(/\/+$/, '').toLowerCase();
  } catch {
    return url.trim().toLowerCase();
  }
}

/** Web Crypto and IndexedDB need a secure context (https, or localhost). */
export function canRemember(): boolean {
  return typeof window !== 'undefined' && window.isSecureContext && !!globalThis.crypto?.subtle && !!globalThis.indexedDB;
}

function idb<T>(run: (store: IDBObjectStore) => IDBRequest<T>, mode: IDBTransactionMode): Promise<T> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open(DB_NAME, 1);
    open.onupgradeneeded = () => {
      if (!open.result.objectStoreNames.contains(STORE)) open.result.createObjectStore(STORE);
    };
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const req = run(open.result.transaction(STORE, mode).objectStore(STORE));
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    };
  });
}

/** A named key as a structured-clone CryptoKey in IndexedDB: never readable as a string. Each secret has its own, so clearing one leaves the others. */
export function indexedDbKeyStoreFor(id: string): KeyStore {
  return {
    get: () => idb<{ key?: CryptoKey } | undefined>((s) => s.get(id) as IDBRequest<{ key?: CryptoKey } | undefined>, 'readonly').then((r) => r?.key ?? null),
    put: (key) => idb((s) => s.put({ key }, id), 'readwrite').then(() => undefined),
    clear: () => idb((s) => s.delete(id), 'readwrite').then(() => undefined),
  };
}

/** The sign-in's key (DEC-086). */
export const indexedDbKeyStore: KeyStore = indexedDbKeyStoreFor('session-key');

// In chunks: spreading a large array into one call throws (a stored comparison can be hundreds of kilobytes).
const b64 = (bytes: Uint8Array) => {
  let text = '';
  for (let i = 0; i < bytes.length; i += 0x8000) text += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(text);
};
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

/** Text sealed with AES-GCM under the store's key, which is made on first use. */
export interface Sealed {
  iv: string;
  data: string;
}

async function keyOf(keys: KeyStore): Promise<CryptoKey> {
  const existing = await keys.get();
  if (existing) return existing;
  const k = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  await keys.put(k);
  return k;
}

export async function seal(keys: KeyStore, text: string): Promise<Sealed> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await keyOf(keys), new TextEncoder().encode(text)));
  return { iv: b64(iv), data: b64(data) };
}

/** Throws when the text cannot be opened: another browser profile, a cleared key, a damaged entry. */
export async function unseal(keys: KeyStore, sealed: Sealed): Promise<string> {
  return new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(sealed.iv) }, await keyOf(keys), unb64(sealed.data)));
}

/** Bytes sealed the same way, for content compressed before it is sealed (the kept comparison). */
export async function sealBytes(keys: KeyStore, bytes: Uint8Array<ArrayBuffer>): Promise<Sealed> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await keyOf(keys), bytes));
  return { iv: b64(iv), data: b64(data) };
}

export async function unsealBytes(keys: KeyStore, sealed: Sealed): Promise<Uint8Array<ArrayBuffer>> {
  return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(sealed.iv) }, await keyOf(keys), unb64(sealed.data)));
}

export function createSessionStore(keys: KeyStore = indexedDbKeyStore, storage: Storage = window.localStorage, now: () => number = Date.now) {
  const read = (k: string) => {
    try {
      return storage.getItem(k);
    } catch {
      return null;
    }
  };
  const write = (k: string, v: string) => {
    try {
      storage.setItem(k, v);
    } catch {
      /* storage blocked: the session simply is not remembered */
    }
  };

  return {
    /** Encrypts and keeps the sign-in for SESSION_DAYS. */
    async save(s: StoredSession): Promise<void> {
      const { iv, data } = await seal(keys, s.pat);
      write(SESSION_KEY, JSON.stringify({ relayUrl: s.relayUrl, collectionUri: s.collectionUri, userName: s.userName, iv, data, expiresAt: now() + SESSION_DAYS * 86_400_000 }));
    },
    /**
     * The remembered sign-in, or why there is none: 'expired' after
     * SESSION_DAYS, 'unreadable' when it cannot be decrypted (another browser
     * profile, a cleared key, a damaged entry). Either way it is removed.
     */
    async load(): Promise<{ session: StoredSession } | { none: 'none' | 'expired' | 'unreadable' }> {
      const raw = read(SESSION_KEY);
      if (!raw) return { none: 'none' };
      try {
        const e = JSON.parse(raw) as { relayUrl: string; collectionUri: string; userName?: string; iv: string; data: string; expiresAt: number };
        if (!(e.expiresAt > now())) {
          await this.clear();
          return { none: 'expired' };
        }
        const pat = await unseal(keys, { iv: e.iv, data: e.data });
        return { session: { relayUrl: e.relayUrl, collectionUri: e.collectionUri, userName: e.userName, pat } };
      } catch {
        await this.clear();
        return { none: 'unreadable' };
      }
    },
    /** Sign out: the session and the key go. Project choices stay (they hold no secret). */
    async clear(): Promise<void> {
      try {
        storage.removeItem(SESSION_KEY);
      } catch {
        /* nothing stored */
      }
      await keys.clear().catch(() => undefined);
    },
    rememberProject(collectionUri: string, project: string): void {
      write(PROJECT_KEY(collectionUri), project);
    },
    lastProject(collectionUri: string): string | null {
      return read(PROJECT_KEY(collectionUri));
    },
  };
}

export type SessionStore = ReturnType<typeof createSessionStore>;
