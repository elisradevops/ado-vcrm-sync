# G-015: Filter by changed field, export the filtered view

| Field | Value |
|---|---|
| Deliverable | Task "Filter results" (P2): a "Changed field" filter next to the status filters, combined with status and search; Export takes what the ledger shows ("Export N shown to Excel"), and the report's Summary names the filter and "N of M requirements". |
| Date | 2026-12-07 |
| anti-slop version | 4.0.2 (`80ff9f6`), mode during (DEC-021) |
| Direction | DESIGN.md "Chosen direction" (unchanged); one control added to the approved filter row |
| Data | The fixtures, through the stub ADO and the relay in standalone mode |
| Evidence | `evidence/G-015/`: `click-through.txt` (35 checks, all PASS), screenshots |
| **Result** | **PASS** |

## Proof

- **Unit tests:**
  - The choices list each field that differs somewhere, with its row count; Title counts as a field.
  - The field filter combines with status and search.
  - A filtered report holds only the rows shown, and its Summary keeps the whole-run counts and names the filter.
- **Browser:** "Test Phase" leaves only FAL-2.3. "Export 1 shown to Excel" downloads a report whose Differences sheet holds only FAL-2.3 and whose Summary says "changed field Test Phase".
- **Found and fixed:** at 1,024 px the search box wrapped to a second row. Below 1,180 px the filter's caption is now read by screen readers only (the first choice reads "Any changed field"), and both controls are narrower.

## Hard Gate

| Rule | Result | Evidence |
|---|---|---|
| R-02 Em dashes | PASS | None in UI text |
| R-03 Overflow | PASS | 0 px at 1,024 and 1,440, both themes; the filter row stays one row at 1,024 |
| R-25 Contrast | PASS | Existing tokens; axe 0 violations |
| R-26 Controls | PASS | Filter and export checked in the click-through |
| R-27 States | PASS | A filter with no rows shows the empty state with "Show all requirements" (which also clears the field filter); Export is disabled when nothing is shown |
| R-32 Keyboard | PASS | Native select |
| R-36 Claims | PASS | The Summary says the counts are for the whole comparison |
| R-39 axe | PASS | 0 violations in 4 runs; the select has a label at every width |
