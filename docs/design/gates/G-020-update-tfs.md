# G-020: Updating TFS from the comparison (option A)

| Field | Value |
|---|---|
| Deliverable | DEC-084, built as M05 option A (DEC-085). Each Differs requirement's inspector lists the fields it would write, all ticked, with the TFS value each gets, and "Update N fields in TFS…". The summary bar has "Update all N Differs in TFS…" (when filtered, "Update N shown requirements in TFS…"). A confirmation names every work item and field. Items are written one at a time, with progress and "Stop after this item", and reported per item. "Compare again" reads the query anew. |
| Date | 2026-12-07 |
| anti-slop version | 4.0.2 (`80ff9f6`), mode during (DEC-021) |
| Direction | DESIGN.md "Chosen direction"; M05 option A as picked |
| Code | **What is written:** `updateWrites` in `web/src/workspace/model.ts` (part of the view). **The only write path to ADO:** `web/src/update/updateTfs.ts` |
| Data | The fixtures, through the stub ADO, which now applies JSON Patch updates with ADO's revision test |
| Evidence | `evidence/G-020/`: `click-through.txt` (55 checks, all PASS), `update-confirm.png`, `update-results.png`, screenshots |
| **Result** | **PASS** |

## How a write works

- **One JSON Patch per work item** (`application/json-patch+json`):
  1. `test /rev` = the revision that was compared;
  2. `add` for each ticked field;
  3. `add System.History` with a note naming the file, the comparison time and the fields.
- **Values are TFS values:**
  - dictionary pairs applied; multi-values joined with ";";
  - customer text into an HTML field is escaped and put in paragraphs, so it never becomes markup;
  - a field with a value the dictionary does not cover is never written;
  - only Differs requirements are offered.
- **A work item changed since the comparison** fails the revision test, so nothing is written to it. It is reported with its current revision; the product never retries over it.
- **Other failures** (no permission, a value the server's rules refuse, a deleted item) are reported for that item only.

## Proof

- **Unit tests:**
  - **Plan (2):** Test Phase is written as "Qualification;Acceptance", Verification Method as "Test", the Description as `<p>…</p>`, and FAL-2.5's Title only. Rows that are not Differs write nothing. `<script>` becomes text.
  - **Writer (6):** the patch order; the history note is escaped; a revision conflict is refused and reported with the current revision while the item is untouched; a 403 affects only its item; outcomes come in order; Stop ends before the next item.
- **Browser:**
  - FAL-2.1's inspector shows "Description: … within 5 seconds."; the confirmation passes axe; Escape cancels with nothing written.
  - The stub then changes FAL-2.4's work item "behind our back". "Update all 5 Differs" writes four and refuses 51017 ("changed in TFS after you compared, now revision 4").
  - The stub holds the HTML description, "Qualification;Acceptance" and a history note naming falcon-rev-c.xlsx.
  - "Compare again" shows FAL-2.1 as Matches and FAL-2.4 still as Differs.

## Found and fixed during the gate

- The inspector kept its scroll position, so the outcome line and the update box could be out of view. It now opens at the top on a new selection and when that item's outcome arrives.
- After an update the changed-field chips were out of date; the row shows "Updated" or "Not updated" instead.
- "Update 1 shown Differs" now reads "Update 1 shown requirement".
- The beam's caption no longer wraps.

## Hard Gate

| Rule | Result | Evidence |
|---|---|---|
| R-02 Em dashes | PASS | None in `web/src/update` or `web/src/workspace` |
| R-03 Overflow | PASS | 0 px at 1,024 and 1,440, both themes |
| R-25 Contrast | PASS | axe 0 violations with the dialog open and with the results |
| R-26 Controls | PASS | Update one, update all, Cancel, Escape, Stop, Compare again: each acts |
| R-27 States | PASS | Nothing to update; confirming; updating with progress; updated; refused (changed); failed (permission, rules, missing); comparing again; a failed re-read |
| R-32 Keyboard | PASS | Native dialog (focus on the update button, Escape cancels); native checkboxes and buttons |
| R-36 Claims | PASS | The confirmation says what happens, including the refusal of changed items; the results say the comparison shows pre-update values until compared again |
| R-39 axe | PASS | 0 violations in 6 runs |

## Not checked yet

- **Not run against a real ADO Server.** The real response to a failed `test /rev` (409, 412 or a 400 with a TF code) is handled by status and code, but not observed. Field rules, required fields and state transitions on the production process are not exercised.
- Needs the production security review that DEC-084 names before release.
