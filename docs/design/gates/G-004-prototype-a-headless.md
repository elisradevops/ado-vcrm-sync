# G-004: Prototype A, headless TanStack Table and TanStack Virtual with our own CSS

| Field | Value |
|---|---|
| Deliverable | `prototypes/a/`: library prototype A for PF-07 and DEC-P08. It is the M02 workspace slice: a virtualized matrix with pinned ID and title columns, status and field marks, filter chips with counts, a persistent resizable inspector with the word diff, and the keyboard model. 2,000 example rows go through the real comparison core. Throwaway after the library choice. |
| Date | 2026-12-06 |
| anti-slop version | 4.0.2 (`80ff9f6`), mode during (DEC-021) |
| Direction | DESIGN.md complete for this scope (DEC-026–DEC-033); M02's tokens reused unchanged |
| Design Read | Reading this as: a dense reconciliation workspace for internal engineering PMs, in a distinct-instrument style that sits calmly inside Azure DevOps, dial ENERGY 2 / RHYTHM 2 / MOTION 2 |
| Themes checked | light and dark (standalone; the host theme waits for V-003) |
| Widths checked | 1,024 and 1,440 px; 900 px for the stacked layout |
| Evidence | `evidence/G-004/`: `click-through.txt` (28 checks, all PASS), screenshots of both themes, both widths and every state. Script: `prototypes/gate.cjs a` |
| **Result** | **PASS** |

## Block 1: Hard Gate

| Rule | Result | Evidence |
|---|---|---|
| R-02 Em dashes in UI text (DEC-025) | PASS | `grep "—"` over `prototypes/a`, `common`: none |
| R-03 Overflow at and above the minimum width (DEC-022) | PASS | 0 px page overflow at 1,024 and 1,440, both themes; the matrix scrolls sideways inside its own area with the ID and title pinned (`light-1024.png`); below 1,024 the inspector stacks |
| R-17 Statistics without a source | PASS | Every count is computed from the example run; the bar says the data is generated |
| R-18 Fictional testimonials | N/A | DEC-024 |
| R-23 Assets created without confirmation | PASS | No logo or icon set: the wordmark is plain text; marks are the existing pair-mark glyphs |
| R-24 Navigation to things that don't exist | PASS | No navigation: export, history and the Exceptions tab are left out rather than shown inert |
| R-25 Contrast (both themes, status and diff colors) | PASS | M02's tokens unchanged, each pair checked with `contrast-check.py` in G-003; axe color-contrast: 0 violations in light, dark, incomplete, loading and error |
| R-26 Controls that do nothing | PASS | Click-through: every chip filters, search filters, Try again recovers, Show all requirements clears, the separator resizes |
| R-27 States: empty, loading, error, incomplete run, partial retrieval | PASS | `state-empty.png`, `state-loading.png`, `state-error.png`, `state-incomplete.png` (banner, and every Customer only row marked provisional: 35 of 35 on screen) |
| R-28 Generic FAQ | N/A | DEC-024 |
| R-32 Keyboard and visible focus | PASS | `/` search; arrows, j and k move; Enter opens the inspector; Escape returns to the row; arrow keys keep working past the rendered rows; the separator resizes by keyboard; Tab reaches every control with a visible ring (11 stops; the grid is one stop) |
| R-33 Patching via scripts | PASS | None |
| R-34 A theme that breaks | PASS | `light-*.png`, `dark-*.png` |
| R-35 Not run, or no recorded click-through | PASS | `npm run build` in `prototypes/`, then `node gate.cjs a`; `click-through.txt` |
| R-36 Fabricated claims | PASS | Performance numbers are labeled as relative, one machine, Chromium |
| R-37 Without direction | PASS | Direction in DESIGN.md; Design Read above |
| R-38 Fabricated, realistic-looking content | PASS | "Example data only, generated" on the bar; project named "Falcon (example)" |
| R-39 Names, native elements, reduced motion, landmarks | PASS | axe 0 violations in 5 runs; buttons and inputs are native; pointer cursor on every control; reduced motion handled in shared CSS |
| R-40 Unmeasured performance claims | PASS | Measured: first rows about 177 ms after navigation; scrolling 2,000 rows: median frame 16.7 ms, no frame over 50 ms (3 runs) |

## Block 2: Purpose-Gate

| Rule | Result | Reason |
|---|---|---|
| R-01 Gradients and glow | PASS | None |
| R-04 Icons | PASS | None beyond the pair-mark and field-mark glyphs, which carry status |
| R-06 Typography | PASS | Host font plus monospace for IDs (DEC-026) |
| R-07 Background patterns | PASS | None |
| R-08 Button arrows | PASS | None |
| R-09 Badges | PASS | Only the status marks and counts, each with text |
| R-10 Glassmorphism | PASS | None |
| R-12 Shadow | PASS | Only the pressed chip's inset line |
| R-13 Glow | PASS | None |
| R-14 Identical cards | PASS | No cards |
| R-19 Animations match MOTION 2 | PASS | No row animation; no transitions beyond the browser's |
| R-22 Illustrations | PASS | None |

## Block 3: Liveliness

| Item | Result | Evidence |
|---|---|---|
| Dials declared | PASS | ENERGY 2 / RHYTHM 2 / MOTION 2 |
| The output matches the dials | PASS | Calm surface; the run state and the differences are the strong moments |
| One focal point per screen | PASS | The matrix, with the inspector as its detail |
| Whitespace is structural | PASS | Compact rows; spacing separates bar, filters and work area |
| One deliberate accent | PASS | The diff red (DEC-032) |
| An identity motif | PASS | The two-source pair mark in chips, rows and the inspector |
| Design Read declared before generating | PASS | Above |

## Block 4: Craftsmanship and Quality Locks

| Item | Result | Evidence |
|---|---|---|
| C-1 Intentionality | PASS | Every element maps to a decision (DEC-030, DEC-032, DEC-036, PF-04) |
| C-2 Functional completeness | PASS | Click-through; nothing inert |
| C-3 Content-driven composition | PASS | The layout is M02's, which was content-driven |
| C-4 Resilience | PASS | States, both themes, both widths, keyboard only |
| C-5 Evidence over claims | PASS | `click-through.txt` |
| R-05 Template layouts or uniform rhythm | PASS | A workspace, not a page template |
| R-11 Radius variation | PASS | 2 px throughout, as M02 |
| R-15 Generic CTAs | N/A | DEC-024 (labels say what happens: "Try again", "Show all requirements") |
| R-16 Buzzwords | PASS | None |
| R-20 Still generic if the name were swapped | PASS | The pair mark and the diff convention identify it |
| R-21 Dark mode forced, or the toggle deferred | PASS | Follows the OS with a toggle (DEC-031) |
| R-29 Palette size | PASS | Host neutrals plus the diff set (DEC-032) |
| R-30 A clone | PASS | Own motif; host colors only where DEC-023 allows |
| R-31 Every major decision has a reason | PASS | Comments and the decisions above |

## Not in this prototype (known gaps, not failures)

- **Column resizing** (named in Q-005) is not built. TanStack Table has it built in (`enableColumnResizing`); it would be added with the product build.
- **The Exceptions tab, export and dictionary history** are left out: they don't test the library.
- **Inside the real ADO frame:** not tested here (V-002).

## Fixes before delivery

One keyboard defect was found and fixed before this report: Escape did not return focus to the row when the selection had not changed (no re-render). Focus is now also moved on the next frame.
