// Customer codes and cells to read, in one table per field (DEC-104, mockup M15 scene 5A; spec #3, #8; DEC-103). Every
// distinct value of a paired choice column is one row with the rows it covers, its TFS value and where that value comes
// from: already a TFS value, a saved pair, a matching rule, an AI draft, or nothing. Suggestions and drafts are proposed
// until accepted, per row or all at once; a rejected or unmatched value stays unresolved with a TFS value to choose.
// The counts line adds up to the rows. Nothing here changes the comparison until the person decides.
import { useRef, useState } from 'react';
import type { CellDraft, CellReading, CellStudyField, CellToRead } from '@vcrm-sync/shared';
import { Icon } from '../icons/Icon';
import { Spinner } from '../fx/busy';
import { AlmChip } from './marks';
import { ALM_WHY, type CodeRow, type CodeSource } from './model';

const fmt = (n: number) => n.toLocaleString('en-US');
const plural = (n: number, one: string, many = `${one}s`) => `${fmt(n)} ${n === 1 ? one : many}`;
/** A cell piece's choice: '' not read yet, NOTE a note left out of the comparison, else the TFS value it means. */
const NOTE = '\u0000note';
const SOURCE: Record<CodeSource | 'ai' | 'cell', string> = { exact: 'TFS value', dictionary: 'Saved pair', rule: 'Matching rule', stale: 'No longer in TFS', none: 'No match', ai: 'AI draft', cell: 'Needs reading' };
const RULE_REASON = 'Its letters appear in this order in one TFS value only.';

