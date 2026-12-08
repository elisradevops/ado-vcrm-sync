# G-047: Mockup M12, the ALM marking and ADO's dry run (DEC-100)

| Field | Value |
|---|---|
| Deliverable | `prototypes/m12/`: the product's pages as built after G-046, with what DEC-100's build would add. Screens: **1** results and details, with four details to choose: a dictionary pair to a value TFS lacks (FAL-2.3), a value a cascade rule rules out (FAL-2.7), a code with no pair (FAL-3.2, amber, with the two-way hint), and a field left out of an update because TFS marks it read-only (FAL-1.1); **2** the Dictionary with a pair TFS no longer accepts (the setup's "values to pair" uses the same marking); **3** the confirmation while ADO's dry run checks each work item (progress, Cancel, Update off); **4** the confirmation after the check: "Will be updated" and "Would fail", the button counting only the items that pass. Two ways to mark values TFS lacks: **A** red text with a stop shape, inline ("TFS lacks this value · Contact the ALM team"); **B** a solid red "ALM" chip with the stop shape, its note in a tooltip (hover and focus) and in words in the details. Example data (Falcon); the results table is shortened. |
| Date | 2026-12-08 |
| Direction | DESIGN.md §5 (red keeps one meaning family: what is wrong; status never by colour alone), DEC-092 palette, DEC-094 inside ADO, DEC-095 icons (one new shape proposed: the stop), DEC-085 the confirmation, PF-04 |
| Evidence | `evidence/G-047/`: every screen and variant, standalone and inside ADO, light and dark; 1,024 px for results A and B, the Dictionary and the checked confirmation A and B; `gate.txt` (158 checks) |
| **Result** | **PASS** (mockup; not delivered as product) |
| Owner's pick | 2026-12-08: **B**, the red "ALM" chip with the stop shape; its note in a tooltip (hover and focus) and in words in the details |

## Checks

| Check | Result |
|---|---|
| axe: 11 screen/variant/detail states × light and dark × standalone and inside ADO (44 runs) | 0 violations |
| R-25 / WCAG 1.4.11: every visible icon against the colour behind it, the same 44 states | All at least 3:1 |
| Every icon decorative (`aria-hidden`) or named | PASS on every state |
| Contrast of the red (contrast-check.py): text `#ce2c31` on surface 5.08:1, on the selected row's tint 4.40:1 (fails) so the selected row uses `#aa2a2e`, 5.75:1; dark `#ff9592` on `#111113` 8.95:1; chip white on `#ce2c31` 5.21:1, dark `#1c2024` on `#ec5d5e` 4.91:1 | PASS |
| A: every value TFS lacks says "Contact the ALM team" in its row, with the stop shape | PASS |
| The code with no pair stays an amber Exception, no ALM marking; its details carry the two-way hint | PASS |
| B: the chip's accessible name carries the note; the note shows on keyboard focus and Escape hides it (WCAG 1.4.13) | PASS |
| A field left out names the field and the reason | PASS |
| Checking: a modal dialog, Cancel focused, Update off until the check ends, progress in words, Escape closes | PASS |
| Checked: the button counts only passing items; each item that would fail has its reason; only the rule refusal points to the ALM team, not the item changed since the comparison | PASS |
| R-03 1,024 px, 5 states × standalone and inside ADO | No page overflow |
| Console and page errors | None |

## Found and fixed during the mockup

- Red text on the selected row's blue-grey tint was 4.40:1 in light theme (axe). The selected row now uses a darker red, `#aa2a2e` (5.75:1), DESIGN.md's step-12 fallback.
- The gate's icon check read `color-mix()` colours wrongly (`color(srgb …)` in 0–1), so the darker red is a plain theme value instead.
- The summary's line had a stray space before its comma (the flex gap) and was cut off; it is now one text run, "2 values for the ALM team · 1 code to pair", with the report sheet named in its tooltip.
- In B the details first showed the chip alone; the reason is now in words beside it.
- The stop shape in the dialog's "Would fail" heading took the heading's blue; it is red.
- The Dictionary's select wrapped "Burn-in (no longer accepted in TFS)" onto two lines; it is wider.

## Not settled by this mockup

- At 1,024 px inside ADO, A's text wraps under the status pill in the narrow comparison column; B's chip fits on one line. A is clearer to read; B is denser.
- The stop shape is new (an octagon with a bar, on Fluent's 20 px grid). If the owner keeps it, it joins `web/src/icons/` in the build (DEC-095).
- In the checked confirmation, opening the dialog puts focus on the first list (it is scrollable, so focusable) rather than on Update, as in the current product dialog. Unchanged here; checked again in the build (G-048).
- Real ADO rule messages (which fields, which wording) come from ADO Server; the mockup's "require Verification Level in state Approved" is example text. B8 in the prod verification prompt.
