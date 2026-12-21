// The ledger's column widths (owner finding 2, 2026-12-21; mockup M16, direction A, DEC-109): each border between header
// cells moves by pointer or keyboard, and the widths are kept per person in this browser. The last column takes what is
// left, never less than its width. Storage may be missing or refuse: the widths then last for the visit.
import { useEffect, useState, type KeyboardEvent, type PointerEvent as RPointerEvent } from 'react';
import type { IconName } from '../icons/iconSet';

export type ColKey = 'id' | 'req' | 'cmp' | 'tfs';
export interface ColumnDef { key: ColKey; label: string; icon?: IconName; min: number; start: number }
export const COLUMNS: readonly ColumnDef[] = [
  { key: 'id', label: 'Customer ID', min: 90, start: 140 },
  { key: 'req', label: 'Requirement', icon: 'side-customer', min: 180, start: 420 },
  { key: 'cmp', label: 'Comparison', min: 150, start: 230 },
  { key: 'tfs', label: 'In TFS', icon: 'side-tfs', min: 140, start: 260 },
];
export const MAX_COL = 900;
/** An arrow key moves a border by this much; with Shift, three times as far. */
export const STEP = 16;
export const STORAGE_KEY = 'vcrm-sync:ledger-columns';
export type Widths = Record<ColKey, number>;

const def = (key: ColKey) => COLUMNS.find((c) => c.key === key)!;
export const defaultWidths = (): Widths => Object.fromEntries(COLUMNS.map((c) => [c.key, c.start])) as Widths;
export const clampWidth = (key: ColKey, value: number) => Math.max(def(key).min, Math.min(MAX_COL, Math.round(value)));
export const gridTemplate = (w: Widths) => `${w.id}px ${w.req}px ${w.cmp}px minmax(${w.tfs}px, 1fr)`;

/** Saved widths, column by column: anything missing or not a finite number takes that column's default. */
export function readWidths(storage: Pick<Storage, 'getItem'> | undefined = safeStorage()): Widths {
  const out = defaultWidths();
  try {
    const raw = storage?.getItem(STORAGE_KEY);
    const saved: unknown = raw ? JSON.parse(raw) : null;
    if (saved && typeof saved === 'object') {
      for (const c of COLUMNS) {
        const v = (saved as Record<string, unknown>)[c.key];
        if (typeof v === 'number' && Number.isFinite(v)) out[c.key] = clampWidth(c.key, v);
      }
    }
  } catch {
    /* unreadable or blocked: the defaults */
  }
  return out;
}

function safeStorage(): Storage | undefined {
  try {
    return window.localStorage;
  } catch {
    return undefined;
  }
}

export function useColumns() {
  const [w, setW] = useState<Widths>(() => readWidths());
  useEffect(() => {
    try {
      safeStorage()?.setItem(STORAGE_KEY, JSON.stringify(w));
    } catch {
      /* the widths last for this visit */
    }
  }, [w]);
  const set = (key: ColKey, next: number) => setW((x) => ({ ...x, [key]: clampWidth(key, next) }));
  const reset = (key?: ColKey) => setW((x) => (key ? { ...x, [key]: def(key).start } : defaultWidths()));
  const changed = COLUMNS.some((c) => w[c.key] !== c.start);
  return { w, set, reset, changed };
}
export type Columns = ReturnType<typeof useColumns>;

/** The border at a header cell's right edge. */
export function ColumnHandle({ col, cols }: { col: ColumnDef; cols: Columns }) {
  const width = cols.w[col.key];
  function onDown(e: RPointerEvent<HTMLDivElement>) {
    e.preventDefault();
    const x0 = e.clientX;
    const w0 = width;
    const move = (ev: PointerEvent) => cols.set(col.key, w0 + ev.clientX - x0);
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  }
  function onKey(e: KeyboardEvent<HTMLDivElement>) {
    const d = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0;
    if (d) {
      e.preventDefault();
      cols.set(col.key, width + d * (e.shiftKey ? STEP * 3 : STEP));
    } else if (e.key === 'Home') {
      e.preventDefault();
      cols.reset(col.key);
    }
  }
  return (
    <div
      role="separator" tabIndex={0} className="col-handle" aria-orientation="vertical" aria-label={`Resize the ${col.label} column`}
      aria-valuemin={col.min} aria-valuemax={MAX_COL} aria-valuenow={width} title="Drag to resize; double-click to reset"
      onPointerDown={onDown} onKeyDown={onKey} onDoubleClick={() => cols.reset(col.key)}
    />
  );
}
