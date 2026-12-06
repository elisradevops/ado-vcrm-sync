# G-002: Mockup M01, reconciliation workspace (standard diff colors)

| Field | Value |
|---|---|
| Deliverable | Design proposal for Q-002 (workspace layout and navigation) and Q-005 (matrix and inspector): `docs/design/mockups/m01-workspace.html` |
| Date | 2026-12-06 (re-run after DEC-032) |
| anti-slop version | 4.0.2 (`80ff9f6`) |
| Mode | during (project setting, DEC-021) |
| Direction | DESIGN.md (DEC-026–DEC-032). The diff colors follow the standard hybrid convention (DEC-032), replacing the amber accent judged in G-001. |
| Design Read | Reading this as: a dense reconciliation workspace for internal engineering PMs, in a distinct-instrument style that sits calmly inside Azure DevOps, dial ENERGY 2 / RHYTHM 2 / MOTION 2. |
| Themes checked | light and dark (system preference and toggle) |
| Widths checked | 1024, 1280, 1440 (and 900, below the minimum, for the stacked layout) |
| Evidence | `evidence/G-002/`: `click-through.txt` (57 checks), `gate-m01.cjs` (the script that produced it), screenshots |
| **Result** | **PASS** |

**Scope limits.** Each of these is stated rather than hidden:
- **Host colors are simulated.** They are values close to the ADO themes; V-003 will supply the real ones, and the colors must then be checked again.
- **The matrix is not virtualized.** The mockup has 120 example rows; the product virtualizes (PF-02, DEC-P07).
- **No AI features are shown.** PF-06 is open.
- **Source panels and exception actions are placeholders.** They show a visible "Not built in this mockup" notice.
- **The report download is a CSV.** The product's report is an Excel file (Q-006).

## Block 1: Hard Gate

| Rule | Result | Evidence |
|---|---|---|
| R-02 Em dashes in UI text (DEC-025) | PASS | `grep -c "—" m01-workspace.html` returns 0 |
| R-03 Overflow at and above the minimum width (DEC-022) | PASS | Horizontal overflow is 0 px at 1024, 1280 and 1440, in light and dark (`click-through.txt` lines 1–6). At 900 px the inspector stacks under a 480 px matrix with no overflow. The 44 px tap-target clause is N/A per DEC-022: desktop pointer use only, phones out of scope. |
| R-17 Statistics without a source | PASS | No statistics. The counts come from generated example rows, and the mockup bar states "Example data only". |
| R-18 Fictional testimonials | N/A | DEC-024: internal tool, no testimonials |
| R-23 Assets created without confirmation | PASS | No logo: the wordmark reads "VCRM Sync [logo not designed]". No avatars, images or icon set. |
| R-24 Navigation to things that don't exist | PASS | No navigation links. The two tabs (Comparison, Exceptions) both switch to real views. |
| R-25 Contrast below WCAG AA (both themes, including status and diff colors) | PASS | 36 base pairs (G-001) plus 14 diff-color pairs (DEC-032) checked with `contrast-check.py`, all passing: diff text 5.76:1 to 8.42:1, diff marks against the selected row at least 4.22:1. axe `color-contrast` finds 0 issues in 8 runs (2 themes × 4 states). |
| R-26 Controls that do nothing | PASS | Every control acts (`click-through.txt`). Placeholder actions show a visible "Not built in this mockup" notice and carry a `// TODO(product)` in the code. |
| R-27 Missing states (empty, loading, error, incomplete run, partial retrieval) | PASS | Screenshots: `state-first-run.png`, `state-loading.png` (batch progress and Cancel), `state-error.png` (cause and fix), `state-incomplete.png` (banner, provisional label, run-level exception). Filtered to nothing: "No requirements match … Show all". |
| R-28 Generic FAQ | N/A | DEC-024 |
| R-32 Keyboard (Tab, Enter, Escape, matrix keys) and visible focus | PASS | Tab reaches all 20 controls in visual order, each with a 2 px focus ring. Arrow keys and j/k move the selection. Enter moves to the inspector, Escape returns to the row and closes the dialog. `/` focuses search. The separator resizes with arrow keys (420 → 460). |
| R-33 Patching via scripts | PASS | Everything is written in the page source. No patch scripts. |
| R-34 A theme that breaks | PASS | `light-1440.png`, `dark-1440.png`, `light-1024.png`, `dark-1024.png`. axe finds 0 violations in both themes. |
| R-35 Not run, or no recorded click-through | PASS | Run in headless Chromium (Playwright): 57 recorded checks, 0 failing, no console or page errors. See `evidence/G-001/click-through.txt`. |
| R-36 Fabricated claims | PASS | None |
| R-37 Without direction and not labeled as a draft | PASS | DESIGN.md direction applied (DEC-026). The Design Read is declared above. |
| R-38 Fabricated, realistic-looking content | PASS | All content is generated example data, labeled "Example data only: no customer or TFS content". Project and profile names are marked "(example)". |
| R-39 Accessible names, native elements, alt, reduced motion, lang/title/landmarks, zoom | PASS | axe finds 0 violations (WCAG 2A/AA, 2.1 AA, 2.2 AA, best practice) in 8 runs. `cursor: pointer` is on every enabled control. Under reduced motion the inspector animation is `none`. The page has `lang="en"`, a unique title, header/main/aside landmarks, one h1, and no zoom block. |
| R-40 Media dimensions, reserved space, unmeasured performance claims | PASS | No media and no third-party scripts. No performance numbers are claimed. |

## Block 2: Purpose-Gate

