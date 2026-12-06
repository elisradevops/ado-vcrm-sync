// Probe 10: can the hub iframe hand the user a file (requirement OUT-2,
// the Excel report)? A sandbox without allow-downloads blocks this silently,
// so the browser's outcome can't be read from script: the user confirms.
import type { ProbeResult } from '@vcrm-sync/shared';
import { StepLog } from './runner';

export const PROBE_FILE_NAME = 'vcrm-sync-probe.csv';
export type DownloadMethod = 'anchor' | 'newTab';

/** Synchronous: call directly from the click handler. */
export function triggerDownload(method: DownloadMethod): { ok: boolean; detail: string } {
  try {
    const blob = new Blob(['check,result\ndownload,ok\n'], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    if (method === 'anchor') {
      const a = document.createElement('a');
      a.href = url;
      a.download = PROBE_FILE_NAME;
      document.body.appendChild(a);
      a.click();
      a.remove();
    } else {
      const w = window.open(url, '_blank');
      if (!w) return { ok: false, detail: 'window.open returned null (popups blocked)' };
    }
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
    return { ok: true, detail: 'no error thrown; outcome needs your confirmation' };
  } catch (err) {
    return { ok: false, detail: (err as Error).message };
  }
}

export function downloadResult(attempts: { method: DownloadMethod; triggered: { ok: boolean; detail: string }; userSawFile?: boolean }[]): ProbeResult {
  const log = new StepLog();
  for (const a of attempts) {
    const label = a.method === 'anchor' ? 'download link (<a download>)' : 'open in a new tab';
    log.record(`${label}: triggered`, a.triggered.ok, a.triggered.detail);
    if (a.userSawFile !== undefined) {
      log.record(`${label}: user confirms the file arrived`, a.userSawFile, a.userSawFile ? 'yes' : 'no: blocked by the frame');
    }
  }
  const worked = attempts.find((a) => a.userSawFile);
  const answered = attempts.some((a) => a.userSawFile !== undefined);
  return log.result(
    'download',
    worked ? `report can be delivered by ${worked.method === 'anchor' ? 'a download link' : 'a new tab'}` : answered ? 'no route delivered the file' : 'waiting for your confirmation',
    [],
    !answered ? 'running' : worked ? (worked.method === 'anchor' ? 'works' : 'works_with_change') : 'blocked',
  );
}
