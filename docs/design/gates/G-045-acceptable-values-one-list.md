# G-045: Acceptable values fetched from ADO, one list for mapping and validation (DEC-098)

| Field | Value |
|---|---|
| Deliverable | For each field a VCRM column is paired with, the acceptable values are fetched from ADO and resolved once: every picklist's items from ADO's picklist API (not only when the work item type lists none, since a suggested list's type values can be partial), and the DevLabs multivalue control's own Values from the form layout. That one list now serves **mapping and validation alike**: the setup's pairing questions and "Choose each one", the matching-rule suggestions, the details panel's pairing and the dictionary drawer offer exactly the values the comparison and Update accept. A **saved pair to a value ADO no longer accepts** is asked again in setup ("QT in Test Phase was paired with Burn-in phase, which Test Phase no longer accepts in TFS"), shown unpaired in "Choose each one" with the reason, and labelled "no longer accepted in TFS" in the dictionary drawer; it is never re-suggested silently. |
| Date | 2026-12-08 |
| Direction | DEC-098 (owner, 2026-12-08: "based on the relevant fields in the VCRM file, validate and fetch the acceptable values in order to map the values correctly"); N-12 |
| Files | `web/src/workspace/pipeline.ts`, `model.ts` (+ tests), `WorkspaceApp.tsx`, `DictionaryDrawer.tsx`; `tools/stub-ado/server.mjs` (ADO's picklist route; EMC only in the control's Values); e2e |
| Evidence | `evidence/G-045/`: the re-asked stale pair; `e2e.txt` |
| **Result** | **PASS** |

## Checks

| Check | Result |
|---|---|
| e2e | 259/259 PASS (was 255). New: the Test Phase picker offers the picklist and the control's own Values (EMC is only in the control); a saved pair ADO no longer accepts is asked again, naming the old value; its "Choose each one" row is unpaired with the reason; axe 0 violations on that setup |
| Unit tests | shared 159, relay 35, web 190 (new: a pair is stale only when a list is known and lacks its value, case aside): PASS |
| Lint, type check, build | 0 errors, 0 warnings; build passes with the bundle check |
| Visible change | Only the values offered and two sentences in existing styles (the question's warning box, a select's first option); no new element, so no mockup (DEC-021) |

## Not settled by this gate

- Cascade rules narrow values per item, so a picker (which serves every row) still offers the field's whole list; a value a cascade rules out for some rows shows on those rows as "value not allowed" (G-044).
- A field with no picklist and no control Values has no list to offer or check; its values compare as free text.
- The production picklists and control Values are read the first time the app runs there.
