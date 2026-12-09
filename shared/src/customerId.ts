// Customer-ID field detection. The candidate names come from req2ado
// (orchestrator/src/config/customer-id-fields.ts); 'System.CustomerId' is the
// one DocGen already reads in the real tenant. Detection ranks candidates by
// how many in-scope items fill them and how many VCRM keys they match, and
// the user confirms the winner — fields vary per project.
export const DEFAULT_CUSTOMER_ID_FIELD_CANDIDATES = [
  'System.CustomerId',
  'Custom.CustomerId',
  'Custom.CustomerRequirementId',
  'Custom.CustomerID',
];

const NAME_PATTERN = /customer|cust\.?\s*req|req(uirement)?\s*id/i;

/** Candidates from the known list plus any field whose name or reference looks like a customer ID. */
export function customerIdCandidates(fields: { referenceName: string; name: string }[]): string[] {
  const known = new Set(DEFAULT_CUSTOMER_ID_FIELD_CANDIDATES.map((f) => f.toLowerCase()));
  const out: string[] = [];
  for (const f of fields) {
    if (known.has(f.referenceName.toLowerCase()) || NAME_PATTERN.test(f.name) || NAME_PATTERN.test(f.referenceName)) {
      out.push(f.referenceName);
    }
  }
  return out;
}

export interface CandidateScore {
  referenceName: string;
  filled: number;
  total: number;
  /** VCRM keys found among this field's values; undefined when no VCRM was given. */
  keyOverlap?: number;
}

/** Highest key overlap first, then fill rate. Ties keep input order. */
export function rankCandidates(scores: CandidateScore[]): CandidateScore[] {
  return [...scores].sort((a, b) => {
    const ko = (b.keyOverlap ?? -1) - (a.keyOverlap ?? -1);
    if (ko !== 0) return ko;
    const fa = a.total ? a.filled / a.total : 0;
    const fb = b.total ? b.filled / b.total : 0;
    return fb - fa;
  });
}

export type IdFieldBy = 'saved' | 'overlap' | 'only' | 'ask';
export interface IdFieldChoice {
  /** The chosen field, or '' when the person must choose. */
  field: string;
  by: IdFieldBy;
  /** Each candidate's overlap with the file's IDs, best first. */
  scores: { referenceName: string; overlap: number }[];
}

/**
 * Which query field holds the Customer ID (A4), by evidence: how many of the file's IDs each candidate field holds,
 * matched exactly (DEC-069). A saved choice stands while it matches any ID; else a clear winner (at least twice the
 * next, and above 0) is chosen; else the person is asked. Without a file there is no evidence: a saved or only
 * candidate stands, else the person is asked.
 */
export function chooseIdField(candidates: string[], valuesOf: (field: string) => Iterable<string>, fileIds: string[] | null, saved?: string): IdFieldChoice {
  const ids = new Set((fileIds ?? []).filter(Boolean));
  const scores = candidates.map((referenceName) => {
    const have = new Set(valuesOf(referenceName));
    let overlap = 0;
    for (const id of ids) if (have.has(id)) overlap++;
    return { referenceName, overlap };
  }).sort((a, b) => b.overlap - a.overlap);
  const savedOk = !!saved && candidates.includes(saved);
  if (!fileIds || !ids.size) {
    if (savedOk) return { field: saved!, by: 'saved', scores };
    return candidates.length === 1 ? { field: candidates[0], by: 'only', scores } : { field: '', by: 'ask', scores };
  }
  if (savedOk && scores.find((s) => s.referenceName === saved)!.overlap > 0) return { field: saved!, by: 'saved', scores };
  const [top, next] = scores;
  if (top && top.overlap > 0 && (!next || top.overlap >= 2 * next.overlap)) return { field: top.referenceName, by: 'overlap', scores };
  return { field: '', by: 'ask', scores };
}
