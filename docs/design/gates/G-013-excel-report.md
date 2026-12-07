# G-013: The Excel report (OUT-2)

| Field | Value |
|---|---|
| Deliverable | "Export to Excel" in the results summary bar. The report has the four sheets of DEC-039 (Summary, Differences, One side only, Exceptions) in the inspector's diff colors. It downloads in the browser (DEC-068) and is created only when the user clicks (PF-05). Writer: `web/src/report/xlsx.ts`, our own over fflate 0.8.4 (owner, 2026-12-07: no xlsx library with open advisories). Content: `web/src/report/report.ts`. |
| Date | 2026-12-07 |
| anti-slop version | 4.0.2 (`80ff9f6`), mode during (DEC-021) |
| Direction | DESIGN.md "Chosen direction"; diff colors from palette P1 (DEC-075) |
| Data | The fixtures, through the stub ADO and the relay in standalone mode |
| Evidence | `evidence/G-013/`: `click-through.txt` (28 checks, all PASS), the downloaded report, Quick Look renders of the Summary and Differences sheets, screenshots |
| **Result** | **PASS** |

## What the checks prove

- **Unit tests (13, `report.test.ts`):**
  - Every XML part is well-formed, and SheetJS reads the file back.
  - Sheet names are cleaned and cut to 31 characters.
  - A value that looks like a formula stays text.
  - Characters XML does not allow are removed.
  - A value over Excel's 32,767-character cell limit is cut, and the cell says so.
  - The header row is frozen and filtered.
  - On the fixtures:
    - the four sheets;
    - the Summary counts match the screen (16 / 5 / 3 / 3 / 4, 31 in all);
    - one Differences row per differing field of the five Differs requirements;
    - changed words written red and struck through (Customer side) or green and underlined (TFS side);
    - the six one-side-only requirements;
    - each exception listed once.
- **Browser:** clicking "Export to Excel" downloads `vcrm-comparison-falcon-rev-c-<date>.xlsx`, with the four sheets and the screen's counts.
- **An independent renderer:** macOS Quick Look shows the colors, strike-through and underline (`report-*-quicklook.png`).
  - The first version wrote text inline in each cell. Quick Look dropped the colors, so the writer now uses a shared-strings table, as Excel does.

## Hard Gate

| Rule | Result | Evidence |
|---|---|---|
| R-02 Em dashes | PASS | None in `web/src/report` or `web/src/workspace`; report text uses ":" and "," |
| R-03 Overflow | PASS | 0 px at 1,024 and 1,440 in both themes; the summary bar with both buttons stays one row at 1,024 |
| R-17 Statistics | PASS | Every number in the report comes from the run |
| R-23 Assets | PASS | None created |
| R-25 Contrast | PASS | Button uses the existing primary tokens; axe 0 violations in both themes; report colors are palette P1's checked inks on white |
| R-26 Controls | PASS | Export downloads a real file (click-through) |
| R-27 States | PASS | An export error shows as an alert in the results; nothing else changes |
| R-32 Keyboard | PASS | Native button |
| R-36 Claims | PASS | The Summary says the value pairs are "set for this session (not saved)" |
| R-38 Fake content | PASS | Fixture data |
| R-39 axe, names, landmarks | PASS | 0 violations in 4 runs |
| R-40 Performance claims | PASS | None made |

## Not in this increment

- **Not opened in Microsoft Excel itself.** The file was read back by SheetJS and rendered by Quick Look; opening it in Excel is the owner's check.
- The report is in English, left to right; Hebrew text keeps its own direction inside cells.
