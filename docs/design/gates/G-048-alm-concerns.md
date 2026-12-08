# G-048: The ALM team leader's concerns, built (DEC-100)

| Field | Value |
|---|---|
| Deliverable | What mockup M12 showed, in the product, with the owner's pick B (G-047). **Values TFS lacks** (a dictionary pair to a value the field's list no longer has) and **values a cascade rule rules out** carry a red "ALM" chip with the stop shape: in the ledger row (its note on hover and, for screen readers, in words), in the details (the chip, "TFS lacks this value · Contact the ALM team" in words, what happened, and what to ask the ALM team), in the setup's "Choose each one" and in the Dictionary. **A code with no pair** stays an amber Exception, its details adding "Pair it in the dictionary; if TFS has no such value, contact the ALM team." **Fields TFS would refuse** (read-only, required and empty, over 255 characters in a single-line field, not a number or a date) are left out of the update, each named with its reason in the details. **The confirmation runs ADO's dry run** (`validateOnly`): "Checking N work items with TFS…" with progress, then "Will be updated" and "Would fail: nothing is sent for these", the button counting only what passed and taking the focus; a rule refusal carries the chip. **The Excel report** gains the sheet "Values to fix (ALM)" (Field, Customer value, Rows, Reason, Action; then "Refused by TFS's rules" after an update), light red cells with bold red text for those values in Differences and Exceptions, and a Summary line "Values to fix: N (ALM: n)". |
| Date | 2026-12-08 |
| Direction | G-047 (M12, owner's pick B); DESIGN.md §5 (status never by colour alone; red's step-12 fallback); DEC-092 palette; DEC-094 inside ADO; DEC-095 icons (one new: `alm-stop`); DEC-085 the confirmation; DEC-098 lists and cascades; PF-04 |
| Files | `shared/src/compare/run.ts` (`cause`, `customerValues`), `shared/src/fieldDomain.ts`; `web/src/workspace/model.ts` (`writeProblem`, `updateWrites` → `{ writes, skipped }`, `ALM_WHY`), `pipeline.ts` (`alwaysRequired`), `marks.tsx` (`AlmChip`, `AlmNote`), `Ledger.tsx` (row chip, `AlmBlock`, `Skipped`, the confirmation with the dry run, outcomes), `WorkspaceApp.tsx` (`runCheck`, refusals into the update run), `DictionaryDrawer.tsx`, `workspace.css`; `web/src/update/updateTfs.ts` (`checkOne`, `checkAll`, `ruleFields`); `web/src/report/report.ts`, `xlsx.ts` (the fill); `web/src/icons/own/alm-stop_*.svg`; stub ADO (`validateOnly`, rules, field flags, PATCH log); unit tests and e2e |
| Evidence | `evidence/G-048/`: `alm-results.png`, `alm-details.png`, `alm-standalone-dark-1440.png`, `alm-ado-light-1024.png`, `alm-ado-dark-1024.png`, `dry-run-confirm.png`, `dec098-exceptions.png`; `gate.txt` (this deliverable's e2e lines), `e2e.txt` (the whole run: 299 checks against the dev servers) |
| **Result** | **PASS** |

## Checks

| Check | Result |
|---|---|
| Unit: shared 161, relay 35, web 220 (new: write checks, the dry run's outcomes, rule field names, causes and customer values, the report's sheet, highlights and summary) | PASS |
| Lint; build with the bundle check (nothing loads from outside the package) | PASS |
| e2e, whole suite (299 checks: 26 added for DEC-100, 4 earlier ones updated for the dry run, the fifth sheet and the new details) | PASS, 0 FAIL |
| axe: results with the ALM chip and details, standalone light and dark, inside ADO light and dark at 1,024 px; the confirmation after the dry run; the setup with a stale pair | 0 violations |
| R-25 / WCAG 1.4.11: every icon, the stop shape included, against the colour behind it, in the same four states | All at least 3:1 |
| Contrast (contrast-check.py): chip white on `#ce2c31` 5.21:1, dark `#1c2024` on `#ec5d5e` 4.91:1; red text `#ce2c31` on surface 5.08:1, dark `#ff9592` 8.95:1; the report's bold red on the light red fill `#feebec` 4.54:1 | PASS |
| Status not by colour alone: the chip says "ALM" with the stop shape, distinct from Differs (≠ in a circle) and Exception (the diamond); its note in words for screen readers and in the details | PASS |
| R-03: no page overflow at 1,024 px, standalone and inside ADO, with the chip and the details | PASS |
| The confirmation: a modal dialog; Cancel focused while checking, Update off; after the check the focus is on Update | PASS |
| What is sent (stub PATCH log): before confirming only dry runs, for exactly the items offered; after confirming, writes only for the items that passed: none for exception rows, the item the dry run refused, or the item whose only field is read-only | PASS |
| An item changed after the comparison is caught by the dry run and listed under "Would fail", not sent | PASS |
| The report after the update lists the rule refusal under "Refused by TFS's rules"; the earlier export lists the stale pair with its reason, rows and ALM action, and counts it in the Summary | PASS |
| Console and page errors (expected: the dry run's 400 on purpose) | None |

## Found and fixed during the build

- The confirmation named a refused field by its reference name ("System.State"). It now uses the name in ADO's own rule message ("State"), with the reference name only when ADO gives none.
- React's StrictMode (dev server only) starts the dry run twice when the dialog opens; the first is cancelled, and its late answer is now ignored. The production build checks once; the e2e check counts the distinct items.
- The DEC-098 e2e check for a cascade looked for the old details wording; the details now show the ALM block, and the check reads it.

## Branch review (2026-12-08), all fixed

| Finding | Severity | Fix |
|---|---|---|
| Results kept by an earlier build have no list of left-out fields; selecting a row after a reload would crash the details | Important | Restored rows get an empty list (test) |
| Every 400 counted as a refusal by TFS's rules, so a missing field (TF51535) would be sent to the ALM team | Important | Only ADO's rule error (RuleValidationException, TF401320) is a rule refusal (test) |
| Two codes paired to the same value TFS lacks: the second code was lost, and the details had duplicate keys | Important | One entry per customer code; the value once in the detail (test) |
| The Dictionary marked a pair red that the comparison accepts (exact match against normalised) | Minor | The Dictionary uses the comparison's own match |
| A failed check could leave the confirmation on "Checking…" | Minor | The unchecked items are listed as not checked, with the reason; nothing is sent for them |
| Dismissing the update's banner dropped the rule refusals from the next export | Minor | They are kept until the next comparison |
| A filtered export's Summary counted values to fix for the rows shown only | Minor | The Summary counts the whole comparison, like its status counts (test) |
| A whole-number field refused -2147483648 | Minor | The full 32-bit range (test) |

After the fixes: unit shared 161, relay 35, web 220; e2e 299 of 299; lint and build pass.

## Not settled by this build

- ADO Server's real answers to `validateOnly` and its rule-error wording are known only from ADO's documented format and the stub. They go into the prod verification prompt (B8).
- In the 220 px comparison column, the row chip shortens the changed-field chips beside it ("Te…"); the full list is in the row's tooltip and the details.
- Inside ADO is checked as an approximation (the `in-ado` class with ADO's colours and font), as in G-046; the real hub is V-002.
