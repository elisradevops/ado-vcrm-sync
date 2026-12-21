// The details window (owner request 2026-12-21; mockup M17, direction A): the selected requirement in a dialog with room to read it.
// A header (status, Customer ID, title, where it is, step to the previous or next requirement), what needs attention, a list of the
// fields on the left, the picked field compared line by line on the right (Customer left, TFS right), and the update bar. It shows
// the same actions as the side panel and no others; the comparison itself is the core's (`fieldRows` follows its verdict).
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { Tip } from '../help/Help';
import { Icon } from '../icons/Icon';
import type { UpdateOutcome } from '../update/updateTfs';
import { ComparePane } from './ComparePane';
import { Attention, OutcomeLine, Skipped, useCopyId, type Pairing } from './detailsParts';
import { fieldRows } from './detailsRows';
import { blocksOf, type DiffRow } from './lineDiff';
import { FieldMark, StatusPill } from './marks';
import { revisionText, TITLE_FIELD, type FieldView, type ViewRow } from './model';

export interface DetailsUpdate { picked: string[]; busy: boolean; blocked?: string; onToggle: (field: string) => void; onUpdate: () => void }

interface Entry { f: FieldView; rows: DiffRow[]; changes: number; differs: boolean }

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const first = (s: string | null) => (s === null ? '' : s.split(/\r\n|\r|\n/)[0]);

/** The requirement's fields as the window lists them: the Title (compared apart from the others) first, then the paired fields. */
function entriesOf(row: ViewRow): Entry[] {
  const title: FieldView[] = row.customerTitle !== null || row.tfsTitle !== null ? [{
    field: TITLE_FIELD, label: 'Title', html: false, note: '', customer: row.customerTitle, tfs: row.tfsTitle,
    mark: row.customerTitle === null || row.tfsTitle === null ? 'none' : row.customerTitle.trim() && row.customerTitle !== row.tfsTitle ? 'differs' : 'equal',
  }] : [];
  return [...title, ...row.fields].map((f) => {
    const rows = fieldRows(f);
    return { f, rows, changes: blocksOf(rows), differs: f.mark === 'differs' || f.mark === 'unpaired' };
  }).sort((a, b) => Number(b.differs) - Number(a.differs));
}
const summary = (e: Entry) => (e.f.mark === 'unpaired' ? 'No pair' : e.changes ? plural(e.changes, 'difference') : e.rows.some((r) => r.kind === 'rules') ? 'Same after rules' : e.f.mark === 'none' ? 'One side' : 'Same');

