// Help (DEC-094, mockup M09 direction B plus the tour from C): a Help button opens the guide as a side panel for the
// screen in view; an info mark next to a term opens its topic; tooltips explain terms on hover and keyboard focus; a
// short tour runs on the first visit in this browser and can be taken again from the guide.
import { cloneElement, useEffect, useId, useLayoutEffect, useRef, useState, type ReactElement } from 'react';
import { APP_INFO, appInfoLine } from '../appInfo';
import { TOPICS, type HelpScreen } from './topics';
import { markTourSeen, useHelp } from './helpContext';
import { Icon } from '../icons/Icon';

export function HelpButton({ onBar }: { onBar?: boolean }) {
  const help = useHelp();
  return (
    <button type="button" id="help-button" className={`btn small help-btn${onBar ? ' on-bar' : ''}`} aria-expanded={help.isOpen} aria-controls="guide" onClick={() => help.open(help.isOpen ? null : '')}>
      <Icon name="question_circle" size={16} filled={help.isOpen} />Help
    </button>
  );
}

/** A tooltip on hover and keyboard focus that stays while hovered and hides on Escape (WCAG 1.4.13). */
export function Tip({ text, children }: { text: string; children: ReactElement<{ 'aria-describedby'?: string }> }) {
  const id = useId();
  const [hidden, setHidden] = useState(false);
  const tipRef = useRef<HTMLSpanElement>(null);
  // VCD-03: measured while still invisible, then shifted or flipped to fit the window.
  const place = () => {
    const tip = tipRef.current;
    const wrap = tip?.parentElement;
    if (!tip || !wrap) return;
    const m = 8;
    tip.style.setProperty('--tip-dx', '0px');
    tip.classList.remove('tip-above');
    const r = tip.getBoundingClientRect();
    const dx = r.left < m ? m - r.left : r.right > innerWidth - m ? innerWidth - m - r.right : 0;
    tip.style.setProperty('--tip-dx', `${Math.round(dx)}px`);
    if (r.bottom > innerHeight - m && wrap.getBoundingClientRect().top - r.height - 6 >= m) tip.classList.add('tip-above');
  };
  // Escape hides a hovered tooltip wherever the focus is (WCAG 1.4.13), before Help or a dialog takes the key.
  const offEscape = useRef<(() => void) | null>(null);
  const hoverOn = () => {
    place();
    offEscape.current?.();
    const onKey = (e: KeyboardEvent) => {
      const tip = tipRef.current;
      if (e.key !== 'Escape' || !tip || getComputedStyle(tip).visibility !== 'visible') return;
      e.stopPropagation();
      setHidden(true);
    };
    window.addEventListener('keydown', onKey, true);
    offEscape.current = () => window.removeEventListener('keydown', onKey, true);
  };
  const hoverOff = () => {
    offEscape.current?.();
    offEscape.current = null;
    setHidden(false);
  };
  useEffect(() => () => offEscape.current?.(), []);
  return (
    <span className={`tip-wrap${hidden ? ' tip-hidden' : ''}`} onMouseEnter={hoverOn} onFocus={place} onMouseLeave={hoverOff} onBlur={() => setHidden(false)} onKeyDown={(e) => { if (e.key === 'Escape') setHidden(true); }}>
      {cloneElement(children, { 'aria-describedby': id })}
      {/* Read through aria-describedby; hidden from the page text so it is not repeated in headings and table headers. */}
      <span role="tooltip" id={id} className="tip" aria-hidden="true" ref={tipRef}>{text}</span>
    </span>
  );
}

const topicTitle = (id: string) => Object.values(TOPICS).flat().find((t) => t.id === id)?.title ?? 'this';

/** An info mark next to a term: says it in a tooltip and opens its topic in the guide. */
export function Info({ topic, text }: { topic: string; text: string }) {
  const help = useHelp();
  return (
    <Tip text={text}>
      <button type="button" className="info-mark" aria-label={`Help: ${topicTitle(topic)}`} onClick={() => help.open(topic)}><Icon name="info" /></button>
    </Tip>
  );
}

