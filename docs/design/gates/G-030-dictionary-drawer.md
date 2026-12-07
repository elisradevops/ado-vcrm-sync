# G-030: The dictionary drawer (task 6, DEC-087)

| Field | Value |
|---|---|
| Deliverable | M07 option A, built: "Dictionary · N pairs" in the Values step opens every saved value pair of the project in a drawer. Change a pair's TFS value, remove it (Undo until saved), add one (a code already paired, in any case, or a missing TFS value is refused with the fix), search codes and TFS values. Each pair shows how many rows of the current file use it; codes the file uses without a pair come first; pairs for a field the current query does not have can be removed. Save writes the whole dictionary into the project's setup at once, with its version check and "Save mine anyway" on a conflict; without the extension the pairs apply to the session and the drawer says so. Unsaved edits survive closing the drawer, and pairs made elsewhere meanwhile join them on reopening. |
| Date | 2026-12-07 |
| Direction | DESIGN.md, the approved mockup M07 (G-029); product classes only, the drawer's rules in `workspace.css` (`dict-*`), motion on the shared tokens |
| Evidence | `evidence/G-030/`: `dictionary-light-1440.png`, `dictionary-dark-1440.png`, `dictionary-light-1024.png`, `e2e.txt` (84/84) |
| **Result** | **PASS** |

## Checks

| Check | Result |
|---|---|
| axe with the drawer open | 0 violations |
| 1,024 px and 1,440 px, light and dark | No horizontal overflow |
| e2e: lists pairs with their use; change, add, refuse a duplicate in another case, remove; unsaved count; close keeps the edits; save writes the stub's setup document; reload brings them back; Escape closes; focus returns to the button | PASS (11 new checks) |
| Unit tests: `valueUsage`, `finalizeDictionary`, `countDictChanges`, `rebaseDraft`, `withValuePairs` | PASS |
| Console errors | none |

## Found and fixed

- **R-32, focus return.** Both the drawer and the existing update confirmation left focus on the page body when they closed: focus was given back while the modal dialog still made the page inert. Both now close the dialog first, then return focus to the button that opened it. A new e2e check covers the confirmation's Cancel.
- **Copy.** The Values step said "Pairs last for this session" though pairs are saved with the project's setup on Compare. It now says so, and points to the Dictionary; without the extension it still says the session.
- **Saving removals.** Saved setups merge value pairs field by field, so a field emptied in the drawer is saved as `{}`; leaving it out would have brought its old pairs back (unit test).
