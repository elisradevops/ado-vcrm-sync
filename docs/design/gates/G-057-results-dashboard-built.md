# G-057: The results dashboard as built, direction A of M16 (owner finding 2, 2026-12-21)

| Field | Value |
|---|---|
| Deliverable | The product's results screen: `web/src/workspace/TopBar.tsx` (the bar, the counts popover, the accounting moved from `Ledger.tsx`), `web/src/workspace/columns.tsx` (column widths, their borders, storage), the ledger header and grid in `Ledger.tsx`, and the new rules at the end of `workspace.css` (the bar, the borders, the tooltip fix). Picked from M16 (G-056): **A, one bar**. |
| Date | 2026-12-21 |
| anti-slop version | 4.0.2 (`80ff9f6`) |
| Mode | during |
| Direction | DESIGN.md complete; ENERGY 4 / RHYTHM 2 / MOTION 3 (DEC-073); no new motion |
| Design Read | Reading this as: a dense reconciliation workspace for internal engineering PMs, in a distinct-instrument style, dial ENERGY 4 / RHYTHM 2 / MOTION 3. |
| Themes checked | light and dark |
| Widths checked | 1,600, 1,250, 1,000 and 512 px in light; 1,600 and 1,250 px in dark; 1,440 px for the behaviour checks |
| Evidence | `evidence/G-057/`: `e2e-click-through.txt` (511 checks, 0 failed), `owner-b-<width>.png` for the six combinations above |
| **Result** | **PASS** |

## What was checked (from `e2e-click-through.txt`)

| Check | Result |
|---|---|
| The bar is at most 120 px tall and the table starts at or above y = 260 (1,440 x 900); before: the table started near y = 520 | PASS |
| Five actions, each an icon button with its name; a tooltip shows the name on hover | PASS |
| The info button opens the accounting with the file name and the query path; one Escape closes it and returns the focus | PASS |
| Dragging a border by 100 px widens the column by 100 px, header and rows alike; arrow keys move 16 px | PASS |
| The width is kept in this browser; Reset gives the defaults back and turns itself off | PASS |
| No sideways page scroll at 1,600 / 1,250 / 1,000 / 512 px (light) and 1,600 / 1,250 px (dark) | PASS |
| axe (WCAG 2 A/AA, 2.1 AA, 2.2 AA): 0 violations in those six | PASS |
| The 490 earlier checks, updated where they named a replaced control (the All chip, the text buttons, the counts line, the summary box) | PASS |

Unit tests: `columns.test.tsx` (7: defaults, clamping, saved and broken storage, template, persistence, reset, refused storage, the border's keyboard model). Whole project: shared 200, relay 36, web 277.

## Where it differs from the mockup, on purpose

- The search keeps its visible label "ID or title" (VCD-06); M16 had only a placeholder.
- The file name and query path are in the counts popover (full text), as in M16 they were not on screen at all. This replaces VCD-05's "on screen in full" with "one click away, in full"; the owner's pick of A accepts it (DEC-109).
- The run notes ("1 work item in the query has no Customer ID …") and the incomplete-run warning stay as their own lines under the bar, as in 0.1.2; M16 folded them into one line.

## Hard Gate, Purpose-Gate, Liveliness, Craftsmanship

Same as G-056 (the mockup), with these product-specific results: R-02 no em dashes in the new UI text (`grep -c "—"` on `TopBar.tsx` and `columns.tsx`: 0 and 0); R-03 and R-32 and R-34 and R-39 by the checks above; R-23 no new icon (the set already had `arrow_download`, `arrow_sync`, `vcrm-file`, `edit`, `arrow_undo`, `info`, `filter`, `search`, `save`, `side-customer`, `side-tfs`); R-26 every control acts (export, update, new comparison, change setup, reset, chips, search, field filter, info, borders).

## Fixes found while building

- Tooltips took room while hidden, so one near the window's right edge made the page scroll sideways at narrow widths: they now take none until hovered or focused (`workspace.css`, the last block).
- At 1,000 px the counts info button wrapped away from its text and the actions sat at the left of their own line: the counts and their button are one group, and the actions and filters go to the right edge when they wrap.
- Tests, not product: the zoom check now blurs the focused button before it shrinks the window (a tooltip placed at the wide size is re-placed on the next hover or focus).
