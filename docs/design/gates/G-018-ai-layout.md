# G-018: AI reads the sheet's layout

| Field | Value |
|---|---|
| Deliverable | Task 5 (P2), within DEC-083: "Ask AI to read the layout" in the Columns step. It sends the header rows, 10 sample rows and per-column statistics to Open WebUI through the relay, with the user's own key (kept in memory for the session only). The model proposes the header row, the Customer ID column and the column pairs, each with a confidence and a reason. The answer is checked against the whole sheet and the query before it is shown. The user applies it or dismisses it. |
| Date | 2026-12-07 |
| anti-slop version | 4.0.2 (`80ff9f6`), mode during (DEC-021) |
| Direction | DESIGN.md "Chosen direction" (unchanged); one panel inside the approved Columns step |
| Code | `shared/src/study/sheetStudy.ts` (prompt `sheet-study-1`, answer parsing, checks); `web/src/study/` (client, panel). Requests use the per-family parameters ported from req2ado and ask for plain JSON in the text instead of `response_format`, which is not yet proven on the production route (check 4). |
| Data | The fixtures. The stub ADO also plays Open WebUI, with two scripted models: `fixture-good` and `fixture-bad` |
| Evidence | `evidence/G-018/`: `click-through.txt` (48 checks, all PASS), `ai-panel-bad-answer.png`, screenshots |
| **Result** | **PASS** |

## Proof

- **Unit tests (shared, 9):**
  - The prompt holds the title rows, the header row and exactly 10 sample rows. No cell text that appears only below them is in it, and long cells are cut.
  - The statistics are numbers only.
  - The answer is read whether it is plain, fenced or wrapped in prose; an unknown confidence becomes "low"; a non-JSON answer gets a plain error.
  - The checks drop a header row outside the sheet or without headers, a missing column, a field not in the query, a field used twice (the more confident pair wins), and an ID column that repeats values or is often empty.
- **Unit tests (web, 2):**
  - The key travels in a header, and the model family's parameters are set (Claude: `max_tokens`, temperature 1).
  - No `response_format` is sent.
  - Each refusal gets a plain cause and fix.
- **Browser:**
  - A wrong key gets "Open WebUI did not accept the key…".
  - `fixture-bad`: the wrong ID column, the invented field and the duplicate field are listed under "Not used", and nothing changes until the user clicks.
  - `fixture-good`: "Apply these suggestions" sets header row 3, "Req ID" and Requirement → Description.
  - The stub's record of the request shows 13 rows (title, blank, header, 10 samples), and a Customer ID from row 33 was not sent.

## Hard Gate

| Rule | Result | Evidence |
|---|---|---|
| R-02 Em dashes | PASS | None in UI text |
| R-03 Overflow | PASS | 0 px at 1,024 and 1,440, both themes |
| R-25 Contrast | PASS | Existing tokens; axe 0 violations, including setup with the AI result shown |
| R-26 Controls | PASS | Load models, Ask AI, Cancel, Apply, Dismiss; each enabled only when it can act |
| R-27 States | PASS | Loading models; asking, with elapsed seconds and Cancel; key refused; relay not set up; timeout; unreachable; rate limit; no models; parts not used |
| R-36 Claims | PASS | The panel says exactly what is sent (DEC-083) and that the key is not saved |
| R-39 axe | PASS | 0 violations in 5 runs |

## Not in this step

- **Not run against a production model.** Accuracy per model family needs one live run per family, scored against the fixture's ground truth (Phase 0 item 9).
- Value-code suggestions (for example T → Test) are not asked for; the value pairs stay with the dictionary.
