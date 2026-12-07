# G-010: Mockup M04, three polished options for the whole flow

| Field | Value |
|---|---|
| Deliverable | `prototypes/m04/` (`?o=clean|console|report&s=setup|results`): setup and results in three options, on the fixtures through the product's own model (`web/src/workspace/model.ts`) and the shared core. Made because the owner found the first screen (G-009) bad overall, and its setup view had never been designed. |
| Date | 2026-12-07 |
| Direction | The ledger and palette P1 kept (DEC-076, DEC-077); per option: 1 Manrope, 2 IBM Plex Sans, 3 Source Serif 4 headings (all OFL-1.1, bundled) |
| Evidence | `evidence/G-010/sweep.txt` (20 runs: 5 screens × light and dark × 1,440 and 1,024 px), screenshots |
| **Result** | **PASS** |

| Check | Result | Evidence |
|---|---|---|
| R-39 / R-25 axe | PASS | 0 violations on every screen in both themes. The first sweep found an empty table header in option 1's pair table; it now has hidden text |
| R-03 Overflow | PASS | 0 px in all 20 runs |
| R-32 Keyboard | PASS | Arrows and j/k move and Enter opens the inspector, in every results screen |
| R-26 Inert controls | PASS | Mockup-only values (the query path, the file, the sentence tokens) are shown as plain text, not as controls that do nothing |
| R-25 Contrast | PASS | Palette P1 pairs checked in G-008; the new warning callout text is 11.09:1 |
| No console errors | PASS | All 20 runs |

Found and fixed while building: a class name shared by option 1's number cards and option 2's side-panel rows, a white band under short pages, and exception pair marks drawn filled instead of hollow.
