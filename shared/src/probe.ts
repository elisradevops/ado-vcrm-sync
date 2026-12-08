// Phase 0 probe contract. Each checklist item reports one verdict plus the
// raw evidence that justifies it, so the ADR can be written from the export.
import { z } from 'zod';

// `future`: needed only by features moved out of version 1 (2026-12-02
// scope update). They stay runnable but are not part of the v1 go/no-go.
export const PROBE_ITEMS = [
  { id: 'iframe', title: '1 · Iframe sandbox and origin', future: false },
  { id: 'signin', title: '2 · Popup sign-in through the relay', future: true },
  { id: 'graph', title: '3 · Graph sharing link and download', future: true },
  { id: 'openwebui', title: '4 · Open WebUI with a user key (directly, or through the relay)', future: false },
  { id: 'extdata', title: '5 · Extension Data limits and etags', future: false },
  { id: 'process', title: '6 · Process metadata and field domains', future: false },
  { id: 'revisions', title: '7 · As-of queries and revisions', future: true },
  { id: 'customerId', title: '8 · Customer ID field detection', future: false },
  { id: 'query', title: '9 · Saved query: type, columns and work items', future: false },
  { id: 'download', title: '10 · File download from the extension frame', future: false },
  { id: 'columnTypes', title: '11 · Field types of the query columns', future: false },
  { id: 'integrity', title: '12 · Run integrity: result cap, unreadable items, full read', future: false },
] as const;

export type ProbeItemId = (typeof PROBE_ITEMS)[number]['id'];

export const probeVerdict = z.enum(['not_run', 'running', 'works', 'works_with_change', 'blocked', 'error']);
export type ProbeVerdict = z.infer<typeof probeVerdict>;

export const probeStep = z.object({
  name: z.string(),
  ok: z.boolean(),
  detail: z.string(),
});
export type ProbeStep = z.infer<typeof probeStep>;

export const probeResult = z.object({
  id: z.string(),
  verdict: probeVerdict,
  summary: z.string(),
  steps: z.array(probeStep),
  finishedAt: z.string().optional(),
});
export type ProbeResult = z.infer<typeof probeResult>;

export const probeReport = z.object({
  app: z.literal('ado-vcrm-sync-probe'),
  version: z.string(),
  host: z.object({ collectionUri: z.string(), project: z.string(), userAgent: z.string() }),
  results: z.array(probeResult),
});
export type ProbeReport = z.infer<typeof probeReport>;

/** Verdict from step outcomes: all ok → works, some ok → works_with_change, none → blocked. */
export function verdictFromSteps(steps: ProbeStep[], required: string[] = []): ProbeVerdict {
  if (steps.length === 0) return 'not_run';
  const requiredFailed = required.some((name) => steps.find((s) => s.name === name)?.ok === false);
  if (requiredFailed) return 'blocked';
  if (steps.every((s) => s.ok)) return 'works';
  if (steps.some((s) => s.ok)) return 'works_with_change';
  return 'blocked';
}
