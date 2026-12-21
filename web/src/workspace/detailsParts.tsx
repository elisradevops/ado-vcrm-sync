// The parts of a requirement's details that the side panel and the details window share (moved out of Ledger.tsx, 2026-12-21,
// behaviour unchanged): the fields TFS would refuse, a value the ALM team must settle, pairing a value in place, the outcome of
// an update, and copying the Customer ID.
import { Fragment, useEffect, useRef, useState } from 'react';
import type { RunException } from '@vcrm-sync/shared';
import { Icon } from '../icons/Icon';
import type { UpdateOutcome } from '../update/updateTfs';
import { AlmChip, AlmNote } from './marks';
import { ALM_WHY, STATUS_LABEL, type ViewRow } from './model';

/** Pairing a customer value from the inspector (task 9): the TFS values each field allows, and what to do with a new pair. */
export interface Pairing {
  allowed: Record<string, string[]>;
  labels: Record<string, string>;
  onAddPair: (field: string, value: string, to: string) => void;
}

/** Fields of a Differs row left out of the update because TFS would refuse the value (DEC-100), each with its reason. */
export function Skipped({ row }: { row: ViewRow }) {
  if (!row.skipped.length) return null;
  return (
    <ul className="skipped-list" aria-label="Not written to TFS">
      {row.skipped.map((s) => <li key={s.field}><Icon name="info" size={16} /><span><b>{s.label}</b> is not written: {s.reason}</span></li>)}
    </ul>
  );
}

/** A value the ALM team must settle (DEC-100): the chip and its note, what happened in words, and what to ask for. */
export function AlmBlock({ e, row }: { e: RunException; row: ViewRow }) {
  const label = row.fields.find((f) => f.field === e.field)?.label ?? e.field ?? 'this field';
  const rowNo = e.rows?.[0];
  return (
    <div className="alm-block">
      <p className="alm-head"><AlmNote why={ALM_WHY[e.cause!]} /></p>
      {(e.values ?? []).map((v, n) => {
        const from = e.customerValues?.[n] ?? v;
        const paired = from !== v;
        const what = e.cause === 'cascade'
          ? <><b>{v}</b> is on {label}'s list, but a cascade rule does not allow it for this requirement.</>
          : paired ? <>The dictionary pairs <b>{from}</b> with <b>{v}</b>, and {label}'s list in TFS does not have {v}.</>
          : <>{label}'s list in TFS does not have <b>{v}</b>.</>;
        const ask = e.cause === 'cascade'
          ? 'Ask the ALM team to review the cascade rule, or check this requirement\'s other fields.'
          : paired ? `Ask the ALM team to add ${v} to the list, or pair ${from} with another value in the Dictionary.` : `Ask the ALM team to add ${v} to the list.`;
        return (
          <Fragment key={`${from}\u0000${n}`}>
            <p>{rowNo !== undefined && <>Row {rowNo}: </>}{what}</p>
            <p className="note">{ask}</p>
          </Fragment>
        );
      })}
    </div>
  );
}

/** "Pair Sim with [TFS value]": one line per customer value the dictionary does not cover. */
export function PairValue({ field, value, pairing }: { field: string; value: string; pairing: Pairing }) {
  const [to, setTo] = useState('');
  const id = `pair-from-${field}-${value}`;
  const options = pairing.allowed[field] ?? [];
  if (!options.length) return null;
  return (
    <div className="pair-value">
      <label htmlFor={id}>Pair <b>{value}</b> in {pairing.labels[field] ?? field} with</label>
      <select id={id} value={to} onChange={(e) => setTo(e.target.value)}>
        <option value="">Choose a TFS value</option>
        {options.map((o) => <option key={o} value={o}>{o}</option>)}
      </select>
      <button type="button" className="btn small" disabled={!to} onClick={() => pairing.onAddPair(field, value, to)}>Add pair and compare again</button>
    </div>
  );
}

export function OutcomeLine({ row, outcome, readFailed }: { row: ViewRow; outcome: UpdateOutcome; readFailed?: boolean }) {
  // Unconfirmed (VCRM-E01): what TFS has now is shown on its own line; a match does not say which request wrote it.
  if (outcome.kind === 'unconfirmed') {
    return (
      <div className="callout warn">
        <Icon name="warning" filled size={16} />
        <span><b>Unconfirmed:</b> {outcome.reason} Nothing was sent again.<br />
          {readFailed ? 'TFS could not be read again, so what it has now is not known.' : `TFS now: revision ${row.rev}, ${STATUS_LABEL[row.status]}.`}</span>
      </div>
    );
  }
  if (outcome.kind === 'updated') return <p className="callout info"><Icon name="checkmark_circle" filled size={16} /> <span>Updated work item {row.workItem}: revision {outcome.from} → {outcome.to}. Compare again to see it as TFS has it now.</span></p>;
  if (outcome.kind === 'changed') return <p className="callout warn"><Icon name="warning" filled size={16} /> <span>Not updated: work item {row.workItem} changed in TFS after you compared (revision {outcome.compared}{outcome.now ? `, now ${outcome.now}` : ''}). Nothing was written to it. Compare again to see the change.</span></p>;
  return <p className="callout warn"><Icon name="warning" filled size={16} /> <span>Not updated{outcome.checked ? ', TFS\'s check refused it' : ''}: {outcome.reason}{outcome.rule && <> <AlmChip why="A rule in TFS refuses it" /></>}</span></p>;
}

/** DEC-102: "Copied" for 1.5 s once the clipboard took it; a refused copy is said in words until the next try. */
export function useCopyId(id: string) {
  const [copied, setCopied] = useState<'idle' | 'done' | 'failed'>('idle');
  const timer = useRef(0);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  function copyId() {
    window.clearTimeout(timer.current);
    const write = navigator.clipboard?.writeText(id) ?? Promise.reject(new Error('no clipboard'));
    write.then(() => {
      setCopied('done');
      timer.current = window.setTimeout(() => setCopied('idle'), 1500);
    }, () => setCopied('failed'));
  }
  return { copied, copyId };
}

/** What needs a look on a requirement: the provisional notice and each exception, with the ALM blocks and the inline pairing. */
export function Attention({ row, pairing }: { row: ViewRow; pairing?: Pairing }) {
  return (
    <>
      {row.provisional && <p className="callout warn"><Icon name="warning" filled size={16} /> <span>Provisional: some work items could not be read, so this item may exist in TFS.</span></p>}
      {row.exceptions.map((e, i) => e.kind === 'value-not-allowed' && e.cause ? <AlmBlock key={i} e={e} row={row} /> : (
        <div key={i} className="exc-block">
          <p className="callout warn"><Icon name="warning" filled size={16} /> <span>{e.detail}{e.kind === 'value-not-in-dictionary' && ' Pair it in the dictionary; if TFS has no such value, contact the ALM team.'}</span></p>
          {pairing && e.kind === 'value-not-in-dictionary' && e.field && (e.values ?? []).map((v) => <PairValue key={v} field={e.field!} value={v} pairing={pairing} />)}
        </div>
      ))}
    </>
  );
}
