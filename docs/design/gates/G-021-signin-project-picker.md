# G-021: Standalone sign-in with a project picker

| Field | Value |
|---|---|
| Deliverable | The owner's request (2026-12-07): "select the project after login with the Org URL and the PAT, just like DocGen". Sign-in now asks for the collection or organization URL and a token. Connecting checks both through the relay and lists the projects the token can see, every page of them. The user picks one from a searchable list. The standalone bar has a Project picker that switches projects without signing in again; a new project starts a fresh workspace. The token text now asks for Work Items (Read & write), since the app can update TFS (DEC-084). |
| Date | 2026-12-07 |
| anti-slop version | 4.0.2 (`80ff9f6`), mode during (DEC-021) |
| Direction | DESIGN.md "Chosen direction"; the sign-in card keeps its existing look; precedent: DocGen's "Team Project" autocomplete |
| Data | The stub ADO, which now lists two projects |
| Evidence | `evidence/G-021/`: `click-through.txt` (58 checks, all PASS), `signin-project-step.png`, `standalone-bar-project.png` |
| **Result** | **PASS** |

## Proof

- **Unit tests (7):** sign-in uses the URL and token only; projects come back sorted; every page is read (203 projects over two pages); each relay error keeps its message; "no projects visible" and "relay unreachable" are explained.
- **Browser:** after the URL and token, "2 projects available" shows and the picker offers both. Choosing Falcon opens it. Switching to "Empty example" in the bar empties the workspace (the typed query is gone) without a new sign-in. Every other check runs through the new sign-in.

## Found and fixed during the gate

- **The sign-in page had no `main` landmark.** It was never part of the axe runs before; now it is.
- **The project list rendered outside the landmarks,** then opened upward over the title. It now renders inside the form, opens downward, and opens on click or typing instead of on focus.

## Hard Gate

| Rule | Result | Evidence |
|---|---|---|
| R-02 Em dashes | PASS | None in UI text |
| R-03 Overflow | PASS | Unchanged pages: 0 px at 1,024 and 1,440 |
| R-25 Contrast | PASS | MUI's existing sign-in styles; axe 0 violations on the project step |
| R-26 Controls | PASS | Connect, the project list, Open project, "Use another URL or token", the bar's Project picker |
| R-27 States | PASS | Connecting; each relay error; no projects visible; one project (preselected) |
| R-32 Keyboard | PASS | MUI Autocomplete (type to filter, arrows, Enter); native select in the bar |
| R-39 axe | PASS | 0 violations, including the project step |

## Configuration

The deployment's relay now also allows `https://dev.azure.com/elisradevops` (Azure DevOps Services), in `deploy/compose/.env`, which git ignores. On Services, the saved setup does not save yet: the extension data storage lives on a separate host there (`extmgmt.dev.azure.com`), which the relay does not forward to.
