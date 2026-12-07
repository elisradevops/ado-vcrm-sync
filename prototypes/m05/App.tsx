// Mockup M05: updating TFS from the comparison (DEC-084), three options on
// the fixture run, in the product's own styles. A: from the inspector, plus
// "update all" from the filter row. B: a review list, then apply. C: accept
// field by field, then apply. Every option confirms first, checks the
// compared revision and reports per item. Nothing is written: the outcome is
// simulated (FAL-2.4 changed in TFS after the comparison).
import { useEffect, useMemo, useRef, useState } from 'react';
import { type FieldSpec } from '@vcrm-sync/shared';
import { FieldMark, ValuePair } from '../../web/src/workspace/marks';
import { buildFieldSpecs, countBy, revisionText, STATUS_LABEL, type RunView, type ViewRow, type ViewStatus } from '../../web/src/workspace/model';
import { useTheme, type ThemeChoice } from '../common/useTheme';
import { derive, FILE_NAME, initialSetup, QUERY_PATH, run } from '../m04/data';
import { simulate, writesFor, type FieldWrite, type Outcome } from './plan';
import { wordDiff, type Part } from '../../web/src/workspace/wordDiff';

/** Multi-value fields: compare value by value, so a kept value is not marked. */
function valueDiff(now: string, next: string): { left: Part[]; right: Part[] } {
  const a = now.split(';').map((v) => v.trim()).filter(Boolean);
  const b = next.split(';').map((v) => v.trim()).filter(Boolean);
  const join = (xs: Part[]) => xs.flatMap((x, i) => (i ? [{ text: '; ', changed: false }, x] : [x]));
  return { left: join(a.map((v) => ({ text: v, changed: !b.includes(v) }))), right: join(b.map((v) => ({ text: v, changed: !a.includes(v) }))) };
}

/** Changed words only, as in the inspector: removed in TFS now, added in what it will be. */
function Words({ parts, kind }: { parts: Part[]; kind: 'del' | 'add' }) {
  return <>{parts.map((p, i) => (p.changed ? <mark key={i} className={kind}>{p.text}</mark> : <span key={i}>{p.text}</span>))}</>;
}

