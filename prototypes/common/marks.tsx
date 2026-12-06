// Domain marks shared by both prototypes: no UI library provides these.
import { wordDiff } from './wordDiff';
import { plain, STATUS_LABEL, type Mark, type ViewStatus } from './model';

const RELATION: Record<ViewStatus, string> = { matches: '=', differs: '≠', customer: '·', tfs: '·', exception: '!' };

/** Customer half, relation, TFS half; a hollow half is the side that is missing. */
export function PairMark({ status, label = true }: { status: ViewStatus; label?: boolean }) {
  return (
    <span className={`pm ${status}`}>
      <i className={status === 'tfs' ? 'hollow' : undefined} aria-hidden="true" />
      <b aria-hidden="true">{RELATION[status]}</b>
      <i className={status === 'customer' ? 'hollow' : undefined} aria-hidden="true" />
      {label ? <span style={{ marginLeft: 6 }}>{STATUS_LABEL[status]}</span> : <span className="sr">{STATUS_LABEL[status]}</span>}
    </span>
  );
}

const MARK_GLYPH: Record<Mark, string> = { equal: '=', differs: '≠', 'not-compared': '–', unpaired: '!', none: '' };
const MARK_NAME: Record<Mark, string> = { equal: 'equal', differs: 'differs', 'not-compared': 'not compared', unpaired: 'value not in the dictionary', none: 'not on both sides' };

export function FieldMark({ mark, label }: { mark: Mark; label: string }) {
  return (
    <span className={`fm ${mark}`} title={`${label}: ${MARK_NAME[mark]}`}>
      <span aria-hidden="true">{MARK_GLYPH[mark]}</span>
      <span className="sr">{`${label}: ${MARK_NAME[mark]}`}</span>
    </span>
  );
}

/** Customer value on the left, TFS value on the right; changed words marked only when the field differs. */
export function ValuePair({ customer, tfs, html, differs }: { customer: string | null; tfs: string | null; html: boolean; differs: boolean }) {
  const right = html ? plain(tfs) : tfs;
  const d = differs && customer !== null && right !== null ? wordDiff(customer, right) : null;
  const side = (text: string | null, parts: { text: string; changed: boolean }[] | undefined, kind: 'del' | 'add', name: string) => (
    <div dir="auto">
      <span className="side">{name}</span>
      {text === null ? <span className="missing">Not in {name === 'Customer' ? 'the customer file' : 'TFS'}</span>
        : text === '' ? <span className="missing">Empty</span>
        : parts ? parts.map((p, i) => (p.changed ? <mark key={i} className={kind}>{p.text}</mark> : <span key={i}>{p.text}</span>))
        : text}
    </div>
  );
  return (
    <div className="pair">
      {side(customer, d?.left, 'del', 'Customer')}
      {side(right, d?.right, 'add', 'TFS')}
    </div>
  );
}
