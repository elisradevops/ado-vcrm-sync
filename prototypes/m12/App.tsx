// Mockup M12: the ALM team leader's concerns (DEC-100; owner, 2026-12-08). The pages are the product as built after
// G-046, with what step 3 would add:
// - values TFS lacks, marked red with a stop shape and "Contact the ALM team": a dictionary pair to a value the list no
//   longer has, and a value a cascade rule rules out. A code with no pair stays an amber Exception, with a two-way hint;
// - a field left out of an update because TFS would refuse it (read-only, required, too long, not a number or date);
// - ADO's dry run in the confirmation: "Checking N work items with TFS…", then what will be updated and what would fail.
// Two ways to mark the ALM values, the owner's pick: A red text with the stop shape and the note inline; B a red "ALM"
// chip, the note in its tooltip and in the details. Example data (Falcon); the results table is shortened.
import { useEffect, useRef, useState } from 'react';
import { BrandMark } from '../../web/src/brand/BrandMark';
import { Icon, type IconName } from '../../web/src/icons/Icon';
import { Tip } from '../../web/src/help/Help';
import { useTheme, type ThemeChoice } from '../common/useTheme';

type Where = 'standalone' | 'ado';
type Screen = 'results' | 'pairs' | 'checking' | 'checked';
type Variant = 'a' | 'b';
type Detail = 'stale' | 'cascade' | 'unpaired' | 'skipped';
const SCREENS: Record<Screen, string> = {
  results: '1 Results and details',
  pairs: '2 Dictionary and setup pairs',
  checking: '3 Confirm: checking with TFS',
  checked: '4 Confirm: the check\'s results',
};
const DETAILS: Record<Detail, string> = {
  stale: 'FAL-2.3 · pair to a value TFS lacks',
  cascade: 'FAL-2.7 · ruled out by a cascade',
  unpaired: 'FAL-3.2 · code with no pair',
  skipped: 'FAL-1.1 · a field left out',
};

type Status = 'matches' | 'differs' | 'exception';
const LABEL: Record<Status, string> = { matches: 'Matches', differs: 'Differs', exception: 'Exception' };
const SHAPE: Record<Status, IconName> = { matches: 'status-matches', differs: 'status-differs', exception: 'status-exception' };
type Alm = 'not-in-tfs' | 'cascade';
const ALM_SHORT: Record<Alm, string> = { 'not-in-tfs': 'TFS lacks this value', cascade: 'A cascade rule rules it out' };
const ROWS: { id: string; text: string; status: Status; wi: number; chips?: string[]; alm?: Alm; reason?: string; detail?: Detail }[] = [
  { id: 'FAL-1.1', text: 'The system shall record every fault with a time stamp', status: 'differs', wi: 51000, chips: ['Verification Method', 'Customer Ref'], detail: 'skipped' },
  { id: 'FAL-1.2', text: 'The system shall show the current mode on the main display', status: 'matches', wi: 51001 },
  { id: 'FAL-2.3', text: 'The system shall pass a burn-in test before delivery', status: 'exception', wi: 51010, alm: 'not-in-tfs', detail: 'stale' },
  { id: 'FAL-2.7', text: 'The unit shall meet the EMC limits of the platform', status: 'exception', wi: 51014, alm: 'cascade', detail: 'cascade' },
  { id: 'FAL-3.2', text: 'The system shall report built-in test results to the operator', status: 'exception', wi: 51018, reason: 'Value not in the dictionary', detail: 'unpaired' },
];

/** The stop shape: an octagon with a bar, distinct from Differs (≠ in a circle) and Exception (a diamond). */
function Stop({ size = 16 }: { size?: number }) {
  return (
    <span className="ic m12-stop" aria-hidden="true">
      <svg width={size} height={size} viewBox="0 0 20 20" aria-hidden="true" focusable="false">
        <path d="M6.6 1.5h6.8l5.1 5.1v6.8l-5.1 5.1H6.6l-5.1-5.1V6.6z" fill="currentColor" />
        <rect x="5" y="8.9" width="10" height="2.2" rx="0.6" className="m12-stop-bar" />
      </svg>
    </span>
  );
}

/** The ALM marking, in the variant chosen: A text inline, B a chip whose tooltip carries the note. */
function AlmMark({ v, cause, why, long }: { v: Variant; cause?: Alm; why?: string; long?: boolean }) {
  const text = `${why ?? ALM_SHORT[cause ?? 'not-in-tfs']} · Contact the ALM team`;
  if (v === 'a') return <span className={`m12-alm${long ? ' long' : ''}`}><Stop />{text}</span>;
  // In the details the chip carries its note in words beside it, not only in the tooltip.
  if (long) return <span className="m12-almlong"><span className="m12-almchip"><Stop />ALM</span><span className="m12-alm long">{text}</span></span>;
  return (
    <Tip text={text}>
      <span className="m12-almchip" tabIndex={0}><Stop />ALM<span className="sr">: {text}</span></span>
    </Tip>
  );
}

