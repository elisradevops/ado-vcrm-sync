# G-039: Icons, level C, built into the product (DEC-095)

| Field | Value |
|---|---|
| Deliverable | The owner's pick from M10 (G-038): **level C**. **A**, actions and states: icons on the buttons (Change, Compare, Export, Update, Change setup, Undo, Read the layout again, Accept suggestions, Dictionary), Fluent's filled checkmark and warning as the step marks, Help, info marks, the AI chip, warnings and notes; three icon-only controls in the details panel (copy the Customer ID, open the work item in TFS, close the details), new. **B**, plus guidance: an icon per setup step, the file's type chip, Upload and SharePoint, the empty drop zone, "suggested by matching rules", "Setup saved", the revision. **C**, plus visual comparison: the five status shapes in the filters (filled when pressed), the legend, the pills, the changed-field chips and the field marks in the details, and the Customer and TFS side marks on the summary, table headers, column pairs and details. The Excel report's status cells start with = ≠ ◐ ◑ ! in the status colour. |
| Date | 2026-12-08 |
| Direction | DESIGN.md (new Icons row); DEC-095; mockup M10 (G-038); DEC-092 colour meanings; DEC-094 inside ADO |
| Icons | `web/src/icons/`: 25 Fluent icons copied from `@fluentui/svg-icons` 1.1.347 (MIT; `fluent/LICENSE` is the repository's licence text), unchanged, each in outline and filled; our 10, drawn on Fluent's 20 px grid, each in outline and filled. `SOURCE.md` records the source, licence and each of ours. One `Icon` component; the SVG text is bundled at build time, nothing is fetched, no new runtime dependency |
| Evidence | `evidence/G-039/`: the walkthrough with AI set up, light and dark (setup start, AI reading, AI result and pairs, codes, dictionary, results, details, an icon-only control's tooltip, the Exception filter, AI settings); from the e2e: results with icons standalone and inside ADO in both themes, the setup filled, the results in greyscale, 1,024 px; `e2e.txt` |
| **Result** | **PASS** |

## Checks

| Check | Result |
|---|---|
| e2e | 194/194 PASS (was 152). New: icon contrast and names on setup before and after the file and on the results with details, light and dark, standalone and inside ADO (24 checks); a step not started shows its number, a done step Fluent's filled checkmark; each step has its icon; AI shown reading the sheet; five statuses with five different shapes in the filters; the pressed filter's shape is filled; pills and legend carry the shapes; the icon-only controls are exactly copy, open and close, each named with a tooltip in the same words; Open in TFS links to the work item; Copy puts the Customer ID on the clipboard; the tooltip shows on keyboard focus; Close empties the details and returns focus to the row; the report's status counts read "= Matches" and "≠ Differs" |
| axe (every page the e2e covers, plus the results with icons inside ADO in both themes) | 0 violations |
| R-25 / WCAG 1.4.11: every visible icon against the colour behind it (walked up to the first opaque background, translucent layers blended), 12 page states | All at least 3:1 |
| Every icon decorative (`aria-hidden`) or named (`role="img"` and a label) | PASS on every page state |
| R-04 every icon has a written reason | The icon sheet of M10 (G-038) and DESIGN.md's Icons row; AI is a sheet being read, no sparkles |
| C: status reads without colour | Five shapes, checked distinct; greyscale screenshot `icons-results-greyscale.png` |
| Excel report | Unit test: each status's symbol is its own run, bold, in the status colour (= green, ≠ red, ◐ grey, ◑ blue, ! amber); the Summary and One side only sheets read "= Matches", "◐ Customer only", "◑ TFS only" |
| Unit tests | shared 146, relay 35, web 158 (6 new for the icon component: decorative or named, fill handling, size, unique mask ids, no fixed colours, no text added): PASS |
| Lint, type check, build | 0 errors, 0 warnings; build passes |
| R-03 1,024 px | No page overflow, light and dark (e2e) |
| Console and page errors | None, apart from the expected 404 for "no setup saved yet" |

## Found and fixed during the build

- Our three filled icons that drew inner lines in a "knock-out" colour (the VCRM file, AI reading, the TFS side mark) now cut real holes: an SVG mask for the first two, whose ids the component makes unique on the page, and an even-odd path for the TFS mark. They show the background through, in every theme.
- The SVG files end with a newline, which became text in the page: a pill read "\nMatches". The component trims it, and a unit test checks that an icon adds no text.
- Indenting the step bodies past the new step icons narrowed the first two steps enough that "Read the query" wrapped under the query picker, and the picker's list then covered it. The picker's base width went from 220 to 200 px, so the button stays beside it.
- One rule's `margin: 0` kept "Headers on row 3…" out of that indent; it now sets only the top and bottom margins.
- With icons on the summary's three buttons, the status legend was squeezed into one tall column. The legend now has room for one line, and the buttons sit right-aligned beneath.
- At 1,180 px and below, the rule that hides the "Changed field" label also hid its filter icon (both are `span`s). It now skips icons.
- The exception chip became a flex box for its diamond and lost its ellipsis; the diamond now sits inline, and the chips end in "…" again.
- Two lint warnings: the icon lookup and the status-to-shape map moved out of component files (`icons/iconSet.ts`, `workspace/model.ts`).
- Eight Fluent icons copied for the mockup are not used in the product, so they were removed (DEC-095: only the icons used).

## Not settled by this gate

- At 1,024 px the five status shapes make the filter row about 110 px wider, so the search box moves to its own line, right-aligned. Nothing overflows the page.
- The "In TFS" column at 1,024 px still scrolls sideways inside the table panel, as before this change.
- Inside a real ADO host the title row (AI chip and Help) has not been seen; the e2e approximates ADO with the in-ADO class, as in G-037.
- The Excel symbols are checked in the file's XML and with a reader library, not by opening the file in Excel.
