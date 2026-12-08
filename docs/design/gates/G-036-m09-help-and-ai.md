# G-036: Mockup M09, help and AI made visible (DEC-094)

| Field | Value |
|---|---|
| Deliverable | `prototypes/m09/`: three help directions on the same pages. **A**, DocGen's guide button in the corner opens the guide for this screen. **B**, a Help button in the header (the title row inside ADO) opens the guide as a side panel, and an info mark next to each term opens its topic. **C**, a four-step first-use tour, then the Help button. Every direction gets tooltips on the statuses and terms, full text for anything cut short, and a line explaining the counts. AI is the same in all three: a chip with the model in use (opens AI settings); before a file, what AI will read; while reading, its three stages and Cancel; after, a "Paired by" column marking AI's pairs with the reason on hover, and "What AI was sent"; code suggestions labelled as matching rules; a plain note when the server has no AI. Inside ADO (approximation) the page uses ADO's blue, font and flat panels. |
| Date | 2026-12-08 |
| Direction | DESIGN.md; DEC-094; DocGen's guide (`docgen-frontend/src/components/common/guides/`, the guide button in `MainTabs.jsx`) as the reference for A |
| Evidence | `evidence/G-036/`: setup, guide and results for each direction, standalone and inside ADO, light and (for B) dark; the tour; every AI state; AI settings; 1,024 px; `gate.txt` (69 checks) |
| **Result** | **PASS** (mockup; not delivered as product) |

## Checks

| Check | Result |
|---|---|
| axe: setup, guide open and results, for A, B and C, standalone and inside ADO, light and dark; tour; each AI state; AI settings | 0 violations |
| Escape closes the guide (every direction and host) | PASS |
| B: an info mark opens its own topic | PASS |
| Tooltips show on keyboard focus and Escape hides them (WCAG 1.4.13) | PASS |
| C: four tour steps, the AI chip among them, then it ends | PASS |
| AI on (before, reading, after), not set up, not on this server: each visible and says what it does | PASS |
| 1,024 px, standalone and inside ADO, setup and results | No page overflow |
| Console and page errors | None |

## Found and fixed during the mockup

- Inside ADO, ADO's blue as text on the pale-blue pills was just under 4.5:1. Text uses ADO's darker blue `#005a9e`; buttons keep `#0078d4`.
- Inside ADO, the title row sat outside any landmark. It is now a `header`. The product's title row has the same gap, and the build fixes it there.
- The guide opened with every topic folded; it now opens on the first one.