export function DetailsDialog({ row, index, total, onStep, onClose, pairing, outcome, readFailed, update, workItemUrl }: {
  row: ViewRow;
  index: number;
  total: number;
  onStep: (d: 1 | -1) => void;
  onClose: () => void;
  pairing?: Pairing;
  outcome?: UpdateOutcome;
  readFailed?: boolean;
  update?: DetailsUpdate;
  workItemUrl?: (id: number) => string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const entries = useMemo(() => entriesOf(row), [row]);
  const oneSide = row.workItem === undefined || row.row === undefined;
  const [scope, setScope] = useState<'diff' | 'all'>('diff');
  const [fold, setFold] = useState(true);
  const [hidden, setHidden] = useState(false);
  const [sel, setSel] = useState('');
  const [cur, setCur] = useState(1);
  const { copied, copyId } = useCopyId(row.customerId);

  // Opening: the modal dialog takes the page's focus and gives it back to what opened it (or to the row, if the selection moved on).
  const opener = useRef<HTMLElement | null>(null);
  const openedOn = useRef(row.key);
  const latest = useRef(row.key);
  latest.current = row.key;
  useEffect(() => {
    const dialog = ref.current;
    opener.current = document.activeElement as HTMLElement | null;
    if (dialog && !dialog.open) dialog.showModal();
    titleRef.current?.focus(); // not the first button, whose tooltip would cover the title
    return () => {
      if (dialog?.open) dialog.close();
      const back = opener.current?.isConnected && latest.current === openedOn.current ? opener.current : document.querySelector<HTMLElement>(`[data-key="${CSS.escape(latest.current)}"]`);
      requestAnimationFrame(() => back?.focus());
    };
  }, []);

  const shown = scope === 'all' || oneSide ? entries : entries.filter((e) => e.differs);
  // A new requirement starts on its first difference; a field that is no longer listed hands the pane to the first one that is.
  useEffect(() => { setCur(1); setScope('diff'); setSel((entries.find((e) => e.differs) ?? entries.find((e) => e.f.field !== TITLE_FIELD) ?? entries[0])?.f.field ?? ''); }, [row.key]); // eslint-disable-line react-hooks/exhaustive-deps
  const picked = entries.find((e) => e.f.field === sel) ?? entries.find((e) => e.differs) ?? entries.find((e) => e.f.field !== TITLE_FIELD) ?? entries[0];
  useEffect(() => { setCur(1); }, [picked?.f.field, scope]);
  const walk = picked ? picked.changes : 0;
  const at = Math.min(Math.max(cur, 1), Math.max(walk, 1));
  const go = (d: 1 | -1) => { if (walk) setCur(((at - 1 + d + walk) % walk) + 1); };

  function onKey(e: KeyboardEvent<HTMLDialogElement>) {
    if ((e.target as HTMLElement).closest('input, select, textarea') || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === 'n') { e.preventDefault(); go(1); } else if (e.key === 'p') { e.preventDefault(); go(-1); }
    else if (e.key === ']') { e.preventDefault(); onStep(1); } else if (e.key === '[') { e.preventDefault(); onStep(-1); }
  }

  return (
    <dialog ref={ref} className="details-dialog" aria-labelledby="dd-title" onCancel={(e) => { e.preventDefault(); onClose(); }} onKeyDown={onKey}>
      <header className={`dd-head ${row.status}`}>
        <div className="dd-head-main">
          <div className="dd-head-line">
            <StatusPill status={row.status} />
            <bdi className="mono dd-id">{row.customerId}</bdi>
            <Tip text={copied === 'done' ? 'Copied' : 'Copy the Customer ID'}>
              <button type="button" className={`icon-btn${copied === 'done' ? ' copied' : ''}`} aria-label={copied === 'done' ? 'Copied' : 'Copy the Customer ID'} onClick={copyId}><Icon name={copied === 'done' ? 'checkmark_circle' : 'copy'} filled={copied === 'done'} /></button>
            </Tip>
            <span className="meta">
              {row.row !== undefined && <span>Row {row.row} in the customer file{row.hidden ? ', hidden in Excel' : ''}</span>}
              {row.workItem !== undefined && <span>Work item <span className="mono">{row.workItem}</span></span>}
              {row.rev !== undefined && <span className="with-ic"><Icon name="history" size={16} />{revisionText(row)}</span>}
            </span>
          </div>
          <h2 id="dd-title" ref={titleRef} tabIndex={-1} dir="auto">{row.requirementText ?? row.customerTitle ?? row.tfsRequirementText ?? row.tfsTitle}</h2>
          <span className="sr" aria-live="polite">{copied === 'done' ? `Copied ${row.customerId}` : copied === 'failed' ? 'Could not copy: select the Customer ID and copy it.' : ''}</span>
        </div>
        <div className="dd-head-tools">
          <span className="dd-pos" aria-live="polite">{index + 1} of {total}</span>
          <Tip text="Previous requirement ([)"><button type="button" className="icon-btn" aria-label="Previous requirement" disabled={total < 2} onClick={() => onStep(-1)}><span className="dd-flip"><Icon name="arrow_right" /></span></button></Tip>
          <Tip text="Next requirement (])"><button type="button" className="icon-btn" aria-label="Next requirement" disabled={total < 2} onClick={() => onStep(1)}><Icon name="arrow_right" /></button></Tip>
          {row.workItem !== undefined && workItemUrl && (
            <Tip text={`Open work item ${row.workItem} in TFS`}><a className="icon-btn" href={workItemUrl(row.workItem)} target="_blank" rel="noopener noreferrer" aria-label={`Open work item ${row.workItem} in TFS`}><Icon name="open" /></a></Tip>
          )}
          <Tip text="Close (Esc)"><button type="button" className="icon-btn" aria-label="Close the details window" onClick={onClose}><Icon name="dismiss" /></button></Tip>
        </div>
      </header>

      {(outcome || row.provisional || row.exceptions.length > 0) && (
        <section className="dd-attn" aria-label="Needs attention">
          {outcome && <OutcomeLine row={row} outcome={outcome} readFailed={readFailed} />}
          <Attention row={row} pairing={pairing} />
        </section>
      )}

      <div className="dd-body">
        <nav className="dd-rail" aria-label="Fields">
          {!oneSide && (
            <div className="seg dd-scope" role="group" aria-label="Which fields to list">
              <button type="button" aria-pressed={scope === 'diff'} onClick={() => setScope('diff')}>Differences</button>
              <button type="button" aria-pressed={scope === 'all'} onClick={() => setScope('all')}>All fields</button>
            </div>
          )}
          <ul className="dd-flist">
            {shown.map((e) => (
              <li key={e.f.field}>
                <button type="button" className={`dd-frow${e.f.field === picked?.f.field ? ' sel' : ''}`} aria-current={e.f.field === picked?.f.field} onClick={() => setSel(e.f.field)}>
                  <FieldMark mark={e.f.mark} label={e.f.label} />
                  <span className="dd-fname">{e.f.label}</span>
                  <span className="dd-fsum">{summary(e)}</span>
                  <span className="dd-fvals" dir="auto"><span>{e.f.customer === null ? 'not in the file' : first(e.f.customer)}</span><span aria-hidden="true">|</span><span>{e.f.tfs === null ? 'not in TFS' : first(e.f.html ? e.f.tfs.replace(/<[^>]+>/g, ' ').trim() : e.f.tfs)}</span></span>
                </button>
              </li>
            ))}
            {!shown.length && <li className="note">No field differs. Choose All fields to see them.</li>}
          </ul>
        </nav>
        {picked && (
          <section className="dd-main" aria-label={`${picked.f.label}: comparison`}>
            <div className="dd-fhead">
              <h3><FieldMark mark={picked.f.mark} label={picked.f.label} />{picked.f.label}</h3>
              {picked.f.note && <p className="dd-fnote">{picked.f.note}</p>}
              {picked.f.notes && <p className="dd-fnote">Not compared, read as {picked.f.notes.length === 1 ? 'a note' : 'notes'}: {picked.f.notes.map((n, i) => <bdi key={i} dir="auto">{i ? '; ' : ''}{n}</bdi>)}</p>}
            </div>
            <div className="dd-tools" role="toolbar" aria-label="Comparison tools">
              {!oneSide && (
                <span className="dd-navd">
                  <Tip text="Previous difference (P)"><button type="button" className="icon-btn" aria-label="Previous difference" disabled={!walk} onClick={() => go(-1)}><span className="dd-rot"><Icon name="chevron_down" /></span></button></Tip>
                  <Tip text="Next difference (N)"><button type="button" className="icon-btn" aria-label="Next difference" disabled={!walk} onClick={() => go(1)}><Icon name="chevron_down" /></button></Tip>
                  <b className="dd-count" aria-live="polite">{walk ? `Difference ${at} of ${walk}` : 'No differences'}</b>
                </span>
              )}
              <label className="dd-check"><input type="checkbox" checked={fold} onChange={(e) => setFold(e.target.checked)} /> Fold identical lines</label>
              <label className="dd-check"><input type="checkbox" checked={hidden} onChange={(e) => setHidden(e.target.checked)} /> Show hidden characters</label>
            </div>
            <ComparePane rows={picked.rows} fold={fold} hidden={hidden} cur={at} name={picked.f.label} />
          </section>
        )}
      </div>

      <footer className="dd-update" aria-label="Update TFS">
        {update && row.writes.length > 0 ? (
          <>
            <b id="dd-update-title">Update work item {row.workItem} in TFS</b>
            <span className="dd-ticks">
              {row.writes.map((w) => (
                <label key={w.field} className="update-check">
                  <input type="checkbox" checked={update.picked.includes(w.field)} onChange={() => update.onToggle(w.field)} />
                  <span><b>{w.label}</b>: <span className="update-next" dir="auto">{w.shown}</span></span>
                </label>
              ))}
            </span>
            <button type="button" className="btn primary" disabled={!update.picked.length || update.busy} onClick={update.onUpdate}>
              <Icon name="arrow_sync" />Update {update.picked.length} field{update.picked.length === 1 ? '' : 's'} in TFS…
            </button>
            {update.blocked && <p className="note blocked-note"><Icon name="info" size={16} /><span>{update.blocked}</span></p>}
          </>
        ) : (
          <span className="dd-muted"><Icon name="info" size={16} /> {row.status === 'exception' ? 'A requirement with an exception is not written to TFS. Settle the exception, then compare again.' : oneSide ? 'This requirement is on one side only: there is nothing to write.' : row.writes.length ? 'Updating is not available for these results.' : 'Nothing differs that can be written, so there is nothing to update.'}</span>
        )}
        <Skipped row={row} />
      </footer>
    </dialog>
  );
}