export function Guide({ at, screen, onClose, onTour }: { at: string; screen: HelpScreen; onClose: () => void; onTour: () => void }) {
  const ref = useRef<HTMLElement>(null);
  const opener = useRef<HTMLElement | null>(null);
  useEffect(() => {
    opener.current = document.activeElement as HTMLElement | null;
    return () => opener.current?.focus();
  }, []);
  useEffect(() => {
    const topic = at ? ref.current?.querySelector<HTMLDetailsElement>(`#topic-${at}`) : null;
    if (topic) {
      topic.open = true;
      topic.scrollIntoView({ block: 'nearest' });
      topic.querySelector('summary')?.focus();
    } else ref.current?.querySelector<HTMLElement>('h2')?.focus();
  }, [at, screen]);
  return (
    <aside id="guide" ref={ref} className="guide" aria-labelledby="guide-title" onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); onClose(); } }}>
      <div className="guide-head">
        <h2 id="guide-title" tabIndex={-1}>{screen === 'results' ? 'Guide: reading the results' : 'Guide: setting up a comparison'}</h2>
        <button type="button" className="btn small" onClick={onClose}>Close</button>
      </div>
      <div className="guide-body">
        {TOPICS[screen].map((t, i) => (
          <details key={t.id} id={`topic-${t.id}`} className="topic" open={t.id === at || (!at && i === 0) || undefined}>
            <summary>{t.title}</summary>
            <div className="topic-body">{t.body}</div>
          </details>
        ))}
        <button type="button" className="btn small" id="tour-again" onClick={onTour}>Take the tour again</button>
        <p className="note guide-version">{appInfoLine(APP_INFO)}</p>
      </div>
    </aside>
  );
}

// ---- The first-visit tour ----

const STEPS = [
  { target: '#step-query', title: 'The TFS query', text: 'Pick the saved query whose work items you compare. Its columns are the fields compared.' },
  { target: '#step-file', title: 'The customer file', text: 'Add the VCRM the customer sent. It is read in this browser.' },
  { target: '#ai-chip', title: 'AI', text: 'AI settings: the model and your Open WebUI key. AI reads only a layout this project has not seen, from the top rows of the sheet.' },
  { target: '#compare-bar', title: 'Compare', text: 'Always says the next step. Nothing in TFS changes until you choose Update and confirm.' },
  { target: '#help-button', title: 'Help', text: 'The guide for the screen you are on, any time. The small i marks open the matching topic.' },
];

export function Tour({ onEnd }: { onEnd: () => void }) {
  // Only the steps whose part is on the page (no AI chip where the server has no AI). Read once the page around the tour
  // is on screen: started from Results, the setup appears in the same update, so reading during render would miss it.
  const [steps, setSteps] = useState<typeof STEPS | null>(null);
  useLayoutEffect(() => setSteps(STEPS.filter((s) => document.querySelector(s.target))), []);
  const [i, setI] = useState(0);
  const [rect, setRect] = useState<DOMRect | null>(null);
  const card = useRef<HTMLDivElement>(null);
  const step = steps?.[i];
  const end = () => {
    markTourSeen();
    onEnd();
  };
  useLayoutEffect(() => {
    if (!step) return;
    const el = document.querySelector(step.target);
    el?.scrollIntoView({ block: 'nearest' });
    const place = () => setRect(el?.getBoundingClientRect() ?? null);
    place();
    card.current?.focus();
    addEventListener('resize', place);
    addEventListener('scroll', place, true);
    return () => {
      removeEventListener('resize', place);
      removeEventListener('scroll', place, true);
    };
  }, [step]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && end();
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  });
  if (!step) return null;
  const below = rect ? rect.bottom + 12 + 190 < innerHeight : true;
  const top = rect ? (below ? rect.bottom + 12 : Math.max(12, rect.top - 12 - 190)) : 120;
  const left = rect ? Math.max(12, Math.min(rect.left, innerWidth - 372)) : 12;
  return (
    <div className="tour">
      {rect && <div className="tour-ring" style={{ top: rect.top - 6, left: rect.left - 6, width: rect.width + 12, height: rect.height + 12 }} aria-hidden="true" />}
      <div ref={card} className="tour-card" role="dialog" aria-modal="false" aria-labelledby="tour-title" aria-describedby="tour-text" tabIndex={-1} style={{ top, left }}>
        <h2 id="tour-title">{i + 1} of {steps!.length} · {step.title}</h2>
        <p id="tour-text">{step.text}</p>
        <div className="inline">
          <button type="button" className="btn small" onClick={end}>Skip the tour</button>
          <span className="spacer" />
          {i > 0 && <button type="button" className="btn small" onClick={() => setI(i - 1)}>Back</button>}
          <button type="button" className="btn small primary" onClick={() => (i + 1 < steps!.length ? setI(i + 1) : end())}>{i + 1 < steps!.length ? 'Next' : 'Done'}</button>
        </div>
      </div>
    </div>
  );
}
