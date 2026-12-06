# G-005: Prototype B, Fluent UI React v9 with the virtualized DataGrid

| Field | Value |
|---|---|
| Deliverable | `prototypes/b/`: library prototype B for PF-07 and DEC-P08. Same M02 slice, data and checks as prototype A (G-004), built the Fluent way: Fluent's DataGrid with `@fluentui-contrib/react-data-grid-react-window`, its selection, ToggleButton, SearchBox, MessageBar and ProgressBar. Throwaway after the library choice. |
| Date | 2026-12-06 |
| anti-slop version | 4.0.2 (`80ff9f6`), mode during (DEC-021) |
| Direction | As G-004 |
| Design Read | As G-004 |
| Themes checked | light and dark (Fluent's web themes; the host theme waits for V-003) |
| Widths checked | 1,024 and 1,440 px; 900 px for the stacked layout |
| Evidence | `evidence/G-005/`: `click-through.txt`, screenshots. Script: `prototypes/gate.cjs b` |
| **Result** | **FAIL** (not delivered; recorded as evidence for the library choice) |

## Failures

| Rule | Result | Evidence |
|---|---|---|
| R-39 / R-25 axe | **FAIL** | `aria-hidden-focus` (70–72 nodes) in the workspace and incomplete states: Fluent's focus manager (tabster) inserts hidden, focusable placeholder elements in `composite` focus mode. They come from inside Fluent; our code can't remove them. |
| R-32 Keyboard | **FAIL** | Enter on a row is taken by Fluent's row focus group, so "Enter opens the inspector" doesn't work, even with a capture-phase handler. Tab enters the grid on a row's radio button rather than the row. |
| R-03 / R-34 at the minimum width | **FAIL** | At 1,024 px with pinned columns, header cells no longer line up with body cells (`light-1024.png`): the Fluent header and the virtualized body size columns separately. Page overflow itself is 0 px. |

## What passed

- **Themes and widths:** no page overflow at 1,024 or 1,440 px in either theme.
- **States and controls:** loading, error and empty states; filters keep the selection; the incomplete run marks every Customer only row as provisional; the separator; the stacked layout below 1,024 px; no console errors.
- **axe in the loading and error states:** 0 violations, since the grid isn't shown there.
- **Arrow and j/k navigation:** works, including past the rendered rows.
- **Search focus indicator:** visible as Fluent's underline (`state` screenshots). The script detects only an outline, so it reported this item as a failure; judged visible by hand.
- **Performance:** first rows about 200 ms after navigation; scrolling 2,000 rows has a median frame of 16.7 ms and no frame over 50 ms. This is the same as A, so performance doesn't separate the two.

## Workarounds needed to get this far (cost of the Fluent route)

1. **A stable row renderer (`useCallback`).** Otherwise every selection change remounted all rows and dropped keyboard focus.
2. **Clicking a row focuses it.** Fluent leaves focus on the page body.
3. **A label for Fluent's automatic single-selection radio,** which axe flagged (35 nodes).
4. **Pointer cursor overrides.** Fluent v9 buttons and rows use the default cursor (R-39).
5. **The automatic selection column is pinned too,** with every sticky offset moved, to keep the ID and title pinned.
6. **The cell truncation rule.** Fluent cells wrap by default.
7. **`focusMode="composite"` instead of `row_unstable`.** The row mode attached no arrow navigation and made every row and radio a Tab stop. `composite` then brought the axe and Enter failures above.

**Not built:** the same gaps as A (export, history, the Exceptions tab). Fluent does have column resizing built in.
