# G-009: The workspace, increment 1 (setup and the Two-sided ledger)

| Field | Value |
|---|---|
| Deliverable | `web/src/workspace/`: the first product screen. Setup in four cards (TFS query, customer file, columns, values) and the Two-sided ledger, wired to the real pipeline: sheet reading, column pairing, TFS retrieval, the comparison. Default view of the extension and standalone; the probe stays at `#probe`. |
| Date | 2026-12-06 |
| anti-slop version | 4.0.2 (`80ff9f6`), mode during (DEC-021) |
| Direction | DESIGN.md "Chosen direction": the ledger (DEC-077), palette P1 (DEC-076), ENERGY 4 / MOTION 3, inside ADO without a product bar (DEC-074), headless (DEC-078) |
| Design Read | Reading this as: a dense reconciliation workspace for internal engineering PMs, in a distinct-instrument style with its own character inside Azure DevOps, dial ENERGY 4 / RHYTHM 2 / MOTION 3 |
| Data | The fixtures (`fixtures/`), through the stub ADO and the relay in standalone mode |
| Evidence | `evidence/G-009/`: `click-through.txt` (25 checks, all PASS), screenshots. Script: `tools/e2e/workspace-fixture.cjs` |
| **Result** | **PASS** |

## What the run proves

- **Suggestions:**
  - The header row under the title banner (row 3).
  - The Customer ID column ("Req ID").
  - Four column pairs by name, with "Requirement" left for the PM.
  - The codes that need a dictionary pair, with row counts.
- **The ledger:** every one of the 30 Customer IDs in its intended status. The tab counts, the run note for the work item without a Customer ID, the hidden-row mark and the word diff are all right.
- **Keyboard:**
  - Arrows and j/k move between rows; Enter opens the inspector and Escape returns; `/` focuses search.
  - The filter shows only its status.
  - "Change setup" keeps every choice.

## Hard Gate

| Rule | Result | Evidence |
|---|---|---|
| R-02 Em dashes | PASS | grep over `web/src/workspace`: none |
| R-03 Overflow | PASS | 0 px at 1,024 and 1,440 in both themes; stacks below 1,024 |
| R-17 Statistics | PASS | All numbers come from the run |
| R-23 Assets | PASS | None created; the font is OFL-1.1, bundled |
| R-24 Navigation | PASS | None; the probe is reachable only by `#probe` |
| R-25 Contrast | PASS | Palette P1 by the DEC-075 rules (all pairs checked in G-008); axe color-contrast 0 in setup and the ledger, light and dark |
| R-26 Controls | PASS | Every control works in the click-through: Read the query, file, sheet, header row, ID column, pairs, values, Compare, Change setup, tabs, search, separator |
| R-27 States | PASS | Not compared yet; reading the query; query and file errors as alerts; empty filter result with a way back; incomplete run banner (covered by the core tests and G-004); run notes |
| R-32 Keyboard | PASS | As listed above |
| R-34 Themes | PASS | `ledger-light-1440.png`, `ledger-dark-1440.png`, `ledger-*-1024.png` |
| R-35 Click-through | PASS | `click-through.txt` |
| R-36 Claims | PASS | Values card says pairs last for the session |
| R-38 Fake content | PASS | Fixture data, labeled "example data" in its generator and README |
| R-39 axe, names, landmarks | PASS | 0 violations in 4 runs. The first run found the setup view without a `main` landmark and a top-level heading; both added |
| R-40 Performance claims | PASS | None made |

## Not in this increment

- Saving dictionaries and settings (DIC-2/3/4, OUT-3).
- Inline pairing from the inspector (DEC-037).
- The Excel report (OUT-2).
- Customer ID field ranking by data (only the candidates among the query's columns).
- Multi-row headers.
- Inside the real ADO frame: not run here (needs the installed extension; V-002, V-003).
