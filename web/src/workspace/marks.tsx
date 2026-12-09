// Domain marks: the pair mark, field marks and the word diff (DESIGN.md).
import { almNote, plain, STATUS_ICON, STATUS_LABEL, STATUS_TIP, type Mark, type ViewStatus } from './model';
import { wordDiff, type Part } from './wordDiff';
import { Icon, type IconName } from '../icons/Icon';

/** A status with its own shape and its name (DEC-095): the same in the ledger, the details and the Help legend. */
export function StatusPill({ status }: { status: ViewStatus }) {
  return (
    <span className={`pill ${status}`} title={STATUS_TIP[status]}>
      <Icon name={STATUS_ICON[status]} size={16} />{STATUS_LABEL[status]}
    </span>
  );
}

const RELATION: Record<ViewStatus, string> = { matches: '=', differs: '≠', customer: '·', tfs: '·', exception: '!' };

/** Customer half, relation, TFS half; a hollow half is the side that is missing. */
export function PairMark({ status, label = true }: { status: ViewStatus; label?: boolean }) {
  return (
    <span className={`pm ${status}`}>
      <i className={status === 'tfs' ? 'hollow' : undefined} aria-hidden="true" />
      <b aria-hidden="true">{RELATION[status]}</b>
      <i className={status === 'customer' ? 'hollow' : undefined} aria-hidden="true" />
      {label ? <span className="pm-label">{STATUS_LABEL[status]}</span> : <span className="sr">{STATUS_LABEL[status]}</span>}
    </span>
  );
}

// A field's mark uses the status shapes: same, differs, not in the dictionary (the exception diamond); not compared stays a dash.
const MARK_ICON: Partial<Record<Mark, IconName>> = { equal: 'status-matches', differs: 'status-differs', unpaired: 'status-exception' };
const MARK_NAME: Record<Mark, string> = { equal: 'equal', differs: 'differs', 'not-compared': 'not compared', unpaired: 'value not in the dictionary', none: 'not on both sides' };

export function FieldMark({ mark, label }: { mark: Mark; label: string }) {
  return (
    <span className={`fm ${mark}`} title={`${label}: ${MARK_NAME[mark]}`}>
      {MARK_ICON[mark] ? <Icon name={MARK_ICON[mark]!} size={16} /> : <span aria-hidden="true">{mark === 'not-compared' ? '–' : ''}</span>}
      <span className="sr">{`${label}: ${MARK_NAME[mark]}`}</span>
    </span>
  );
}

/** Customer value on the left, TFS value on the right; changed words marked when the field differs. */
export function ValuePair({ customer, tfs, html, differs, parts }: { customer: string | null; tfs: string | null; html: boolean; differs: boolean; parts?: { left: Part[]; right: Part[] } }) {
  const right = html ? plain(tfs) : tfs;
  const d = !differs ? null : parts ?? (customer && right ? wordDiff(customer, right) : null);
  const side = (text: string | null, parts: Part[] | undefined, kind: 'del' | 'add', name: 'Customer' | 'TFS') => (
    <div dir="auto" className={name === 'Customer' ? 'cust' : 'tfs'}>
      <span className="side">{name}</span>
      {text === null ? <span className="missing">Not in {name === 'Customer' ? 'the customer file' : 'TFS'}</span>
        : text === '' ? <span className="missing">Empty</span>
        : parts ? parts.map((p, n) => (p.changed ? <mark key={n} className={kind}>{p.text}</mark> : <span key={n}>{p.text}</span>))
        : text}
    </div>
  );
  // Short values stay side by side even in a narrow inspector; long text stacks.
  const short = (customer ?? '').length <= 40 && (right ?? '').length <= 40;
  return (
    <div className={short ? 'pair short' : 'pair'}>
      {side(customer, d?.left, 'del', 'Customer')}
      {side(right, d?.right, 'add', 'TFS')}
    </div>
  );
}

/** The red "ALM" chip (DEC-100, mockup M12 B): the stop shape and "ALM"; its note on hover and, for screen readers, in words. */
export function AlmChip({ why }: { why: string }) {
  const note = almNote(why);
  return <span className="alm-chip" title={note}><Icon name="alm-stop" filled size={16} />ALM<span className="sr">: {note}</span></span>;
}

/** The chip with its note in words beside it: the details, the setup and the Dictionary. */
export function AlmNote({ why }: { why: string }) {
  return (
    <span className="alm-note">
      <span className="alm-chip" aria-hidden="true"><Icon name="alm-stop" filled size={16} />ALM</span>
      <span className="alm-text">{almNote(why)}</span>
    </span>
  );
}
