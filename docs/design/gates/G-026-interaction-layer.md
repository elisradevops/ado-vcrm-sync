# G-026: Interaction layer preview (`?fx=1`)

| Field | Value |
|---|---|
| Deliverable | The owner's request (2026-12-07): "hover effects, click feedback on relevant components, and ... a more fluid experience", built into the real app behind a preview switch (`?fx=1`, remembered per browser; `?fx=0` turns it off). Includes: buttons lift on hover and press on click; steps and the drop zone respond to hover; the filter's background glides between filters; ledger rows and field comparisons change color on hover (no movement); checkbox tick; the confirmation dialog rises; steps spring in when checked; the page cross-fades between setup and results; the file name pops in; summary numbers count up; the inspector's fields stagger in; quiet toasts for Export, setup saved and update done. |
| Date | 2026-12-07 |
| Direction | DESIGN.md MOTION 3, "expressive where it explains"; rows never animate (only color); reduced motion turns it off. `motion` 15.0.1, `LazyMotion` (`domMax`, strict) under `MotionConfig reducedMotion="user"` |
| Evidence | `evidence/G-026/`: `fx-walkthrough-dark.webm` (the full flow, 1,600 × 960: sign in, project, query, file, pairs, compare, filters, inspector, export, update, re-read), `after-update-dark.png`, `e2e-fx-off.txt` (69/69 with the switch off) |
| **Result** | **PASS** (a preview for the owner's approval) |

## Checks

| Check | Result |
|---|---|
| axe, results with fx on | 0 violations |
| axe, update confirmation with fx on | 0 violations (after the fix below) |
| Console errors through the whole flow | none |
| Reduced motion: numbers show their final value at once | PASS |
| Reduced motion: no hover lift or press transform | PASS (after the fix below) |
| e2e with fx off | 69/69, twice |
| Web unit tests, type check, lint | 124 passed, clean, clean |

## Found and fixed during the gate

- **R-32, scrollable-region-focusable:** the confirmation list and the update result lists scroll once long, but could not be reached by keyboard. They are now focusable and named ("Work items to update", "Work items not updated", "Updated work items"), with the existing focus ring.
- **R-39, motion under reduced motion:** the global rule removed transitions but a hover still offset buttons by 1 px. The fx lift and press transforms are now off under `prefers-reduced-motion: reduce`; row positioning transforms (virtualization) are untouched.
- **e2e race (test only):** the "after sign out, a reload asks to sign in" check counted the token field before the app finished checking for a stored session. It now waits for the field.

## Notes on the rules

- **Toasts only echo a success already visible inline** (export downloaded, setup saved, update results callout). Errors stay inline and persistent, never in a toast.
- **The button shadow on hover** is an elevation cue for the pressed/lifted state only (R-12), not a resting shadow.
- **Count-up numbers** were dropped in the original plan's research; they came back as an M06 motion item, after the owner asked for more life, and stay a preview until the owner approves this layer. They run 0.6 s once per change, and show at once under reduced motion.
