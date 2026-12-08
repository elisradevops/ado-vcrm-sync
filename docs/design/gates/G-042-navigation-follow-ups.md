# G-042: Navigation follow-ups (DEC-096)

| Field | Value |
|---|---|
| Deliverable | The items G-041 left open, fixed (owner, 2026-12-08). **The details panel says why** it does not update TFS: "Compare again first: these results use the earlier setup." on out-of-date results, and "Add the customer file again and compare: the file isn't kept after a reload." on restored ones. **The per-step change mark** from M11: "Changed: the column pairs" beside the title of the step whose part of the setup changed after the last comparison (query; Customer ID; header row and column pairs; dictionary), gone after Compare again. **Results kept for the tab:** the last comparison is sealed (AES-GCM, a key that cannot be read out of the browser) in sessionStorage, per collection and project; a reload brings it back with "Restored after a reload. The customer file isn't kept: add it again to compare or update TFS."; Export works, Update in TFS is off with its reason; Change setup and New comparison read the query again; another tab, closing the tab, another file, switching project and sign-out drop it. The leave-page question is asked only when the results could not be kept. |
| Date | 2026-12-08 |
| Direction | DEC-096 (updated: results are kept for the tab); M11 (G-040); PF-04; CUI: nothing leaves the browser, the requirement text is sealed at rest and gone with the tab |
| Files | `web/src/workspace/resultStore.ts` (+ test), `navState.ts` (+ test), `WorkspaceApp.tsx`, `Ledger.tsx`, `workspace.css`, `web/src/App.tsx`, `web/src/session/sessionStore.ts` (base64 in chunks); e2e |
| Evidence | `evidence/G-042/`: the change mark (light; inside ADO, dark), restored results with the details reason (dark); `e2e.txt` |
| **Result** | **PASS** |

## Checks

| Check | Result |
|---|---|
| e2e | 242/242 PASS (was 224). New: the changed step is marked and no other; the mark is gone after Compare again; the details panel's reason on out-of-date results; a reload restores the results on `#results` with the note; on restored results Export works, Update is off with its reason in the details panel; the stored entry holds no requirement text; another tab starts without them; switching project clears them. The earlier "closing asks first" check is now "a reload brings them back" |
| axe: setup with a change mark (light and dark, standalone and inside ADO), restored results (light, dark) | 0 violations |
| R-25 / WCAG 1.4.11 icons on the same states | All at least 3:1 |
| Unit tests | shared 146, relay 35, web 172 (7 new: sealed and unreadable at rest, read back, 3,000 rows, projects kept apart, an entry from another key removed, storage full reported with nothing left behind, clear-all leaves other keys; the change parts): PASS |
| Lint, type check, build | 0 errors, 0 warnings; build passes |
| Console and page errors | None, apart from the expected 404 for "no setup saved yet" |

## Found and fixed during the build

- The shared base64 helper spread every byte into one call, which throws for large inputs; a stored comparison can be hundreds of kilobytes. It now works in chunks (same output), so a 3,000-row comparison is kept.

## Not settled by this gate

- The leave-page question when the results cannot be kept (storage full or blocked, or plain http) is not exercised by the e2e; the store's "storage full" path is unit-tested.
- Inside ADO, keeping results depends on IndexedDB and sessionStorage being available in the extension iframe (V-001 sandbox attributes). Without them nothing is kept and the leave-page question stays.
