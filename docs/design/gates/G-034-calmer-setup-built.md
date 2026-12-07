# G-034: The calmer setup page, built (DEC-091)

| Field | Value |
|---|---|
| Deliverable | Mockup M08 (G-032) in the product, together with the AI setup (G-033). It opens with what you get and only the TFS query and the customer file, side by side (stacked below 1,100 px). A read query and a chosen file each become one summary line with Change; their detail (query columns, the Customer ID field, file warnings, the sheet, the SharePoint version) is under "Query details" and "File details". **How we read the file** shows AI's reading when AI is set up, then one sentence ("Headers on row 3, Customer ID in Req ID, 4 of 5 columns paired") and a question only for a column with a confident content hint ("Requirement isn't paired yet. Its text looks like Description." with Pair or Leave it out). Every column, the header row and the ID column are under "Review every column and the header row", open by itself when something needs attention. **Customer codes** offers likely TFS values grouped by field with "Accept N suggestions", asks only about codes nobody can place, and keeps each code under "Choose each one". A returning user sees "Pick up where you left off" with "Continue with <query>". The Compare bar names the single next step, and only that step's button is primary. |
| Date | 2026-12-07 |
| Direction | DESIGN.md; the approved mockup M08 and its sources (NN/g progressive disclosure, GOV.UK check answers, NN/g EAS and defaults) |
| Evidence | `evidence/G-034/`: start, after the query and file, light and dark at 1,440 px and light at 1,024 px; after accepting the suggestions; returning user; `e2e.txt` (123/123) |
| **Result** | **PASS** |

## Checks

| Check | Result |
|---|---|
| axe: start, after the query and file (light and dark), returning user | 0 violations |
| 1,024 px and 1,440 px | No horizontal overflow |
| e2e calm-setup section (disclosures as a person sees them): the promise and one next step; the query summary with Change; one sentence; only the unpaired column asked and named in the bar; suggestions offered, not applied; then only Sim asked; Compare becomes the one primary action; no row an exception for an unpaired value after accepting; a returning user offered the last setup, and Continue reads it | PASS (12 checks) |
| Measured after a query and a file | 13 controls in view, 1.2 screens (today's page: 26 controls, 2.2 screens; mockup M08: 10 controls, 1.1 screens) |
| Unit tests: code suggestions (Falcon and Orion codes; ambiguity and no fit give none; case; codes that are already TFS values) and column hints (long text, codes, no clear fit) | PASS (8) |

The product shows three controls more than the mockup, all real: "Set up AI" (when AI is not set up), the "Query details" and "File details" disclosures, and the Dictionary button.

## Found and fixed during the build

- In the half-width query card, the "Read the query" button wrapped under the query field, where the open query list covered it. The field's minimum width now lets the button stay beside it, and the placeholder is shorter.
- The returning card and the "Loaded the saved setup" line said the same thing; the line now hides while the card is shown.
