# G-058: Mockup M17, the details window (owner request, 2026-12-21)

| Field | Value |
|---|---|
| Deliverable | `prototypes/m17/`: the side panel with the proposed expand button, and the details window in two variants: **A** a field list on the left with the comparison filling the right; **B** one scroll with every differing field open. Beyond Compare style: aligned Customer and TFS panes, line numbers, a gutter mark, hatched blanks, changed words marked, "same after rules" lines, folded identical lines, a difference map, next and previous difference, hidden characters, choice fields one row per value, the update bar. Four example requirements (long English, Hebrew, an exception with an inline pairing, a TFS only row). Invented data. Published as a private artifact for the owner to click through. |
| Date | 2026-12-21 |
| anti-slop version | 4.0.2 (`80ff9f6`) |
| Mode | during |
| Direction | DESIGN.md complete; ENERGY 4 / RHYTHM 2 / MOTION 3 (DEC-073); no new motion |
| Themes, widths | light and dark; 1,500, 1,000 and 512 px |
| Evidence | `evidence/G-058/`: `chk17.txt` (24 checks: layout, axe, keyboard, folds, hidden characters, Hebrew right to left), screenshots of A, B and the Hebrew row in dark |
| **Result** | **PASS** (mockup; not delivered as product) |
| Owner's pick | 2026-12-21: **A**; the expand icon accepted (DEC-110) |

Fixes made while building the mockup: the dialog's layout left a band above the footer (flex column instead of rows); lines paired by position (an inserted line shifted every pair), so pairing is by likeness; removed words on the red tint were slightly light in the light theme (the product's own `--del-ink` and `--del-bg` now).
