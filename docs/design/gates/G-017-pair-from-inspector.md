# G-017: Add a dictionary pair from the inspector

| Field | Value |
|---|---|
| Deliverable | Task 9 (nice to have): on an exception for a value the dictionary does not cover, the inspector offers "Pair <value> in <field> with [TFS value]" and "Add pair and compare again". The comparison runs again with the pair, keeping the filter and selection, and the setup is saved as on Compare. Also: exception text names fields by their names, and a successful save is a short line under the beam instead of a full-width notice. |
| Date | 2026-12-07 |
| anti-slop version | 4.0.2 (`80ff9f6`), mode during (DEC-021) |
| Direction | DESIGN.md "Chosen direction" (unchanged) |
| Data | The fixtures, through the stub ADO and the relay in standalone mode |
| Evidence | `evidence/G-017/`: `click-through.txt` (42 checks, all PASS), `inspector-pair-value-1280.png`, screenshots |
| **Result** | **PASS** |

## Proof

- **Browser:** on FAL-4.1 the exception reads "…for Verification Method." Pairing Sim with Test and clicking "Add pair and compare again" turns FAL-4.1 into Matches: Exception 4 → 3, Matches 16 → 17.
- **Unit test:** exception text uses the field's name, and its field reference is kept.
- **Found and fixed:** the "Setup saved" notice was a full-width callout that pushed the ledger down 47 px on every run. It is now a status line in the summary bar (first row back at 218 px). Conflicts and failures stay full callouts.

## Hard Gate

| Rule | Result | Evidence |
|---|---|---|
| R-02 Em dashes | PASS | None in UI text |
| R-03 Overflow | PASS | 0 px at 1,024 and 1,440, both themes |
| R-25 Contrast | PASS | Existing tokens; axe 0 violations |
| R-26 Controls | PASS | The add button is disabled until a TFS value is chosen; it works in the click-through |
| R-27 States | PASS | A field with no known TFS values offers no pairing (nothing to choose from) |
| R-32 Keyboard | PASS | Native label, select and button |
| R-39 axe | PASS | 0 violations in 4 runs |
