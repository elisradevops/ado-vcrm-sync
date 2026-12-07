// When a wait gets an indicator (polish B). Waits shorter than 300 ms get none:
// NN/g's response-time limits and Material 3 (none under about 200 ms, a
// loading indicator from 200 ms to 5 s) agree that a flash of a spinner only
// distracts. Once shown, it stays at least 500 ms so it never blinks.
import { useEffect, useRef, useState } from 'react';
import { FX } from './flag';

export const SHOW_AFTER_MS = 300;
export const SHOW_AT_LEAST_MS = 500;

/** Whether the indicator for `busy` is showing (always false outside the preview). */
export function useShownBusy(busy: boolean): boolean {
  const [shown, setShown] = useState(false);
  const since = useRef(0);
  useEffect(() => {
    if (busy && !shown) {
      const t = setTimeout(() => {
        since.current = performance.now();
        setShown(true);
      }, SHOW_AFTER_MS);
      return () => clearTimeout(t);
    }
    if (!busy && shown) {
      const t = setTimeout(() => setShown(false), Math.max(0, SHOW_AT_LEAST_MS - (performance.now() - since.current)));
      return () => clearTimeout(t);
    }
  }, [busy, shown]);
  return FX && shown;
}
