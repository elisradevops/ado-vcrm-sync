# G-059: The details window as built, direction A of M17 (owner request, 2026-12-21)

| Field | Value |
|---|---|
| Deliverable | `web/src/workspace/`: `DetailsDialog.tsx` (header, needs attention, field list, update bar, focus, keys), `ComparePane.tsx`, `lineDiff.ts` (aligned line diff), `valueRows.ts` (one row per value of a choice field), `detailsRows.ts` (the rows of a field, following the core's verdict), `detailsParts.tsx` (parts shared with the panel, moved out of `Ledger.tsx`), the new `expand` icon (`icons/own/`), the `.details-dialog` block of `workspace.css`, the help topic "The details window". Opened by the expand button in the panel, a double-click on a row, or E on it. |
| Date | 2026-12-21 |
| anti-slop version | 4.0.2 (`80ff9f6`) |
| Mode | during |
| Direction | DESIGN.md complete; ENERGY 4 / RHYTHM 2 / MOTION 3 (DEC-073); no new motion |
| Design Read | Reading this as: a dense reconciliation workspace for internal engineering PMs, in a distinct-instrument style, dial ENERGY 4 / RHYTHM 2 / MOTION 3. |
| Themes, widths | light and dark; 1,600, 1,250, 1,000 and 512 px |
| Evidence | `evidence/G-059/`: `e2e-click-through.txt` (539 checks, 0 failed), `dd-<width>.png` for the six combinations |
| **Result** | **PASS** |

## What was checked

| Check | Result |
|---|---|
| The expand button, a double-click and E each open the window on the selected requirement | PASS |
| The pane shows Customer left, TFS right, line by line, the changed words marked on each side | PASS |
| Escape closes it; the focus returns to the expand button, or to the row after a double-click, or to the row now selected after stepping | PASS |
| For each of the six Differs rows, the fields the window marks as differing are exactly the ledger's changed-field chips | PASS |
| `[` and `]` step through the ledger's own list ("7 of 32"); N and P walk the differences and wrap | PASS |
| Hidden characters show spaces and line ends | PASS |
| Update opens the existing confirmation over the window; cancelling gives the focus back to the window's Update button | PASS |
| A TFS only requirement keeps its data (Hebrew, right to left) against hatched blanks, with no difference walk | PASS |
| It fits the window with its update bar in view and no sideways page scroll, at four widths and in both themes | PASS |
| axe (WCAG 2 A/AA, 2.1 AA, 2.2 AA, best practice): 0 violations in those six | PASS |
| The 511 earlier checks; one updated: the panel's icon-only controls are now four (copy, open in TFS, expand, close), DEC-095's exception recorded in DEC-110 | PASS |

Unit tests: `lineDiff` (11), `valueRows` (6), `detailsRows` (5), `DetailsDialog` (13), icon test; whole project: shared 200, relay 36, web 312.

## Hard Gate, Purpose-Gate, Liveliness, Craftsmanship

As G-056 and G-057, with these results for this deliverable: R-02 no em dashes in the new UI text; R-03 and R-34 and R-39 by the checks above; R-23 one new icon (`expand`, drawn on Fluent's 20 px grid, shown in M17 and accepted by the owner); R-26 every control acts; R-32 Tab order, N, P, [, ], Esc, and the focus moves to the title on open (a button's tooltip would cover it); R-25 only existing tokens, the removed and added word colours are the product's `--del-*` and `--add-*`.

## Decisions taken while building

- A field the comparison core calls equal never shows a difference in the window: texts that differ only in line breaks or formatting (N-4) are one "same after rules" row with its reason. The window cannot disagree with the ledger.
- A single line against a single line between two matches is one changed row whatever they share (a Title, a number); more lines pair by shared words.
- Stacked at 1,023 px and below the window fills the screen and the field list sits above the pane.
- No text editing in the window (DEC-084 stays the only write path).
