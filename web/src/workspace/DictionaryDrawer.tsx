// The dictionary screen (owner's task 6, DEC-087, mockup M07 option A): every
// saved value pair of the project in a drawer over the setup. Change a pair's
// TFS value, remove a pair (Undo until saved), add one, search; each pair shows
// how many rows of the current file use it, and a code the file uses without a
// pair comes first. Saving writes the project's setup at once (DEC-081), with
// its version check. The draft lives in the workspace, so closing keeps it.
import { useEffect, useRef, useState } from 'react';
import { Icon } from '../icons/Icon';
import { AlmChip } from './marks';
import { ALM_WHY, countDictChanges, finalizeDictionary, isStalePair, pairForm, type Dict, type DictDraft } from './model';

export interface DictField {
  field: string;
  label: string;
  /** The TFS values the field allows; empty when the current query does not have the field. */
  allowed: string[];
  /** A suggested list: TFS accepts other values too. */
  open: boolean;
  /** Rows of the current file per code (pairForm); undefined without a file. */
  usage?: Map<string, number>;
  /** Codes the current file uses that have no pair yet. */
  unpaired: string[];
}

export type DictSaveResult = { ok: true; text: string } | { ok: false; text: string; conflict?: boolean };

const fmt = (n: number) => n.toLocaleString('en-US');
const plural = (n: number, one: string, many = `${one}s`) => `${fmt(n)} ${n === 1 ? one : many}`;
const pairCount = (d: Dict) => Object.values(d).reduce((n, p) => n + Object.keys(p).length, 0);

