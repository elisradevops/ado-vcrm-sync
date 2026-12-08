# G-038: Mockup M10, iconography (DEC-095)

| Field | Value |
|---|---|
| Deliverable | `prototypes/m10/`: the product's pages as built after G-037 (setup before and after the file, results with the details panel), with a switch between today's page with no icons and three levels of icon use. **A**, actions and states: icons on buttons, the AI chip, Help, info marks, step states and warnings; three icon-only controls in the details panel (copy, open in TFS, close). **B**, A plus guidance: an icon per setup step, the file's type and source, the empty drop zone, the dictionary, "suggested by rules", "setup saved", the revision. **C**, B plus visual comparison: the five status shapes in the pills, filters, legend and details fields, and the Customer and TFS side marks in the summary, table, pairs and details. An icon-set page lists every icon with where it is used, from which level, and why. |
| Date | 2026-12-08 |
| Direction | DESIGN.md; DEC-095 (the owner's answers on how icons are made); DEC-092 colour meanings; DEC-094 inside ADO |
| Icons | `prototypes/m10/icons/`: 33 Fluent icons copied from `@fluentui/svg-icons` 1.1.347 (MIT), unchanged; 10 of ours drawn on Fluent's 20 px grid, each outline and filled. `icons/SOURCE.md` records the source, the licence and each of ours. |
| Evidence | `evidence/G-038/`: every level on every screen, standalone light; C in dark and inside ADO in both themes; C in greyscale; 1,024 px; the icon sheet in both themes; `gate.txt` (134 checks) |
| **Result** | **PASS** (mockup; not delivered as product) |

## Checks

| Check | Result |
|---|---|
| axe: 4 levels × 3 screens × standalone and inside ADO × light and dark, and the icon sheet in both themes (50 runs) | 0 violations |
| R-25 / WCAG 1.4.11: every visible icon against the colour behind it (walked up to the first opaque background, translucent layers blended), every page that has icons | All at least 3:1 |
| Every icon is decorative (`aria-hidden`) or named (`role="img"` and a label) | PASS on every page |
| Icon-only controls (DEC-095): only copy, open in TFS and close; each named, with a matching tooltip that shows on keyboard focus | PASS |
| C: five statuses, five different shapes; the greyscale screenshot shows them apart without colour | PASS |
| R-04 every icon has a written reason | The icon sheet's "Why this icon" column; no sparkles (AI is shown as reading the sheet) |
| Today (level 0) carries no icons, so the comparison is fair | PASS |
| R-03 1,024 px, C, standalone and inside ADO, setup and results | No page overflow |
| Console and page errors | None |

## Found and fixed during the mockup

- Our outline icons came out solid in the first preview: they declare `fill="none"`, and the renderer added `fill="currentColor"` in front. The icon component now adds a fill only to SVGs that carry none (Fluent's).
- Redrawn after the first look at 20 px: the TFS side mark's colour bar bulged outside the card; the VCRM file's check marks ran into its grid line and read as "≢"; the column-pair field tag read as the letter D; the filled AI mark used a 35% grey sheet, which could fall under 3:1.
- Long notes put their icon on a line of its own, and bold words split from the text. Notes now hang the icon to the left of the text.
- The icon sheet has no controls, so its scroll area was out of keyboard reach (axe). It now takes focus itself.

## Not settled by this mockup

- Inside the ADO approximation at 1,440 px, the table scrolls sideways in its panel and the "In TFS" column sits behind the scroll. This is the mockup's layout with the details panel and ADO's left menu; the product's results layout is its own and is checked again in the build.
- Our filled VCRM file and TFS side mark draw their inner lines in a "knock-out" colour that has to match the background. Before the build they become real holes in the shape, as Fluent's are.
- The Excel report's status symbols are shown on the icon sheet only; the report is not part of this mockup.
