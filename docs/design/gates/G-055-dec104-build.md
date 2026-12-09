# G-055: The visual part of the fix spec, built (DEC-104, plan Phase C)

| Field | Value |
|---|---|
| Deliverable | The owner's M15 pick (G-054, DEC-104) in the product. **Query list:** `QueryPicker` measures the room right of the input when it opens and on resize (`--qp-room`); the list is up to 640 px wide inside it, names and folders wrap, the type sits on the folder line, placeholder "Search or paste a link". **Setup cards (2A):** the source tabs moved from the heading row into the body as its first row; the 28 px body indent is gone, so every row starts at the heading icon; side-by-side cards stretch to equal height. **Worksheet (3B):** a radio list of sheets in workbook order with each sheet's size (from the workbook's own range, `readWorkbook().rowsOf`) and a Hidden tag; after the choice the file line names the sheet with Change sheet (which drops everything read from it); the two old sheet lists are gone. **AI panel (4B):** a one-sentence summary whose counts are the applied state, Undo and Read again beside it, a secondary line with model, time and the checks run, the instruction, "What AI was sent", then the pairs grouped by state (Needs your review as a plain section; Applied; Kept your choice; Not compared; Not used) in a table: column, TFS field, state, confidence, why (the app's check visible, AI's reason folded). **Codes and cells (5A):** `CodeReview` replaces the suggestion sentence, the amber questions, "Choose each one" and the cell list: one table per field from `codeReviewRows` (every distinct value with its rows, TFS value and source: TFS value, saved pair, matching rule, no longer in TFS, no match, AI draft, needs reading), Accept and Reject per row, Accept all proposed (each checked against the field's list), Ask AI to read N cells, and a counts line that adds up. **Counts (6A):** the results' counts sentence is replaced by an accounting (`countsAccounting`): file rows → Customer IDs, work items → Customer IDs, matched by status, one side, and the list's sum written out; the TFS figure in the summary is now the query's work items. |
| Date | 2026-12-09 |
| anti-slop version | 4.0.2 (`80ff9f6`) |
| Mode | during |
| Direction | DESIGN.md complete; ENERGY 4 / RHYTHM 2 / MOTION 3; no new motion |
| Design Read | Reading this as: a setup and review workspace for internal engineering PMs, in a distinct-instrument style, dial ENERGY 4 / RHYTHM 2 / MOTION 3. |
| Themes checked | light and dark (the synthetic sample flow run in both; the rest of the e2e as before) |
| Widths checked | 1,600 and 1,250 px, 1,250 px at 125% zoom (1,000 CSS px), the stacked 760 px (new DEC-104 block); 512 CSS px (200% zoom) as before |
| Evidence | `evidence/G-055/`: `e2e-click-through.txt` (484 checks on the production build, 0 failing), `sample-flow-dark.txt` (18 checks, dark), the query list and setup cards at the four widths, the AI panel, code table and accounting in light and dark |
| **Result** | **PASS** |

## Block 1: Hard Gate

| Rule | Result | Evidence |
|---|---|---|
| R-02 Em dashes in UI text (DEC-025) | PASS | `grep -c "—"` on `CodeReview.tsx`, `AiStudyPanel.tsx`, `Ledger.tsx`, `WorkspaceApp.tsx`, `QueryPicker.tsx`: 0 each |
| R-03 Overflow at and above the minimum width (DEC-022) | PASS | e2e: "DEC-104 The query list stays inside the window…" at 1,600, 1,250, 1,000 and 760 px; the 200% zoom checks pass; the AI and code tables scroll inside their own box |
| R-17 Statistics without a source | PASS | Every number is counted from the run; the accounting's sum is computed, and a unit test checks it adds up |
| R-18 Fictional testimonials | N/A | DEC-024 |
| R-23 Assets created without confirmation | PASS | Existing icons only; none added |
| R-24 Navigation to things that don't exist | PASS | None |
| R-25 Contrast | PASS | The same token pairs as G-054 (all AA, `contrast-check.py`); axe 0 violations on "code review table", "code review with a cell to read" (light and dark), and the setup and AI runs |
| R-26 Controls that do nothing | PASS | e2e: Accept, Reject, Accept all proposed, choosing a value, Ask AI, Accept AI's reading, Change sheet, Undo, Read again each act and are checked |
| R-27 Missing states | PASS | Worksheet: none chosen, chosen, changed; AI: applied, needs review, kept your choice, not compared, not used, undone, failed; codes: accepted, proposed, rejected, unresolved, no longer in TFS, cell needing reading, AI draft; counts: incomplete and old kept results (no query total) handled |
| R-32 Keyboard and visible focus | PASS | Radio rows show the focus ring on their row; Accept and Reject carry the code in their names ("Accept M-B as METHOD-B"); the picker's arrows, Enter and Escape unchanged (e2e) |
| R-33 Patching via scripts | PASS | Source edits, reviewed |
| R-34 A theme that breaks | PASS | Light and dark screenshots of the new parts |
| R-35 Not run, or no recorded click-through | PASS | `e2e-click-through.txt` (484) and `sample-flow-dark.txt` (18) |
| R-36 Fabricated claims | PASS | The AI panel's check line names only what `checkStudy` checks; "Pairs you set yourself are never changed by AI" is what `applyStudy` does (A7, e2e) |
| R-37 Without direction | PASS | DESIGN.md complete |
| R-38 Fabricated, realistic-looking content | PASS | Test data is the invented fixtures |
| R-39 Accessible names, reduced motion, zoom | PASS | Tables with captions and header cells; the counts line reads with spaces between its parts (a unit test found it read "2 accepted1 proposed"; fixed); no new motion; 125% and 200% zoom checked |
| R-40 Media dimensions, performance claims | PASS | No media; `codeReviewRows` and `countsAccounting` are linear in rows |

