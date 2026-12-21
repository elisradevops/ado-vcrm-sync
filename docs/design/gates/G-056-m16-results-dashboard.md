# G-056: Mockup M16, the results dashboard (owner finding 2, 2026-12-21)

| Field | Value |
|---|---|
| Deliverable | `prototypes/m16/` (gate script `prototypes/m16-gate.cjs`): one results screen four ways, switchable: **Now (0.1.2)** and three proposals, in the product's own components and tokens, on 260 rows generated through the real comparison core. **Every proposal:** the summary and the filters merged (the status chips are the filters, each with its shape, colour and count, over the thin proportion beam); the file and the query reduced to "rows → IDs" and "items → IDs", with the full accounting (as in 0.1.2, plus the left-out line of 2026-12-21) one info click away; actions as icon buttons with a name and a tooltip (Export filled; Update with its count as a badge; New comparison; Change setup; Reset column widths); notices as one quiet line; **resizable columns** (drag a header border, arrow keys 16 px, Shift 48 px, Home or double-click to reset one, the Reset icon for all, minimum widths, kept per person). **A, one bar:** chips, the two one-line counts and the info button on the first line, actions at the right; notices and search on the second. **B, the two-sided header kept, small:** the Customer total, the beam with the chips under it, and the TFS total on one short row (the product's identity motif, DEC-077). **C, table first:** one toolbar (chips, search, a filter icon with a menu, a summary button, actions); the summary (totals, beam, accounting) opens from one button. Example data, invented. |
| Date | 2026-12-21 |
| anti-slop version | 4.0.2 (`80ff9f6`) |
| Mode | during |
| Direction | DESIGN.md complete; ENERGY 4 / RHYTHM 2 / MOTION 3 (DEC-073); no new motion |
| Design Read | Reading this as: a dense reconciliation workspace for internal engineering PMs, in a distinct-instrument style, dial ENERGY 4 / RHYTHM 2 / MOTION 3. |
| Themes checked | light and dark |
| Widths checked | 1,600 and 1,250 px; 1,250 px at 125% zoom (1,000 CSS px, the product's stacked layout); the stacked 512 px |
| Evidence | `evidence/G-056/`: `gate.txt` (106 checks), `m16-click-through.webm`, Now / A / B / C in both themes at 1,600 px and in light at 1,000 and 512 px, the open accounting (A) and the open summary (C) |
| **Result** | **PASS** (mockup; not delivered as product) |
| Owner's pick | **Open.** To be recorded as a DEC after the owner chooses A, B or C. |

## What the numbers say (from `gate.txt`)

| Space above the table, px, in a 900 px window | Now | A | B | C |
|---|---|---|---|---|
| 1,600 px wide, notice shown | 394 | 115 | 118 | 75 |
| 1,250 px wide, notice shown | 437 | 153 | 147 | 113 |

In a 720 px window the table shows 3 to 4 rows today and 8 to 9 in each proposal (the readout under the window in the mockup).

## Block 1: Hard Gate

| Rule | Result | Evidence |
|---|---|---|
| R-02 Em dashes in UI text (DEC-025) | PASS | `grep -c "—"` on `m16/App.tsx` and `m16/m16.css`: 0 and 0 |
| R-03 Overflow at and above the minimum width (DEC-022) | PASS | `gate.txt`: no sideways page overflow and nothing clipped, A, B and C × 2 themes × 4 widths |
| R-17 Statistics without a source | PASS | Counts are example data and add up (247 + 3 + 7 + 1 = 258), marked in the mock bar |
| R-18 Fictional testimonials | N/A | DEC-024 |
| R-23 Assets created without confirmation | PASS | Existing icons only (`arrow_download`, `arrow_sync`, `vcrm-file`, `edit`, `arrow_undo`, `arrow_clockwise`, `info`, `filter`, `search`, `text_bullet_list_tree`, `side-customer`, `side-tfs`, the status icons); none added |
| R-24 Navigation to things that don't exist | PASS | None |
| R-25 Contrast | PASS | Only existing tokens; axe (WCAG 2 A/AA, 2.1 AA, 2.2 AA) 0 violations, 18 runs (A, B, C × 2 themes × 3 widths) |
| R-26 Controls that do nothing | PASS | Chips, search, the field filter, the info popover, the summary, column resize and reset act (`gate.txt`, recording); Export, Update, New comparison, Change setup and Retry are the product's own and shown for placement |
| R-27 Missing states | PASS | Notice off and on; filter on and off; summary open and closed; popover open and closed; a column at its minimum and its default; Update disabled when no Differs (label changes) |
| R-32 Keyboard and visible focus | PASS | `gate.txt`: Tab order through the bar; arrow keys, Shift, Home on a column border; Escape closes the popover and the menu with focus returned; a tooltip shows on keyboard focus and Escape hides it |
| R-33 Patching via scripts | PASS | Hand-written files |
| R-34 A theme that breaks | PASS | Both themes, screenshots and axe |
| R-35 Not run, or no recorded click-through | PASS | `m16-click-through.webm` and the 106 checks of `gate.txt` |
| R-36 Fabricated claims | PASS | The row counts under each screen are measured in the page |
| R-37 Without direction | PASS | DESIGN.md complete |
| R-38 Fabricated, realistic-looking content | PASS | "Example data only" in the mock bar |
| R-39 Accessible names, reduced motion, zoom | PASS | Every icon button has an `aria-label` equal to its tooltip; handles are `role="separator"` with value, min and max; reduced motion removes the tooltip's fade; 125% zoom checked |
| R-40 Media dimensions, performance claims | PASS | No media; no claims |

## Block 2: Purpose-Gate

| Rule | Result | Reason / evidence |
|---|---|---|
| R-01 Gradients and glow | PASS | None |
| R-04 Icons | PASS | Icon-only controls are the owner's request (2026-12-21); each is named and has a tooltip; status chips keep word and shape |
| R-06 Typography | PASS | The workspace's faces and sizes |
| R-07 Background patterns | PASS | None |
| R-08 Button arrows | PASS | None |
| R-09 Badges | PASS | One: Update's count of Differs |
| R-10 Glassmorphism | PASS | None |
| R-12 Shadow | PASS | The popover uses the workspace's shadow family |
| R-13 Glow | PASS | None |
| R-14 Identical cards | PASS | No cards |
| R-19 Animations | PASS | None added; the tooltip's 300 ms delay moved from a transition to an animation with the same timing |
| R-22 Illustrations | PASS | None |

## Block 3: Liveliness

| Item | Result | Evidence |
|---|---|---|
| Dials declared | PASS | Design Read above |
| The output matches the dials | PASS | ENERGY 4 kept through the beam, the state colours and the large totals (B); RHYTHM 2: one bar treatment, broken at the beam |
| One focal point per screen | PASS | The table; the beam and chips as its header |
| Whitespace is structural | PASS | Product spacing |
| One deliberate accent | PASS | The product blue; amber only for the notice |
| An identity motif | PASS | Two sides: the file and the query in every proposal; the two flanking totals in B |
| Design Read declared before generating | PASS | Declared at the start of this work |

## Block 4: Craftsmanship and Quality Locks

| Item | Result | Evidence |
|---|---|---|
| C-1 Intentionality | PASS | What changes and why, under the window |
| C-2 Functional completeness | PASS | R-27 above |
| C-3 Content-driven composition | PASS | The top answers three questions in order: how many of each, where it went, what to do |
| C-4 Resilience | PASS | Themes, four widths, zoom, keyboard (`gate.txt`) |
| C-5 Evidence over claims | PASS | `gate.txt`, recording, screenshots, the measured heights above |
| R-05 Template layouts or uniform rhythm | PASS | One bar, not a card grid |
| R-11 Radius variation | PASS | The workspace's radii |
| R-15 Generic CTAs | N/A | DEC-024 |
| R-16 Buzzwords | PASS | None |
| R-20 Still generic if the name were swapped | PASS | Customer IDs, query membership, left-out rows |
| R-21 Dark mode | PASS | Both themes |
| R-29 Palette size | PASS | The workspace palette, no new colour |
| R-30 A clone of a popular product | PASS | Own components |
| R-31 Every major decision has a one-line reason | PASS | Under the window; header of `m16/App.tsx` |

## Fixes before delivery

The first full run failed 18 of 99; the later runs found 5 more. Real defects fixed:
- The column handles were half outside their cell, which clips its content, so a drag missed them: they now sit inside the cell's right edge. The product hides every `role="separator"` at the stacked width; the handles stay at every width.
- The accounting popover ran off the window's right edge: it is measured on open and shifted in.
- **A hidden tooltip of a button near the right edge widened the page** (a sideways scrollbar at 512 px). With icon-only actions at the right edge this would hit the product too: a tooltip now takes no room until hovered or focused. The product's `Tip` needs the same rule when M16 is built.
- Escape on the open popover first dismissed the button's tooltip: the tooltip stays away while the popover is open.
- C's toolbar wrapped its actions to a second line at 1,600 px: the changed-field filter became a filter icon with a menu, and "N of M shown" appears only while a filter is on. One line at 1,600 px; it wraps below 1,024 px.
- At the stacked width the mock's fixed-height frame cut off the details panel: the frame is as tall as its content there, as the product's page is.
- Test mistakes, not defects: 5 actions not 6, tooltip delay, drag offset, Tab count.

The final run passed 106 of 106.

## What the owner decides

A, B or C; then, if it is not A, what to bring back (for example B's flanking totals into C's summary). The next step is to build the pick in `Ledger.tsx` and `workspace.css`, with its own gate.
