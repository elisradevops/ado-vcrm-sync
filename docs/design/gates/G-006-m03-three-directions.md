# G-006: Mockup M03, three visual directions at ENERGY 3

| Field | Value |
|---|---|
| Deliverable | `prototypes/m03/`: the workspace in three directions (DEC-072): **1 Instrument panel**, **2 Two-sided ledger**, **3 Triage board**. Built on prototype A's stack with 2,000 example rows through the real comparison core; switch with the Direction control or `?d=instrument|ledger|triage`. For the owner to pick or mix. |
| Date | 2026-12-06 |
| anti-slop version | 4.0.2 (`80ff9f6`), mode during (DEC-021) |
| Direction | DESIGN.md with ENERGY 3 (DEC-070) and a second, bundled typeface (DEC-071) |
| Design Read | Reading this as: a dense reconciliation workspace for internal engineering PMs, in a distinct-instrument style with its own character inside Azure DevOps, dial ENERGY 3 / RHYTHM 2 / MOTION 2 |
| Themes checked | light and dark, each direction |
| Widths checked | 1,024 and 1,440 px; 900 px for the stacked layout |
| Evidence | `evidence/G-006/<direction>/click-through.txt` (28 checks each, all PASS), screenshots per direction; `evidence/G-006/contrast.txt` (42 new pairs, all AA). Script: `prototypes/gate.cjs m03 <out> ?d=<direction>` |
| **Result** | **PASS** (all three directions) |

## What each direction answers (owner's findings, DEC-070)

| Finding | 1 Instrument panel | 2 Two-sided ledger | 3 Triage board |
|---|---|---|---|
| Too grey and flat | A dark command band; panels lifted off a tinted canvas | Warm Customer side, cool TFS side | Status-tinted tiles and group bands |
| Spreadsheet-like | A state band on each row's left edge | Each row reads as Customer, comparison, TFS | Rows grouped worst first under sticky group bands |
| No summary moment | Large readouts plus one stacked bar of the whole run; both filter | A balance header: Customer total, the comparison in the seam, TFS total | Status tiles plus "Where they differ": a bar per field that filters |
| Generic ADO look | Barlow Semi Condensed numbers; instrument styling | Source Serif 4 headings; ledger layout | Archivo heavy numbers; board layout |

## Block 1: Hard Gate (each direction)

| Rule | Result | Evidence |
|---|---|---|
| R-02 Em dashes | PASS | grep over `prototypes/m03`: none |
| R-03 Overflow | PASS | 0 px at 1,024 and 1,440 in both themes, per direction; matrix scrolls inside its panel with pinned columns; stacks below 1,024 |
| R-17 Statistics without a source | PASS | All numbers computed from the example run |
| R-18 | N/A | DEC-024 |
| R-23 Assets | PASS | No logo or icons created; typefaces are licensed fonts (OFL-1.1) bundled via npm, not drawn assets |
| R-24 Navigation | PASS | None |
| R-25 Contrast | PASS | `contrast.txt`: 42 new pairs, lowest 5.42:1; earlier pairs from G-003; axe color-contrast 0 in 5 runs per direction |
| R-26 Controls that do nothing | PASS | Readouts, tabs, tiles and field bars all filter; Show every field, Show all requirements, Try again work |
| R-27 States | PASS | `state-*.png` per direction; the incomplete run marks every Customer only row provisional |
| R-28 | N/A | DEC-024 |
| R-32 Keyboard and focus | PASS | Same keyboard contract as G-004, all checks pass in each direction; Tab reaches every control with a visible ring |
| R-33 | PASS | None |
| R-34 Themes | PASS | `light-*.png`, `dark-*.png` per direction |
| R-35 | PASS | `npm run build` in `prototypes/`, then the gate script; click-through files |
| R-36 Fabricated claims | PASS | None |
| R-37 Direction | PASS | DESIGN.md (ENERGY 3) and the Design Read above |
| R-38 Realistic fake content | PASS | "Example data only, generated" on the bar; names carry "(example)" |
| R-39 Names, landmarks, reduced motion | PASS | axe 0 violations; native buttons; pointer cursor everywhere; reduced motion in shared CSS |
| R-40 Performance claims | PASS | Scrolling 2,000 rows: median frame 16.7 ms, no frame over 50 ms, each direction. The first-rows timing hook was not added to M03 (performance was compared in G-004/G-005) |

## Block 2: Purpose-Gate (bold choices and their reasons)

| Rule | Result | Reason |
|---|---|---|
| R-01 Gradients | PASS | Only the separator's hairline, drawn as a background line |
| R-04 Icons | PASS | Only the pair and field marks, which carry status |
| R-06 Typography | PASS | One display face per direction for numbers and headings (DEC-071); body and data stay in the host font; IDs stay monospace |
| R-07 Background patterns | PASS | None |
| R-08 Button arrows | PASS | None |
| R-09 Badges | PASS | Status marks and counts only, each with text |
| R-10 Glass | PASS | None |
| R-12 Shadow | PASS | One elevation level for working panels over the canvas, so the matrix and inspector read as objects (ENERGY 3 depth) |
| R-13 Glow | PASS | None |
| R-14 Identical cards | PASS | Triage tiles differ by status tint and order of severity |
| R-19 Motion | PASS | No row animation (MOTION 2) |
| R-22 Illustrations | PASS | None |
| Colored left edge (instrument rows) | PASS | It marks real state: differs, one side only, exception. Matches have none |

## Block 3: Liveliness

| Item | Result | Evidence |
|---|---|---|
| Dials declared | PASS | ENERGY 3 / RHYTHM 2 / MOTION 2 |
| The output matches the dials | PASS | Each direction has a strong summary moment and state color; the matrix stays calm |
| One focal point per screen | PASS | The summary first, then the matrix |
| Whitespace is structural | PASS | Panels separated by the canvas |
| One deliberate accent | PASS | The diff red; other colors are semantic (DEC-032) |
| An identity motif | PASS | The pair mark everywhere; the ledger makes it the layout |
| Design Read declared | PASS | Above |

## Block 4: Craftsmanship and Quality Locks

| Item | Result | Evidence |
|---|---|---|
| C-1 Intentionality | PASS | Each bold choice answers one of the owner's four findings (table above) |
| C-2 Functional completeness | PASS | Click-through |
| C-3 Content-driven composition | PASS | Summaries come from the run's own numbers and fields |
| C-4 Resilience | PASS | States, themes, widths, keyboard only, per direction |
| C-5 Evidence over claims | PASS | Click-through and contrast files |
| R-05 Template layouts | PASS | Workspaces, not page templates |
| R-11 Radius | PASS | 6 px panels, 4 px controls, 2 px marks: three levels, each by role |
| R-15 | N/A | DEC-024 |
| R-16 Buzzwords | PASS | None |
| R-20 Generic if renamed | PASS | Each direction has its own structure and type |
| R-21 Dark mode | PASS | Follows the OS with a toggle |
| R-29 Palette | PASS | Host neutrals, the diff set, plus one direction-specific pair (instrument band; ledger side tints; triage status tints) |
| R-30 Clone | PASS | Own layouts and type |
| R-31 Reasons | PASS | Comments in `m03.css` per direction |

## Found while building (not a gate item)

- **DEC-053 is defeated by common words.** In the ledger, SYS-3.16's TFS title is unrelated ("Deploy the antenna mast"), but both titles contain "the", so the rule (no shared word of 3+ letters) doesn't flag it. Ignoring common words such as "the", "and" and "shall" would fix it. Needs the owner's decision.