export function App() {
  const params = new URLSearchParams(location.search);
  const [where, setWhere] = useState<Where>(params.get('w') === 'ado' ? 'ado' : 'standalone');
  const [screen, setScreen] = useState<Screen>((params.get('s') as Screen) || 'results');
  const [v, setV] = useState<Variant>(params.get('v') === 'b' ? 'b' : 'a');
  const [detail, setDetail] = useState<Detail>((params.get('d') as Detail) || 'stale');
  const [theme, setTheme] = useState<ThemeChoice>((params.get('t') as ThemeChoice) || '');
  useTheme(theme);
  const ado = where === 'ado';
  const page = screen === 'pairs' ? <Pairs v={v} /> : <Results v={v} detail={detail} onDetail={setDetail} />;

  return (
    <div className={`vcrm fx m9 m11 m12 ${ado ? 'm9-ado in-ado' : ''}`}>
      <div className="mock" role="region" aria-label="Mockup controls">
        <strong>Mockup M12, not the product.</strong>
        <label htmlFor="m-screen">Screen <select id="m-screen" value={screen} onChange={(e) => setScreen(e.target.value as Screen)}>{Object.entries(SCREENS).map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select></label>
        <label htmlFor="m-v">ALM marking <select id="m-v" value={v} onChange={(e) => setV(e.target.value as Variant)}><option value="a">A · Red text, inline</option><option value="b">B · Red "ALM" chip</option></select></label>
        {screen === 'results' && <label htmlFor="m-d">Details <select id="m-d" value={detail} onChange={(e) => setDetail(e.target.value as Detail)}>{Object.entries(DETAILS).map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select></label>}
        <label htmlFor="m-where">Where <select id="m-where" value={where} onChange={(e) => setWhere(e.target.value as Where)}><option value="standalone">Standalone</option><option value="ado">Inside ADO (approximation)</option></select></label>
        <label htmlFor="m-theme">Theme <select id="m-theme" value={theme} onChange={(e) => setTheme(e.target.value as ThemeChoice)}><option value="">Follow system</option><option value="light">Light</option><option value="dark">Dark</option></select></label>
      </div>
      {!ado ? (
        <>
          <header className="brandbar" aria-label="VCRM Sync">
            <span className="brand"><BrandMark size={28} /><span className="word">VCRM <b>Sync</b></span></span>
            <span className="org">tfs.example.local/DefaultCollection</span>
            <span className="spacer" />
            <span className="signed">Signed in · 30 days</span>
            <span className="avatar" aria-hidden="true" style={{ display: 'grid', placeItems: 'center' }}>EZ</span>
          </header>
          <div className="scroll">{page}</div>
        </>
      ) : (
        <>
          <div className="m9-adohead" aria-hidden="true"><span className="m9-adologo" /><b>Azure DevOps</b><span>DefaultCollection / Falcon / Boards / VCRM Sync</span><span className="spacer" /><span className="m9-adosearch">Search</span><span className="m9-adoavatar" /></div>
          <div className="m9-adobody">
            <nav className="m9-adonav" aria-label="ADO navigation (mock)">{['Overview', 'Boards', 'Work items', 'Backlogs', 'Queries', 'VCRM Sync', 'Repos', 'Pipelines', 'Test Plans'].map((t) => <span key={t} className={t === 'VCRM Sync' ? 'on' : ''}>{t}</span>)}</nav>
            <div className="m9-adomain">
              <header className="titlerow" aria-label="VCRM Sync">
                <BrandMark size={20} /><b>VCRM Sync</b><span className="muted">Compare a customer VCRM with a TFS query</span>
              </header>
              <div className="scroll">{page}</div>
            </div>
          </div>
        </>
      )}
      {(screen === 'checking' || screen === 'checked') && <Confirm v={v} checked={screen === 'checked'} />}
    </div>
  );
}

function Results({ v, detail, onDetail }: { v: Variant; detail: Detail; onDetail: (d: Detail) => void }) {
  return (
    <main className="results m12-results">
      <h1 className="sr">Comparison results</h1>
      <section className="summary" aria-label="Summary">
        <div className="src"><span className="k"><Icon name="side-customer" size={16} />Customer file</span><span className="v">29</span><span className="s">rows · falcon-rev-c.xlsx</span></div>
        <div className="src tfs"><span className="k"><Icon name="side-tfs" size={16} />TFS query</span><span className="v">28</span><span className="s">items · Shared Queries/VCRM Falcon</span></div>
        <div className="sum-beam m12-tofix"><span className="s" title='The report lists them on the sheet "Values to fix (ALM)".'><Stop /><span><b>2 values for the ALM team</b> · 1 code to pair</span></span></div>
        <div className="sum-actions">
          <button type="button" className="btn primary"><Icon name="arrow_download" />Export to Excel</button>
          <button type="button" className="btn"><Icon name="arrow_sync" />Update all 5 Differs in TFS…</button>
        </div>
      </section>
      <div className="m12-split">
        <table className="m11-table m12-table">
          <caption className="sr">Requirements (shortened in this mockup)</caption>
          <thead><tr><th scope="col">Customer ID</th><th scope="col">Requirement</th><th scope="col">Comparison</th><th scope="col">Work item</th></tr></thead>
          <tbody>
            {ROWS.map((r) => (
              <tr key={r.id} className={r.detail === detail ? 'on' : undefined}>
                <td>{r.detail ? <button type="button" className="link-btn mono" aria-pressed={r.detail === detail} onClick={() => onDetail(r.detail!)}>{r.id}</button> : <span className="mono">{r.id}</span>}</td>
                <td>{r.text}</td>
                <td>
                  <span className="m12-cmp">
                    <span className={`pill ${r.status}`}><Icon name={SHAPE[r.status]} size={16} />{LABEL[r.status]}</span>
                    {r.alm ? <AlmMark v={v} cause={r.alm} /> : r.reason ? <span className="reason">{r.reason}</span> : r.chips ? <span className="chips">{r.chips.map((c) => <span key={c} className="chip differs">{c}</span>)}</span> : null}
                  </span>
                </td>
                <td className="mono">{r.wi}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <Details v={v} detail={detail} />
      </div>
    </main>
  );
}

function Details({ v, detail }: { v: Variant; detail: Detail }) {
  const row = ROWS.find((r) => r.detail === detail)!;
  return (
    <aside className="insp m12-insp" aria-labelledby="insp-title">
      <div className="insp-body">
        <div className="insp-head">
          <span className={`pill ${row.status}`}><Icon name={SHAPE[row.status]} size={16} />{LABEL[row.status]}</span>
          <h2 id="insp-title">{row.text}</h2>
          <div className="meta"><span><bdi className="mono">{row.id}</bdi></span><span>Work item <span className="mono">{row.wi}</span></span></div>
        </div>
        {detail === 'stale' && (
          <div className="m12-almbox">
            <p className="m12-almhead"><AlmMark v={v} cause="not-in-tfs" long /></p>
            <p>Row 14: the dictionary pairs <b>BI</b> with <b>Burn-in</b>, and TFS's Test Phase list no longer has Burn-in.</p>
            <p className="note">Ask the ALM team to add Burn-in to the list, or pair BI with another value in the Dictionary.</p>
          </div>
        )}
        {detail === 'cascade' && (
          <div className="m12-almbox">
            <p className="m12-almhead"><AlmMark v={v} cause="cascade" long /></p>
            <p>Row 22: <b>EMC</b> is on the Test Phase list, but a cascade rule does not allow it when Verification Level is <b>Unit</b>.</p>
            <p className="note">Ask the ALM team to review the cascade rule, or check the requirement's Verification Level.</p>
          </div>
        )}
        {detail === 'unpaired' && (
          <div className="exc-block">
            <p className="callout warn"><Icon name="warning" filled size={16} /> <span>Row 31: <b>Sim</b> has no pair in the dictionary for Verification Method. Pair it in the dictionary; if TFS has no such value, contact the ALM team.</span></p>
            <label className="m12-pairnow" htmlFor="pair-sim"><span>Pair <b>Sim</b> with</span>
              <select id="pair-sim" defaultValue=""><option value="">Not paired</option><option>Analysis</option><option>Demonstration</option><option>Inspection</option><option>Test</option></select>
            </label>
          </div>
        )}
        {detail === 'skipped' && (
          <section className="update-box" aria-labelledby="update-title">
            <h3 id="update-title">Update work item 51000 in TFS</h3>
            <p className="note">Writes the customer values into the fields you tick, as TFS values.</p>
            <label className="update-check"><input type="checkbox" defaultChecked /><span><b>Verification Method</b>: <span className="update-next">Test; Analysis</span></span></label>
            <p className="m12-skipped" id="skipped-ref"><Icon name="info" size={16} /><span><b>Customer Ref</b> is not written: TFS marks this field read-only.</span></p>
            <button type="button" className="btn primary"><Icon name="arrow_sync" />Update 1 field in TFS…</button>
          </section>
        )}
        <div className="cols-head" aria-hidden="true"><span><Icon name="side-customer" size={16} />Customer</span><span><Icon name="side-tfs" size={16} />TFS</span></div>
        <p className="muted m12-fieldsnote">The fields side by side follow here, as in the product.</p>
      </div>
    </aside>
  );
}

/** Screen 2: the Dictionary (the setup's "values to pair" uses the same marking). */
function Pairs({ v }: { v: Variant }) {
  const rows: { code: string; rows: number; to: string; alm?: Alm; options: string[] }[] = [
    { code: 'QT', rows: 12, to: 'Qualification', options: ['Qualification', 'Acceptance', 'Factory acceptance', 'EMC'] },
    { code: 'ATP', rows: 9, to: 'Acceptance', options: ['Qualification', 'Acceptance', 'Factory acceptance', 'EMC'] },
    { code: 'BI', rows: 1, to: 'Burn-in', alm: 'not-in-tfs', options: ['Qualification', 'Acceptance', 'Factory acceptance', 'EMC'] },
  ];
  return (
    <main className="steps m12-pairs">
      <h1 className="m12-h1">Dictionary · Falcon</h1>
      <p className="muted">Customer codes and the TFS values they mean, from each field's list in TFS.</p>
      <table className="pairs values">
        <caption>Test Phase</caption>
        <tbody>
          {rows.map((r) => (
            <tr key={r.code} className={r.alm ? 'unpaired' : undefined}>
              <td className="value-code"><b>{r.code}</b> <span className="muted">· {r.rows} row{r.rows === 1 ? '' : 's'}</span></td>
              <td className="arrow" aria-hidden="true"><Icon name="arrow_right" size={16} /></td>
              <td>
                <select aria-label={`TFS value for ${r.code}`} defaultValue={r.to}>
                  {r.alm && <option value={r.to}>{r.to} (no longer accepted in TFS)</option>}
                  {r.options.map((o) => <option key={o} value={o}>{o}</option>)}
                </select>
              </td>
              <td>{r.alm && <AlmMark v={v} cause={r.alm} />}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="note m12-pairsnote"><Stop />Burn-in was in TFS's list when BI was paired with it. Pair BI with another value, or ask the ALM team to add Burn-in back.</p>
    </main>
  );
}

/** Screens 3 and 4: the confirmation with ADO's dry run (validateOnly). Nothing is written until Update. */
function Confirm({ v, checked }: { v: Variant; checked: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
  }, []);
  if (!checked) {
    return (
      <dialog ref={ref} className="confirm-dialog" aria-labelledby="confirm-title">
        <h2 id="confirm-title">Checking 5 work items with TFS…</h2>
        <p>TFS checks each update against its rules, without saving anything. Then you choose whether to update.</p>
        <p className="callout info m12-progress" role="status"><span className="bar" aria-hidden="true"><span style={{ width: '60%' }} /></span><span>3 of 5 checked</span></p>
        <div className="confirm-actions">
          <button type="button" className="btn" autoFocus>Cancel</button>
          <button type="button" className="btn primary" disabled><Icon name="arrow_sync" />Update work items</button>
        </div>
      </dialog>
    );
  }
  return (
    <dialog ref={ref} className="confirm-dialog m12-confirm" aria-labelledby="confirm-title">
      <h2 id="confirm-title">Update 3 work items in TFS?</h2>
      <p>TFS checked each one without saving anything. 4 fields will get the customer's values. Each work item gets a new revision and a history note naming falcon-rev-c.xlsx.</p>
      <h3 className="m12-group"><Icon name="checkmark_circle" size={16} />Will be updated (3)</h3>
      <ul className="confirm-list" tabIndex={0} aria-label="Work items to update">
        <li><span className="mono">51000</span> <bdi className="mono">FAL-1.1</bdi>: Verification Method <span className="muted">(Customer Ref left out: read-only in TFS)</span></li>
        <li><span className="mono">51003</span> <bdi className="mono">FAL-1.4</bdi>: Title, Test Phase</li>
        <li><span className="mono">51025</span> <bdi className="mono">FAL-5.2</bdi>: Test Phase</li>
      </ul>
      <h3 className="m12-group m12-fail"><Stop />Would fail (2): nothing is sent for these</h3>
      <ul className="confirm-list m12-faillist" tabIndex={0} aria-label="Work items TFS would refuse">
        <li>
          <span className="mono">51006</span> <bdi className="mono">FAL-2.1</bdi>: TFS's rules require Verification Level in state Approved, and the customer value is empty.{' '}
          {v === 'a' ? <span className="m12-alm"><Stop />Contact the ALM team</span> : <AlmMark v={v} why="A rule in TFS refuses it" />}
        </li>
        <li><span className="mono">51030</span> <bdi className="mono">FAL-6.1</bdi>: changed in TFS after you compared (now revision 9). Compare again to include it.</li>
      </ul>
      <div className="confirm-actions">
        <button type="button" className="btn">Cancel</button>
        <button type="button" className="btn primary" autoFocus><Icon name="arrow_sync" />Update 3 work items</button>
      </div>
    </dialog>
  );
}
