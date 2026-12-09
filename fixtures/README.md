# Test fixtures

Invented example data for tests and local runs. There is no customer, project or TFS content here (DEC-063).

| File | What it is |
|---|---|
| `vcrm/falcon-rev-c.xlsx` | Layout A: a title banner, headers on row 3, a section row without an ID, a blank row, a duplicate Customer ID, a hidden row, a formula without a saved value, Hebrew titles |
| `vcrm/falcon-rev-c-moved.xlsx` | Layout B: the same requirements with columns moved and renamed, headers on row 1 |
| `ado/falcon.json` | The TFS side: the saved query "Shared Queries/VCRM Falcon", field definitions with allowed values, and work items. The stub ADO serves it |
| `expected/falcon-rev-c.json` | The intended status of every Customer ID, plus the dictionary to apply and the rule cases |
| `vcrm/sample-multi.xlsx` | Several sheets (a cover, the requirements, a hidden legend). Cells holding a value and a note, two values in a one-value field, a sentence, and a short phrase no rule reads (DEC-103) |
| `ado/sample.json` | Its TFS side, query "Shared Queries/VCRM Sample" in the same stub project: a method picklist, a suggested stage list on the multivalue control, and a misleading Customer ID candidate listed first |

**Regenerate** with `node fixtures/generate.mjs`. Each requirement is declared once there with the status it is meant to end in. The expected file comes from those declarations, not from the comparison code, so the tests check the code against intent.

**Used by:**
- `shared/src/vcrm/fixtures.test.ts`: both layouts through reading, pairing and the comparison.
- `web/src/compare/retrieve.stub.test.ts`: the same over HTTP against the stub ADO.
- `web/src/workspace/model.test.ts`: the workspace model.
- `tools/e2e/workspace-fixture.cjs`: the screen in a real browser.
