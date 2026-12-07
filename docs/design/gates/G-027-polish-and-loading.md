# G-027: Smoother motion and loading indicators (`?fx=1`)

| Field | Value |
|---|---|
| Deliverable | The owner's request (2026-12-07): "a polish run for the UI and animations to make them smoother", and "loading animations where it's relevant, either spinners, skeletons etc.". Built into the interaction preview (`?fx=1`, G-026) under the approved plan: A, smoother motion (measured first); B, loading indicators. |
| Date | 2026-12-07 |
| Direction | DESIGN.md MOTION 3; rows never animate; reduced motion turns motion off. Timing: Carbon's productive tokens (`web/src/fx/motion.ts`, mirrored as `--fx-t1`…`--fx-t5` in `workspace.css`), as the original plan set. Loading rules from primary sources (below) |
| Evidence | `evidence/G-027/`: `polish-walkthrough-dark.webm` (the full flow), `measure-after-fx-on.txt` and `measure-after-fx-off.txt`, the loaders on screen (`light-1-connect`, `light-2-workspace-loading`, `light-3b-read-progress`, `dark-5-reread`, `dark-6-skeleton`), `e2e-fx-off.txt` |
| **Result** | **PASS** (a preview for the owner's approval) |

## A. Smoother motion: measured before and after

Every transition was measured with the CPU slowed 4× and 150 ms of network latency (frame gaps, long tasks over 50 ms, layout shift). "Off" is the same build without the preview.

| Transition | Before (preview on) | After (preview on) | Preview off | What changed |
|---|---|---|---|---|
| Scrolling the results | 8 stutters in 12 steps, 55–80 ms tasks | **0 stutters, no long tasks** | 0 stutters (after the fix) | The virtualized ledger is its own memoized component with memoized rows; scrolling no longer re-renders the summary, filters and inspector (this also fixed it with the preview off) |
| Change setup → setup page | 391 ms | **110 ms** | 102 ms | The new page fades in at once; it no longer waits for the old one to leave |
| Compare → results | 592 ms, tasks 146/99/128 ms | **304 ms**, tasks 240/53 ms | 316 ms, 261 ms | Same page change; the filter glide no longer uses Motion's shared layout (its first-paint measuring cost 75 ms); the beam grows by a CSS transition |
| Dropping the Excel file | 165 ms task | **75 ms task** | 68–72 ms | The step animation no longer measures layout (a CSS check-in of the mark instead) |
| Opening a project | 113 ms task | **82 ms task** | 75–101 ms | Same |
| Selecting rows ×3 | tasks 82/70/69 ms | **one 50 ms task** | none | The inspector's field entrance is capped at about 85 ms in total and skipped when it opens again within 300 ms (arrow keys) |

**Also:** one timing set replaces about eight ad-hoc durations and easings, and exits are faster than entrances. Motion runs on its smaller feature set (`domAnimation`) now that nothing uses shared layout.

**Not changed:**
- **Read the query:** a layout shift of 0.03 remains when its result appears below the field. New content arriving under the user's action is expected, and the shift is well under the 0.1 "good" line.
- **Compare:** the main 240 ms task is the comparison itself (`text.js` normalisation), so it is the same with the preview off.

## B. Loading indicators

**Rules, from primary sources:**
- **Indicators by wait time:** NN/g says an indicator is needed from about 1 s, that a looped animation suits 2–10 s, and a percent-done bar 10 s and more. It also says a flash under 1 s annoys. Material 3: no indicator under about 200 ms, a loading indicator from 200 ms to 5 s, and a progress indicator beyond that.
- **Skeletons:** Carbon uses them only on a page's first load, for containers and data, and never for dropdown items. NN/g: for full-page loads under 10 s.
- **This project's thresholds:**
  - An indicator shows after 300 ms (`useShownBusy`), between the two sources' limits, and stays at least 500 ms so it never blinks.
  - Work that runs on the page's own thread (parsing a large workbook, a large comparison) shows its indicator first and lets it paint, because the work itself would hold back a timer.

| Wait | Indicator | Checked on screen |
|---|---|---|
| App start / restoring the sign-in | Skeleton of the bar, title and four steps, with "Signing you in…" | PASS (light and dark) |
| Connect | Spinner in the button, "Connecting…" | PASS |
| Opening a project | Spinners on the query list field, the Customer ID field check, and a new "Loading the saved setup for …" line (it showed nothing before) | PASS |
| Read the query | Spinner in the button, then "Reading 0 of 247 work items…", counting up per batch of 200, from the new `onProgress` of `retrieveQuery` | PASS |
| Excel file | "Reading orion.xlsx…" with a spinner in the drop zone (after 300 ms, or at once over 512 KB) | Not caught: the test files read in under 300 ms |
| Compare | "Comparing…" with a spinner, for more than 1,000 rows and items | Not caught: the test data has 498 |
| Re-reading TFS after an update | Spinner in the notice and a thin moving bar along the top of the results; the rows stay readable | PASS |
| Update | The existing progress bar, now filling smoothly | PASS |
| AI study | Spinner beside the stage and elapsed time; Cancel stays | Not shown in this run (no key entered) |

Every indicator sits beside text that says what is happening. Spinners and bars move by transform only, so they keep moving while the page computes.

## Checks

| Check | Result |
|---|---|
| axe with the preview on: results, update confirmation | 0 violations each |
| Console errors through the whole flow | none |
| Reduced motion: numbers at once, no hover transform, spinner, bar and shimmer hidden (text stays) | PASS |
| e2e with the preview off | 69/69 |
| Web unit tests (one new: `retrieveQuery` reports progress), type check, lint | 125 passed, clean, clean |

## Notes on the rules

- **R-27 (states):** loading is now visible and announced for every wait over 300 ms; the saved-setup load had none before.
- **R-39 / reduced motion:** spinners, bars and the skeleton shimmer are hidden under `prefers-reduced-motion: reduce`. The text beside them carries the state.
- **The skeleton's shimmer** is a placeholder for content that is coming, not decoration. It is used only on the first load, as Carbon and NN/g describe.
- **Measurements are from the Vite dev build.** A production build does less work per render, so the absolute numbers are pessimistic. The before-and-after comparisons hold, because both sides ran on the same build.
