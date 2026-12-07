// The interaction layer preview (owner, 2026-12-07: "hover effects, click
// feedback ... a more fluid experience"). Behind a preview switch until the
// owner approves it: `?fx=1` in the URL (remembered in this browser; `?fx=0`
// turns it off). Motion uses the `motion` package; reduced motion turns all of
// it off (MotionConfig "user" plus checks for the imperative parts). Ledger
// rows never move (DESIGN.md): their hover is a color change only.
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { FX } from './flag';
import { ToastContext } from './toast';
import { EASE, T } from './motion';
import { AnimatePresence, LazyMotion, MotionConfig, animate, domAnimation, m, useMotionValue, useReducedMotion, useTransform } from 'motion/react';

/** Motion for the whole app: lazy features, reduced motion respected. A no-op wrapper when the preview is off. */
export function MotionRoot({ children }: { children: ReactNode }) {
  if (!FX) return <>{children}</>;
  return (
    <LazyMotion features={domAnimation} strict>
      <MotionConfig reducedMotion="user" transition={{ duration: T.mod1, ease: EASE.standard }}>
        {children}
      </MotionConfig>
    </LazyMotion>
  );
}

/** A number that runs up to its value when it first shows or changes (the summary). */
export function Count({ value, format = (n: number) => n.toLocaleString('en-US') }: { value: number; format?: (n: number) => string }) {
  const reduce = useReducedMotion();
  const v = useMotionValue(FX && !reduce ? 0 : value);
  const text = useTransform(v, (x) => format(Math.round(x)));
  useEffect(() => {
    if (!FX || reduce) return v.set(value);
    const c = animate(v, value, { duration: T.count, ease: EASE.enter });
    return () => c.stop();
  }, [value, reduce, v]);
  if (!FX) return <>{format(value)}</>;
  return <m.span>{text}</m.span>;
}

interface Toast {
  id: number;
  text: string;
}

/** Quiet confirmations (export done, setup saved, update done). Errors stay inline, never in a toast. */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const next = useRef(0);
  const show = useCallback((text: string) => {
    if (!FX) return;
    const id = ++next.current;
    setToasts((t) => [...t.slice(-2), { id, text }]);
    window.setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 3200);
  }, []);
  return (
    <ToastContext.Provider value={show}>
      {children}
      {FX && (
        <div className="fx-toasts" role="status" aria-live="polite">
          <AnimatePresence initial={false}>
            {toasts.map((t) => (
              <m.div key={t.id} className="fx-toast" initial={{ opacity: 0, y: 12, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1, transition: { duration: T.mod2, ease: EASE.enter } }} exit={{ opacity: 0, y: 6, transition: { duration: T.mod1, ease: EASE.exit } }}>
                <b aria-hidden="true">✓</b> {t.text}
              </m.div>
            ))}
          </AnimatePresence>
        </div>
      )}
    </ToastContext.Provider>
  );
}