## Block 2: Purpose-Gate

| Rule | Result | Reason / evidence |
|---|---|---|
| R-01 Gradients and glow | PASS | None |
| R-04 Icons | PASS | Each state's icon beside its word |
| R-06 Typography | PASS | The workspace's faces and sizes |
| R-07 Background patterns | PASS | None |
| R-08 Button arrows | PASS | None |
| R-09 Badges | PASS | Source chips carry provenance (spec #8); Hidden says a sheet is hidden |
| R-10 Glassmorphism | PASS | None |
| R-12 Shadow | PASS | The workspace's shadows |
| R-13 Glow | PASS | None |
| R-14 Identical cards | PASS | Sheet rows are a list; tables only where values are compared side by side |
| R-19 Animations | PASS | None added |
| R-22 Illustrations | PASS | None |

## Block 3: Liveliness

| Item | Result | Evidence |
|---|---|---|
| Dials declared | PASS | Design Read above |
| The output matches the dials | PASS | State colour and typographic weight for counts; one table treatment for the AI and code reviews |
| One focal point per screen | PASS | Per step: the summary line, then what needs a decision |
| Whitespace is structural | PASS | One body column per card |
| One deliberate accent | PASS | The product blue; amber only for what needs action |
| An identity motif | PASS | The two sides in the accounting (file and query) |
| Design Read declared before generating | PASS | Declared with G-054 |

## Block 4: Craftsmanship and Quality Locks

| Item | Result | Evidence |
|---|---|---|
| C-1 Intentionality | PASS | Each change traces to a spec item and DEC-104 |
| C-2 Functional completeness | PASS | R-27 above |
| C-3 Content-driven composition | PASS | Columns follow the decision: what, how many rows, which TFS value, from where |
| C-4 Resilience | PASS | Four widths, two zooms, both themes, old kept results without the query total |
| C-5 Evidence over claims | PASS | Click-through logs and screenshots |
| R-05 Template layouts or uniform rhythm | PASS | Tables only where values are compared side by side; the rest keeps the step layout |
| R-11 Radius variation | PASS | The workspace's radii |
| R-15 Generic CTAs | N/A | DEC-024 |
| R-16 Buzzwords | PASS | None |
| R-20 Still generic if the name were swapped | PASS | Customer IDs, codes, TFS values, query membership |
| R-21 Dark mode | PASS | Both themes |
| R-29 Palette size | PASS | No new colour |
| R-30 A clone of a popular product | PASS | Own components |
| R-31 Every major decision has a one-line reason | PASS | DEC-104; comments at each change |

## Changes to existing checks

- **The calm-page budget (DEC-091)** now leaves the code table out, in both controls and height. With 5A every proposed code has its own Accept and Reject (spec #8 asks for per-pair review), which a fixed control budget cannot hold. The table has its own checks (counts add up, sources, accept, unresolved). Owner to note: the setup page is taller when many codes are proposed.
- Checks that targeted the replaced controls (the sheet list box, the suggestion sentence, the amber questions, "Choose each one", the cell list, "Read the layout again", the counts sentence) now target the new ones, with the same intent.

## Fixes before delivery

- A unit test found the codes' counts line read without spaces ("2 accepted1 proposed") by assistive technology: spaces added.
- The accounting first said "(rows without an ID, IDs used twice: N Exceptions)" with N counting all one-side Exceptions, which is wrong when the query also repeats an ID: it now says only what it knows ("each an Exception").
- The first e2e run after the build failed 2 checks that still measured the old layout (the Values list, the calm height); updated as above. The re-run passed 484 of 484.
