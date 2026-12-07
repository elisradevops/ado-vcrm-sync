# G-014: Task list, priority 1 gaps

| Field | Value |
|---|---|
| Deliverable | The priority 1 gaps from the owner's task list ("Compare Tool - Work Items", 15 tasks, 2026-12-07): the diff of choice fields after the dictionary, the revision each work item was read at, a query given as a link, plain query errors, query columns that are not compared, CSV files and empty files. |
| Date | 2026-12-07 |
| anti-slop version | 4.0.2 (`80ff9f6`), mode during (DEC-021) |
| Direction | DESIGN.md "Chosen direction" (unchanged); small additions to the approved screens, no new layout |
| Data | The fixtures, through the stub ADO and the relay in standalone mode. The fixture items now carry `System.Rev` and `System.ChangedDate`, and the fixture query has a GUID ID like a real one; the workbooks are unchanged |
| Evidence | `evidence/G-014/`: `click-through.txt` (34 checks, all PASS), screenshots |
| **Result** | **PASS** |

## Task by task

| Task | What changed | Proof |
|---|---|---|
| Diff view (P1) | Choice fields are diffed value by value after the dictionary. Each code shows with the TFS value it pairs to ("Qualification (QT)"), and only the values that really differ are marked. Same in the inspector and the report | Unit tests (FAL-2.3 marks only "(ATP)"; FAL-2.2 marks "(T)" and "Inspection"); browser check on FAL-2.3 |
| Current revision (P1) | Every work item is read with its revision and change date. The inspector shows "Revision N, date"; the report has Revision and Changed columns and says the values are the latest revision at compare time | Unit tests; browser check |
| Query input (P1) | The query can be a path, an ID, or a link copied from the browser. A failed read says the cause and the fix with the status and TF code, never the server's text, which can name items (DEC-063) | Unit tests for each status and three link forms; browser check with a missing query and with a link |
| Fields from the query columns (P1) | Query columns that no customer column pairs with are listed in setup and become a run note, so they are reported rather than silently ignored | Unit tests; browser check |
| Excel import (P1) | CSV accepted, with text kept exactly as written ("007", "3.10"; Hebrew with a BOM). An empty file or sheet gets a plain message | Shared unit test; browser check with an empty file |

## Hard Gate

| Rule | Result | Evidence |
|---|---|---|
| R-02 Em dashes | PASS | None in `web/src/workspace` or `web/src/report` |
| R-03 Overflow | PASS | 0 px at 1,024 and 1,440 in both themes |
| R-17 Statistics | PASS | All numbers come from the run |
| R-25 Contrast | PASS | Existing tokens only; axe 0 violations in setup and the ledger, light and dark |
| R-26 Controls | PASS | No new controls; existing ones in the click-through |
| R-27 States | PASS | New error states: missing query, no permission, sign-in refused, network, bad link, empty file, empty sheet |
| R-32 Keyboard | PASS | Unchanged |
| R-36 Claims | PASS | "The latest revision of each work item, read when compared" is what the code reads |
| R-38 Fake content | PASS | Fixture data |
| R-39 axe | PASS | 0 violations in 4 runs |

## Not in this step

- Priority 2 and 3 tasks (see STATUS).
- CSV files in encodings other than UTF-8 (for example Windows-1255) are not detected; UTF-8 with or without a BOM works.
