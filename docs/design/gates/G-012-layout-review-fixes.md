# G-012: Layout review fixes (reading comfort)

| Field | Value |
|---|---|
| Deliverable | `web/src/workspace/`: the eight findings of the owner's layout review (2026-12-07), fixed in the Clean look (DEC-080) without a new mockup round, at the owner's request ("lets fix the findings"). |
| Date | 2026-12-07 |
| anti-slop version | 4.0.2 (`80ff9f6`), mode during (DEC-021) |
| Direction | DESIGN.md "Chosen direction" (unchanged) |
| Design Read | Reading this as: a dense reconciliation workspace for internal engineering PMs, in a distinct-instrument style with its own character inside Azure DevOps, dial ENERGY 4 / RHYTHM 2 / MOTION 3 |
| Data | The fixtures, through the stub ADO and the relay in standalone mode |
| Evidence | `evidence/G-012/`: `click-through.txt` (27 checks, all PASS), screenshots |
| **Result** | **PASS** |

## Findings and fixes

| # | Finding (measured before) | Fix | After |
|---|---|---|---|
| 1 | The page scrolled instead of the ledger: the full-height rule for `html`, `body` and `#root` was lost in the G-011 rewrite, so every row rendered and the summary, filters and inspector scrolled away. Screen-reader labels in the inspector also stretched the page, since the panels were not positioned | Full-height rule restored; the work area's row is `minmax(0, 1fr)`; panels are positioned | Page scroll 0 px at 1,440 × 900 and 1,280 × 800; the ledger scrolls in its panel and renders only the visible rows (new check) |
| 2 | Requirement titles cut on 25 of 28 rows at 1,440 and 27 of 28 at 1,280; the column had 244–313 px while Comparison had a fixed 300 px | The requirement takes the free width (at least 260 px) on up to two lines; Comparison 220 px, In TFS 200 px; full text on hover | All fixture titles shown whole at 1,440; two lines at 1,280 |
| 3 | First row 318 px down; status counts shown twice (tiles and filters) | One summary bar (sources, beam, Change setup); the filters are the only place for counts | First row at 218 px |
| 4 | Inspector values in two ~180 px columns; words broken mid-word; a one-character change easy to miss | Long values stack (Customer above TFS) when the inspector is under 520 px; short values stay side by side; breaks only inside a word that does not fit; changed words bold with a stronger mark | |
| 5 | Equal fields folded behind "3 other fields" | Every field shown: differing first, then "Other fields" | |
| 6 | "D" next to "Demonstration" listed as equal with no reason | The model notes "Equal through your value pairs: D = Demonstration." (unit test) | |
| 7 | The Exception mark read as missing glyphs; the three-part mark repeated on every pill | Pills are text labels in their status color | |
| 8 | Unrelated titles of a same-ID, different-requirement exception struck through word by word | Shown side by side without a word diff | |

Also: long chips end in an ellipsis with the full name on hover; the summary stays one row at 1,024 px.

## Hard Gate

| Rule | Result | Evidence |
|---|---|---|
| R-02 Em dashes | PASS | none in `web/src/workspace` |
| R-03 Overflow | PASS | 0 px at 1,024 and 1,440 in both themes; the page itself no longer scrolls at 1,280 and 1,440; stacks below 1,024 |
| R-17 Statistics | PASS | All numbers come from the run |
| R-23 Assets | PASS | None created |
| R-25 Contrast | PASS | Same palette tokens; axe color-contrast 0 in setup and the ledger, light and dark |
| R-26 Controls | PASS | Click-through covers every control |
| R-27 States | PASS | Unchanged from G-011 |
| R-32 Keyboard | PASS | Arrows and j/k, Enter, Escape, `/`; rows below the fold are reached through search in the check |
| R-34 Themes | PASS | `ledger-light-1440.png`, `ledger-dark-1440.png`, `ledger-*-1024.png` |
| R-35 Click-through | PASS | `click-through.txt` |
| R-36 Claims | PASS | The value-pair note names the pairs actually used |
| R-38 Fake content | PASS | Fixture data |
| R-39 axe, names, landmarks | PASS | 0 violations in 4 runs |
| R-40 Performance claims | PASS | None made |

## Still open

- At 1,024 px the In TFS column scrolls sideways inside the ledger panel (not the page).
- A multi-value with no spaces ("Qualification;Acceptance") breaks inside the word when the column is narrow.
- Not run inside the real ADO frame (V-002, V-003).
