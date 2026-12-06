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
