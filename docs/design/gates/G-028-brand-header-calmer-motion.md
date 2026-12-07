# G-028: Brand header (mark A) and calmer motion

| Field | Value |
|---|---|
| Deliverable | The owner's two issues (2026-12-07). (1) "The header design didn't change as I asked": the M06 header is built with the owner's pick, mark **A, two halves**. (2) "Some of the animations are playing too quickly … jumpy and laggy": the approved plan, i.e. calmer timing, steps that ease to their new height, and an inspector that cross-fades as a whole. |
| Date | 2026-12-07 |
| Direction | DESIGN.md; M06 (G-025) for the header; MOTION 3 with reduced motion turning motion off. The header is the default (not behind the preview); the motion stays behind `?fx=1` |
| Evidence | `evidence/G-028/`: `calm-walkthrough-dark.webm`, `light-header.png`, `dark-header.png`, `dark-menu.png` (account menu open), `light-header-1024.png`, `measure-fx-on.txt`, `e2e-fx-off.txt` (70/70) |
| **Result** | **PASS** |

## 1. Header (mark A)

- **Standalone:** a product header.
  - It shows the mark and the wordmark "VCRM **Sync**", the collection as a quiet chip, the project picker, and "Signed in · 30 days" (or "Signed in for this tab" where the browser cannot keep it).
  - An avatar with the user's initials opens the **account menu**: name, collection, Theme, Sign out. The menu is the native popover, so Escape and a click outside close it and focus returns to the avatar.
  - The two-segment rule under the header is the pairing motif (customer half, TFS half), the same as M06.
- **Inside ADO:** a slim title row (mark, "VCRM Sync", a one-line purpose) under ADO's own header (DEC-074).
- **Sign-in page:** the mark and wordmark replace the small "VCRM Sync · standalone" line.
- **Favicon and extension icon** (`web/public/favicon.svg`, which `vss-extension.json` uses as both): mark A in fixed palette colors.
- `web/src/brand/BrandMark.tsx` draws the mark from palette tokens, with fixed fallbacks outside the workspace.

| Check | Result |
|---|---|
| axe with the account menu open, light and dark | 0 violations each |
| Escape closes the menu; focus back on the avatar | PASS (both themes) |
| 1,024 px | Fits on one line; under 900 px "Signed in" hides, under 720 px the collection chip hides |
| e2e (new check: the account menu opens from the header; Sign out goes through it) | 70/70 |

## 2. Calmer motion

**Timing** (`fx/motion.ts` and the CSS variables), before → after:

| Use | Before | After |
|---|---|---|
| Press | 70 ms | 100 ms |
| Hover, color | 110 ms | 180 ms |
| Small fades, exits | 150 ms | 220 ms |
| Entrances, size changes, page switch | 240 ms | 340 ms |
| Beam, progress fill | 400 ms | 450 ms |
| Count-up | 600 ms | 800 ms |
| Entrance easing | `cubic-bezier(0, 0, .38, .9)` | `cubic-bezier(.22, 1, .36, 1)`, a softer deceleration |

**Continuity:**
- When a step's content grows or shrinks (query read, file chosen, columns paired, values), the step eases to its new height over 340 ms, and the steps below slide instead of jumping. The check measured 15 frames of growth.
  - The step clips its content only while it moves, so the query list is never cut off.
  - It is off under reduced motion.
- New content inside a step, and notices above the results, fade in.
- The inspector cross-fades as a whole on each selection, replacing the per-field sequence. Moving fast with the arrow keys still shows it at once.
- The animations hold only their start state (`backwards` fill), so a finished entrance never cancels a hover lift.

**Smoothness (CPU 4×, 150 ms latency):**
- No stutters while reading the query, filtering, selecting rows or scrolling.
- Compare → results: 322 ms.
- Change setup: 114 ms.
- The layout-shift score while reading the query is 0.068, up from 0.03. The steps now slide over 340 ms instead of jumping once, and the browser counts each frame of a layout move. It is still under 0.1 ("good").

| Check | Result |
|---|---|
| axe with the preview on: results, update confirmation | 0 violations each |
| Console errors through the whole flow | none |
| Reduced motion: numbers at once, no hover transform, loaders' moving parts hidden | PASS |
| Web unit tests, type check, lint | 125 passed, clean, clean |

## Notes on the rules

- **R-23 (assets):** the mark is the owner's explicit pick (A). The avatar shows the user's initials from the ADO profile name, not an image.
- **R-31:** the header's two-segment rule carries the product's pairing idea; it is not a decorative stripe.
- **Not verified:**
  - The title row inside a real ADO frame (no ADO host here).
  - How ADO Server shows an SVG extension icon, which stays as configured before.
