// The VCRM Sync mark (owner's pick, 2026-12-07: M06 option A, "two halves"):
// the customer half (neutral) and the TFS half (indigo) with the seam between
// them, the ledger's two sides. Colors are palette tokens, so it follows the
// theme; public/favicon.svg is the same drawing in fixed colors.
export function BrandMark({ size = 28 }: { size?: number }) {
  return (
    <svg className="brand-mark" width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" focusable="false">
      <rect x="3" y="6" width="11" height="20" rx="3" fill="var(--bar-neutral, #8b8d98)" />
      <rect x="18" y="6" width="11" height="20" rx="3" fill="var(--brand, #3e63dd)" />
      <rect x="14.5" y="14" width="3" height="4" rx="1" fill="var(--ink, currentColor)" />
    </svg>
  );
}
