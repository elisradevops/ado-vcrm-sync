# G-011: The workspace rebuilt in the Clean look

| Field | Value |
|---|---|
| Deliverable | `web/src/workspace/` rebuilt to M04 option 1, Clean (DEC-080): setup as one column of four steps with a file drop zone, column and value pair tables with examples, and a sticky Compare bar; results with a strip of key numbers over the beam, notices as callouts, segmented filters, the ledger with status pills and changed-field chips, and the resizable inspector with differing fields first and the others folded. Manrope replaces Source Serif 4. |
| Date | 2026-12-07 |
| anti-slop version | 4.0.2 (`80ff9f6`), mode during (DEC-021) |
| Direction | DESIGN.md "Chosen direction": Look Clean (DEC-080), the ledger (DEC-077), palette P1 (DEC-076), ENERGY 4 / MOTION 3, inside ADO without a product bar (DEC-074), headless (DEC-078) |
| Design Read | Reading this as: a dense reconciliation workspace for internal engineering PMs, in a distinct-instrument style with its own character inside Azure DevOps, dial ENERGY 4 / RHYTHM 2 / MOTION 3 |
| Data | The fixtures (`fixtures/`), through the stub ADO and the relay in standalone mode |
| Evidence | `evidence/G-011/`: `click-through.txt` (26 checks, all PASS), screenshots. Script: `tools/e2e/workspace-fixture.cjs` |
| **Result** | **PASS** |

## What the run proves

- Everything G-009 proved still holds on the new screen: the suggestions (header row 3, "Req ID", four pairs by name, the codes that need a pair with row counts), all 30 Customer IDs in their intended status, the counts, the run note, the hidden-row mark, the word diff, the keyboard model, and "Change setup" keeping every choice.
- New: a key number filters the ledger (TFS only: the tile and the segmented filter both pressed, only TFS only rows shown).

## Found and fixed during the gate

- At 1,024 px the key-number strip wrapped into three rows with a full-width "Change setup": now one row of six tiles, with the beam and the button below.
- "(no Customer ID)" was cut without an ellipsis: the ID column is wider and truncates with an ellipsis and a tooltip.
- Value selects stretched across the card: capped at 300 px, first column fixed at 30%.
- Copy: "Rows with it will show" is now "Rows that use it/them will show".
- Below 1,280 px the inspector opens at 340 px instead of 400 px. The ledger then scrolls sideways inside its panel; the page does not.

## Hard Gate

| Rule | Result | Evidence |
|---|---|---|
| R-02 Em dashes | PASS | grep over `web/src/workspace`: none |
| R-03 Overflow | PASS | 0 px at 1,024 and 1,440 in both themes; the inspector stacks below 1,024 |
| R-17 Statistics | PASS | All numbers come from the run |
| R-23 Assets | PASS | None created; Manrope is OFL-1.1, bundled (`@fontsource/manrope` 5.3.2) |
| R-24 Navigation | PASS | None; the probe is reachable only by `#probe` |
| R-25 Contrast | PASS | Palette P1 by the DEC-075 rules (pairs checked in G-008); axe color-contrast 0 in setup (empty and filled) and the ledger, light and dark |
| R-26 Controls | PASS | Every control works in the click-through: Read the query, the drop zone's file input, sheet, header row, ID column, pairs, values, Compare, key-number tiles, segmented filters, search, separator, Change setup. "Back to the results" returns without re-running |
| R-27 States | PASS | Steps show to-do, done and needs-attention; reading the query; query and file errors as alerts; the Compare bar says what is missing; empty filter result with a way back; incomplete run as a warning callout; run notes as info callouts |
| R-32 Keyboard | PASS | Arrows and j/k, Enter to the inspector, Escape back, `/` to search; the drop zone's input is focusable with a visible ring |
| R-34 Themes | PASS | `ledger-light-1440.png`, `ledger-dark-1440.png`, `ledger-*-1024.png` |
| R-35 Click-through | PASS | `click-through.txt` |
| R-36 Claims | PASS | "read in this browser and not uploaded anywhere": the workbook is read with `File.arrayBuffer()` and never sent; pairs "last for this session" |
| R-38 Fake content | PASS | Fixture data, labeled example data in its generator and README |
| R-39 axe, names, landmarks | PASS | 0 violations in 4 runs; one `main` and one `h1` per view; reduced motion turns off the beam and inspector motion |
| R-40 Performance claims | PASS | None made |

## Not in this increment

- Saving dictionaries and settings (DIC-2/3/4, OUT-3); inline pairing (DEC-037); the Excel report (OUT-2).
- Inside the real ADO frame: not run here (needs the installed extension; V-002, V-003).
- The e2e script still uses absolute paths to Playwright and axe (Low).