| Rule | Result | Reason / evidence |
|---|---|---|
| R-01 Gradients and glow | PASS | None used |
| R-04 Icons | PASS | No icon library. The only glyph is the pair mark (Customer box, relation sign, TFS box): the identity motif (DEC-026), shown with text labels. |
| R-06 Typography | PASS | The host font (Segoe UI), per DEC-026. Monospace only for IDs, work item numbers and the source tags, so identifiers line up and read as codes. No large monospace, no wide-tracked uppercase. |
| R-07 Background patterns | PASS | None |
| R-08 Button arrows | PASS | None |
| R-09 Badges (status chips need a function) | PASS | The status chips are filter buttons (`aria-pressed`). The "provisional" label marks a real state (PF-04). |
| R-10 Glassmorphism | PASS | None |
| R-12 Shadow | PASS | Only on the export dialog: it is modal and sits above the workspace |
| R-13 Glow | PASS | None |
| R-14 Identical cards | PASS | No cards. The source strip has three panels in one row, a deliberate rhythm, each showing different facts |
| R-19 Animations match the MOTION dial | PASS | MOTION 2: an inspector fade (150 ms) explains that its content changed; the progress bar width moves. Matrix rows never animate, and reduced motion turns both off. |
| R-22 Illustrations | PASS | None |

## Block 3: Liveliness

| Item | Result | Evidence |
|---|---|---|
| Dials declared | YES | ENERGY 2 / RHYTHM 2 / MOTION 2 (DESIGN.md §3) |
| The output matches the dials | YES | **Energy 2:** a calm surface with confident moments (the summary counts, the integrity line, the error banner). **Rhythm 2:** one grid, broken by the summary strip and the inspector's paired columns. **Motion 2:** as above. |
| One focal point per screen | YES | The matrix filtered to Differs, with the selected requirement in the inspector |
| Whitespace is structural | YES | Rules and spacing separate sources, summary, matrix and inspector. Compact rows inside the matrix (DEC-026). |
| One deliberate accent | YES | The red differs mark (≠) is the key-moment color: the differing field marks, the Differs count, and the inspector relation. Green and blue-violet appear only with diff meaning (DEC-032). |
| An identity motif | YES | The two-source pair mark repeats in the matrix, the filter chips, the inspector header and the exceptions; the inspector repeats it as paired Customer and TFS columns |
| Design Read declared before generating | YES | Above, and announced before building |

## Block 4: Craftsmanship and Quality Locks

| Item | Result | Evidence |
|---|---|---|
| C-1 Intentionality | PASS | Each decision traces to DESIGN.md or a PF/DEC entry |
| C-2 Functional completeness | PASS | Click-through, 57/57 |
| C-3 Content-driven composition | PASS | Every area serves the reconciliation job: sources, summary and filters, matrix, inspector, exceptions |
| C-4 Resilience (states, themes, widths, keyboard only) | PASS | States, themes, widths and keyboard all checked above |
| C-5 Evidence over claims | PASS | No claims |
| R-05 Template layouts or uniform rhythm | PASS | Not a dashboard template (no stat cards or charts). The structure follows the job. Hero and landing parts are N/A per DEC-024. |
| R-11 Radius variation | PASS | 2 px for controls and chips, 4 px for the dialog. Nothing is pill-shaped except the status dot. |
| R-15 Generic CTAs | N/A | DEC-024. Action labels still say what happens: "Compare again", "Export report", "Read again", "Save report". |
| R-16 Buzzwords | PASS | None |
| R-20 Still generic if the name were swapped | PASS | The two-source pair mark and the paired inspector are specific to this product. The diff colors are deliberately standard, owner decision DEC-032. |
| R-21 Dark mode forced, or the toggle deferred | PASS | Follows the system theme, with a working toggle (DEC-031) |
| R-29 Palette size | PASS | Host neutrals, host blue (focus and selection only), and the semantic diff set: red, green, blue-violet. Its written reason is the standard diff convention (DEC-032). Error red always comes with text or a banner. |
| R-30 A clone of a popular product | PASS | ADO host neutrals are allowed (DEC-023). The identity is our own. |
| R-31 Every major decision has a one-line reason | PASS | Reasons are in DESIGN.md (DEC-026–DEC-031) and in this report |

## Change since G-001

- At the owner's request (DEC-032), amber was replaced with standard diff colors.
- **Inspector word diff:** Git style, left red and struck, right green and underlined.
- **Matrix and filter status:** Beyond Compare style, a red ≠ for differs, blue-violet for one side only, grey for matches.
- **Result:** all 57 click-through checks pass and axe finds 0 violations (`evidence/G-002/click-through.txt`).

## Fixes before delivery (carried over from G-001)

These were found during the gate run, fixed, and checked again:
1. **R-03:** below 1,024 px the matrix collapsed to 0 px height. The page now scrolls at narrow widths: a 60vh matrix with the inspector below it.
2. **Liveliness (one accent):** amber filled whole matrix cells, a yellow wall. It's now a small ≠ mark per differing field.
3. **Copy:** a decorative `=≠` between the totals was replaced with plain counts ("117 customer rows · 117 TFS items").
4. **Toasts stacked on top of each other.** Now only one toast shows at a time.
5. **R-26:** a `// TODO(product)` marker was added to the placeholder handlers.

The gate script was also corrected twice: the tab-order expectation, and the recording of the full tab order.

## Open points for review (not gate failures)

- **Q-018:** the status labels in the UI ("Matches / Differs / Customer only / TFS only") still need stakeholder confirmation.
- **V-003:** recheck every color pair, including the diff colors, once the real host theme variables are known.
- **The inspector's navigation buttons wrap onto a second line at the default 420 px width.** Acceptable, but worth tightening in the next iteration.
