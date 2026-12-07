// Mockup M06: "more life" and branding (owner, 2026-12-07). Three brand mark
// options on the pairing motif, a branded standalone header and a slim title
// row for inside ADO; eight motion items (the `motion` package), each with
// Replay and a "Use this" switch, in the product's own styles. Reduced motion
// turns all of it off (MotionConfig "user"); ledger rows never animate.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { AnimatePresence, LazyMotion, MotionConfig, animate, domMax, m, useMotionValue, useReducedMotion, useTransform } from 'motion/react';
import { useTheme, type ThemeChoice } from '../common/useTheme';

type Mark = 'halves' | 'venn' | 'ledger';
const MARKS: Record<Mark, string> = { halves: 'A · Two halves', venn: 'B · Overlap', ledger: 'C · Ledger' };

/** The marks, drawn from palette tokens: neutral = the customer side, indigo = TFS. */
export function BrandMark({ kind, size = 28, title }: { kind: Mark; size?: number; title?: string }) {
  const common = { width: size, height: size, viewBox: '0 0 32 32', role: title ? 'img' : undefined, 'aria-label': title, 'aria-hidden': title ? undefined : true } as const;
  if (kind === 'halves')
    return (
      <svg {...common}>
        <rect x="3" y="6" width="11" height="20" rx="3" fill="var(--bar-neutral)" />
        <rect x="18" y="6" width="11" height="20" rx="3" fill="var(--brand)" />
        <rect x="14.5" y="14" width="3" height="4" rx="1" fill="var(--ink)" />
      </svg>
    );
  if (kind === 'venn')
    return (
      <svg {...common}>
        <circle cx="12" cy="16" r="9" fill="none" stroke="var(--bar-neutral)" strokeWidth="3" />
        <circle cx="20" cy="16" r="9" fill="var(--brand)" opacity=".9" />
        <path d="M16 9.3a9 9 0 0 1 0 13.4a9 9 0 0 1 0-13.4z" fill="var(--brand-strong)" />
      </svg>
    );
  return (
    <svg {...common}>
      <rect x="2" y="3" width="28" height="26" rx="6" fill="var(--surface-2)" stroke="var(--rule)" />
      {[9, 15, 21].map((y, i) => (
        <g key={y}>
          <rect x="6" y={y - 1.5} width={[8, 6, 7][i]} height="3" rx="1.5" fill="var(--bar-neutral)" />
          <rect x={26 - [7, 8, 5][i]} y={y - 1.5} width={[7, 8, 5][i]} height="3" rx="1.5" fill="var(--brand)" />
        </g>
      ))}
      <rect x="15.25" y="6" width="1.5" height="20" rx=".75" fill="var(--ink-2)" />
    </svg>
  );
}

const ITEMS = [
  { id: 'step', title: 'A setup step checks in', why: 'When a step is done, its mark turns into a check with a small spring; the card edge glows once. Tells the PM the step is complete without reading.' },
  { id: 'numbers', title: 'Numbers and the beam settle', why: 'After Compare, the counts run up to their values and the beam segments grow into place (500 ms). Shows that a new result arrived.' },
  { id: 'filter', title: 'The active filter glides', why: 'The highlight slides to the chosen status, so the eye follows the change.' },
  { id: 'inspector', title: 'The details panel slides in', why: 'A new requirement enters from the right (180 ms); rows themselves never move.' },
  { id: 'dialog', title: 'Dialogs rise in', why: 'The confirmation scales up slightly with a fading backdrop, so it is clearly a new layer.' },
  { id: 'progress', title: 'Update progress and outcomes', why: 'The bar fills; each work item’s outcome pops in as it lands (✓ or !).' },
  { id: 'toast', title: 'Toasts for quiet confirmations', why: '"Exported …", "Setup saved": a small note rises bottom-right and leaves after 3 s. Errors stay inline, never in a toast.' },
  { id: 'press', title: 'Buttons respond to a press', why: 'Primary buttons dip slightly on press, so a click feels registered.' },
] as const;
type ItemId = (typeof ITEMS)[number]['id'];

function Card({ id, title, why, picked, onPick, onReplay, children }: { id: string; title: string; why: string; picked: boolean; onPick: (v: boolean) => void; onReplay: () => void; children: ReactNode }) {
  return (
    <section className="m6-card" aria-labelledby={`t-${id}`}>
      <div className="m6-card-head">
        <h3 id={`t-${id}`}>{title}</h3>
        <button type="button" className="btn small" onClick={onReplay}>Replay</button>
        <label className="m6-pick"><input type="checkbox" checked={picked} onChange={(e) => onPick(e.target.checked)} /> Use this</label>
      </div>
      <p className="note">{why}</p>
      <div className="m6-stage">{children}</div>
    </section>
  );
}

