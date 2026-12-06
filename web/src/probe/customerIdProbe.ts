// Probe 8: which field holds the customer ID in this project. Candidates
// are ranked by fill rate here; with a VCRM loaded (P1) the key overlap
// joins the ranking.
import { customerIdCandidates, rankCandidates, type CandidateScore, type ProbeResult } from '@vcrm-sync/shared';
import { API, type AdoRest } from './adoRest';
import { StepLog } from './runner';

export async function runCustomerIdProbe(input: { ado: AdoRest; workItemType: string }): Promise<{ result: ProbeResult; ranked: CandidateScore[] }> {
  const { ado, workItemType } = input;
  const log = new StepLog();
  const wit = workItemType.replace(/'/g, "''");
  const fields = await log.step(
    'type fields',
    () => ado.get<{ value: { referenceName: string; name: string }[] }>(`{project}/_apis/wit/workitemtypes/${encodeURIComponent(workItemType)}/fields?api-version=${API}`).then((r) => r.value),
    (f) => `${f.length} fields`,
  );
  const candidates = customerIdCandidates(fields ?? []);
  log.record('candidate fields', candidates.length > 0, candidates.join(', ') || 'none matched the known names or patterns');

  const count = async (extra: string) =>
    (
      await ado.send<{ workItems: unknown[] }>('POST', `{project}/_apis/wit/wiql?api-version=${API}`, {
        query: `SELECT [System.Id] FROM WorkItems WHERE [System.TeamProject] = @project AND [System.WorkItemType] = '${wit}'${extra}`,
      })
    ).workItems.length;

  const total = (await log.step('items of this type', () => count(''), (n) => String(n))) ?? 0;
  const scores: CandidateScore[] = [];
  for (const ref of candidates) {
    const filled = await log.step(`filled · ${ref}`, () => count(` AND [${ref}] <> ''`), (n) => `${n}/${total}`);
    if (filled !== undefined) scores.push({ referenceName: ref, filled, total });
  }
  const ranked = rankCandidates(scores);
  return {
    result: log.result('customerId', ranked[0] ? `best candidate: ${ranked[0].referenceName} (${ranked[0].filled}/${total})` : 'no candidate field found', ['type fields']),
    ranked,
  };
}
