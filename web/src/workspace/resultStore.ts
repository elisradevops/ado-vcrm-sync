// The last comparison, kept for this tab (DEC-096, owner 2026-12-08: "keep results on reload"). Sealed with AES-GCM
// under a key that cannot be read out of this browser, in sessionStorage: it lasts for the tab and is gone when the
// tab closes. The customer file itself is not kept, so restored results can be read and exported, not written to TFS.
import { gunzipSync, gzipSync, strFromU8, strToU8 } from 'fflate';
import { indexedDbKeyStoreFor, sealBytes, unseal, unsealBytes, type KeyStore, type Sealed } from '../session/sessionStore';
import type { RunView } from './model';
import type { SetupSig } from './navState';

export interface StoredResults {
  version: 1;
  view: RunView;
  /** ISO time of the comparison. */
  comparedAt: string;
  comparedWith: SetupSig;
  fileName: string;
  sheetName: string;
  queryPath: string;
  queryRef: string;
}

const PREFIX = 'vcrm-sync:results:';

// fflate, already used by the report writer: synchronous, and the same in every browser and in tests.
const gzip = (text: string): Uint8Array<ArrayBuffer> => new Uint8Array(gzipSync(strToU8(text)));
const gunzip = (bytes: Uint8Array<ArrayBuffer>): string => strFromU8(gunzipSync(bytes));

export function createResultStore(scope: string, keys: KeyStore = indexedDbKeyStoreFor('results-key'), storage: Storage = window.sessionStorage) {
  const key = PREFIX + scope;
  const drop = () => {
    try {
      storage.removeItem(key);
    } catch {
      /* storage blocked: nothing was kept */
    }
  };
  return {
    /** False when it could not be kept (storage full or blocked); nothing half-written is left behind. */
    async save(r: StoredResults): Promise<boolean> {
      try {
        // Gzipped before it is sealed (performance review #2): about a tenth of the size, so a normal run fits the tab's storage.
        storage.setItem(key, JSON.stringify({ ...(await sealBytes(keys, gzip(JSON.stringify(r)))), z: 'gzip' }));
        return true;
      } catch {
        drop();
        return false;
      }
    },
    /** Null when nothing is kept, or it cannot be opened (another key, damaged): then it is removed. */
    async load(): Promise<StoredResults | null> {
      let raw: string | null = null;
      try {
        raw = storage.getItem(key);
      } catch {
        return null;
      }
      if (!raw) return null;
      try {
        const sealed = JSON.parse(raw) as Sealed & { z?: 'gzip' };
        const text = sealed.z === 'gzip' ? gunzip(await unsealBytes(keys, sealed)) : await unseal(keys, sealed);
        const r = JSON.parse(text) as StoredResults;
        // Kept by an earlier build: rows from before DEC-100 have no list of fields left out.
        if (r?.version === 1 && Array.isArray(r.view?.rows)) return { ...r, view: { ...r.view, rows: r.view.rows.map((row) => ({ ...row, skipped: row.skipped ?? [] })) } };
      } catch {
        /* falls through: removed below */
      }
      drop();
      return null;
    },
    clear: drop,
  };
}

/** Every kept comparison in this tab: on sign-out and when switching project. */
export function clearAllResults(storage: Storage = window.sessionStorage) {
  try {
    for (const k of Object.keys(storage)) if (k.startsWith(PREFIX)) storage.removeItem(k);
  } catch {
    /* storage blocked: nothing was kept */
  }
}
