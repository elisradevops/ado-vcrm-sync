# G-007: Mockup M03 at ENERGY 4 and MOTION 3, inside a simulated ADO frame

| Field | Value |
|---|---|
| Deliverable | `prototypes/m03/`, second round: the same three directions pushed to ENERGY 4 / MOTION 3 (DEC-073) and shown inside a simulated, unbranded ADO frame by default (DEC-074; switch with the Frame control or `?host=0`). |
| Date | 2026-12-06 |
| anti-slop version | 4.0.2 (`80ff9f6`), mode during (DEC-021) |
| Design Read | Reading this as: a dense reconciliation workspace for internal engineering PMs, in a distinct-instrument style with its own character inside Azure DevOps, dial ENERGY 4 / RHYTHM 2 / MOTION 3 |
| Themes and widths | light and dark; 1,024 and 1,440 px; 900 px stacked; all inside the frame |
| Evidence | `evidence/G-007/<direction>/click-through.txt` (28 checks each, all PASS), screenshots; `evidence/G-007/contrast.txt` (17 new pairs) |
| **Result** | **PASS** (all three directions) |

Items unchanged since G-006 keep their evidence there. This report covers what changed.

## What changed

| | 1 Instrument panel | 2 Two-sided ledger | 3 Triage board |
|---|---|---|---|
| Stronger color | Teal product color on the band's rim and the active readout | Solid Customer (brown) and TFS (blue) sides with white numbers | Solid status tiles with white numbers; the "All" tile in the product color |
| Bigger visuals | A status ring ("18% to review") beside 46 px readouts; a thicker run bar | A two-sided beam: Customer only, in both (by status), TFS only | The ring inside the "All" tile; thicker field bars |
| Motion (MOTION 3) | Ring and bar segments settle in 500 ms when numbers change | The beam settles in 500 ms | Ring and field bars settle in 500 ms |
| Everywhere | Bolder display type (700–800); a status-colored inspector header; the selected row tinted teal with a teal marker; the inspector content slides in over 180 ms; rows never animate | | |
| Inside ADO | No product wordmark inside the frame (ADO's breadcrumb names it); host font; fits the hub content width at 1,024 px | | |

## Checks for what changed

| Rule | Result | Evidence |
|---|---|---|
| R-25 Contrast, new pairs | PASS | `contrast.txt`: every text pair passes AA, lowest 5.58:1 (white on the teal tile). One non-text pair failed in the first try, teal on the dark band at 2.94:1. Inside the band it now uses the light teal (7.91:1, 5.90:1 on the pressed readout, 9.19:1 on the dark band) |
| R-19 Motion matches the dial, and R-39 reduced motion | PASS | With reduced motion, the inspector animation is `none` and the summary transitions are `0s` in all three directions; without it, `insp-in` and `0.5s` (checked in Chromium) |
| R-03, R-34 inside the frame | PASS | 0 px page overflow at 1,024 and 1,440 in both themes, per direction; stacks below 1,024 |
| R-32 Keyboard and focus | PASS | The same keyboard contract passes in each direction; the frame placeholders are not focusable (`aria-hidden`) |
| R-30 Clone (the frame) | PASS | Placeholders only: grey squares, a breadcrumb and a "Simulated host" tag; no Microsoft logo or product imagery (DEC-023) |
| R-01 Gradients | PASS | None (the separator's line only) |
| R-12 Shadow | PASS | Unchanged: one elevation level for panels |
| Palette (R-29) | PASS | One product color (teal), chosen because no semantic color uses it; semantic colors keep their meaning (DEC-032) |

## Defects found and fixed in this round

- **Triage tile text was dark instead of white:** a general button color rule had higher specificity. Fixed.
- **The ledger seam stretched the pair marks:** a number-width rule also matched each mark's inner element. Fixed.
- **Teal on the dark band was below 3:1:** fixed as above.
- **Screenshots caught the inspector mid-animation:** the gate now waits 400 ms before each screenshot.