export function CodeReview({ fields, cells, labels, listOf, multiOf, pairsOf, draftWith, onSetUp, onPair, onReject, onConfirm, project, storeOff }: {
  /** Field reference name → its rows (codeReviewRows). */
  fields: Record<string, CodeRow[]>;
  cells: CellToRead[];
  labels: Record<string, string>;
  listOf: (field: string) => string[];
  multiOf: (field: string) => boolean;
  pairsOf: (field: string) => Record<string, string>;
  /** Runs AI for one field's cells; absent when AI is not set up. */
  draftWith?: (field: CellStudyField, cells: string[], signal: AbortSignal) => Promise<CellDraft[]>;
  /** Where AI is available but not set up: the way to set it up, offered where cells need reading (2026-12-22). */
  onSetUp?: () => void;
  /** Pairs a code with a TFS value ('' removes the pair). Returns false when the value is no longer valid. */
  onPair: (field: string, code: string, to: string) => boolean;
  onReject: (field: string, code: string) => void;
  onConfirm: (field: string, cell: string, reading: CellReading) => void;
  project: string;
  storeOff: boolean;
}) {
  const [choices, setChoices] = useState<Record<string, string>>({});
  const [drafts, setDrafts] = useState<Record<string, CellDraft>>({});
  const [rejectedDrafts, setRejectedDrafts] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [note, setNote] = useState('');
  const abort = useRef<AbortController | null>(null);
  const cellId = (c: CellToRead) => `${c.field}\u0000${c.cell}`;
  const draftOf = (c: CellToRead) => (rejectedDrafts.has(cellId(c)) ? undefined : drafts[cellId(c)]);

  const codes = Object.values(fields).flat();
  const cellState = (c: CellToRead) => (draftOf(c)?.reading ? 'proposed' : 'unresolved');
  const count = { accepted: 0, proposed: 0, unresolved: 0 };
  for (const r of codes) count[r.state]++;
  for (const c of cells) count[cellState(c)]++;
  const proposedCodes = codes.filter((r) => r.state === 'proposed');
  const proposedCells = cells.filter((c) => cellState(c) === 'proposed');
  const unreadCells = cells.filter((c) => !draftOf(c)?.reading);
  const fieldList = [...new Set([...Object.keys(fields), ...cells.map((c) => c.field)])];

  async function askAi() {
    if (!draftWith) return;
    setBusy(true);
    setError('');
    abort.current?.abort();
    abort.current = new AbortController();
    try {
      const next: Record<string, CellDraft> = {};
      for (const field of [...new Set(unreadCells.map((c) => c.field))]) {
        const mine = unreadCells.filter((c) => c.field === field);
        const got = await draftWith({ referenceName: field, name: labels[field] ?? field, allowed: listOf(field), multi: multiOf(field), pairs: pairsOf(field) }, mine.map((c) => c.cell), abort.current.signal);
        got.forEach((d, i) => { if (mine[i]) next[cellId(mine[i])] = d; });
      }
      setDrafts((d) => ({ ...d, ...next }));
      setRejectedDrafts((r) => new Set([...r].filter((k) => !next[k])));
    } catch (err) {
      if ((err as Error).name !== 'AbortError') setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  function acceptAll() {
    const stale = proposedCodes.filter((r) => !onPair(r.field, r.code, r.to!)).length;
    for (const c of proposedCells) onConfirm(c.field, c.cell, draftOf(c)!.reading!);
    setNote(stale ? `${plural(stale, 'suggestion')} no longer ${stale === 1 ? 'matches' : 'match'} the field's values; not accepted.` : '');
  }

  /** The reading the person's choices make: rule-read pieces as they are, each unsettled piece as chosen. */
  function manualReading(c: CellToRead): CellReading | null {
    const values: string[] = [];
    const notes: CellReading['notes'] = [];
    for (const [i, p] of c.pieces.entries()) {
      if (p.kind === 'value') values.push(p.text);
      else if (p.kind === 'note') notes.push({ text: p.text, treatment: 'ignore' });
      else {
        const pick = choices[`${cellId(c)}\u0000${i}`];
        if (!pick) return null;
        if (pick === NOTE) notes.push({ text: p.text, treatment: 'ignore' });
        else values.push(pick);
      }
    }
    return { values, notes, by: 'you' };
  }

  const stateMark = (s: 'accepted' | 'proposed' | 'unresolved', exact = false) =>
    s === 'accepted' ? <span className="code-state accepted"><Icon name="checkmark_circle" filled size={16} />{exact ? 'Already a TFS value' : 'Accepted'}</span>
      : s === 'proposed' ? <span className="code-state proposed"><Icon name="lightbulb" size={16} />Proposed</span>
        : <span className="code-state unresolved"><Icon name="warning" filled size={16} />Unresolved</span>;

  function codeRow(r: CodeRow) {
    const id = `val-${r.field}-${r.code}`;
    return (
      <tr key={`c|${r.code}`} className={r.state === 'unresolved' ? 'attn' : undefined}>
        <th scope="row"><bdi className="mono" dir="auto">{r.code}</bdi></th>
        <td className="num">{fmt(r.rows)}</td>
        <td>
          {/* A TFS value is the default for a code that is one, never a lock: the select stays (owner, 2026-12-21). */}
          <select id={id} aria-label={`TFS value for ${r.code}`} value={r.source === 'dictionary' ? r.to : ''} onChange={(e) => onPair(r.field, r.code, r.sameAs !== undefined && e.target.value === r.sameAs ? '' : e.target.value)}>
            <option value="">{r.sameAs !== undefined ? `Same as TFS: ${r.sameAs}` : r.source === 'rule' ? `Suggested: ${r.to}` : r.source === 'stale' ? `Not paired (${r.was} is no longer accepted)` : 'Not paired'}</option>
            {listOf(r.field).map((a) => <option key={a} value={a}>{a}</option>)}
          </select>
          {r.source === 'stale' && <AlmChip why={ALM_WHY['not-in-tfs']} />}
        </td>
        <td><span className={`code-src ${r.source}`}>{SOURCE[r.source]}</span>{r.source === 'rule' && <span className="muted code-reason">{RULE_REASON}</span>}</td>
        <td className="code-act">
          {r.state === 'proposed' ? (
            <>
              <button type="button" className="btn small" onClick={() => { if (!onPair(r.field, r.code, r.to!)) setNote(`The suggestion for ${r.code} no longer matches the field's values; not accepted.`); }}><Icon name="checkmark_circle" size={16} />Accept<span className="sr"> {r.code} as {r.to}</span></button>
              <button type="button" className="btn small" onClick={() => onReject(r.field, r.code)}><Icon name="dismiss" size={16} />Reject<span className="sr"> {r.code}</span></button>
            </>
          ) : stateMark(r.state, r.source === 'exact')}
        </td>
      </tr>
    );
  }

  function cellRow(c: CellToRead) {
    const draft = draftOf(c);
    const manual = manualReading(c);
    const key = cellId(c);
    return (
      <tr key={`x|${c.cell}`} className={draft?.reading ? undefined : 'attn'} data-cell>
        <th scope="row"><pre className="cell-text" dir="auto">{c.cell}</pre></th>
        <td className="num">{fmt(c.rows)}</td>
        <td>
          {draft?.reading ? (
            <span className="cell-draft">{(() => {
              // DEC-103: AI proposes per note whether to ignore it or keep it as part of the value; say which.
              const ignored = draft.reading.notes.filter((n) => n.treatment === 'ignore');
              const part = draft.reading.notes.filter((n) => n.treatment === 'part');
              return <>
                {draft.reading.values.join(', ') || (part.length ? null : <span className="muted">no value</span>)}
                {part.length > 0 && <span> {draft.reading.values.length ? '+ ' : ''}kept as part of the value: <bdi dir="auto">{part.map((n) => n.text).join('; ')}</bdi></span>}
                {ignored.length > 0 && <span className="muted"> + {ignored.length === 1 ? 'note' : 'notes'} not compared: <bdi dir="auto">{ignored.map((n) => n.text).join('; ')}</bdi></span>}
              </>;
            })()}</span>
          ) : (
            <div className="cell-pieces">
              {c.pieces.map((p, i) => p.kind === 'unsettled' ? (
                <label key={i} className="inline" htmlFor={`piece-${c.field}-${c.cell}-${i}`}>
                  <bdi className="mono" dir="auto">{p.text}</bdi> is
                  <select id={`piece-${c.field}-${c.cell}-${i}`} value={choices[`${key}\u0000${i}`] ?? ''} onChange={(e) => setChoices((x) => ({ ...x, [`${key}\u0000${i}`]: e.target.value }))}>
                    <option value="">Not read yet</option>
                    <option value={NOTE}>A note, not compared</option>
                    {listOf(c.field).map((v) => <option key={v} value={v}>The value {v}</option>)}
                  </select>
                </label>
              ) : (
                <span key={i} className="tag">{p.kind}: <bdi dir="auto">{p.text}</bdi></span>
              ))}
              {draft?.problem && <span className="muted">{draft.problem}</span>}
            </div>
          )}
        </td>
        <td>
          <span className={`code-src ${draft?.reading ? 'ai' : 'cell'}`}>{SOURCE[draft?.reading ? 'ai' : 'cell']}</span>
          {draft?.reading?.reason && <details className="code-why"><summary>AI's reason</summary><p>{draft.reading.reason}</p></details>}
        </td>
        <td className="code-act">
          {draft?.reading ? (
            <>
              <button type="button" className="btn small" onClick={() => onConfirm(c.field, c.cell, draft.reading!)}><Icon name="checkmark_circle" size={16} />Accept<span className="sr"> AI's reading</span></button>
              <button type="button" className="btn small" onClick={() => setRejectedDrafts((r) => new Set(r).add(key))}><Icon name="dismiss" size={16} />Reject<span className="sr"> AI's reading</span></button>
            </>
          ) : <button type="button" className="btn small" disabled={!manual} onClick={() => manual && onConfirm(c.field, c.cell, manual)}>Use this reading</button>}
        </td>
      </tr>
    );
  }

  const total = codes.length + cells.length;
  return (
    <div className="code-review" id="code-review">
      <div className="code-sum">
        <p role="status" id="code-counts"><b>{plural(total, 'value')}</b> in paired choice columns:{' '}
          <span className="code-state accepted"><Icon name="checkmark_circle" filled size={16} />{fmt(count.accepted)} accepted</span>{' '}
          <span className="code-state proposed"><Icon name="lightbulb" size={16} />{fmt(count.proposed)} proposed</span>{' '}
          <span className="code-state unresolved"><Icon name="warning" filled size={16} />{fmt(count.unresolved)} unresolved</span></p>
        <p className="muted">Unresolved values make their rows Exceptions in that field only; the other fields still compare. {storeOff ? 'Pairs last for this session.' : `Pairs are saved with ${project}'s setup when you compare; the Dictionary lists them all.`}</p>
        <div className="inline">
          {proposedCodes.length + proposedCells.length > 0 && <button type="button" className="btn" id="accept-proposed" onClick={acceptAll}><Icon name="checkmark_circle" size={16} />Accept all {fmt(proposedCodes.length + proposedCells.length)} proposed</button>}
          {draftWith && unreadCells.length > 0 && <button type="button" className="btn" id="ask-ai-cells" disabled={busy} onClick={() => void askAi()}>{busy ? <><Spinner /> AI is reading {plural(unreadCells.length, 'cell')}…</> : <><Icon name="ai-read" size={16} />Ask AI to read {plural(unreadCells.length, 'cell')}</>}</button>}
        </div>
        {!draftWith && onSetUp && cells.length > 0 && (
          <p className="ai-line" id="ai-cells-offer"><Icon name="ai-read" size={16} className="accent-ic" />AI can draft these readings. <button type="button" className="btn small" onClick={onSetUp}>Set up AI</button></p>
        )}
        {note && <p className="warn-text" role="status">{note}</p>}
        {error && <p className="warn-text" role="alert">{error}</p>}
      </div>
      {fieldList.map((f) => (
        <div className="code-table-box" key={f}>
          <table className="code-table">
            <caption><span className="gfield">{labels[f] ?? f}</span> <span className="muted">· {plural(listOf(f).length, 'TFS value')}</span></caption>
            <thead><tr><th scope="col">Value in the file</th><th scope="col" className="num">Rows</th><th scope="col">TFS value</th><th scope="col">Source</th><th scope="col"><span className="sr">Decision</span></th></tr></thead>
            <tbody>
              {cells.filter((c) => c.field === f && !draftOf(c)?.reading).map(cellRow)}
              {(fields[f] ?? []).filter((r) => r.state === 'unresolved').map(codeRow)}
              {cells.filter((c) => c.field === f && draftOf(c)?.reading).map(cellRow)}
              {(fields[f] ?? []).filter((r) => r.state !== 'unresolved').map(codeRow)}
            </tbody>
          </table>
        </div>
      ))}
    </div>
  );
}
