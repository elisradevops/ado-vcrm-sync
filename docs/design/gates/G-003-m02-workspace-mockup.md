# G-003: Mockup M02, workspace with exceptions and dictionary pairing

| Field | Value |
|---|---|
| Deliverable | `docs/design/mockups/m02-workspace.html`: the second design proposal for Q-002 and Q-005. M01 is kept as history. |
| Decisions applied | DEC-026–DEC-047 and the comparison rules N-1–N-11 (DEC-044) |
| Date | 2026-12-06 |
| anti-slop version | 4.0.2 (`80ff9f6`), mode during (DEC-021) |
| Design Read | Reading this as: a dense reconciliation workspace for internal engineering PMs, in a distinct-instrument style that sits calmly inside Azure DevOps, dial ENERGY 2 / RHYTHM 2 / MOTION 2. |
| Themes and widths checked | Light and dark at 1024, 1280 and 1440 px; 900 px for the stacked layout |
| Evidence | `evidence/G-003/`: `click-through.txt` (67 checks), `gate-m02.cjs`, screenshots |
| **Result** | **PASS** |

**What M02 adds over M01:**
- **Warning orange** for errors and integrity problems (DEC-033).
- **Exception rows with their own chip**, and both run-level and row-level items in the Exceptions tab (DEC-036, DEC-045).
- **The matrix:** five compared fields, pinned identity columns, and horizontal scroll inside the matrix (DEC-034); one field skipped under N-11.
- **Inline dictionary pairing** with re-comparison and a change history (DEC-037, DEC-038).
- **A profile switcher** (DEC-041).
- **Inspector notes naming the comparison rule** that made two values equal (N-1, N-10).
- **No AI anywhere:** setup is manual, matching the "works without AI" position, since PF-06 is still open.

**Scope limits:**
- **Host colors are simulated** (V-003).
- **The matrix is not virtualized:** 168 example rows.
- **These product panels show a "Not built in this mockup" notice:** the source panels, the dictionary editor panel, and run-level actions.
- **The report download is a CSV.** The product's report is a styled .xlsx (DEC-039).
- **Not shown here:** the standalone sign-in and its project picker (DEC-043), which are a separate screen.

## Block 1: Hard Gate

| Rule | Result | Evidence |
|---|---|---|
| R-02 Em dashes (DEC-025) | PASS | `grep -c "—" m02-workspace.html` returns 0 |
| R-03 Overflow (DEC-022, DEC-029) | PASS | Page overflow is 0 px at 1024, 1280 and 1440 in both themes. At 1,024 px the field marks are visible beside the pinned columns. Below 1,024 px the inspector stacks under a 480 px matrix with no overflow. The tap-target clause is N/A per DEC-022. |
| R-17 Statistics without a source | PASS | Counts come from labeled example data |
| R-18 Testimonials | N/A | DEC-024 |
| R-23 Assets | PASS | The logo is a placeholder, "[logo not designed]" |
| R-24 Navigation | PASS | No navigation links. Both tabs and the profile switcher act. |
| R-25 Contrast | PASS | 36 base pairs, 14 diff pairs (G-002) and 13 warning-orange pairs, all at or above AA in both themes: warning text 5.69:1 to 10.20:1, warning edge 4.29:1. axe `color-contrast` finds 0 issues in 8 runs. |
| R-26 Controls that do nothing | PASS | Click-through 67/67. Placeholder actions show a visible notice and carry a `// TODO(product)` marker. |
| R-27 States | PASS | First run, loading (progress and Cancel), error (cause and fix), incomplete run (orange banner, provisional label), row-level exceptions, a column not compared (N-11), filtered to nothing |
| R-28 FAQ | N/A | DEC-024 |
| R-32 Keyboard and focus | PASS | Tab reaches every control (the profile switcher, Export, History, the five status chips plus All, search, matrix rows, the separator, Prev/Next/Copy, and the inspector region), each with a 2 px ring. Arrow keys and j/k move, Enter goes to the inspector, Escape goes back or closes the dialogs, `/` focuses search, and the separator resizes with the keyboard. |
| R-33 Patching via scripts | PASS | Everything is written in the page source |
| R-34 Both themes | PASS | `light-*.png`, `dark-*.png`; axe 0 in both |
| R-35 Run and click-through | PASS | Playwright: 67 recorded checks, 0 failing, no console errors. This includes the pairing flow: save without a value asks for one; pairing "EMI" with "EMC" re-compares 3 rows and drops the exception count by 3; the history lists the change. |
| R-36 Fabricated claims | PASS | None |
| R-37 Direction | PASS | DESIGN.md (DEC-026–DEC-032) |
| R-38 Fabricated content | PASS | All data labeled as examples. The history entries are named "Example user A/B". |
| R-39 Semantics and affordances | PASS | axe finds 0 violations in 8 runs. `cursor: pointer` is on all enabled controls. Reduced motion turns the animation off. The page has lang, a title, landmarks and one h1. |
| R-40 Media and performance | PASS | No media, no third-party scripts, no claims |

