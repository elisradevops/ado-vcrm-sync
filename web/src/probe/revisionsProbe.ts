// Probe 7: the two revision baselines. Global "as of" mirrors DocGen's
// historical query (WIQL ASOF + workitemsbatch asOf, single-item fallback);
// the per-item picker needs the revisions list with paging.
import type { ProbeResult } from '@vcrm-sync/shared';
import { API, type AdoRest } from './adoRest';
import { StepLog } from './runner';

/** Same rule as DocGen appendAsOfToWiql: drop any existing ASOF, append ours. */
export function appendAsOf(wiql: string, asOfIso: string): string {
  return `${wiql.trim().replace(/\s+ASOF\s+'[^']*'/i, '')} ASOF '${asOfIso}'`;
}

const wiqlFor = (wit: string) =>
  `SELECT [System.Id] FROM WorkItems WHERE [System.TeamProject] = @project AND [System.WorkItemType] = '${wit.replace(/'/g, "''")}'`;

interface Revision {
  rev: number;
  fields: Record<string, unknown>;
}

export async function runRevisionsProbe(input: { ado: AdoRest; workItemType: string; asOfIso: string; workItemId?: number }): Promise<ProbeResult> {
  const { ado, workItemType, asOfIso } = input;
  const log = new StepLog();

  const now = await log.step(
    'WIQL now',
    () => ado.send<{ workItems: { id: number }[] }>('POST', `{project}/_apis/wit/wiql?api-version=${API}`, { query: wiqlFor(workItemType) }),
    (r) => `${r.workItems.length} items`,
  );
  const then = await log.step(
    `WIQL ASOF ${asOfIso}`,
    () => ado.send<{ workItems: { id: number }[] }>('POST', `{project}/_apis/wit/wiql?api-version=${API}`, { query: appendAsOf(wiqlFor(workItemType), asOfIso) }),
    (r) => `${r.workItems.length} items existed then (vs ${now?.workItems.length ?? '?'} now)`,
  );

  const ids = (then?.workItems ?? []).slice(0, 200).map((w) => w.id);
  if (ids.length) {
    await log.step(
      'workitemsbatch with asOf (200 ids)',
      async () => {
        const r = await ado.send<{ value: { id: number; fields: Record<string, unknown> }[] }>('POST', `_apis/wit/workitemsbatch?api-version=${API}`, {
          ids,
          fields: ['System.Id', 'System.Rev', 'System.ChangedDate'],
          asOf: asOfIso,
          errorPolicy: 'Omit',
        });
        const items = r.value.filter(Boolean);
        const later = items.filter((i) => String(i.fields['System.ChangedDate']) > asOfIso);
        if (later.length) throw new Error(`${later.length} item(s) returned a ChangedDate after asOf`);
        return items.length;
      },
      (n) => `${n}/${ids.length} returned, all ChangedDate ≤ asOf`,
    );
    await log.step(
      'single-item asOf fallback',
      () => ado.get<{ rev: number }>(`_apis/wit/workitems/${ids[0]}?asOf=${encodeURIComponent(asOfIso)}&api-version=${API}`),
      (w) => `#${ids[0]} rev ${w.rev} as of then`,
    );
  }

  if (input.workItemId) {
    const revs = await log.step(
      `revisions of #${input.workItemId} (paged by 200)`,
      async () => {
        const all: Revision[] = [];
        for (let skip = 0; skip < 10_000; skip += 200) {
          const page = await ado.get<{ value: Revision[] }>(`_apis/wit/workitems/${input.workItemId}/revisions?$top=200&$skip=${skip}&api-version=${API}`);
          all.push(...page.value);
          if (page.value.length < 200) break;
        }
        return all;
      },
      (r) => `${r.length} revision(s), latest rev ${r.at(-1)?.rev}`,
    );
    if (revs?.length) {
      const latest = new Set(Object.keys(revs.at(-1)!.fields));
      const gone = new Set<string>();
      for (const r of revs) for (const k of Object.keys(r.fields)) if (!latest.has(k)) gone.add(k);
      log.record('fields in older revisions but not in the latest', true, gone.size ? [...gone].join(', ') : 'none');
    }
  }

  return log.result('revisions', then ? 'as-of query works' : 'as-of query failed', [`WIQL ASOF ${asOfIso}`]);
}
