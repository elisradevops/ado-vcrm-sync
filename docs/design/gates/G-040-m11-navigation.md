# G-040: Mockup M11, navigation (DEC-096)

| Field | Value |
|---|---|
| Deliverable | `prototypes/m11/`: the product's pages as built after G-039 (icons, level C), with the navigation of DEC-096 added. Screens: **1** results with a "Setup › Results" trail and **New comparison**; **2** the setup after New comparison (what is kept, said once; the file step open, with the last file named; "Keep the current results" as the way back); **3** out-of-date results (the trail's "out of date" tag, a callout naming the change, Compare again as the one primary action, no update to TFS from the earlier setup); **3b** the setup after a change ("Back to the earlier results", Compare primary); **4** the returning user's two choices, Continue (naming what it brings back) or Start fresh, with the steps waiting for a choice; **5** switching project with results on screen (standalone). Two variants where the layout is a real choice: **New comparison** A in the summary actions, B beside the trail; **returning user** A one card with two buttons, B two choices side by side. The results table is shortened: navigation is what is shown. |
| Date | 2026-12-08 |
| Direction | DESIGN.md §6 (DEC-096); DEC-091 one primary action at a time; DEC-094 inside ADO; DEC-095 icons (only existing ones used); PF-04 comparison integrity |
| Evidence | `evidence/G-040/`: every screen and variant, standalone and inside ADO, light and dark; 1,024 px for results, out of date, returning user and new comparison; `gate.txt` (127 checks) |
| **Result** | **PASS** (mockup; not delivered as product) |
| Owner's pick | 2026-12-08: New comparison A (summary actions); returning user B (two choices side by side); Export kept on out-of-date results |

## Checks

| Check | Result |
|---|---|
| axe: 9 screen/variant states × light and dark standalone, 8 × light and dark inside ADO (34 runs) | 0 violations |
| R-25 / WCAG 1.4.11: every visible icon against the colour behind it, the same 34 states | All at least 3:1 |
| Every icon decorative (`aria-hidden`) or named | PASS on every state |
| Trail: one current page; Results not a control before the first comparison; "out of date" in words, not colour only | PASS |
| Out of date: one primary action (Compare again); Update in TFS turned off with its reason; Export kept, as a normal button | PASS |
| Setup after a change: "Back to the earlier results" and Compare primary | PASS |
| New comparison: says what is kept, with a way back | PASS |
| Returning user: the setup steps wait for a choice; both choices are buttons named by the choice, in both variants | PASS |
| Switch project: a modal dialog, the safe choice ("Stay in Falcon") focused, Escape closes it | PASS |
| R-03 1,024 px, 6 states × standalone and inside ADO | No page overflow |
| Console and page errors | None |

## Found and fixed during the mockup

- Out-of-date results first showed two primary buttons (Export and Compare again), and "Update in TFS" would have written from the earlier setup. Compare again is now the only primary; Update is turned off and says "Compare again to update TFS" (PF-04). Export stays available as a normal button.
- The "Last compared" line in the file step had a stray space before the full stop from the flex gap.

## Not settled by this mockup

- Variant B for New comparison sits beside the trail at the top right. It is on the same level as the page, which reads as a page action, but it is further from the other actions.
- Inside ADO the project is chosen in ADO's own menu, which reloads the hub. The mockup shows a note instead of a dialog there; the product relies on the browser's "leave this page?" question (DEC-096).
- Browser Back (standalone `#setup` / `#results`) and the reload question are behaviour, not layout; they are checked in the build (G-041). In-ADO deep links wait for V-014.
- Exporting out-of-date results: the owner kept Export (2026-12-08); the results are labelled out of date on screen.
