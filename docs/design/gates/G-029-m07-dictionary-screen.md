# G-029: Mockup M07, the dictionary screen

| Field | Value |
|---|---|
| Deliverable | Mockup M07 (`prototypes/m07/`) for the owner's task 6 ("user can define, edit and save entries for the run or customer project"): every saved value pair of the project in one place. The editor is shared by all three options: change a pair's TFS value, remove a pair (Undo until saved), add a pair (a code already paired or no TFS value is refused with the fix), search codes and TFS values. Each pair shows how many rows of the current file use it, or "not in this file"; a code the file uses without a pair comes first. There is an unsaved-changes count with Discard and Save. Three places for it: **A** a drawer from the Values step, **B** a second view inside the Values step ("In this file" / "All saved pairs"), **C** a Dictionary page beside Setup and Results. |
| Date | 2026-12-07 |
| Direction | DESIGN.md: the Clean look (DEC-080), product palette and Manrope, the shipped header (mark A). Only the product's own classes plus `m07.css` for the editor, drawer and page |
| Evidence | `evidence/G-029/`: `click-through.txt` (22 checks, all PASS), each option in light and dark at 1,440 px and light at 1,024 px |
| **Result** | **PASS** (a mockup for the owner's pick) |

## Checks

| Check | Result |
|---|---|
| axe, options A, B and C, light and dark | 0 violations each (after the fix below) |
| 1,024 px, every option | No horizontal overflow |
| Editor behavior (change, remove and Undo, add with refusals, search with a way back, save) | PASS |
| Option A: a modal dialog; Escape closes it and focus returns to its button | PASS |
| Console errors | none |

## Found and fixed during the gate

- **R-32, heading order:** on the Dictionary page (C) the field headings jumped from `h1` to `h3`. They now sit one level under the page heading: `h2` there, `h3` under a step or in the drawer.
- The search box inherited the results filter bar's right alignment; it now starts the editor's toolbar.

## Notes

- **Saving is simulated.** In the product it saves the project's setup document with its version check (DEC-081), as Compare does today.
- **Copy found while building:** the shipped Values step says "Pairs last for this session", but pairs are saved with the project's setup on Compare. The text is corrected when the chosen option is built.