## Block 2: Purpose-Gate

| Rule | Result | Reason |
|---|---|---|
| R-01, R-07, R-10, R-13, R-22 | PASS | None used |
| R-04 Icons | PASS | Only the pair mark (DEC-026 identity motif), with a "!" variant for exceptions, always labeled |
| R-06 Typography | PASS | The host font, plus monospace for IDs and codes only (DEC-026) |
| R-08 Arrows | PASS | None |
| R-09 Badges | PASS | The status chips are filters. "provisional" and "! value not in dictionary" mark real states. |
| R-12 Shadow | PASS | Only on the two modal dialogs (elevation) |
| R-14 Cards | PASS | No cards |
| R-19 Motion | PASS | MOTION 2: a 150 ms inspector fade and the progress bar; rows never animate; reduced motion is respected |

## Block 3: Liveliness

| Item | Result | Evidence |
|---|---|---|
| Dials declared and matched | YES | ENERGY 2 / RHYTHM 2 / MOTION 2. The summary strip and the paired inspector are the deliberate rhythm breaks. |
| Focal point | YES | The Differs-filtered matrix with the selected requirement |
| Structural whitespace | YES | Rules and spacing separate sources, summary, matrix and inspector |
| One deliberate accent | YES | The red ≠ marks what differs. Green and blue-violet carry only diff meaning, and orange only problems (DEC-032, DEC-033). |
| Identity motif | YES | The two-source pair mark in every status, chip, row and inspector header |
| Design Read declared first | YES | Above |

## Block 4: Craftsmanship and Quality Locks

| Item | Result | Evidence |
|---|---|---|
| C-1 to C-5 | PASS | Decisions trace to DESIGN.md or a DEC entry. Everything works. Every area serves reconciliation. All states, themes, widths and keyboard paths are checked. No claims. |
| R-05 Template layout | PASS | Not a dashboard template. Hero and landing parts N/A (DEC-024). |
| R-11 Radius | PASS | 2 px controls and chips, 4 px dialogs |
| R-15 CTAs | N/A | DEC-024. Labels state the action: "Save pair", "Compare again", "Read again", "Export report". |
| R-16 Buzzwords | PASS | None |
| R-20 Generic if renamed | PASS | The pair mark and paired inspector are specific to this product |
| R-21 Dark mode | PASS | Follows the system, with a working toggle (DEC-031) |
| R-29 Palette | PASS | Host neutrals, host blue (focus and selection), the semantic diff set (DEC-032) and warning orange (DEC-033). Written reasons are in DESIGN.md. |
| R-30 Clone | PASS | Host neutrals allowed (DEC-023) |
| R-31 Reasons | PASS | In DESIGN.md and the DEC entries |

## Fixes before delivery

All found by this gate run, fixed, and checked again:
1. **R-03:** screen-reader labels in the far-right matrix cells escaped the scroll box and widened the page by 126 px. The scroll box is now a positioning context.
2. **R-39 / axe `scrollable-region-focusable`:** the inspector body scrolled but couldn't be reached by keyboard. It's now a labeled, focusable region.
3. **R-03 / usability:** at 1,024 px the pinned columns hid every field mark. Below 1,280 px the title column narrows to 170 px and the inspector to 360 px, and the table has an explicit width so long titles can't stretch it.
4. **Test corrections:** the rule-note check clicked stale rows, and the "Show all" count was hard-coded. It now compares with the All chip.

## Open points for review (not failures)

- **Q-018:** the status labels. **EXC-4:** stakeholders to confirm the new exception types (DEC-045).
- **V-003:** re-check every color pair against the real host theme.
