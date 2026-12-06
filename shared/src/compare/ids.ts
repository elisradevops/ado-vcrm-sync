// N-9 (owner, 2026-12-06): the Customer ID is the key, taken exactly as
// written and compared string by string. Case, spaces, invisible marks and a
// trailing dot all count. Only a blank cell means "no Customer ID".

export function customerIdKey(raw: string | null | undefined): string | null {
  if (raw === null || raw === undefined || raw.trim() === '') return null;
  return raw;
}
