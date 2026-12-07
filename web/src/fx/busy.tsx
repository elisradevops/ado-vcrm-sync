// Loading indicators (polish B). Each one sits next to text that says what is
// happening, so it works for screen readers and with reduced motion (which
// hides the moving part and keeps the text). Spinners and bars move with
// transforms only, so they keep moving while the page is busy computing.
import { FX } from './flag';

/** A small inline spinner, for a component that waits 0.3–10 s (a button, a field, a step). */
export function Spinner({ size = 14 }: { size?: number }) {
  if (!FX) return null;
  return <span className="fx-spin" style={{ width: size, height: size }} aria-hidden="true" />;
}

/** A thin moving bar along the top of a panel, for a wait whose length is not known. */
export function WorkingBar() {
  if (!FX) return null;
  return <span className="fx-working" aria-hidden="true"><span /></span>;
}

/**
 * The first load of the app (restoring the sign-in, finding the host): the
 * shape of the header and the setup steps, until the real page arrives.
 * Skeletons are for a page's first load only (Carbon, NN/g).
 */
export function ShellSkeleton({ label }: { label: string }) {
  if (!FX) return null;
  return (
    <div className="vcrm fx fx-skel-page" role="status" aria-label={label}>
      <div className="fx-skel-bar"><span className="fx-skel" style={{ width: 260 }} /><span className="fx-skel" style={{ width: 120 }} /><span className="fx-skel" style={{ width: 70, marginLeft: 'auto' }} /></div>
      <div className="steps">
        <div className="fx-skel-head"><span className="fx-skel" style={{ width: 300, height: 24 }} /><span className="fx-skel" style={{ width: '62%' }} /><p className="fx-skel-text">{label}…</p></div>
        <div className="fx-skel-steps">
          {[38, 55, 48, 60].map((w, i) => (
            <div key={i} className="fx-skel-step">
              <span className="fx-skel round" />
              <div><span className="fx-skel" style={{ width: 120, height: 14 }} /><span className="fx-skel" style={{ width: `${w}%` }} /></div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
