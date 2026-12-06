// Probe 5: Extension Data Service limits. The document size limit is not
// documented, so this measures it by writing growing documents to a
// throwaway collection and deleting them afterwards.
import type { ProbeResult } from '@vcrm-sync/shared';
import { StepLog } from './runner';

/** The subset of IExtensionDataManager the probe uses. */
export interface DataManagerLike {
  setDocument(collection: string, doc: object, options?: { scopeType?: string }): Promise<Record<string, unknown>>;
  getDocument(collection: string, id: string, options?: { scopeType?: string }): Promise<Record<string, unknown>>;
  updateDocument(collection: string, doc: object, options?: { scopeType?: string }): Promise<Record<string, unknown>>;
  deleteDocument(collection: string, id: string, options?: { scopeType?: string }): Promise<void>;
}

const COLLECTION = 'vcrm-probe';
export const PROBE_SIZES = [16, 64, 256, 1024, 4096].map((kb) => kb * 1024);

export async function runExtDataProbe(getManager: () => Promise<DataManagerLike>): Promise<ProbeResult> {
  const log = new StepLog();
  const mgr = await log.step('data manager available', getManager);
  if (!mgr) return log.result('extdata', 'Extension Data Service unavailable', ['data manager available']);

  let largestOk = 0;
  for (const size of PROBE_SIZES) {
    const id = `size-${size}`;
    const ok = await log.step(
      `${size / 1024} KB document round-trips`,
      async () => {
        await mgr.setDocument(COLLECTION, { id, payload: 'x'.repeat(size) });
        const back = await mgr.getDocument(COLLECTION, id);
        if (String(back.payload ?? '').length !== size) throw new Error('payload came back truncated');
        return true;
      },
    );
    await mgr.deleteDocument(COLLECTION, id).catch(() => undefined);
    if (!ok) break; // larger sizes will fail too
    largestOk = size;
  }

  await log.step(
    'stale __etag is rejected (optimistic concurrency)',
    async () => {
      const created = await mgr.setDocument(COLLECTION, { id: 'etag', value: 1 });
      await mgr.updateDocument(COLLECTION, { ...created, value: 2 });
      try {
        await mgr.updateDocument(COLLECTION, { ...created, value: 3 }); // stale etag
        throw new Error('stale update was accepted');
      } catch (err) {
        if ((err as Error).message === 'stale update was accepted') throw err;
        return (err as Error).message;
      } finally {
        await mgr.deleteDocument(COLLECTION, 'etag').catch(() => undefined);
      }
    },
    (msg) => `rejected: ${msg.slice(0, 120)}`,
  );

  await log.step('user-scoped documents work', async () => {
    await mgr.setDocument(COLLECTION, { id: 'user', v: 1 }, { scopeType: 'User' });
    await mgr.deleteDocument(COLLECTION, 'user', { scopeType: 'User' });
    return true;
  });

  return log.result('extdata', `largest document that round-tripped: ${largestOk / 1024} KB`, ['data manager available']);
}
