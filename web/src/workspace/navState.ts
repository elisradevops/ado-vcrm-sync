// Navigation state (DEC-096): the setup a comparison ran with, so results can be marked out of date once it changes.

/** The parts of the setup a comparison depends on. The file itself is tracked apart: another file clears the results. */
export interface SetupSig {
  query: string;
  idField: string;
  headerRow: number;
  idColumn: string;
  /** Customer column header -> TFS field, only the pairs compared. */
  pairs: Record<string, string>;
  /** TFS field -> customer value -> TFS value. */
  dictionary: Record<string, Record<string, string>>;
  /** Confirmed cell readings (DEC-103): they change what is compared, like the dictionary. */
  readings?: Record<string, Record<string, unknown>>;
}

const sorted = (o: Record<string, unknown>) => Object.keys(o).sort().map((k) => [k, o[k]] as const);
const pairsKey = (p: Record<string, string>) => JSON.stringify(sorted(Object.fromEntries(Object.entries(p).filter(([, f]) => f))));
const dictKey = (d: Record<string, Record<string, string>>) =>
  JSON.stringify(sorted(Object.fromEntries(Object.entries(d).filter(([, m]) => Object.keys(m).length).map(([f, m]) => [f, sorted(m)]))));

export type SetupPart = 'query' | 'id' | 'header' | 'pairs' | 'dictionary';
export interface SetupChange { part: SetupPart; label: string }

/** What changed between the setup a comparison ran with and the setup now, in a fixed order; empty if nothing. */
export function setupChanges(then: SetupSig, now: SetupSig): SetupChange[] {
  const out: SetupChange[] = [];
  if (then.query !== now.query) out.push({ part: 'query', label: 'the query' });
  if (then.idField !== now.idField || then.idColumn !== now.idColumn) out.push({ part: 'id', label: 'the Customer ID' });
  if (then.headerRow !== now.headerRow) out.push({ part: 'header', label: 'the header row' });
  if (pairsKey(then.pairs) !== pairsKey(now.pairs)) out.push({ part: 'pairs', label: 'the column pairs' });
  if (dictKey(then.dictionary) !== dictKey(now.dictionary)) out.push({ part: 'dictionary', label: 'the dictionary' });
  if (JSON.stringify(sorted(then.readings ?? {})) !== JSON.stringify(sorted(now.readings ?? {}))) out.push({ part: 'dictionary', label: 'the cell readings' });
  return out;
}

/** "a", "a and b", "a, b and c". */
export function listWords(items: string[]): string {
  return items.length < 2 ? (items[0] ?? '') : `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;
}
