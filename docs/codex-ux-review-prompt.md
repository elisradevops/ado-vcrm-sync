# Task: an end-to-end UI/UX review of VCRM Sync

You are reviewing **VCRM Sync**, an Azure DevOps Server 2022.1 extension (it also runs standalone in a browser). Run it locally against a fake ADO and use it the way a project manager would, from first visit to an updated TFS. Judge whether the experience is **complete, usable and understandable**. This is a **review, not a fix**: change no source files.

## Who uses it and for what

- **Users:** internal project managers in an engineering company, on desktop, often switching between English UI and Hebrew content.
- **Their job:** a customer sends a requirements spreadsheet (a VCRM). The PM compares it with the Requirements a saved ADO query returns, triages 250 to 2,000 rows (what matches, differs, exists on one side only, or can't be compared), fixes the dictionary of customer codes, exports a report, and, when sure, updates TFS from the customer's values.
- **Where it runs:** mainly inside the ADO hub (Boards → VCRM Sync), at 1,024 px and up. The standalone page exists for testing and is what you will run.

## Read before you start (short)

1. `docs/design/DESIGN.md`: the chosen direction (layout, palette, statuses, motion, copy voice). Judge against it, not against your own taste.
2. `docs/design/decisions.md`: owner decisions. **A behaviour an owner decision asks for is not a defect.** If you think a decision hurts users, report it separately under "Decisions worth revisiting", with the decision ID and your evidence.
3. `README.md` (Commands, Standalone variant) and `docs/STATUS.md` (what is built).

## Run it locally

From the repository root:

```bash
npm install
npx playwright install chromium     # once
npm run build                       # shared, relay and web
node tools/stub-ado/server.mjs &    # fake ADO and a fake Open WebUI on :8090
PORT=8788 RELAY_PUBLIC_URL=http://localhost:8788 RELAY_ALLOWED_OPENERS=http://localhost:5175 \
  ADO_ALLOWED_ORG_URLS=http://localhost:8090/DefaultCollection OPENWEBUI_BASE_URL=http://localhost:8090 \
  node relay/dist/server.js &       # :8788
VITE_RELAY_URL=http://localhost:8788 npm run dev -w web &   # :5175
```

Open <http://localhost:5175> and sign in:

- **Collection URL:** `http://localhost:8090/DefaultCollection`
- **Personal access token:** `stub-pat`
- **Project:** `Falcon`
- **Relay URL**, if the field shows (dev only; deployments set it): `http://localhost:8788`

Test data:

- **The query:** `Shared Queries/VCRM Falcon` (28 work items).
- **The customer files:** `fixtures/vcrm/falcon-rev-c.xlsx`, and `fixtures/vcrm/falcon-rev-c-moved.xlsx` (the same data with its layout moved).
- **The intended results:** `fixtures/expected/falcon-rev-c.json` (the dictionary the PM is expected to build, and each row's expected status).
- **AI:** Open WebUI key `stub-owui-key`. Model `fixture-good` reads the layout correctly; `fixture-bad` answers wrongly on purpose, and the app must catch it.

The fake ADO has test controls you may call with `curl -X POST -H "Authorization: Basic $(printf ':stub-pat' | base64)" …`:

- `POST /_stub/reset`: puts the work items back after an update.
- `POST /_stub/bump/<id>`: someone else edits a work item.
- `POST /_stub/manifest` with `{"cascades":{"Custom.Level":{"Unit":{"Custom.TestPhase":["Qualification"]}}}}`: a cascade rule.
- `POST /_stub/rules` with `[{"field":"System.State","name":"State","workItems":[51015]}]`: a process rule that refuses an update.
- `POST /_stub/field-flags` with `{"Custom.Level":{"readOnly":true}}`: a read-only field.
- `GET /_stub/patches`: every update sent, dry runs included.

To see the in-ADO look, add the class `in-ado` to every `.vcrm` element in the browser console. It is an approximation of the hub, not the hub itself.

Drive the browser with Playwright, or by hand if your setup allows. Take a screenshot of every finding.

## Journeys to walk

Walk each one as a PM who has never seen the app, then again as one who uses it every week.

1. **First visit:** sign-in, the tour, the Help guide and its info marks.
2. **First comparison:** choose the query, upload the customer file, read the suggested layout (header row, Customer ID column, column pairs), pair the customer codes with TFS values, compare.
3. **Triage the results:**
   - the summary and beam, the status filters, the changed-field filter and search;
   - the ledger rows and the details panel, with the keyboard only (`/`, arrows, `j`/`k`, Enter, Escape).
4. **Exceptions:**
   - a customer code with no pair;
   - a pair to a value TFS no longer has (the red "ALM" chip);
   - a value a cascade rule rules out;
   - a duplicate Customer ID and a missing Customer ID.

   Can the PM tell what to do next, and who should do it?
5. **Update TFS:**
   - from the details panel, and with "Update all";
   - the confirmation's check with TFS (`validateOnly`) and its "Would fail" list;
   - a work item changed behind the PM's back, a process-rule refusal, a read-only field;
   - the results banner afterwards.
6. **The Dictionary:** edit, remove and undo pairs; a pair TFS no longer accepts.
7. **Export the Excel report**, filtered and unfiltered. Open it and check that the sheets (Summary, Differences, One side only, Exceptions, Values to fix (ALM)) make sense to someone who never saw the screen.
8. **AI layout reading:** set it up with the stub key. Use `fixture-good`, then `fixture-bad`, then a wrong key.
9. **The next revision:** "New comparison" with the moved file; change the setup after comparing (out-of-date results); reload the tab (restored results); come back as a returning user (Continue or Start fresh); switch project.
10. **Robustness:**
    - a wrong PAT, the stub stopped mid-session, an empty or unreadable file, a sheet with Hebrew text;
    - a very long requirement text;
    - light and dark theme, 1,024 px and 1,440 px wide, 200% browser zoom.

## What to judge

- **Complete:** every view has an empty, loading and error state. Every action has an outcome the PM can see. Nothing is a dead end: there is always a way forward or back. Nothing is offered that does nothing.
- **Usable:** the main path needs no guessing. Errors say the cause and the fix. The keyboard reaches everything, with visible focus, and Escape closes overlays. The layout holds at 1,024 px with no page overflow. Long lists stay fast. A slip can be undone, or asks first when it can't.
- **Understandable:**
  - the words are the PM's (requirement, Customer ID, query, dictionary), and each term means the same thing everywhere;
  - statuses never rely on colour alone, and the counts on screen agree with each other and with the report;
  - the PM always knows what is written to TFS and what isn't, and why.
- **Accessible:** contrast (WCAG 2.2 AA; check a pairing, don't guess it), names and roles, and announced status changes. Run axe (`axe-core` is in `node_modules`) on each main screen and record the violations.
- **Consistent:** with DESIGN.md, with itself (the same thing looks and reads the same everywhere), and with Azure DevOps conventions inside the hub.

## Rules

- **Read-only on the code.** Do not edit, format or commit anything in the repository. Notes, screenshots and scripts you write go in an out-of-repo folder, for example `/tmp/vcrm-ux-review/`.
- **Report only what you saw.** Every finding needs reproduction steps and a screenshot or the exact text on screen. If you are not sure something is wrong, say so and mark it "to confirm".
- **Don't report what the code can't show you:** the real ADO hub and a real ADO Server are out of reach. List what you could not check under "Not checked".
- **No external services.** Everything runs against the local stub. Send nothing from this repository to any online service.

## Output

One Markdown report at `/tmp/vcrm-ux-review/report.md`:

1. **Verdict:** a few sentences. Is it complete, usable and understandable for a PM, and what are the three things that matter most?
2. **Findings**, ordered by severity, one block each:
   - **ID and title**;
   - **Severity:** Blocker (the PM can't finish the job or is misled about TFS) · High (a frequent task is hard or error-prone) · Medium (it causes confusion or slowness) · Low (polish);
   - **Effort:** XS · S · M · L · XL;
   - **Journey and screen**, **steps to reproduce**, **what happens**, **what a PM would expect**, **evidence** (screenshot file);
   - **Suggested direction:** one or two sentences, not code.
3. **Decisions worth revisiting:** the decision ID, the effect you saw, and your evidence.
4. **What works well:** briefly, so it is kept.
5. **Not checked**, and why.
