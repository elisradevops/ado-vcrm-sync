// The comparison pane of the details dialog (2026-12-21, mockup M17 direction A): Customer on the left, TFS on the right, one grid
// row per diff row so the sides line up with no scroll syncing; line numbers; a centre gutter with the difference mark; hatched
// placeholders where a line exists on one side only; runs of identical lines fold; a map strip shows where the differences are.
import { useEffect, useMemo, useRef, useState } from 'react';
import { isDiff, type DiffKind, type DiffRow } from './lineDiff';
import type { Part } from './wordDiff';

const MARK: Record<DiffKind, string> = { same: '', rules: '≈', changed: '≠', left: '‹', right: '›' };
const WORDS: Record<DiffKind, string> = { same: 'Same', rules: 'Same after rules', changed: 'Changed', left: 'Only in the customer file', right: 'Only in TFS' };

/** Spaces, tabs and non-breaking spaces made visible, as a compare tool's "show whitespace" does. */
export const visible = (s: string) => s.replace(/ /g, '·').replace(/\u00a0/g, '°').replace(/\t/g, '→');

type Item = { row: DiffRow; i: number; block: number } | { fold: [number, number]; key: string };

export function ComparePane({ rows, fold, hidden, cur, name }: { rows: DiffRow[]; fold: boolean; hidden: boolean; cur: number; name: string }) {
  const [open, setOpen] = useState<Set<string>>(new Set());
  const root = useRef<HTMLDivElement>(null);
  // Which block each row belongs to, and which rows stay in view when identical runs fold: the differences with one line around them.
  const { blockOf, items } = useMemo(() => {
    const blockOf: number[] = [];
    let b = 0;
    rows.forEach((r, i) => {
      if (isDiff(r.kind) && !(i > 0 && isDiff(rows[i - 1].kind))) b++;
      blockOf.push(isDiff(r.kind) ? b : 0);
    });
    const keep = rows.map((r, i) => !fold || isDiff(r.kind) || (i > 0 && isDiff(rows[i - 1].kind)) || (i + 1 < rows.length && isDiff(rows[i + 1].kind)));
    const items: Item[] = [];
    for (let i = 0; i < rows.length; i++) {
      if (keep[i]) { items.push({ row: rows[i], i, block: blockOf[i] }); continue; }
      let j = i;
      while (j < rows.length && !keep[j]) j++;
      const key = `${i}-${j}`;
      if (open.has(key) || j - i <= 1) for (let k = i; k < j; k++) items.push({ row: rows[k], i: k, block: 0 });
      else items.push({ fold: [i, j], key });
      i = j - 1;
    }
    return { blockOf, items };
  }, [rows, fold, open]);
  useEffect(() => {
    if (cur < 1) return;
    root.current?.querySelector<HTMLElement>(`[data-block="${cur}"]`)?.scrollIntoView?.({ block: 'center' });
  }, [cur]);
  const text = (s: string) => (hidden ? visible(s) : s);
  const cell = (side: 'l' | 'r', r: DiffRow) => {
    const d = r[side];
    if (!d) return <><span className="dd-ln" aria-hidden="true" /><span className="dd-tx hatch" aria-hidden="true" /></>;
    const parts: Part[] | undefined = d.parts;
    return (
      <>
        <span className="dd-ln" aria-hidden="true">{d.n}</span>
        <span className="dd-tx" dir="auto">
          {parts ? parts.map((p, k) => (p.changed ? (side === 'l' ? <del key={k}>{text(p.text)}</del> : <ins key={k}>{text(p.text)}</ins>) : <span key={k}>{text(p.text)}</span>)) : text(d.text)}
          {hidden && <span className="dd-eol" aria-hidden="true">¶</span>}
        </span>
      </>
    );
  };
  return (
    <div className="dd-pane" ref={root} role="group" aria-label={`${name}: Customer file on the left, TFS on the right`}>
      <div className="dd-scroll">
        <div className="dd-colhead" aria-hidden="true"><span /><span><b>Customer file</b></span><span /><span /><span><b>TFS</b></span></div>
        {items.map((it) => 'fold' in it ? (
          <button key={it.key} type="button" className="dd-fold" onClick={() => setOpen((o) => new Set(o).add(it.key))}>
            <span aria-hidden="true">⋯</span> {it.fold[1] - it.fold[0]} identical lines <span className="dd-fold-hint">Show</span>
          </button>
        ) : (
          <div key={it.i} className={`dd-row ${it.row.kind}${it.block === cur && it.block > 0 ? ' cur' : ''}`} data-block={it.block || undefined} role="group" aria-label={`${WORDS[it.row.kind]}${it.row.note ? `, ${it.row.note}` : ''}`}>
            {cell('l', it.row)}
            <span className="dd-mid" aria-hidden="true" title={WORDS[it.row.kind]}>{MARK[it.row.kind]}</span>
            {cell('r', it.row)}
            {it.row.note && <span className="dd-note">{it.row.note}</span>}
          </div>
        ))}
      </div>
      <div className="dd-map" aria-hidden="true">
        {rows.map((r, i) => (isDiff(r.kind) ? <i key={i} className={`${r.kind}${blockOf[i] === cur ? ' cur' : ''}`} style={{ top: `${(i / rows.length) * 100}%`, height: `max(3px, ${100 / rows.length}%)` }} /> : null))}
      </div>
    </div>
  );
}
