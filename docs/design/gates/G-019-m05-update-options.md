# G-019: Mockup M05, updating TFS (three options)

| Field | Value |
|---|---|
| Deliverable | Mockup M05 (`prototypes/m05/`, `?o=a\|b\|c`): three ways to update TFS from the comparison (DEC-084), on the fixture run, in the product's own stylesheet. **A · From the inspector:** each Differs item's panel lists its fields to write (ticked), with "Update N fields in TFS…"; the summary bar has "Update all N Differs in TFS…". **B · Review list:** tick rows (and fields in the panel), a bar counts them, "Review the update" shows a table of "In TFS now → Will be", then update. **C · Field by field:** "Use the customer value" on each differing field; the summary bar collects "Update N fields in M work items…". All three confirm first, show progress, and report per item. |
| Date | 2026-12-07 |
| anti-slop version | 4.0.2 (`80ff9f6`), mode during (DEC-021) |
| Direction | DESIGN.md "Chosen direction"; the product's `workspace.css` and `palette.css`, imported, not copied |
| Data | The fixtures. Nothing is written: outcomes are simulated, and FAL-2.4 is set up to have changed in TFS after the comparison, so the revision check refuses it |
| Evidence | `evidence/G-019/`: `click-through.txt` (27 checks, all PASS); screenshots per option (`a-*`, `b-*`, `c-*`), dark |
| **Result** | **PASS** (a mockup for the owner's pick, not a delivery) |

## What every option shows

- **What gets written:** the customer value as a TFS value, after the dictionary (Test Phase "QT; ATP" is written as "Qualification;Acceptance"). Only Differs requirements can be updated.
- **The confirmation:** a dialog naming each work item and its fields, saying each gets a new revision and a history note naming the file, and that an item changed after the comparison is not updated. Escape cancels.
- **Progress:** "Updating 2 of 5 work items…" with a bar.
- **Results per item:**
  - "4 work items updated, 1 not updated because it changed in TFS after you compared", each with its revision.
  - The refused item's panel says nothing was written to it.
  - In the ledger, updated rows get "Updated" and the refused one "Not updated".

## Found and fixed during the gate

- **Contrast in dark:** axe ran while the inspector was still fading in, so its text was half transparent. The gate now waits for the 180 ms fade; the colors themselves pass.
- **A:** after updating everything, the button read "Update all 0 Differs". It now reads "No Differs left to update".
- **B:**
  - The review's Work item column took half the width; the columns are now sized.
  - Struck-through whole values were hard to read: only changed words are marked now, and multi-value fields are compared value by value, so a kept value is not marked.
- **C:** an accepted field's text overflowed its button.
- **The results' button:** in the mockup it only clears the results, so it is labeled "Clear (mockup)"; in the product it would compare again.

## Hard Gate

| Rule | Result | Evidence |
|---|---|---|
| R-02 Em dashes | PASS | None in UI text |
| R-03 Overflow | PASS | 0 px for A, B and C at 1,024 and 1,440, both themes |
| R-25 Contrast | PASS | axe 0 violations, light and dark, with the dialog open, on the review and with results |
| R-26 Controls | PASS | Every control acts (the mockup's results button is labeled as a mockup action) |
| R-27 States | PASS | Nothing chosen, chosen, confirming, updating, updated, refused (changed after the comparison) |
| R-32 Keyboard | PASS | Native dialog: focus goes to the update button, Escape cancels; arrows move between rows; checkboxes and buttons are native |
| R-36 Claims | PASS | The mockup says nothing is written and the outcome is simulated |
| R-38 Fake content | PASS | Fixture data; the conflict is labeled as set up |
| R-39 axe | PASS | 0 violations in 8 runs |

## For the owner's pick

The options differ in how a PM chooses what to write:
- **A** is fastest for "update everything that differs".
- **B** shows every change on one page before anything is written.
- **C** makes each field an explicit decision.

Writing itself (the JSON Patch with a revision test, the history note, the per-item report) is the same for all three.