type Option = 'a' | 'b' | 'c';
const OPTIONS: Record<Option, string> = { a: 'A · From the inspector', b: 'B · Review list', c: 'C · Field by field' };
const ORDER: ViewStatus[] = ['differs', 'customer', 'tfs', 'exception', 'matches'];
/** Work item key -> the fields chosen for the update. */
type Picks = Record<string, string[]>;

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export function App() {
  const params = new URLSearchParams(location.search);
  const [option, setOption] = useState<Option>((params.get('o') as Option) in OPTIONS ? (params.get('o') as Option) : 'a');
  const [theme, setTheme] = useState<ThemeChoice>('');
  useTheme(theme);
  const [data, setData] = useState<{ view: RunView; specs: FieldSpec[] } | null>(null);
  useEffect(() => {
    void initialSetup().then((s) => setData({ view: run(s), specs: buildFieldSpecs(s.columns, derive(s).paired, s.dictionary) }));
  }, []);
  return (
    <div className="vcrm m05">
      <div className="mock" role="region" aria-label="Mockup controls">
        <strong>Mockup M05, not the product.</strong>
        <span>Fixture data. Nothing is written to TFS; the outcome is simulated, and FAL-2.4 is set up to have changed in TFS after the comparison.</span>
        <label htmlFor="m-option">Option <select id="m-option" value={option} onChange={(e) => setOption(e.target.value as Option)}>{Object.entries(OPTIONS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
        <label htmlFor="m-theme">Theme <select id="m-theme" value={theme} onChange={(e) => setTheme(e.target.value as ThemeChoice)}><option value="">Follow system</option><option value="light">Light</option><option value="dark">Dark</option></select></label>
      </div>
      <div className="scroll">{data ? <Workspace key={option} option={option} view={data.view} specs={data.specs} /> : <p className="muted" role="status" style={{ padding: 20 }}>Reading the fixture workbook…</p>}</div>
    </div>
  );
}

function Workspace({ option, view, specs }: { option: Option; view: RunView; specs: FieldSpec[] }) {
  const rows = useMemo(() => [...view.rows].sort((a, b) => ORDER.indexOf(a.status) - ORDER.indexOf(b.status)), [view]);
  const writes = useMemo(() => Object.fromEntries(rows.map((r) => [r.key, writesFor(r, specs)])), [rows, specs]);
  const eligible = rows.filter((r) => writes[r.key].length > 0);
  const [selectedKey, setSelectedKey] = useState(eligible[0]?.key ?? rows[0].key);
  const selected = rows.find((r) => r.key === selectedKey)!;
  const [picks, setPicks] = useState<Picks>(() => (option === 'a' ? Object.fromEntries(eligible.map((r) => [r.key, writes[r.key].map((w) => w.field)])) : {}));
  const [outcomes, setOutcomes] = useState<Record<string, Outcome>>({});
  const [confirm, setConfirm] = useState<Picks | null>(null);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [reviewing, setReviewing] = useState(false);
  const c = countBy(view.rows);

  const toggle = (key: string, field: string) =>
    setPicks((p) => {
      const cur = p[key] ?? [];
      const next = cur.includes(field) ? cur.filter((f) => f !== field) : [...cur, field];
      const out = { ...p, [key]: next };
      if (!next.length) delete out[key];
      return out;
    });
  const toggleRow = (key: string) => setPicks((p) => {
    const out = { ...p };
    if (out[key]?.length) delete out[key];
    else out[key] = writes[key].map((w) => w.field);
    return out;
  });
  const chosen = (p: Picks) => Object.entries(p).filter(([k, fs]) => fs.length && !outcomes[k]);
  const pending = chosen(picks);
  const fieldCount = pending.reduce((n, [, fs]) => n + fs.length, 0);

  async function apply(p: Picks) {
    setConfirm(null);
    const items = chosen(p);
    setProgress({ done: 0, total: items.length });
    for (let i = 0; i < items.length; i++) {
      await new Promise((r) => setTimeout(r, 350));
      const row = rows.find((x) => x.key === items[i][0])!;
      setOutcomes((o) => ({ ...o, [row.key]: simulate(row) }));
      setProgress({ done: i + 1, total: items.length });
    }
    setProgress(null);
    setReviewing(false);
    setPicks((pk) => Object.fromEntries(Object.entries(pk).filter(([k]) => !items.some(([ik]) => ik === k))));
  }

  const allDiffers: Picks = Object.fromEntries(eligible.map((r) => [r.key, writes[r.key].map((w) => w.field)]));
  const outcomeList = Object.entries(outcomes);

  return (
    <main className="results">
      <h1 className="sr">Comparison results</h1>
      <section className="summary" aria-label="Summary">
        <div className="src"><span className="k">Customer file</span><span className="v">{view.customerRows}</span><span className="s">rows · {FILE_NAME}</span></div>
        <div className="src tfs"><span className="k">TFS query</span><span className="v">{view.tfsItems}</span><span className="s">items · {QUERY_PATH}</span></div>
        <div className="sum-beam"><span className="s">{c.matches} of {c.all} match · {c.differs} differ</span></div>
        <div className="sum-actions">
          {option === 'a' && <button type="button" className="btn primary" disabled={!chosen(allDiffers).length || !!progress} onClick={() => setConfirm(allDiffers)}>{chosen(allDiffers).length ? `Update all ${chosen(allDiffers).length} Differs in TFS…` : 'No Differs left to update'}</button>}
          {option === 'c' && <button type="button" className="btn primary" disabled={!pending.length || !!progress} onClick={() => setConfirm(picks)}>{pending.length ? `Update ${plural(fieldCount, 'field')} in ${plural(pending.length, 'work item')}…` : 'No updates chosen'}</button>}
          <button type="button" className="btn">Export to Excel</button>
        </div>
      </section>

      {progress && (
        <div className="callout info" role="status">
          <b aria-hidden="true">i</b>
          <span>Updating {progress.done} of {progress.total} work items…</span>
          <span className="bar" aria-hidden="true"><span style={{ width: `${(progress.done / progress.total) * 100}%` }} /></span>
        </div>
      )}
      {!progress && outcomeList.length > 0 && <Outcomes outcomes={outcomes} rows={rows} onDone={() => setOutcomes({})} />}

      {option === 'b' && reviewing ? (
        <Review picks={picks} rows={rows} writes={writes} outcomes={outcomes} onBack={() => setReviewing(false)} onApply={() => setConfirm(picks)} busy={!!progress} />
      ) : (
        <div className="work m05-work">
          <section className="matrix panel" aria-label="Requirements">
            <div className="scroller" id="view">
              <div role="grid" aria-label="Requirements" className="grid m05-grid" onKeyDown={(e) => {
                const step = e.key === 'ArrowDown' || e.key === 'j' ? 1 : e.key === 'ArrowUp' || e.key === 'k' ? -1 : 0;
                if (!step) return;
                e.preventDefault();
                const i = Math.max(0, Math.min(rows.length - 1, rows.findIndex((r) => r.key === selectedKey) + step));
                setSelectedKey(rows[i].key);
                requestAnimationFrame(() => document.querySelector<HTMLElement>(`[data-key="${CSS.escape(rows[i].key)}"]`)?.focus());
              }}>
                <div className="hrow" role="row">
                  {option === 'b' && <div role="columnheader" className="c pick"><span className="sr">Update</span></div>}
                  <div role="columnheader" className="c id">Customer ID</div>
                  <div role="columnheader" className="c ctitle">Requirement</div>
                  <div role="columnheader" className="c seam">Comparison</div>
                  <div role="columnheader" className="c tfs">In TFS</div>
                </div>
                {rows.map((r) => (
                  <div key={r.key} role="row" className={`drow ${r.status}`} aria-selected={r.key === selectedKey} data-key={r.key} tabIndex={r.key === selectedKey ? 0 : -1} onClick={() => setSelectedKey(r.key)}>
                    {option === 'b' && (
                      <div role="gridcell" className="c pick" onClick={(e) => e.stopPropagation()}>
                        {writes[r.key].length > 0 && !outcomes[r.key] && <input type="checkbox" aria-label={`Update ${r.customerId} in TFS`} checked={!!picks[r.key]?.length} onChange={() => toggleRow(r.key)} />}
                      </div>
                    )}
                    <div role="gridcell" className="c id"><bdi className="mono">{r.customerId}</bdi></div>
                    <div role="gridcell" className="c ctitle"><span dir="auto">{r.customerTitle ?? <span className="missing">Not in the customer file</span>}</span></div>
                    <div role="gridcell" className="c seam">
                      <span className={`pill ${r.status}`}>{STATUS_LABEL[r.status]}</span>
                      {outcomes[r.key] && <span className={`tag ${outcomes[r.key].kind === 'updated' ? 'ok-tag' : 'warn-tag'}`}>{outcomes[r.key].kind === 'updated' ? 'Updated' : 'Not updated'}</span>}
                      {option === 'c' && picks[r.key]?.length ? <span className="tag">{plural(picks[r.key].length, 'update')} chosen</span> : null}
                    </div>
                    <div role="gridcell" className="c tfs">{r.workItem === undefined ? <span className="missing">Not in TFS</span> : <span className="mono wi">{r.workItem}</span>}</div>
                  </div>
                ))}
              </div>
            </div>
          </section>
          <div aria-hidden="true" />
          <aside className="insp panel" id="insp" aria-label="Requirement details">
            <Inspector row={selected} option={option} writes={writes[selected.key]} picks={picks[selected.key] ?? []} outcome={outcomes[selected.key]} busy={!!progress}
              onToggle={(f) => toggle(selected.key, f)} onUpdate={() => setConfirm({ [selected.key]: picks[selected.key] ?? [] })} />
          </aside>
        </div>
      )}

      {option === 'b' && !reviewing && (
        <div className="m05-basket" role="region" aria-label="Chosen updates">
          <span>{pending.length ? <><b>{plural(pending.length, 'work item')}</b>, {plural(fieldCount, 'field')} chosen for the update.</> : 'Tick Differs requirements to update them in TFS.'}</span>
          <button type="button" className="btn" disabled={!pending.length} onClick={() => setPicks({})}>Clear</button>
          <button type="button" className="btn primary" disabled={!pending.length} onClick={() => setReviewing(true)}>Review the update</button>
        </div>
      )}

      {confirm && <ConfirmDialog picks={Object.fromEntries(chosen(confirm))} rows={rows} writes={writes} onCancel={() => setConfirm(null)} onConfirm={() => void apply(confirm)} />}
    </main>
  );
}

function Inspector({ row, option, writes, picks, outcome, busy, onToggle, onUpdate }: { row: ViewRow; option: Option; writes: FieldWrite[]; picks: string[]; outcome?: Outcome; busy: boolean; onToggle: (f: string) => void; onUpdate: () => void }) {
  const differing = row.fields.filter((f) => f.mark === 'differs');
  return (
    <div className="insp-body" key={row.key}>
      <div className={`insp-head ${row.status}`}>
        <span className={`pill ${row.status}`}>{STATUS_LABEL[row.status]}</span>
        <h2 id="insp-title" tabIndex={-1}><span dir="auto">{row.customerTitle ?? row.tfsTitle}</span></h2>
        <div className="meta">
          <span><bdi className="mono">{row.customerId}</bdi></span>
          {row.workItem !== undefined && <span>Work item <span className="mono">{row.workItem}</span></span>}
          {row.rev !== undefined && <span>{revisionText(row)}</span>}
        </div>
      </div>
      {outcome && <OutcomeLine row={row} outcome={outcome} />}
      {!writes.length && row.status !== 'differs' && <p className="note">Only Differs requirements can be updated from the comparison.</p>}
      {writes.length > 0 && option === 'a' && !outcome && (
        <section className="m05-update" aria-label="Update in TFS">
          <h3>Update work item {row.workItem} in TFS</h3>
          <p className="note">Writes the customer values into the TFS fields you tick, as TFS values.</p>
          {writes.map((w) => (
            <label key={w.field} className="m05-check">
              <input type="checkbox" checked={picks.includes(w.field)} onChange={() => onToggle(w.field)} />
              <span><b>{w.label}</b>: <span className="m05-next" dir="auto">{w.next}</span></span>
            </label>
          ))}
          <button type="button" className="btn primary" disabled={!picks.length || busy} onClick={onUpdate}>Update {plural(picks.length, 'field')} in TFS…</button>
        </section>
      )}
      {differing.map((f) => {
        const w = writes.find((x) => x.field === f.field);
        return (
          <section className="fieldcmp" key={f.field} aria-label={f.label}>
            <h3><FieldMark mark={f.mark} label={f.label} />{f.label}
              {option === 'b' && w && !outcome && <label className="m05-inline"><input type="checkbox" checked={picks.includes(f.field)} onChange={() => onToggle(f.field)} /> Update</label>}
            </h3>
            <ValuePair customer={f.customer} tfs={f.tfs} html={f.html} differs parts={f.parts} />
            {option === 'c' && w && !outcome && (
              <button type="button" className={`btn small m05-accept${picks.includes(f.field) ? ' on' : ''}`} aria-pressed={picks.includes(f.field)} onClick={() => onToggle(f.field)}>
                {picks.includes(f.field) ? `TFS will get: ${w.next}` : 'Use the customer value'}
              </button>
            )}
          </section>
        );
      })}
    </div>
  );
}

function ConfirmDialog({ picks, rows, writes, onCancel, onConfirm }: { picks: Record<string, string[]>; rows: ViewRow[]; writes: Record<string, FieldWrite[]>; onCancel: () => void; onConfirm: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  const items = Object.entries(picks);
  const fields = items.reduce((n, [, fs]) => n + fs.length, 0);
  return (
    <dialog ref={ref} className="m05-dialog" aria-labelledby="confirm-title" onCancel={(e) => { e.preventDefault(); onCancel(); }}>
      <h2 id="confirm-title">Update {plural(items.length, 'work item')} in TFS?</h2>
      <p>{plural(fields, 'field')} will get the customer's values. Each work item gets a new revision and a history note naming {FILE_NAME}.</p>
      <ul className="m05-list">
        {items.map(([k, fs]) => {
          const r = rows.find((x) => x.key === k)!;
          return <li key={k}><span className="mono">{r.workItem}</span> <bdi className="mono">{r.customerId}</bdi>: {fs.map((f) => writes[k].find((w) => w.field === f)?.label).join(', ')}</li>;
        })}
      </ul>
      <p className="note">A work item changed in TFS after you compared is not updated; it is listed, and nothing is written to it.</p>
      <div className="m05-dialog-actions">
        <button type="button" className="btn" onClick={onCancel}>Cancel</button>
        <button type="button" className="btn primary" autoFocus onClick={onConfirm}>Update {plural(items.length, 'work item')}</button>
      </div>
    </dialog>
  );
}

function OutcomeLine({ row, outcome }: { row: ViewRow; outcome: Outcome }) {
  return outcome.kind === 'updated' ? (
    <p className="callout info"><b aria-hidden="true">✓</b> <span>Updated work item {row.workItem}: revision {outcome.from} → {outcome.to}.</span></p>
  ) : (
    <p className="callout warn"><b aria-hidden="true">!</b> <span>Not updated: work item {row.workItem} changed in TFS after you compared (revision {outcome.compared}, now {outcome.now}). Nothing was written to it. Compare again to see the change.</span></p>
  );
}

function Outcomes({ outcomes, rows, onDone }: { outcomes: Record<string, Outcome>; rows: ViewRow[]; onDone: () => void }) {
  const list = Object.entries(outcomes);
  const updated = list.filter(([, o]) => o.kind === 'updated').length;
  const refused = list.length - updated;
  return (
    <section className={`callout ${refused ? 'warn' : 'info'} m05-outcomes`} role="status" aria-label="Update results">
      <b aria-hidden="true">{refused ? '!' : '✓'}</b>
      <div>
        <p><b>{plural(updated, 'work item')} updated</b>{refused ? <>, <b>{refused} not updated</b> because {refused === 1 ? 'it' : 'they'} changed in TFS after you compared</> : ''}.</p>
        <ul className="m05-list">
          {list.map(([k, o]) => {
            const r = rows.find((x) => x.key === k)!;
            return <li key={k}>{o.kind === 'updated' ? '✓' : '!'} <span className="mono">{r.workItem}</span> <bdi className="mono">{r.customerId}</bdi>: {o.kind === 'updated' ? `revision ${o.from} → ${o.to}` : `not updated, changed to revision ${o.now}`}</li>;
          })}
        </ul>
      </div>
      <button type="button" className="btn small" onClick={onDone} title="In the product: runs the comparison again, so updated items show as Matches">Clear (mockup)</button>
    </section>
  );
}

function Review({ picks, rows, writes, outcomes, onBack, onApply, busy }: { picks: Picks; rows: ViewRow[]; writes: Record<string, FieldWrite[]>; outcomes: Record<string, Outcome>; onBack: () => void; onApply: () => void; busy: boolean }) {
  const items = Object.entries(picks).filter(([k, fs]) => fs.length && !outcomes[k]);
  return (
    <section className="panel m05-review" aria-labelledby="review-title">
      <div className="m05-review-head">
        <h2 id="review-title">Review the update: {plural(items.length, 'work item')}</h2>
        <button type="button" className="btn" onClick={onBack}>Back to the comparison</button>
        <button type="button" className="btn primary" disabled={!items.length || busy} onClick={onApply}>Update {plural(items.length, 'work item')} in TFS…</button>
      </div>
      <table className="pairs">
        <caption className="sr">Fields that will change</caption>
        <thead><tr><th scope="col">Work item</th><th scope="col">Customer ID</th><th scope="col">Field</th><th scope="col">In TFS now</th><th scope="col">Will be</th></tr></thead>
        <tbody>
          {items.flatMap(([k, fs]) => {
            const r = rows.find((x) => x.key === k)!;
            return fs.map((f) => {
              const w = writes[k].find((x) => x.field === f)!;
              return (
                <tr key={`${k}-${f}`}>
                  <td className="mono">{r.workItem}</td><td><bdi className="mono">{r.customerId}</bdi></td><td>{w.label}</td>
                  {(() => { const d = /;/.test(w.now + w.next) ? valueDiff(w.now, w.next) : wordDiff(w.now, w.next); return <><td dir="auto">{w.now ? <Words parts={d.left} kind="del" /> : <span className="missing">Empty</span>}</td><td dir="auto"><Words parts={d.right} kind="add" /></td></>; })()}
                </tr>
              );
            });
          })}
        </tbody>
      </table>
    </section>
  );
}
