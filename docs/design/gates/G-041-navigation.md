# G-041: Navigation built into the product (DEC-096)

| Field | Value |
|---|---|
| Deliverable | The owner's picks from M11 (G-040), built. **Trail:** "Setup › Results" on both pages; Results unavailable before the first comparison and tagged "out of date" in words. **New comparison** in the results' summary actions (A): keeps the query, column pairs and dictionary and says so once, opens the file step empty with the last file named, "Keep the current results" goes back; a new file (or sheet) clears the old results. **Out-of-date results:** the setup each comparison ran with is recorded; any change (query, Customer ID, header row, column pairs, dictionary) marks the results: "Back to the earlier results" in the setup, a callout naming what changed with Compare again (the one primary action), Export kept as a normal button, Update in TFS off on the summary and in the details panel. **Returning user** (B): "How do you want to start?" with Continue (naming the query, column pairs, dictionary and SharePoint link it brings back) and Start fresh (nothing prefilled, the saved setup kept, the project's dictionary still applies); the steps appear once one is chosen. **Browser Back** (standalone): `#setup` / `#results` history entries. **Leaving with results:** switching project asks ("Stay in …" focused, Escape stays); closing or reloading asks through the browser. Help: a results topic "The next revision, and out-of-date results"; "What is saved" names Continue and Start fresh. |
| Date | 2026-12-08 |
| Direction | DEC-096 (owner's picks); mockup M11 (G-040); DEC-091 one primary action; DEC-094 inside ADO; DEC-095 icons (existing ones only); PF-04 |
| Files | `web/src/workspace/navState.ts` (+ test), `Trail.tsx`, `WorkspaceApp.tsx`, `Ledger.tsx`, `workspace.css`, `web/src/App.tsx`, `web/src/help/topics.tsx`; e2e `tools/e2e/workspace-fixture.cjs` |
| Evidence | `evidence/G-041/`: the returning user's choice (light, dark), out-of-date results with the details panel, the project-switch question; `e2e.txt` |
| **Result** | **PASS** |

## Checks

| Check | Result |
|---|---|
| e2e | 224/224 PASS (was 194). New: the trail before and after the first comparison; the address says where you are; browser Back and Forward between setup and results; New comparison names what it keeps, asks for the next file naming the last one, offers no way to the old results as current; "Keep the current results" returns; after a setup change "Back to the earlier results", the trail's tag and Compare primary; the callout names what changed; one primary action, Export on, Update off on the summary and in the details panel; Compare again clears the mark; another file clears the results; closing with results asks; switching project asks with "Stay" focused, Escape stays with the results kept, "Switch project" switches; the returning user's two choices and what Continue brings back (including the SharePoint link); Start fresh prefills nothing and changes no saved setup. Existing sections now start fresh or continue explicitly |
| axe (new comparison; results out of date; project-switch question; returning user light and dark) | 0 violations |
| R-25 / WCAG 1.4.11 icons on the new states (results out of date; returning user light and dark) | All at least 3:1 |
| Unit tests | shared 146, relay 35, web 165 (7 new: what changed between two setups, order-insensitive, "left out" equals "not listed", empty dictionary maps ignored; the word list): PASS |
| Lint, type check, build | 0 errors, 0 lint warnings; build passes (Vite's existing note on the large chunk) |
| Console and page errors | None, apart from the expected 404 for "no setup saved yet" |

## Notes on the build

- The setup a comparison ran with is recorded from the same values the comparison used, so "pair from the details panel" (which compares with the new pair at once) does not mark its own results out of date.
- The report's "value pairs" count uses the dictionary the results ran with, also when the setup changed since.
- e2e sections that sign in by hand, or that relied on the saved query and SharePoint link being prefilled, now choose Start fresh or Continue explicitly; the navigation section puts back the saved setup it changed, so later sections see the same starting point.

## Not settled by this gate

- Inside ADO there is no hash navigation yet: browser Back inside the hub is ADO's. It waits for V-014 on a real ADO Server 2022. The trail works there.
- Inside ADO the project is changed in ADO's own menu; only the browser's leave-page question covers it, not seen in a real hub.
- In the details panel on out-of-date results the update button is turned off without its own sentence; the callout above the table says why.
- The mockup's per-step "Changed: …" mark in the setup was not built; the trail tag, the setup bar and the results callout carry the change.
- Results are not kept across a reload (by design in DEC-096); the browser asks first.
