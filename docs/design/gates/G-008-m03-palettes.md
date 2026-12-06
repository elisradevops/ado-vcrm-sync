# G-008: Mockup M03, four color palettes from one system

| Field | Value |
|---|---|
| Deliverable | `prototypes/m03/` with a Palette control (`?p=p1..p4`): four palettes built from Radix Colors by fixed rules (DEC-075), applied to all three directions, inside the simulated ADO frame. |
| Date | 2026-12-06 |
| anti-slop version | 4.0.2 (`80ff9f6`), mode during (DEC-021) |
| Design Read | As G-007 (ENERGY 4 / RHYTHM 2 / MOTION 3) |
| Evidence | `evidence/G-008/`: `contrast.txt` (41 pairs × 4 palettes × 2 themes), `triage-p1..p4/click-through.txt` (28 checks each), `sweep-instrument-ledger.txt` and `sweep-triage.txt` (axe and overflow for every direction, palette and theme), `shots/` (16 screenshots) |
| **Result** | **PASS** |

## The rules every palette follows

| Role | Source |
|---|---|
| Surfaces, lines, text | One neutral scale: steps 1–3 for surfaces, 6 and 8 for lines, 11 and 12 for text |
| Product color, selection, focus, "one side only" | One accent scale |
| Differs and removed / added / exception | Red / green / amber scales, used only for that meaning |
| Tinted areas | Step 3, with step-11 text, or step 12 where step 11 misses WCAG AA (Radix tunes step 11 for APCA) |
| Solids that carry text | The first of steps 9–11 where white or dark text passes 4.5:1 |
| The simulated ADO frame | Keeps the host's own colors; never takes our palette |

## Checks

| Rule | Result | Evidence |
|---|---|---|
| R-25 Contrast | PASS | `contrast.txt`: all 41 pairs pass in every palette and theme. The first sweep found 5 accent-text elements below AA in the ledger (P2, P4 light); they now use the AA rule, and the pairs were added to the check |
| R-29 Palette size | PASS | Exactly five hue families per palette, each with one role |
| R-39 axe | PASS | 0 violations for every direction × palette × theme (24 runs) |
| R-03 Overflow | PASS | 0 px in all 24 runs |
| Full gate | PASS | Triage board, 28 of 28 in each palette |
| R-30 Clone | PASS | The palettes are built from an open color system, not copied from a product |