export function DictionaryDrawer({ project, fileName, fields, applied, state, setState, storeOff, onSave, onClose }: {
  project: string;
  fileName?: string;
  fields: DictField[];
  applied: Dict;
  state: DictDraft;
  setState: (s: DictDraft) => void;
  storeOff: boolean;
  onSave: (dict: Dict, force?: boolean) => Promise<DictSaveResult>;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const opener = useRef<Element | null>(null);
  useEffect(() => {
    const dialog = ref.current;
    opener.current = document.activeElement;
    if (dialog && !dialog.open) dialog.showModal();
    return () => {
      // Close it first: while a modal dialog is open the page behind is inert, so focus could not return.
      if (dialog?.open) dialog.close();
      const back = opener.current as HTMLElement | null;
      requestAnimationFrame(() => back?.focus());
    };
  }, []);
  const [q, setQ] = useState('');
  const [saving, setSaving] = useState(false);
  const [result, setResult] = useState<DictSaveResult | null>(null);
  const { draft, removed } = state;
  const changes = countDictChanges(applied, state);
  const term = q.trim().toLowerCase();

  const setPair = (field: string, code: string, to: string) => {
    setResult(null);
    setState({ draft: { ...draft, [field]: { ...(draft[field] ?? {}), [code]: to } }, removed });
  };
  const toggleRemove = (field: string, code: string) => {
    setResult(null);
    const cur = removed[field] ?? [];
    setState({ draft, removed: { ...removed, [field]: cur.includes(code) ? cur.filter((c) => c !== code) : [...cur, code] } });
  };
  async function save(force = false) {
    setSaving(true);
    const r = await onSave(finalizeDictionary(draft, removed), force);
    setSaving(false);
    setResult(r);
  }
  const codesOf = (f: DictField) => {
    const pairs = draft[f.field] ?? {};
    const known = new Set(Object.keys(pairs).map(pairForm));
    const codes = [...Object.keys(pairs), ...f.unpaired.filter((c) => !known.has(pairForm(c)))];
    const rows = (c: string) => f.usage?.get(pairForm(c)) ?? 0;
    return codes
      .filter((c) => !term || c.toLowerCase().includes(term) || (pairs[c] ?? '').toLowerCase().includes(term) || f.label.toLowerCase().includes(term))
      .sort((a, b) => Number(!!pairs[a]) - Number(!!pairs[b]) || rows(b) - rows(a) || a.localeCompare(b));
  };
  const visible = fields.map((f) => ({ f, codes: codesOf(f) })).filter((x) => x.codes.length || !term);

  return (
    <dialog ref={ref} className="dict-drawer" aria-labelledby="dict-title" onCancel={(e) => { e.preventDefault(); onClose(); }}>
      <header>
        <h2 id="dict-title">Dictionary for {project}</h2>
        <button type="button" className="btn small" onClick={onClose}>{changes ? 'Close (changes kept)' : 'Close'}</button>
      </header>
      <div className="dict">
        <div className="dict-tools">
          <label className="search" htmlFor="dict-q"><Icon name="search" size={16} /><span className="sr">Search the dictionary</span><input id="dict-q" type="search" placeholder="Search codes or TFS values" value={q} onChange={(e) => setQ(e.target.value)} /></label>
          <span className="muted">{plural(pairCount(finalizeDictionary(draft, removed)), 'pair')} · {storeOff ? 'for this session' : `applies to every comparison in ${project}`}</span>
        </div>
        {!fields.length && <p className="note" role="status">No pairs yet. Codes your file uses that are not TFS values appear here once columns are paired; you can also add a pair below a field.</p>}
        {term && !visible.some((x) => x.codes.length) && (
          <p className="dict-empty" role="status">No code or TFS value matches “{q.trim()}”. <button type="button" className="btn small" onClick={() => setQ('')}>Clear the search</button></p>
        )}
        {visible.map(({ f, codes }) => (
          <section key={f.field} className="dict-field" aria-labelledby={`dh-${f.field}`}>
            <h3 id={`dh-${f.field}`} className="dict-fh">
              {f.label}{' '}
              <span className="muted">{!f.allowed.length ? 'not in the current query: pairs can only be removed' : f.open ? 'suggested list: every customer code needs a listed value' : 'TFS accepts only its listed values'}</span>
            </h3>
            {codes.length > 0 && (
              <table className="pairs dict-table">
                <thead><tr><th scope="col">Customer code</th><th aria-hidden="true" /><th scope="col">TFS value</th>{f.usage && <th scope="col">In {fileName ?? 'this file'}</th>}<th scope="col"><span className="sr">Actions</span></th></tr></thead>
                <tbody>
                  {codes.map((code) => {
                    const to = draft[f.field]?.[code];
                    const rows = f.usage?.get(pairForm(code));
                    const gone = (removed[f.field] ?? []).includes(code);
                    return (
                      <tr key={code} className={!to ? 'unpaired' : gone ? 'dict-gone' : undefined}>
                        <td className="value-code"><b className="mono">{code}</b></td>
                        <td className="arrow" aria-hidden="true"><Icon name="arrow_right" size={16} /></td>
                        <td>
                          {f.allowed.length ? (
                            <select aria-label={`TFS value for ${code} in ${f.label}`} value={to ?? ''} disabled={gone} onChange={(e) => setPair(f.field, code, e.target.value)}>
                              {!to && <option value="">Not paired</option>}
                              {to && !f.allowed.includes(to) && <option value={to}>{isStalePair(to, f.allowed) ? `${to} (no longer accepted in TFS)` : to}</option>}
                              {f.allowed.map((a) => <option key={a} value={a}>{a}</option>)}
                            </select>
                          ) : <span>{to}</span>}
                          {to && isStalePair(to, f.allowed) && !gone && <AlmChip why={ALM_WHY['not-in-tfs']} />}
                        </td>
                        {f.usage && <td className="dict-use">{rows ? <span className={to ? 'muted' : 'warn-text'}>{plural(rows, 'row')}{to ? '' : ', not paired'}</span> : <span className="tag">not in this file</span>}</td>}
                        <td className="dict-act">
                          {to && <button type="button" className="btn small" aria-label={`${gone ? 'Undo removing' : 'Remove'} ${code} → ${to}`} onClick={() => toggleRemove(f.field, code)}>{gone ? 'Undo' : 'Remove'}</button>}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
            {f.allowed.length > 0 && <AddPair field={f} pairs={draft[f.field] ?? {}} onAdd={(code, to) => setPair(f.field, code, to)} />}
          </section>
        ))}
      </div>
      <div className="dict-save" role="status">
        {result && !result.ok ? <span className="warn-text">{result.text}</span>
          : changes ? <><b>{plural(changes, 'change')} not saved.</b> <span className="muted">{storeOff ? 'They apply to this session only: the VCRM Sync extension is not installed in this collection.' : `Saved for everyone comparing in ${project}.`}</span></>
          : <span className="muted">{result?.ok ? result.text : 'All changes saved.'}</span>}
        <span className="spacer" />
        {result && !result.ok && result.conflict && <button type="button" className="btn" disabled={saving} onClick={() => void save(true)}>Save mine anyway</button>}
        <button type="button" className="btn" disabled={!changes || saving} onClick={() => { setResult(null); setState({ draft: applied, removed: {} }); }}>Discard</button>
        <button type="button" className="btn primary" disabled={!changes || saving} onClick={() => void save()}>{saving ? 'Saving…' : storeOff ? 'Use these pairs' : 'Save the dictionary'}</button>
      </div>
    </dialog>
  );
}

function AddPair({ field, pairs, onAdd }: { field: DictField; pairs: Record<string, string>; onAdd: (code: string, to: string) => void }) {
  const [code, setCode] = useState('');
  const [to, setTo] = useState('');
  const [error, setError] = useState('');
  const id = field.field.replace(/\W/g, '-');
  function add() {
    const c = code.trim();
    if (!c) return setError('Type the customer code first.');
    const same = Object.keys(pairs).find((k) => pairForm(k) === pairForm(c));
    if (same) return setError(`${same} is already paired with ${pairs[same]}. Change it in the list above.`);
    if (!to) return setError(`Choose the TFS value ${c} means.`);
    onAdd(c, to);
    setCode('');
    setTo('');
    setError('');
  }
  return (
    <div className="dict-add">
      <label htmlFor={`add-code-${id}`} className="sr">New customer code for {field.label}</label>
      <input id={`add-code-${id}`} placeholder="Customer code" value={code} onChange={(e) => { setCode(e.target.value); setError(''); }} onKeyDown={(e) => e.key === 'Enter' && add()} />
      <span className="arrow" aria-hidden="true"><Icon name="arrow_right" size={16} /></span>
      <label htmlFor={`add-to-${id}`} className="sr">TFS value for the new code in {field.label}</label>
      <select id={`add-to-${id}`} value={to} onChange={(e) => { setTo(e.target.value); setError(''); }}>
        <option value="">TFS value</option>
        {field.allowed.map((a) => <option key={a} value={a}>{a}</option>)}
      </select>
      <button type="button" className="btn small" onClick={add}>Add pair</button>
      {error && <p className="error" role="alert">{error}</p>}
    </div>
  );
}
