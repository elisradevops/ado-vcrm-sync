# G-049: Fixes from the end-to-end UX review

| Field | Value |
|---|---|
| Deliverable | The fixes for an outside end-to-end UX review (Codex, 2026-12-09, against the stub ADO; prompt: `docs/codex-ux-review-prompt.md`). Each of its nine findings was confirmed in the code before it was fixed. **VCRM-01** (Blocker): when ADO does not answer during the update check (network, 502, 503, 504), the confirmation says "TFS could not be reached" and "Nothing was written to TFS", lists the items as "Not checked", and offers **Check again**; Update waits until every item is checked. "Would fail" is only for items TFS checked and refused. **VCRM-02**: a filtered report's "Values to fix (ALM)" sheet states its scope and how many values the full comparison has, and never says "Nothing to fix" for filtered rows. **VCRM-03**: a file named `.xlsx`/`.xlsm`/`.xls` whose bytes are not a workbook is refused with its cause; a file that can't be read leaves the current file and results as they are. **VCRM-04**: the summary's actions wrap at 200% zoom, each label on one line, nothing past the window. **VCRM-05**: the Customer ID stays pinned when the ledger scrolls sideways (DEC-034). **VCRM-06**: "Take the tour again" from the results opens the setup, keeping the results, and starts at step 1. **VCRM-07**: Escape closes Help wherever the focus is, unless a dialog or the tour is above it, and gives the focus back to Help. **VCRM-08**: duplicate-ID details name every row (or work item) and the fix; missing-ID details say what to do for a requirement and for a heading. **VCRM-09**: decided by the owner: results keep opening on All (DEC-035 revised). **Owner's pick:** when the check ends, the focus goes to its summary, not to Update. Not taken: a near-match hint for Customer IDs (DEC-069 stays). |
| Date | 2026-12-09 |
| Direction | DESIGN.md §6 (1,024 px, overlays close on Escape), DEC-034, DEC-035 (revised), DEC-069, DEC-085, DEC-094, DEC-100 (addendum); WCAG 1.4.4, 1.4.10, 2.1.2 |
| Files | `web/src/update/updateTfs.ts` (`unreachable`, `isUnreachable`), `web/src/workspace/Ledger.tsx` (the confirmation's states, Check again, focus), `WorkspaceApp.tsx` (file errors keep the current file; Escape for Help; tour from the results), `web/src/help/Help.tsx` (the tour reads its steps once the page is on screen), `workspace.css`, `web/src/report/report.ts`, `shared/src/vcrm/readSheet.ts` (`workbookFormatProblem`), `shared/src/compare/run.ts` (ID texts); stub ADO (`POST /_stub/outage`); unit tests and e2e |
| Evidence | `evidence/G-049/`: `ux-tfs-unreachable.png`, `ux-zoom-200.png`, `ux-pinned-id.png`; `gate.txt` (this deliverable's e2e lines), `e2e.txt` (the whole run: 314 checks against the dev servers) |
| **Result** | **PASS** |

## Checks

| Check | Result |
|---|---|
| Unit: shared 163, relay 35, web 226 (new: unreachable at check and at write, the file check, the filtered ALM sheet, the ID texts) | PASS |
| Lint; build with the bundle check | PASS |
| e2e, whole suite: 314 checks, 15 added for this review, 1 changed (focus after the check) | PASS, 0 FAIL |
| VCRM-01 with the stub's outage switch: the dialog says TFS could not be reached and nothing was written, offers Check again and not Update, focuses its summary; after the outage, Check again offers the update; only dry runs reached TFS | PASS |
| axe on the confirmation with TFS unreachable | 0 violations |
| VCRM-04 at 512 CSS px (1,024 px at 200%): no element past the window outside the ledger's own scroll, no action label wrapped | PASS |
| VCRM-05 at 1,024 px with the details open, the ledger scrolled to its right edge: the Customer ID cell in view | PASS |
| VCRM-06, 07, 08, 03 as described above | PASS |
| Contrast: "Not checked" uses the warning ink (`--warn`), already AA on the dialog surface in both themes | PASS |

## Found during the fixes

- The unreachable message first read "so no work item could not be checked" (a double negative); it now reads "so the 5 work items could not be checked".
- The tour's missing first steps (VCRM-06) came from reading the page while it was being replaced: the tour now reads its steps once the setup is on screen.

## Branch review (2026-12-09), fixed

| Finding | Severity | Fix |
|---|---|---|
| A filtered export whose rows still show every value to fix got no "Filtered" note, though each value's rows were cut | Important | The note shows on every filtered export with values to fix (test) |
| The pinned Customer ID cell hid part of the focused row's focus ring | Important | The cell draws its part of the ring |
| A password- or label-encrypted .xlsx (an OLE container) was called "not an Excel workbook" | Important | Accepted, so reading it reports the real cause (test) |
| Tab-separated or UTF-16 text saved as .xls by other tools was refused | Important | .xls refuses only bytes that are neither a workbook nor text (test) |
| While Help was open, Escape no longer reached an open list, picker or tooltip | Important | Those take their Escape first |
| A 502, 503 or 504 on the real write said "could not be reached", though ADO may have saved it | Important | It says TFS did not confirm the update and to compare again (test) |
| Any TypeError counted as an outage, so a bug would read as "check the connection" | Important | Only a request with no answer (`AdoNetworkError`) counts (test) |
| Check again dropped the keyboard focus | Minor | The heading takes it while checking |
| A refused file's error stayed after "Keep the current results" | Minor | Cleared there and on New comparison |

The commit titles have no work-item ID (`#<ID> - …`): none was given; not invented.

After the fixes: unit shared 163, relay 35, web 226; e2e 314 of 314 through `tools/e2e/ci-run.sh` on the production build; lint and build pass.

## Not settled

- Tooltips near the window's edge at 200% zoom extend past it while shown (found while measuring VCRM-04; they flip only vertically). Not in the review's findings; a candidate for later.
- At 1,024 px, a selected row's highlight ends a little before the last column's text when the ledger is scrolled to its right edge (seen in the VCRM-05 screenshot); cosmetic.
- The real ADO hub's zoom and focus behaviour (V-002).