function Count({ to, run }: { to: number; run: number }) {
  const v = useMotionValue(0);
  const text = useTransform(v, (x) => Math.round(x).toLocaleString('en-US'));
  const reduce = useReducedMotion(); // animate() is imperative: MotionConfig does not reach it
  useEffect(() => {
    if (reduce) return v.set(to);
    v.set(0);
    const c = animate(v, to, { duration: 0.6, ease: [0, 0, 0.38, 0.9] });
    return () => c.stop();
  }, [to, run, v, reduce]);
  return <m.span>{text}</m.span>;
}

export function App() {
  const [theme, setTheme] = useState<ThemeChoice>('');
  useTheme(theme);
  const [mark, setMark] = useState<Mark>('halves');
  const [picked, setPicked] = useState<Record<ItemId, boolean>>(() => Object.fromEntries(ITEMS.map((i) => [i.id, true])) as Record<ItemId, boolean>);
  const [run, setRun] = useState<Record<string, number>>({});
  const replay = (id: string) => setRun((r) => ({ ...r, [id]: (r[id] ?? 0) + 1 }));
  const on = (id: ItemId) => picked[id];

  // Item state
  const [stepDone, setStepDone] = useState(true);
  const [filter, setFilter] = useState('differs');
  const [sel, setSel] = useState(0);
  const [dialog, setDialog] = useState(false);
  const [toast, setToast] = useState('');
  const [prog, setProg] = useState(0);
  const toastTimer = useRef<number>();
  useEffect(() => {
    if (!run.progress) return;
    setProg(0);
    let n = 0;
    const t = window.setInterval(() => { n += 1; setProg(n); if (n >= 5) window.clearInterval(t); }, 380);
    return () => window.clearInterval(t);
  }, [run.progress]);
  function showToast(text: string) {
    setToast(text);
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(''), 3000);
  }

  return (
    <LazyMotion features={domMax} strict>
      <MotionConfig reducedMotion="user">
        <div className="vcrm m6">
          <div className="mock" role="region" aria-label="Mockup controls">
            <strong>Mockup M06, not the product.</strong>
            <span>Branding options and motion, in the product's own styles. Reduced motion turns all motion off.</span>
            <label htmlFor="m-mark">Mark <select id="m-mark" value={mark} onChange={(e) => setMark(e.target.value as Mark)}>{Object.entries(MARKS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
            <label htmlFor="m-theme">Theme <select id="m-theme" value={theme} onChange={(e) => setTheme(e.target.value as ThemeChoice)}><option value="">Follow system</option><option value="light">Light</option><option value="dark">Dark</option></select></label>
          </div>
          <div className="scroll">
            {/* Standalone header */}
            <header className="m6-brandbar" aria-label="VCRM Sync">
              <a className="m6-brand" href="#top" aria-label="VCRM Sync home">
                <BrandMark kind={mark} size={30} />
                <span className="m6-word">VCRM <b>Sync</b></span>
              </a>
              <span className="m6-org" title="https://dev.azure.com/elisradevops">dev.azure.com/elisradevops</span>
              <label className="m6-proj" htmlFor="m6-project"><span className="sr">Project</span>
                <select id="m6-project" defaultValue="elisradevops-project"><option>elisradevops-project</option><option>Orion</option></select>
              </label>
              <span className="spacer" />
              <span className="m6-saved" aria-label="Signed in, remembered for 30 days">Signed in · 30 days</span>
              <button type="button" className="m6-avatar" aria-label="Eden Zvi Schwartz: account menu">EZ</button>
            </header>

            <main className="m6-main">
              <h1>M06: branding and motion</h1>
              <section className="m6-marks" aria-label="Mark options">
                {(Object.keys(MARKS) as Mark[]).map((k) => (
                  <button key={k} type="button" className={`m6-mark-opt${k === mark ? ' on' : ''}`} aria-pressed={k === mark} onClick={() => setMark(k)}>
                    <span className="m6-sizes"><BrandMark kind={k} size={16} /><BrandMark kind={k} size={32} /><BrandMark kind={k} size={64} title={MARKS[k]} /></span>
                    <span className="m6-mark-name">{MARKS[k]}</span>
                    <span className="note">{k === 'halves' ? 'Customer half (grey) and TFS half (indigo) with the seam between them: the ledger’s two sides.' : k === 'venn' ? 'Two sources overlapping; the overlap is what matches.' : 'A miniature ledger: customer rows left, TFS rows right, the seam in the middle.'}</span>
                  </button>
                ))}
              </section>

              <h2>Inside Azure DevOps</h2>
              <p className="note">ADO's own header and breadcrumb stay (DEC-074); the workspace gets one slim title row.</p>
              <div className="m6-ado">
                <div className="m6-ado-host" aria-hidden="true">Azure DevOps · elisradevops-project · Boards · <b>VCRM Sync</b></div>
                <div className="m6-titlerow"><BrandMark kind={mark} size={20} /><b>VCRM Sync</b><span className="muted">Compare a customer VCRM with a TFS query</span></div>
              </div>

              <h2>Motion</h2>
              <div className="m6-grid">
                <Card {...ITEMS[0]} picked={on('step')} onPick={(v) => setPicked({ ...picked, step: v })} onReplay={() => { setStepDone(false); setTimeout(() => setStepDone(true), 250); replay('step'); }}>
                  <div className={`step ${stepDone ? 'done' : ''} m6-step`}>
                    <AnimatePresence mode="wait" initial={false}>
                      <m.div key={stepDone ? 'd' : 'n'} className="step-mark" aria-hidden="true"
                        initial={on('step') ? { scale: 0.4, opacity: 0 } : false} animate={{ scale: 1, opacity: 1 }} exit={{ opacity: 0 }}
                        transition={{ type: 'spring', stiffness: 520, damping: 22 }}>{stepDone ? '✓' : '1'}</m.div>
                    </AnimatePresence>
                    <div className="step-body"><h2>TFS query</h2><p className="muted">VCRM Orion: 247 work items, 7 columns.</p></div>
                    {on('step') && stepDone && <m.span key={run.step} className="m6-glow" initial={{ opacity: 0.7 }} animate={{ opacity: 0 }} transition={{ duration: 0.9 }} />}
                  </div>
                </Card>

                <Card {...ITEMS[1]} picked={on('numbers')} onPick={(v) => setPicked({ ...picked, numbers: v })} onReplay={() => replay('numbers')}>
                  <div className="summary m6-sum">
                    <div className="src"><span className="k">Customer file</span><span className="v">{on('numbers') ? <Count to={251} run={run.numbers ?? 0} /> : '251'}</span></div>
                    <div className="src tfs"><span className="k">TFS query</span><span className="v">{on('numbers') ? <Count to={245} run={run.numbers ?? 0} /> : '245'}</span></div>
                    <div className="sum-beam">
                      <div className="beam" key={run.numbers}>
                        {[['b-cust', 12], ['b-diff', 28], ['b-exc', 5], ['b-match', 205], ['b-tfs', 8]].map(([c, g]) => (
                          <m.span key={c as string} className={c as string} initial={on('numbers') ? { flexGrow: 0 } : false} animate={{ flexGrow: g as number }} transition={{ duration: 0.5, ease: [0.2, 0, 0.38, 0.9] }} />
                        ))}
                      </div>
                      <span className="s">205 of 258 match</span>
                    </div>
                  </div>
                </Card>

                <Card {...ITEMS[2]} picked={on('filter')} onPick={(v) => setPicked({ ...picked, filter: v })} onReplay={() => setFilter(filter === 'differs' ? 'matches' : 'differs')}>
                  <div className="seg m6-seg" role="group" aria-label="Filter by status">
                    {[['all', 'All', 258], ['differs', 'Differs', 28], ['customer', 'Customer only', 12], ['matches', 'Matches', 205]].map(([k, l, n]) => (
                      <button key={k as string} type="button" className={k as string} aria-pressed={filter === k} onClick={() => setFilter(k as string)}>
                        {filter === k && (on('filter') ? <m.span layoutId="m6-seg" className="m6-seg-bg" transition={{ type: 'spring', stiffness: 500, damping: 38 }} /> : <span className="m6-seg-bg" />)}
                        <span className="m6-seg-label">{l as string}<span className="cnt">{n as number}</span></span>
                      </button>
                    ))}
                  </div>
                </Card>

                <Card {...ITEMS[3]} picked={on('inspector')} onPick={(v) => setPicked({ ...picked, inspector: v })} onReplay={() => setSel((s) => (s + 1) % 3)}>
                  <div className="m6-insp-demo">
                    <ul className="m6-rows">
                      {['ORN-3.1.2', 'ORN-3.1.11', 'ORN-3.1.20'].map((id, i) => (
                        <li key={id}><button type="button" aria-pressed={sel === i} onClick={() => setSel(i)}><span className="mono">{id}</span> <span className="pill differs">Differs</span></button></li>
                      ))}
                    </ul>
                    <div className="panel m6-insp">
                      <AnimatePresence mode="wait" initial={false}>
                        <m.div key={sel} initial={on('inspector') ? { opacity: 0, x: 16 } : false} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.18, ease: [0, 0, 0.38, 0.9] }} className="m6-insp-body">
                          <span className="pill differs">Differs</span>
                          <b>{['The system shall switch to the backup battery voltage', 'The system shall limit the update rate of the battery voltage output', 'The system shall log every battery voltage command'][sel]}</b>
                          <span className="muted">{['Description', 'Requirement Type', 'Tags'][sel]} differs</span>
                        </m.div>
                      </AnimatePresence>
                    </div>
                  </div>
                </Card>

                <Card {...ITEMS[4]} picked={on('dialog')} onPick={(v) => setPicked({ ...picked, dialog: v })} onReplay={() => setDialog(true)}>
                  <button type="button" className="btn" onClick={() => setDialog(true)}>Open the confirmation</button>
                  <AnimatePresence>
                    {dialog && (
                      <m.div className="m6-backdrop" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: on('dialog') ? 0.15 : 0 }} onClick={() => setDialog(false)}>
                        <m.div className="m6-dialog" role="dialog" aria-modal="true" aria-labelledby="m6-dlg" initial={on('dialog') ? { scale: 0.96, opacity: 0, y: 8 } : false} animate={{ scale: 1, opacity: 1, y: 0 }} exit={{ scale: 0.98, opacity: 0 }} transition={{ duration: 0.18, ease: [0, 0, 0.38, 0.9] }} onClick={(e) => e.stopPropagation()}>
                          <h3 id="m6-dlg">Update 5 work items in TFS?</h3>
                          <p className="note">5 fields will get the customer's values. Each work item gets a new revision and a history note.</p>
                          <div className="confirm-actions"><button type="button" className="btn" onClick={() => setDialog(false)}>Cancel</button><button type="button" className="btn primary" onClick={() => setDialog(false)}>Update 5 work items</button></div>
                        </m.div>
                      </m.div>
                    )}
                  </AnimatePresence>
                </Card>

                <Card {...ITEMS[5]} picked={on('progress')} onPick={(v) => setPicked({ ...picked, progress: v })} onReplay={() => replay('progress')}>
                  <div className="m6-progress">
                    <div className="m6-bar"><m.span animate={{ width: `${(prog / 5) * 100}%` }} transition={{ duration: on('progress') ? 0.3 : 0 }} /></div>
                    <ul className="confirm-list">
                      {['4201 ORN-3.1.2: revision 4 → 5', '4209 ORN-3.1.11: revision 7 → 8', '4218 ORN-3.1.20: revision 6 → 7', '4226 ORN-3.1.29: not updated, it changed in TFS', '4235 ORN-3.2.6: revision 3 → 4'].slice(0, prog).map((t, i) => (
                        <m.li key={t} initial={on('progress') ? { opacity: 0, scale: 0.9, x: -6 } : false} animate={{ opacity: 1, scale: 1, x: 0 }} transition={{ type: 'spring', stiffness: 480, damping: 26 }} className={i === 3 ? 'warn-text' : undefined}>{i === 3 ? '! ' : '✓ '}{t}</m.li>
                      ))}
                    </ul>
                    {!run.progress && <p className="note">Select Replay to run it.</p>}
                  </div>
                </Card>

                <Card {...ITEMS[6]} picked={on('toast')} onPick={(v) => setPicked({ ...picked, toast: v })} onReplay={() => showToast('Exported vcrm-comparison-orion-2026-12-07.xlsx')}>
                  <div className="inline">
                    <button type="button" className="btn primary" onClick={() => showToast('Exported vcrm-comparison-orion-2026-12-07.xlsx')}>Export to Excel</button>
                    <button type="button" className="btn" onClick={() => showToast('Setup saved for elisradevops-project')}>Compare (saves the setup)</button>
                  </div>
                </Card>

                <Card {...ITEMS[7]} picked={on('press')} onPick={(v) => setPicked({ ...picked, press: v })} onReplay={() => replay('press')}>
                  <div className="inline">
                    <m.button type="button" className="btn primary" whileTap={on('press') ? { scale: 0.96 } : undefined} whileHover={on('press') ? { y: -1 } : undefined}>Export to Excel</m.button>
                    <m.button type="button" className="btn" whileTap={on('press') ? { scale: 0.96 } : undefined}>Change setup</m.button>
                  </div>
                </Card>
              </div>

              <section className="m6-picks" aria-label="Your picks">
                <h2>Your picks</h2>
                <p id="m6-picks-text">Mark: <b>{MARKS[mark]}</b>. Motion: {ITEMS.filter((i) => picked[i.id]).map((i) => i.title).join('; ') || 'none'}.</p>
              </section>
            </main>
          </div>
          <div className="m6-toasts" role="status" aria-live="polite">
            <AnimatePresence>
              {toast && on('toast') && (
                <m.div key={toast} className="m6-toast" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 8 }} transition={{ duration: 0.24, ease: [0, 0, 0.38, 0.9] }}>
                  <b aria-hidden="true">{'✓'}</b> {toast}
                </m.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </MotionConfig>
    </LazyMotion>
  );
}
