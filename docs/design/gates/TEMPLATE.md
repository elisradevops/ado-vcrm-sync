# G-nnn: <deliverable name>

| Field | Value |
|---|---|
| Deliverable | <wireframe / prototype / increment: what and where> |
| Date | YYYY-MM-DD |
| anti-slop version | 4.0.2 (`80ff9f6`) |
| Mode | during |
| Direction | DESIGN.md complete? yes / **no: draft without direction (ENERGY 1 / RHYTHM 1 / MOTION 1)** |
| Design Read | Reading this as: ... |
| Themes checked | light / dark (extension: host theme; standalone: toggle) |
| Widths checked | minimum width (Q-017) and ... |
| **Result** | **PASS / FAIL** (one FAIL means not delivered) |

## Rules for filling this in

- One line per item: PASS, FAIL or N/A, followed by the evidence.
- A PASS without evidence counts as a FAIL.
- N/A only with a decision reference.

## Block 1: Hard Gate (every item must be clear)

| Rule | Result | Evidence |
|---|---|---|
| R-02 Em dashes in UI text (DEC-025) | | grep result |
| R-03 Overflow at and above the minimum width (DEC-022) | | screenshots / Playwright |
| R-17 Statistics without a source | | |
| R-18 Fictional testimonials | N/A | DEC-024: internal tool, no testimonials |
| R-23 Assets created without confirmation | | |
| R-24 Navigation to things that don't exist | | |
| R-25 Contrast below WCAG AA (both themes, including status and diff colors) | | contrast-check.py output per pair |
| R-26 Controls that do nothing | | click-through |
| R-27 Missing states: empty, loading, error, incomplete run, partial retrieval | | screenshots of each |
| R-28 Generic FAQ | N/A | DEC-024 |
| R-32 Keyboard (Tab, Enter, Escape, matrix keys) and visible focus | | test names / recording |
| R-33 Patching via scripts | | |
| R-34 A theme that breaks | | both-theme screenshots |
| R-35 Not run, or no recorded click-through | | build command + recording link |
| R-36 Fabricated claims | | |
| R-37 Without direction and not labeled as a draft | | |
| R-38 Fabricated, realistic-looking content | | sample data labeled as examples |
| R-39 Accessible names, native elements, alt text, reduced motion, lang/title/landmarks, zoom | | axe report |
| R-40 Media dimensions, reserved space, unmeasured performance claims | | |

## Block 2: Purpose-Gate (any use needs a written reason)

| Rule | Result | Reason / evidence |
|---|---|---|
| R-01 Gradients and glow | | |
| R-04 Icons | | |
| R-06 Typography | | |
| R-07 Background patterns | | |
| R-08 Button arrows | | |
| R-09 Badges (status chips need a function) | | |
| R-10 Glassmorphism | | |
| R-12 Shadow | | |
| R-13 Glow | | |
| R-14 Identical cards | | |
| R-19 Animations match the MOTION dial | | |
| R-22 Illustrations | | |

## Block 3: Liveliness (every item must be yes)

| Item | Result | Evidence |
|---|---|---|
| Dials declared | | |
| The output matches the dials | | |
| One focal point per screen | | |
| Whitespace is structural | | |
| One deliberate accent | | |
| An identity motif | | |
| Design Read declared before generating | | |

## Block 4: Craftsmanship and Quality Locks (every item must be clear)

| Item | Result | Evidence |
|---|---|---|
| C-1 Intentionality | | |
| C-2 Functional completeness | | |
| C-3 Content-driven composition | | |
| C-4 Resilience (states, themes, widths, keyboard only) | | |
| C-5 Evidence over claims | | |
| R-05 Template layouts or uniform rhythm (hero and landing parts N/A per DEC-024) | | |
| R-11 Radius variation | | |
| R-15 Generic CTAs | N/A | DEC-024 (action labels still say exactly what happens) |
| R-16 Buzzwords | | |
| R-20 Still generic if the name were swapped | | |
| R-21 Dark mode forced, or the toggle deferred | | |
| R-29 Palette size | | |
| R-30 A clone of a popular product (the ADO host theme is allowed per DEC-023) | | |
| R-31 Every major decision has a one-line reason | | |

## Fixes before delivery

<If any FAIL: what was fixed, and the ID of the new report after the re-run.>
