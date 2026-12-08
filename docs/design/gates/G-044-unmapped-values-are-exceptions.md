# G-044: A customer value with no valid mapping is an exception (DEC-098)

| Field | Value |
|---|---|
| Deliverable | **Every choice field checks the customer's values** (rule N-12): single or multi-value, a picklist TFS enforces, a suggested one, or a field on the DevLabs multivalue control. A value that pairs to, or is, an allowed TFS value compares as before; one with no valid mapping is an Exception, "no pair in the dictionary"; one that pairs outside the list, or that a cascade rule rules out for the item, is an Exception, "value not allowed" (now named so in the table, not "Needs a look"). Neither is written to TFS; Update also checks every value against the list before writing. **The form and the cascade are read:** reading the query now reads the requirement type's form layout (inherited processes) for multivalue controls and their own Values, a picklist's items when the type lists none, and the project's `Elisra.CascadeManifest`; cascades narrow each item's allowed values on its resulting state. The dictionary drawer no longer says a suggested list accepts other values. |
| Date | 2026-12-08 |
| Direction | DEC-098 (owner's example: Method 1 to 10 in TFS, D to F paired with 4 to 6, Method alpha an exception); N-12; F-3 kept for values already in TFS; DEC-011 (no field named in code); DEC-084 |
| Files | `shared/src/compare/run.ts`, `multiValue.ts` (+ tests); `web/src/workspace/pipeline.ts`, `model.ts` (+ tests), `WorkspaceApp.tsx`, `Ledger.tsx`, `DictionaryDrawer.tsx`; `tools/stub-ado/server.mjs` (process, layout, project properties, a cascade switch); e2e; `docs/design/comparison-rules.md` |
| Evidence | `evidence/G-044/`: the results with both new exceptions and the cascade reason in the details; `e2e.txt` |
| **Result** | **PASS** |

## Checks

| Check | Result |
|---|---|
| e2e | 255/255 PASS (was 247). New: reading the query reads the form layout and the project properties; setup asks for a pair for an unknown Test Phase code; that code (`QT; Burn-in`) makes the row an Exception, its details name the code and the field and offer no update; a Test Phase value a cascade rule rules out for a Unit item is an Exception naming the cascade; `QT; ATP` still matches Qualification;Acceptance; axe 0 violations; no console errors. Every earlier check still passes, with Test Phase now typed from the stub's multivalue control |
| No false positives | On the unchanged fixture the exceptions are only the deliberate ones (no Customer ID, Sim without a pair, a reused ID, a duplicate ID, a formula without a value): the two new ones in the e2e scenario are exactly the two cells changed |
| Unit tests | shared 159 (the owner's example in a picklist TFS enforces, a suggested picklist and a multi-value field; an empty TFS field; a stale pair outside the list; F-3 kept for TFS values; case spelling; cascade allowed, ruled out, and the item's resulting state), relay 35, web 187 (the control's own Values become the list; a control with no list has none, not an empty one; a readable form overrides the data's guess; Update never writes a value outside the list, even through a stale pair): PASS |
| Lint, type check, build | 0 errors, 0 warnings; build passes with the bundle check |

## Not settled by this gate

- The production form layout and cascade manifest were seen in Phase 0 (check 6) but not read by the workspace there yet; the next run on the real server shows them in practice. On an XML (hosted) process the layout is not readable, and multi-value fields fall back to the data, as before.
- A multivalue control with no `Values` and no picklist has no known list, so its values compare as free text (no exception can be raised without a list).
- The new label "Value not allowed" and the drawer's wording were checked with axe in the light theme only; the chip and text styles are unchanged.
