# G-016: Saved setup per ADO project

| Field | Value |
|---|---|
| Deliverable | Tasks "Per-run value dictionary (customer project scope)" and saved settings (DEC-081, DEC-082). One saved setup per ADO project holds the value pairs, column pairs, the query and Customer ID field, and the header row and Customer ID column per file layout (up to 10 layouts). It loads when the workspace opens and fills setup in over the suggestions; Compare saves it. Stored in the extension's data storage through its REST API (`web/src/settings/setupStore.ts`), one document per project keyed by the project ID; the stub ADO emulates the API. |
| Date | 2026-12-07 |
| anti-slop version | 4.0.2 (`80ff9f6`), mode during (DEC-021) |
| Direction | DESIGN.md "Chosen direction" (unchanged); one status line in setup and one notice in the results |
| Data | The fixtures, through the stub ADO and the relay in standalone mode |
| Evidence | `evidence/G-016/`: `click-through.txt` (40 checks, all PASS), screenshots |
| **Result** | **PASS** |

## Proof

- **Unit tests (8):**
  - Nothing saved loads as nothing.
  - One document per project, at the extension data route, loads back as saved.
  - A save over someone else's newer save is refused; so is creating a document someone else created first.
  - Merging: this run wins, and pairs for columns and fields not in this run are kept.
  - Layouts are capped at 10, newest first.
  - A layout is recognized with one column renamed, and not when the ID column is missing or the headers moved.
- **Browser:**
  - Compare saves.
  - "Someone else" then saves through the stub, so the next save is refused with a plain message, and "Save mine anyway" saves over it knowingly.
  - A new session shows "Loaded the saved setup for Falcon", the query link is filled in, and after reading the query and the same file, the column pair (Requirement → Description) and the value pairs (T, QT) come back without being chosen again.
- **Found and fixed:** the app created a new ADO client on every render, so a theme change would have reloaded the saved setup. The client is now created once per host or session.

## Behavior notes

- **Loading never blocks.** If the saved setup cannot be loaded, setup says so and works as before.
- **Saving never blocks the comparison.** A failed save says so in the results.
- **Values chosen in this session win** over the saved ones; the saved setup only fills what is still empty or suggested.

## Hard Gate

| Rule | Result | Evidence |
|---|---|---|
| R-02 Em dashes | PASS | None in UI text |
| R-03 Overflow | PASS | 0 px at 1,024 and 1,440, both themes |
| R-25 Contrast | PASS | Existing callout tokens; axe 0 violations |
| R-26 Controls | PASS | "Save mine anyway" checked in the click-through |
| R-27 States | PASS | Saved setup loaded / not loaded (error) in setup; saved / conflict / error after Compare |
| R-36 Claims | PASS | The saved notice lists what was saved |
| R-39 axe | PASS | 0 violations in 4 runs |

## Not in this step

- **Not checked inside a real ADO.** The extension data limits and its real conflict response (check 5) are unmeasured; the store treats 409, and 400 with an etag or version message, as a conflict.
- There is no screen to view or edit the saved dictionary outside a comparison.
