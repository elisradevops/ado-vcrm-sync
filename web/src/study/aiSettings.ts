// The user's AI settings (owner, 2026-12-07, DEC-090): the Open WebUI key and
// the default model, kept in this browser until Open WebUI stops accepting
// the key (expired, rotated or revoked) or the user replaces or removes it.
// The key is encrypted like the sign-in (DEC-086: AES-GCM, a non-extractable
// key in IndexedDB) but under its own key, so signing out leaves it. One entry
// per way to Open WebUI: its own address (direct, DEC-097) or the relay's.
import { indexedDbKeyStoreFor, seal, unseal, type KeyStore } from '../session/sessionStore';
import { listModels, type AiRoute } from './aiStudy';

export interface AiSettings {
  key: string;
  model: string;
}

const ENTRY = (relayUrl: string) => `vcrm-sync:ai:${relayOrigin(relayUrl)}`;
/** "Not now" on the first-login step: asked again at the next sign-in, so it lives in this tab only. */
const LATER = 'vcrm-sync:ai-later';

function relayOrigin(relayUrl: string): string {
  try {
    return new URL(relayUrl).origin;
  } catch {
    return relayUrl.trim().replace(/\/+$/, '');
  }
}

export function createAiSettingsStore(keys: KeyStore = indexedDbKeyStoreFor('ai-key'), storage: Storage = window.localStorage, tab: Storage = window.sessionStorage) {
  const read = (k: string, st = storage) => {
    try {
      return st.getItem(k);
    } catch {
      return null;
    }
  };
  const write = (k: string, v: string, st = storage) => {
    try {
      st.setItem(k, v);
    } catch {
      /* storage blocked: the settings last for this page only */
    }
  };
  const remove = (k: string, st = storage) => {
    try {
      st.removeItem(k);
    } catch {
      /* nothing stored */
    }
  };
  return {
    async save(relayUrl: string, s: AiSettings): Promise<void> {
      const sealed = await seal(keys, JSON.stringify(s));
      write(ENTRY(relayUrl), JSON.stringify({ ...sealed, savedAt: new Date().toISOString() }));
      remove(LATER, tab);
    },
    /** The stored settings, or why there are none. An entry that cannot be decrypted is removed. */
    async load(relayUrl: string): Promise<{ settings: AiSettings } | { none: 'none' | 'unreadable' }> {
      const raw = read(ENTRY(relayUrl));
      if (!raw) return { none: 'none' };
      try {
        const s = JSON.parse(await unseal(keys, JSON.parse(raw))) as AiSettings;
        if (typeof s.key !== 'string' || typeof s.model !== 'string') throw new Error('bad entry');
        return { settings: s };
      } catch {
        remove(ENTRY(relayUrl));
        return { none: 'unreadable' };
      }
    },
    /** Removes the key and the model for this relay (Settings, "Remove the key"). */
    clear(relayUrl: string): void {
      remove(ENTRY(relayUrl));
    },
    /** "Not now" on the first-login step, for this tab. */
    later(): void {
      write(LATER, '1', tab);
    },
    askedLater(): boolean {
      return read(LATER, tab) === '1';
    },
  };
}

export type AiSettingsStore = ReturnType<typeof createAiSettingsStore>;

/** Whether stored settings still work: the key is accepted and the default model is still offered. */
export type AiCheck = { ok: true; models: string[] } | { ok: false; reason: 'refused' | 'model-gone' | 'unreachable'; message: string; models?: string[] };

export async function checkAiSettings(route: AiRoute, s: AiSettings): Promise<AiCheck> {
  try {
    const models = await listModels({ route, key: s.key });
    if (!models.includes(s.model)) return { ok: false, reason: 'model-gone', models, message: `The default model ${s.model} is no longer offered. Choose another in AI settings.` };
    return { ok: true, models };
  } catch (err) {
    const message = (err as Error).message;
    if (/did not accept the key/.test(message)) return { ok: false, reason: 'refused', message: 'Open WebUI no longer accepts your key: it may have expired or been rotated. Paste a new key in AI settings.' };
    return { ok: false, reason: 'unreachable', message };
  }
}
