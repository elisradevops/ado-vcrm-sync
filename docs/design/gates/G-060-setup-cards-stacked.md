# G-060: The setup page, cards stacked and the query read as a status line (owner, 2026-12-22)

| Field | Value |
|---|---|
| Deliverable | `WorkspaceApp.tsx` (the cards are always one `step-list`; the Read button is `Read the query` / `Reading…` / `Read again`; the progress is `.read-status` under the row; the project's Customer ID fields are a sentence plus `Which fields?`), `workspace.css` (`.step-body` column `minmax(0, 1fr)`, the two-up rules removed, `.read-status`). Not a new mockup: a defect fix on the DEC-104 screen, from a UX review of it (measurements and sources in the conversation; DEC-111). |
| Date | 2026-12-22 |
| Themes, widths | light; standalone at 1,600, 1,250, 1,024 and 512 px; in the ADO look at 1,150 px |
| Evidence | `evidence/G-060/`: `e2e-click-through.txt` (554 checks, 0 failed), `setup-reading-<width>.png` while a query is read |
| **Result** | **PASS** |

## What was checked

| Check | Result |
|---|---|
| Before a query, and while one is read (the reads were slowed to 3.5 s), no element crosses its card, at five widths | PASS |
| While a query is read the button keeps its place beside the picker and does not grow (131 px before, 114 px after) | PASS |
| The progress is a line under the row ("Reading 0 of 28 work items…" with a bar) and a status region says "Reading the query…" once | PASS |
| The two setup cards are one above the other, equally wide, at every width | PASS |
| The project's fields are counted in a sentence and named under "Which fields?" | PASS |
| The 539 earlier checks, with the two that described the old layout and paragraph updated | PASS |

Before the fix, at 1,250 px the card body was 380 px wide but its grid column 447 px: the button ended at x=667 and the card at x=619.

## Not checked
A screen reader (the status region is written to WCAG 4.1.3 but was not heard); the real ADO hub; a real query of thousands of items (the stub has 28).
