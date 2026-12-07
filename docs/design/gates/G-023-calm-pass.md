# G-023: Calm pass and flow fixes (UX review, phases 1–2)

| Field | Value |
|---|---|
| Deliverable | Every Phase 1 and 2 finding of the owner's UX review (2026-12-07, "is it not visual heavy on the eyes?"): H1–H5, U1–U7, E1, E2 and T1. |
| Date | 2026-12-07 |
| anti-slop version | 4.0.2 (`80ff9f6`), mode during (DEC-021) |
| Direction | DESIGN.md "Chosen direction" (Clean, DEC-080), made quieter. Before-and-after screenshots replace a mockup round; the owner approves them before commit |
| Data | Orion test data through a stub shaped like the owner's project (CustomerRequirementId, Requirement Type, Priority, Tags); the fixtures for the browser test |
| Evidence | `evidence/G-023/`: `click-through.txt` (63 checks, all PASS); `before-after/` (the same steps before and after, dark at 2,000 px, light at 1,440 and 1,024); `saturation.txt` |
| **Result** | **PASS**, pending the owner's approval of the screenshots |

## Measured (the same Playwright walk, before → after)

| Measure | Before | After |
|---|---|---|
| Saturated screen area, dark 2,000 px: results | 3.4% | 0.6% |
| Details panel (Differs) | 7.4% | 4.1% |
| Exception | 6.6% | 3.5% |
| Customer only | 9.3% | 4.4% |
| After an update | 28.4% | 1.2% |
| Bordered boxes on the results screen | 39 | 11 |
| First ledger row, 1,024 px | 304 px | 206 px |
| Rows visible, 1,024 × 768 | 7 | 9 |
| First ledger row, 2,000 px | 218 px | 206 px |

## What changed

| Finding | Change |
|---|---|
| H1 Saturated fills | Information notices are one quiet line with a small mark; colored bands stay only for problems; the panel header is neutral, and the pill carries the status color |
| H2 Boxes everywhere | Softer, smaller pill; changed fields as muted text ("Description, Tags"); panel fields unboxed, with "Customer / TFS" said once and thin dividers |
| H3 Eye travel at wide widths | Requirement column fills first, up to 720 px; the panel starts at 28% of the window (340–600 px), so values sit side by side |
| H4 Link-blue TFS titles | Muted text |
| H5 Update list | One line ("28 work items updated…"); refused items listed; "Show each updated item" folded; Dismiss |
| U1 404 warning on every Compare | When the data storage is missing (Services, or no extension), setup says so once, the beam reads "Setup not saved here", and no more saves are tried |
| U2 Unstyled key field | Password inputs styled like the others |
| U3 "Not in TFS" on every field | One-sided rows show the reason and that side's values as one list |
| U4 Cut text | Changed fields and reasons end with "…", with the full text on hover |
| U5 1,024 px | Short labels ("Export", "Update 28 in TFS…"); filters and search on one row |
| U6 Mixed status after an update | TFS is read again by itself after the update; refused items keep "Not updated" |
| U7 Update as the primary button | Export is primary; Update is a normal button, always visible |
| E1 Sideways scroll at 1,024 | Below 1,280 px the TFS column shows the work item number only (the title is in the panel) |
| E2 Mid-word breaks | Multi-values show as "A; B" (display only; what is written is unchanged) |
| T1 Test data | The formula cell has no saved value. Following DEC-050 it is not compared and a run note says so, so the row matches. Also fixed: the duplicate-ID row removed the wrong work item, which left a stray TFS-only item; the data check now fails on any undesigned ID |

## Hard Gate

| Rule | Result | Evidence |
|---|---|---|
| R-02 Em dashes | PASS | None in UI text |
| R-03 Overflow | PASS | 0 px at 1,024 and 1,440, both themes; no sideways ledger scroll below 1,280 |
| R-25 Contrast | PASS | axe 0 violations in 6 runs (setup, ledger light and dark, confirmation, update results, query picker) |
| R-26 Controls | PASS | Export, Update (short and long labels), Dismiss, "Show each updated item" |
| R-27 States | PASS | Storage unavailable (said once); reading TFS again after an update; refused and failed items |
| R-32 Keyboard | PASS | Unchanged controls; `details` and `summary` are native |
| R-39 axe | PASS | 0 violations |
