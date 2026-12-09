# G-054: Mockup M15, the visual part of the fix spec on 0.1.1 (plan Phase B)

| Field | Value |
|---|---|
| Deliverable | `prototypes/m15/` (gate script `prototypes/m15-gate.cjs`): six scenes, each switchable between **Now (0.1.1)** and the proposal, in the product's own components and tokens. **1 Saved-query list (#1):** the real `QueryPicker`, its list as wide as it needs (up to 640 px) within the room right of the input (measured on focus and resize), names and folders wrapped, the type as small text on the folder line, a shorter placeholder. **2 Setup cards (#2):** the source tabs become the body's first row; one body column; equal card heights. **A** the column at the heading icon, **B** at the heading text. **3 Worksheet (#5):** **A** a list box with the question in words, **B** a radio list with each sheet's size and a Hidden tag; both name the sheet beside the file after the choice, with Change sheet. **4 AI panel (#6, #7):** a one-sentence summary whose counts are the table's, a secondary meta line naming the checks run, the instruction, Undo and Read again beside the summary, the pairs in stable columns (column, TFS field, state, confidence, why), the app's check result visible and AI's reason folded; amber only for Needs your review. **A** one table, review rows first; **B** grouped by state, Needs your review never folded. **5 Codes and cells (#3, #8):** every value of a paired choice column as one row with its rows, TFS value and source (TFS value, saved pair, matching rule, AI draft, no match); Accept or Reject per row; Accept all proposed; counts that add up, and what Unresolved means. **A** codes and cells in one table per field, **B** as two tabs. **6 Counts (#9):** each number with its unit and the sum written out; "Not in the selected query"; the requirement text on a Customer only row. **A** an accounting under the summary, **B** one line with details on request. Example data, invented. |
| Date | 2026-12-09 |
| anti-slop version | 4.0.2 (`80ff9f6`) |
| Mode | during |
| Direction | DESIGN.md complete; ENERGY 4 / RHYTHM 2 / MOTION 3 (DEC-073); no new motion |
| Design Read | Reading this as: a setup and review workspace for internal engineering PMs, in a distinct-instrument style, dial ENERGY 4 / RHYTHM 2 / MOTION 3. |
| Themes checked | light and dark |
| Widths checked | 1,600 and 1,250 px; 1,250 px at 125% zoom (1,000 CSS px); the stacked 512 px |
| Evidence | `evidence/G-054/`: `gate.txt` (65 checks), `m15-click-through.webm`, Now / A / B in both themes at the widths above, the open query list at each width (now and proposed) |
| **Result** | **PASS** (mockup; not delivered as product) |
| Owner's pick | 2026-12-09: scene 1 as proposed, **2A** (column at the heading icon), **3B** (list of sheets), **4B** (grouped by state), **5A** (one table per field), **6A** (accounting, always shown) (DEC-104) |

## Block 1: Hard Gate

| Rule | Result | Evidence |
|---|---|---|
| R-02 Em dashes in UI text (DEC-025) | PASS | `grep -c "—"` on `m15/App.tsx` and `m15/m15.css`: 0 and 0 |
| R-03 Overflow at and above the minimum width (DEC-022) | PASS | `gate.txt`: no page overflow and no spilling button label, A and B × 2 themes × 4 widths; tables scroll inside their box below 760 px |
| R-17 Statistics without a source | PASS | Counts are invented example data and add up (50 + 8 + 7 + 3 = 68), marked in the mock bar |
| R-18 Fictional testimonials | N/A | DEC-024 |
| R-23 Assets created without confirmation | PASS | Existing icons only (`warning`, `checkmark_circle`, `info`, `dismiss`, `lightbulb`, `ai-read`, `arrow_undo`, `arrow_clockwise`, `arrow_upload`, `cloud`, `vcrm-file`, `document_table`, `edit`, `text_bullet_list_tree`, `side-customer`, `side-tfs`); three names first used were not in the set and were replaced, none added |
| R-24 Navigation to things that don't exist | PASS | None |
| R-25 Contrast | PASS | New uses of existing tokens: Needs review text `#4f3422` on `#fff7c2` 10.47:1, `#ffca16` on `#302008` 10.26:1; secondary text on the review tint `#60646c` on `#fff7c2` 5.47:1, `#b0b4ba` on `#302008` 7.55:1; the AI draft chip `#1b458f` on `#e8ecf3` 7.72:1, `#768fbc` on `#142138` 4.93:1; meta line `#60646c` on `#fcfcfd` 5.79:1, `#b0b4ba` on `#111113` 9.06:1 (`contrast-check.py`); axe 0 violations, 12 runs |
| R-26 Controls that do nothing | PASS | Each scene's controls act (`gate.txt`, recording); Undo, Read again and "What AI was sent" are the product's own and shown for placement |
| R-27 Missing states | PASS | Worksheet: none chosen, chosen, Change; AI: applied, needs review, not compared, not used; codes: accepted, proposed, rejected, unresolved, resolved by choice; counts: complete. Empty and error states are the product's, unchanged |
| R-32 Keyboard and visible focus | PASS | `gate.txt`: arrows and Enter choose in the real picker; Tab reaches the scene controls with a focus ring; radio rows show focus on their row |
| R-33 Patching via scripts | PASS | Hand-written files |
| R-34 A theme that breaks | PASS | Both themes, screenshots and axe |
| R-35 Not run, or no recorded click-through | PASS | `m15-click-through.webm` and the 65 checks of `gate.txt` |
| R-36 Fabricated claims | PASS | The AI panel's check line names only the checks `checkStudy` runs (Phase A) |
| R-37 Without direction | PASS | DESIGN.md complete |
| R-38 Fabricated, realistic-looking content | PASS | "Example data only: invented names and codes" in the mock bar |
| R-39 Accessible names, reduced motion, zoom | PASS | axe 0; tables have captions and header cells; tabs use `aria-selected`; 125% zoom checked; no new motion |
| R-40 Media dimensions, performance claims | PASS | No media; no claims |

## Block 2: Purpose-Gate

| Rule | Result | Reason / evidence |
|---|---|---|
| R-01 Gradients and glow | PASS | None |
| R-04 Icons | PASS | Each state's icon sits beside its word; no icon alone carries meaning |
| R-06 Typography | PASS | The workspace's faces and sizes |
| R-07 Background patterns | PASS | None |
| R-08 Button arrows | PASS | None |
| R-09 Badges | PASS | Source chips say where a TFS value came from (spec #8: provenance); Hidden says a sheet is hidden |
| R-10 Glassmorphism | PASS | None |
| R-12 Shadow | PASS | The workspace's shadows only |
| R-13 Glow | PASS | None |
| R-14 Identical cards | PASS | The setup cards are the product's steps; the sheet rows are a list, not cards |
| R-19 Animations | PASS | None added |
| R-22 Illustrations | PASS | None |

## Block 3: Liveliness

| Item | Result | Evidence |
|---|---|---|
| Dials declared | PASS | Design Read above |
| The output matches the dials | PASS | ENERGY 4 kept through state colour and typographic contrast for counts; RHYTHM 2: one table treatment reused across scenes 4 and 5 |
| One focal point per screen | PASS | Per scene: the summary sentence, then the rows needing you |
| Whitespace is structural | PASS | Product spacing; one body column per card |
| One deliberate accent | PASS | The product blue; amber only for what needs action |
| An identity motif | PASS | The two sides stay in the counts (file and query) and the ledger |
| Design Read declared before generating | PASS | Declared at the start of this work |

## Block 4: Craftsmanship and Quality Locks

| Item | Result | Evidence |
|---|---|---|
| C-1 Intentionality | PASS | What changes and why, under each scene |
| C-2 Functional completeness | PASS | R-27 above |
| C-3 Content-driven composition | PASS | Columns follow what the PM must decide: what, where to, how sure, why |
| C-4 Resilience | PASS | Themes, four widths, zoom, keyboard (`gate.txt`) |
| C-5 Evidence over claims | PASS | `gate.txt`, recording, screenshots |
| R-05 Template layouts or uniform rhythm | PASS | Tables only where rows are compared side by side |
| R-11 Radius variation | PASS | The workspace's radii |
| R-15 Generic CTAs | N/A | DEC-024 |
| R-16 Buzzwords | PASS | None |
| R-20 Still generic if the name were swapped | PASS | Carries this product's facts: Customer IDs, codes, TFS values, query membership |
| R-21 Dark mode | PASS | Both themes |
| R-29 Palette size | PASS | The workspace palette, no new colour |
| R-30 A clone of a popular product | PASS | Own components |
| R-31 Every major decision has a one-line reason | PASS | Under each scene; header of `m15/App.tsx` |

## Fixes before delivery

The first full run failed 10 of 65:
- axe `aria-allowed-attr` on 5B's tabs (`aria-pressed` on `role="tab"`): removed, selection styled from `aria-selected`.
- 1 at 512 px: the list (left 143, 480 wide) passed the window's edge: its width now comes from the room right of the input, measured on focus and resize.
- 4B: "Needs your review" could be folded: it is now a plain section, never a `details`.
- 5B: choices made in 5A carried over: each variant now starts fresh.

The re-run passed 65 of 65.
