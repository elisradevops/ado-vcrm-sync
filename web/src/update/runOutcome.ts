// What an update run means once it ends (DEC-084, DEC-102): what stays on the rows after TFS is read again, and how the
// run's summary reads. Pure, so the rules are unit-tested apart from the screens.
import type { UpdateOutcome } from './updateTfs';

export interface RunItem {
  key: string;
  outcome: UpdateOutcome;
  /** Refused by the dry run before the user confirmed, so never sent (DEC-100). */
  known?: boolean;
}

/**
 * After the reread (VCRM-E02). Read: updated rows show TFS as it is now, the other outcomes stay on their rows.
 * Failed: every outcome stands (outcomes undefined: leave the rows as they are) and nothing is written until a fresh read.
 */
export function afterReread(done: RunItem[], fresh: boolean): { outcomes?: Record<string, UpdateOutcome>; refresh: 'read' | 'failed'; tfsOutdated: boolean } {
  if (!fresh) return { refresh: 'failed', tfsOutdated: true };
  return { outcomes: Object.fromEntries(done.filter((d) => d.outcome.kind !== 'updated').map((d) => [d.key, d.outcome])), refresh: 'read', tfsOutdated: false };
}

export interface RunSummary<T extends RunItem> {
  updated: T[];
  /** No answer from TFS (VCRM-E01): not a refusal, never the success mark. */
  unconfirmed: T[];
  refused: T[];
  readFailed: boolean;
  /** Something needs a look: a write that failed, an unconfirmed one, a failed reread, or nothing updated. */
  attention: boolean;
  /** Confirmed and read again: acknowledged with the popping mark and the running counts (DEC-102). */
  confirmed: boolean;
}

export function summarizeRun<T extends RunItem>(items: T[], refresh?: 'read' | 'failed'): RunSummary<T> {
  const updated = items.filter((i) => i.outcome.kind === 'updated');
  const unconfirmed = items.filter((i) => i.outcome.kind === 'unconfirmed');
  const refused = items.filter((i) => i.outcome.kind !== 'updated' && i.outcome.kind !== 'unconfirmed');
  const readFailed = refresh === 'failed';
  const attention = refused.some((i) => !i.known) || unconfirmed.length > 0 || readFailed || !updated.length;
  return { updated, unconfirmed, refused, readFailed, attention, confirmed: !attention && refresh === 'read' };
}
