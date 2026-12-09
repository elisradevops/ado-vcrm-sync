# G-051: Mockup M14, interaction feedback (Pass 3 proposal)

| Field | Value |
|---|---|
| Deliverable | `prototypes/m14/` (gate script `prototypes/m14-gate.cjs`): the component review's feedback proposal in five live scenes, built from the product's components, tokens and keyframes. **1 Updating TFS:** the confirmation holds its heading and buttons while the check runs; each result group reveals; per-item progress while writing; the result only after TFS answers and the query is read again; Unconfirmed and "could not be refreshed" (Pass 1) keep their own words. **2 Dictionary:** the edited cell's tint lets go over 1.2 s; "Unsaved" with the count until the save succeeds; Remove becomes Undo in place with the focus kept; success confirmed in the footer. **3 Filters and search:** the existing glide; "N of 31 shown" at once, the same count the actions use; focus never moves; the screen reader hears the count once typing pauses. **4 File and Compare:** the file name holds its place while its state changes (Reading workbook, Layout ready, Needs review, not a workbook); the beam's existing settle acknowledges the run; the focus goes to the results heading. **5 Copy and export:** a check named "Copied" for 1.5 s after the clipboard accepts; a refused copy in words; the export toast names its scope. One choice for the owner, how a confirmed result is acknowledged: **A** quiet, it fades in (220 ms); **B** lively, the success mark pops once (340 ms), the counts run up (800 ms, as the summary's do) and a filter click gives the count a 400 ms colour emphasis. Each motion's purpose is written under its scene. Example data; waits simulated. |
| Date | 2026-12-09 |
| anti-slop version | 4.0.2 (`80ff9f6`) |
| Mode | during |
| Direction | DESIGN.md complete; MOTION 3 (DEC-073: short transitions only where they explain change; rows never animate; reduced motion turns it all off); motion tokens of G-026 to G-028 |
| Design Read | Reading this as: a dense reconciliation workspace for internal engineering PMs, in a distinct-instrument style with its own character inside Azure DevOps, dial ENERGY 4 / RHYTHM 2 / MOTION 3. |
| Themes checked | light and dark |
| Widths checked | 1,280 and 1,024 px, and 512 CSS px (1,024 px at 200% zoom) |
| Evidence | `evidence/G-051/`: `gate.txt` (48 checks), `m14-click-through.webm` (the recorded click-through of every scene, variant B), A light and B dark at 1,280 and 512 px, reduced motion |
| **Result** | **PASS** (mockup; not delivered as product) |
| Owner's pick | 2026-12-09: **B**, lively (DEC-102) |

## Block 1: Hard Gate

| Rule | Result | Evidence |
|---|---|---|
| R-02 Em dashes in UI text (DEC-025) | PASS | `grep -c "—"` on `m14/App.tsx` and `m14/m14.css`: 0 and 0 |
| R-03 Overflow at and above the minimum width (DEC-022) | PASS | `gate.txt`: no overflow and no spilling button label, 2 variants × 2 themes × 3 widths |
| R-17 Statistics without a source | PASS | Counts are the Falcon fixture's (31 rows; 5 Differs), marked example data |
| R-18 Fictional testimonials | N/A | DEC-024 |
| R-23 Assets created without confirmation | PASS | Existing Fluent icons only (`checkmark_circle`, `warning`, `copy`, `arrow_undo`, `arrow_sync`, `arrow_download`, `arrow_upload`, `vcrm-file`, `search`) |
| R-24 Navigation to things that don't exist | PASS | None |
| R-25 Contrast | PASS | New colour uses: the success mark `#193b2d` on `#f9f9fb` 11.71:1 and on `#fcfcfd` 12.01:1, `#3dd68c` on `#18191b` 9.38:1 and on `#111113` 10.06:1; "Unsaved" tag `#4f3422` on `#fff7c2` 10.47:1, `#ffca16` on `#302008` 10.26:1; the count's emphasis `#1b458f` 8.93:1, `#768fbc` 5.77:1 (it ends on the ink colour); axe 0 violations (8 runs) |
| R-26 Controls that do nothing | PASS | Every scene control acts (`gate.txt`, the recording); the mock bar switches variant, reduced motion and theme |
| R-27 Missing states | PASS | Each scene shows its working, success and failure states: checking, ready, would fail, not checked, writing, confirmed, unconfirmed, refresh failed; unsaved, saving, saved, save failed; reading, ready, needs review, not a workbook; copied, copy refused |
| R-32 Keyboard and visible focus | PASS | `gate.txt`: focus to the check's summary when it ends; Remove becomes Undo with the focus kept (Enter); the filter and the search keep the focus; Compare moves it to the results heading; focus rings are the workspace's, instant |
| R-33 Patching via scripts | PASS | Hand-written files |
| R-34 A theme that breaks | PASS | Both themes, screenshots and axe |
| R-35 Not run, or no recorded click-through | PASS | `m14-click-through.webm` and the 48 checks of `gate.txt` |
| R-36 Fabricated claims | PASS | None |
| R-37 Without direction | PASS | DESIGN.md complete |
| R-38 Fabricated, realistic-looking content | PASS | "Example data only; waits are simulated" in the mock bar |
| R-39 Accessible names, reduced motion, zoom | PASS | axe 0; reduced motion (OS): no element animates or transitions, the words and the success mark stay (`m14-reduced-motion.png`); live regions say each result once; 512 px checked |
| R-40 Media dimensions, performance claims | PASS | No media; animations use opacity and transform, except the 1.2 s cell tint (background colour on one cell) |

## Block 2: Purpose-Gate

| Rule | Result | Reason / evidence |
|---|---|---|
| R-01 Gradients and glow | PASS | None |
| R-04 Icons | PASS | Each icon carries a state with words beside it |
| R-06 Typography | PASS | Manrope, the workspace's sizes |
| R-07 Background patterns | PASS | None |
| R-08 Button arrows | PASS | None added |
| R-09 Badges | PASS | "Unsaved": says the dictionary has edits the project does not have |
| R-10 Glassmorphism | PASS | None |
| R-12 Shadow | PASS | The workspace's shadows only |
| R-13 Glow | PASS | None |
| R-14 Identical cards | PASS | Scenes are review scaffolding, not product layout |
| R-19 Animations | PASS | Every motion has its purpose written under its scene; all within 100 to 800 ms and the existing tokens; no idle or looping motion except the spinner while work runs; rows never move |
| R-22 Illustrations | PASS | None |

## Block 3: Liveliness

| Item | Result | Evidence |
|---|---|---|
| Dials declared | PASS | Design Read above |
| The output matches the dials | PASS | MOTION 3: motion only where it explains a change (a decision, a result, a moved selection); B is the upper end, A the lower |
| One focal point per screen | PASS | Per scene: the control just used and its result |
| Whitespace is structural | PASS | Product spacing |
| One deliberate accent | PASS | The product blue; green only for a confirmed success |
| An identity motif | PASS | The beam (two sides) acknowledges a run |
| Design Read declared before generating | PASS | Declared at the start of this work |

## Block 4: Craftsmanship and Quality Locks

| Item | Result | Evidence |
|---|---|---|
| C-1 Intentionality | PASS | One-line purpose per motion, on the page |
| C-2 Functional completeness | PASS | R-27 above |
| C-3 Content-driven composition | PASS | Feedback says what happened in the product's words (counts, scope, names) |
| C-4 Resilience | PASS | Themes, widths, keyboard, reduced motion (`gate.txt`) |
| C-5 Evidence over claims | PASS | `gate.txt`, recording, screenshots |
| R-05 Template layouts or uniform rhythm | PASS | Review scaffolding only; the product layouts are unchanged |
| R-11 Radius variation | PASS | The workspace's radii |
| R-15 Generic CTAs | N/A | DEC-024 |
| R-16 Buzzwords | PASS | None |
| R-20 Still generic if the name were swapped | PASS | The feedback carries this product's facts (work items, revisions, scope) |
| R-21 Dark mode | PASS | Follows the OS; the mock bar's Theme list stands in for the toggle |
| R-29 Palette size | PASS | The workspace palette |
| R-30 A clone of a popular product | PASS | Own components |
| R-31 Every major decision has a one-line reason | PASS | Purposes on the page; header of `m14/App.tsx` |

## Fixes before delivery

The first gate run failed "1 The confirmation's buttons do not move between Checking and Ready to update" (294 → 396 px): the result groups pushed the buttons down. Fixed by reserving the body's room from the start (`.m14-body`); the re-run passed (404 → 404), 48 of 48.
