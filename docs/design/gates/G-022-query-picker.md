# G-022: Query picker and project field check

| Field | Value |
|---|---|
| Deliverable | The owner's request (2026-12-07): selection boxes for the query, as in DocGen, and a check that the project has the relevant fields, above all the Customer ID. When the workspace opens it reads the project's saved queries (My Queries and Shared Queries, every folder; ADO returns two levels per call, so deeper folders are read one by one) and the project's fields. The TFS query step names the project's Customer ID field, or warns that there is none. The query is chosen from a searchable list showing each query's folder, name and type; choosing it reads it at once. A pasted path, ID or link still works, and reads back as the query's path. After the read, the query's columns are listed with the Customer ID marked. |
| Date | 2026-12-07 |
| anti-slop version | 4.0.2 (`80ff9f6`), mode during (DEC-021) |
| Direction | DESIGN.md "Chosen direction"; precedent: DocGen's query tree (antd TreeSelect), built here as an ARIA combobox in our own styles (DEC-078) |
| Code | `web/src/workspace/projectCatalog.ts` (queries, Customer ID fields, filtering) and `web/src/workspace/QueryPicker.tsx` |
| Data | The stub ADO, which now serves the project's query tree (with a folder deeper than two levels) and its field list |
| Evidence | `evidence/G-022/`: `click-through.txt` (62 checks, all PASS), `query-picker.png`, screenshots |
| **Result** | **PASS** |

## Proof

- **Unit tests (4):** every query in My and Shared Queries, with the deeper folder read once and the folder path and type kept; filtering by every word typed; the project's Customer ID fields found among its fields, or none.
- **Browser:**
  - After choosing the project, the step says "Customer ID field in Falcon: Customer ID (Custom.CustomerID)."
  - The open picker lists "Shared Queries / VCRM Falcon, Flat list" and the query in "Shared Queries / Probe / Deep, Tree", and passes axe.
  - Typing "falcon" and pressing Enter reads the query; the field then shows its path and the columns mark "✓ Customer ID".
  - All earlier flows still pass, including a pasted link.

## Found and fixed during the gate

- **Two candidate fields with the same name** ("Customer ID") came from the stub: a base field and the fixture's field, differing only in case. Real ADO cannot hold both, because reference names are unique regardless of case. The stub now lists one. When several candidates do exist, the app shows their reference names.
- **A saved query value was appended to,** not replaced, when typing. The field now selects its text on focus.

## Hard Gate

| Rule | Result | Evidence |
|---|---|---|
| R-02 Em dashes | PASS | None in UI text |
| R-03 Overflow | PASS | 0 px at 1,024 and 1,440, both themes |
| R-25 Contrast | PASS | axe 0 violations with the list open |
| R-26 Controls | PASS | Picker, arrow toggle, Read the query / Read again |
| R-27 States | PASS | Loading queries; none in the project; no match (Enter reads the typed text); list cut after 200 folder reads; queries could not be listed (paste still works); fields being checked, none found, several found, check failed |
| R-32 Keyboard | PASS | Combobox: type to filter, arrows, Enter, Escape; the toggle is a pointer convenience (`tabIndex=-1`), with the input keyboard-complete |
| R-39 axe | PASS | 0 violations, including the open list |

## Not checked yet

- **Not run against a real ADO.** Query trees with hundreds of folders are cut after 200 folder reads, and the step says so.
- My Queries are those of the token's user.
