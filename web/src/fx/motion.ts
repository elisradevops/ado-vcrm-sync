// One timing set for the interaction layer, used by Motion here and mirrored
// as CSS variables (--fx-t1 … --fx-t5, --fx-std/in/out in workspace.css).
// Calmer than Carbon's productive set it started from (owner, 2026-12-07:
// "too quickly ... jumpy"): a press answers in 100 ms, hovers ease over
// 180 ms, entrances and size changes take 340 ms with a soft deceleration,
// exits are quicker than entrances. Springs are given by how long they look.
export const T = { fast1: 0.1, fast2: 0.18, mod1: 0.22, mod2: 0.34, slow1: 0.45, count: 0.8 } as const;
export const EASE = {
  standard: [0.4, 0, 0.2, 1],
  enter: [0.22, 1, 0.36, 1],
  exit: [0.4, 0, 1, 1],
} as const satisfies Record<string, [number, number, number, number]>;
export const SPRING = {
  pop: { type: 'spring', visualDuration: T.mod2, bounce: 0.25 },
} as const;
/** An entrance: content fades in, rising a few pixels. */
export const ENTER = { initial: { opacity: 0, y: 10 }, animate: { opacity: 1, y: 0 }, transition: { duration: T.mod2, ease: EASE.enter } } as const;

/** Resolves after the next paint, so a click's feedback shows before heavy work starts (also in a hidden tab). */
export function nextPaint(): Promise<void> {
  return new Promise((resolve) => {
    let done = false;
    const go = () => {
      if (!done) {
        done = true;
        resolve();
      }
    };
    requestAnimationFrame(() => setTimeout(go, 0));
    setTimeout(go, 50);
  });
}

let lastInspector = 0;
/** True when the inspector opens again within 300 ms (moving with the arrow keys): it then shows at once. */
export function quickSuccession(): boolean {
  const now = performance.now();
  const quick = now - lastInspector < 300;
  lastInspector = now;
  return quick;
}
