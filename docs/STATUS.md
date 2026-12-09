# VCRM Sync: project status

**Last updated:** 2026-12-09, the error, component and feedback follow-up done and in a PR to main (G-053 PASS, superseding G-052): Passes 1 to 3, sign-in B (DEC-101), the lively feedback (DEC-102), the gaps and small fixes closed. Waits for PR #4's merge, this PR's CI and the owner's merge; nothing of it has run on a real ADO Server.
**Current phase:** P1 and P2 built and checked locally (stub ADO, Docker standalone build, 448 e2e checks on the production build); updating TFS (DEC-084) built; release 0.1.0 published. Nothing has run on a real ADO Server yet.
**Next checkpoint:** the run on a real server with the owner, and the Entra app registration for SharePoint sign-in. Every task in the owner's list is built (SharePoint/OneDrive with a Graph Explorer token today, DEC-089, G-031). Security brief: [security-review.md](security-review.md).

This file is the source of truth for status. Decisions, questions, risks, the runtime checklist and the V1 scope baseline live in [design/](design/README.md). The tracking dashboard, [VCRM Sync Tracker](https://claude.ai/artifact/CNbCpZQpbdMmzyCXoyEpyH), mirrors it at every checkpoint: `python3 docs/status_to_tracker.py <dir>` turns this file into the tracker's documents. Edits people make on the tracker are copied back here at the next checkpoint. Requirements are in [requirements.md](requirements.md).

## How to read this

| Column | Meaning |
|---|---|
| **Built** | Code exists for the requirement itself. "Probe" means only its feasibility check exists. |
| **Tested** | Automated tests cover it and pass. |
| **Verified** | Seen working on a real ADO Server 2022.1. Local runs and stubs don't count. |

Each column holds one of these values: — (not started) · Probe · Partial · Yes · Blocked.

## Requirements

| ID | Requirement | Built | Tested | Verified | Evidence / notes |
|---|---|---|---|---|---|
| ADO-1 | Choose a saved query as the TFS side | Partial | Yes | — | Searchable picker over the project's query tree, or a pasted path, ID or link (G-022); plain errors for not found, no permission, sign-in and network (G-014). Retrieval: `web/src/compare/retrieve.ts`, with read progress. Check 9 is the probe |
| ADO-1a | Any query type, reduced to distinct items | Partial | Yes | — | `shared/src/query.ts` `distinctWorkItemIds`: flat, tree and one-hop tests |
| ADO-2 | Compare the query's columns | Partial | Yes | — | Retrieval reads the query's columns for every item. Checks 9 and 11; `comparisonClass` maps field types to comparison rules |
| ADO-3 | Current revision | Yes | Yes | — | The latest revision is read at compare time; the inspector shows "Revision N, date" and the report has Revision and Changed columns (G-014) |
| CUS-1 | Excel upload and sheet choice | Partial | Yes | — | `shared/src/vcrm/readSheet.ts` (displayed text, hidden rows, formulas without a value, sheet offsets) and `mapping.ts` (sheet to customer rows). Upload or drop .xlsx, .xls or .csv, sheet choice, plain errors for empty or damaged files (G-014). CSV in UTF-8, Windows-1255 (Hebrew) or Windows-1252; a non-UTF-8 file says how it was read |
| CUS-2 | AI identifies the structure | Yes | Yes | — | Set up on the first sign-in, key and default model stored encrypted (DEC-090); a new layout is read automatically, checked against the whole sheet, applied with Undo (DEC-083, G-018, G-033). Accuracy on production models not yet measured (V-004) |
| DIC-1 | Column ↔ field pairs | Partial | Yes | — | `shared/src/vcrm/mapping.ts`: header-row, Customer ID column and pair suggestions; applying a confirmed pairing by header text (moved columns still pair; missing or doubled headers reported). Pairing screen in setup; query columns left unpaired are listed and noted (G-014) |
| DIC-1a | Value equivalences | Partial | Yes | — | Allowed values and cascades: `shared/src/fieldDomain.ts`, `cascade.ts`. Value pairs applied in the comparison: `shared/src/compare/multiValue.ts`. Likely pairs are suggested to accept on the setup page (DEC-091) |
| DIC-1b | AI proposes, user confirms | Partial | Yes | — | AI reads the layout (header row, ID column, column pairs), checked against the whole sheet, applied by the user (DEC-083, G-018). Not yet run against a production model |
| DIC-2 | Dictionary per customer project | Partial | Yes | — | One saved setup per ADO project in the extension's data storage (DEC-081, G-016); pairs made in setup, from the inspector, or in the Dictionary drawer, which lists every saved pair to change, remove or add (DEC-087, G-030). Saving on Azure DevOps Services stays unsupported (DEC-088). Not yet run in a real ADO (check 5) |
| DIC-3 | Tool admin sets up the collection once | — | — | — | Relay config and the Helm chart exist; the admin settings screen does not |
| DIC-4 | Dictionaries saved for reuse | Partial | Yes | — | Loaded on open, saved on Compare, conflicts refused (G-016). Not yet run in a real ADO (check 5) |
| EXC-1 | Missing Customer ID | Partial | Yes | — | Comparison core (`shared/src/compare/run.ts`), shown in the ledger and the report. Customer ID field detection: check 8, `shared/src/customerId.ts` |
| EXC-2 | Duplicate Customer ID, excluded | Partial | Yes | — | Comparison core, both sides; shown in the ledger and the report |
| EXC-3 | Value not covered by the dictionary | Partial | Yes | — | Comparison core, single and multi-value; shown in the ledger and the report |
| EXC-4 | Further alert types | Partial | Yes | — | The four DEC-045 kinds are in the comparison core; confirmed by DEC-059 |
| CMP-1 | Identical / Different | Partial | Yes | — | Comparison core with rules N-1..N-11 (`shared/src/compare/`); shown in the ledger and the report |
| CMP-1a | Only in Excel / Only in TFS | Partial | Yes | — | Comparison core; Customer only is provisional when the run is incomplete (PF-04) |
| CMP-2 | Diff of differing fields | Partial | Yes | — | Word diff in the inspector (Git convention); DocGen's HTML-aware diff not ported |
| CMP-3 | Filter by status | Yes | Yes | — | Status filters with counts, changed-field filter and search; the export follows the filter (G-009, G-015) |
| OUT-1 | On-screen results | Partial | Yes | — | The Two-sided ledger (`web/src/workspace/`), end to end on the fixtures in a browser (G-009). Not yet inside a real ADO |
| OUT-2 | Excel report | Partial | Yes | — | Four sheets in the diff colors (DEC-039), downloaded in the browser (DEC-068); own writer over fflate (G-013). Not yet opened in Excel by the owner or run inside a real ADO |
| OUT-3 | Comparison settings saved | Partial | Yes | — | Query, Customer ID field, column pairs and file layouts (DEC-082, G-016). Not yet run in a real ADO (check 5) |
| DEP-1 | Runs as an ADO Server extension | Partial | Partial | — | Release pipeline written (DEC-064): CI and release workflows, three images, a VSIX builder that production runs on its own web files. Checked locally (images built, VSIX produced with the relay URL). CI and release workflows run on GitHub (release 0.1.0 published, 2026-12-08); not installed on a server |
| DEP-2 | Standalone variant (DocGen style) | Yes | Yes | — | `web/Dockerfile`, sign-in with project choice and an encrypted 30-day session (DEC-086), relay `/ado` with allowlist (`relay/src/routes/ado.ts`), Content-Security-Policy. E2E in a browser against the stub ADO; full flow on the Docker build |

**Future (not version 1):** FUT-1 SharePoint/OneDrive; its probe checks (2, 3, 7) exist and are marked "Future" on the probe page. **FUT-2/3 (updating TFS) moved into version 1 (DEC-084)** and are built: option A (DEC-085, G-020), not yet run against a real ADO Server. **FUT-1 (SharePoint/OneDrive) is in version 1 (DEC-089, G-031):** a link read through the relay with a Graph Explorer token works today; sign-in through the relay's own Entra app is built and waits for the app registration and a check inside the ADO frame.

## Phase 0 checks

All checks are built and covered by unit tests. None has run on a real server yet.

| # | Check | v1? | Own server | Prod | Notes |
|---|---|---|---|---|---|
| 1 | Iframe sandbox and origin | yes | not run | n/a | Decides `RELAY_ALLOW_NULL_OPENER` |
| 2 | Popup sign-in through the relay | future | skip | — | Needs the Entra registration (deferred) |
| 3 | Graph sharing link and download | future | skip | — | |
| 4 | Relay → Open WebUI, json_schema per model | yes | not run | not run | |
| 5 | Extension Data limits and etags | yes | not run | n/a | |
| 6 | States, field domains, form layout, cascades | yes | not run | not run | |
| 7 | As-of queries and revisions | future | optional | — | |
| 8 | Customer ID field detection | yes | not run | — | |
| 9 | Saved query: type, columns, items | yes | not run | not run | |
| 10 | File download from the frame | yes | not run | not run | Works in headless Chrome standalone, which is not evidence for the iframe |
| 11 | Column field types | yes | not run | not run | |

## Phases

| Phase | Scope | Status |
|---|---|---|
| P0 | Platform probe (production is ADO Server **2022.2**) | Mostly answered: production UI checks plus DocGen/req2ado precedents (phase0-adr.md). The in-extension checks (Part B) wait for the first release |
| P1 | Upload, parse, manual dictionary, compare, exceptions, review, Excel report | Built and checked locally (workspace, Two-sided ledger, Excel report, saved settings, dictionary drawer; gates G-009 to G-030) |
| P2 | AI structure study, AI-proposed dictionary | Built (DEC-083, G-018); production-model accuracy not yet measured |
| — | Updating TFS | Built (DEC-084, G-020) |
| — | SharePoint/OneDrive (FUT-1) | Built (DEC-089, G-031); Entra sign-in waits for the app registration |
| — | Past revisions | Future |

## Verification so far

All on 2026-12-02, local machine only.

- **Unit tests:** 61 passing: 30 shared, 17 relay, 14 web. Mutation checks on the cascade rule and the null-origin rule failed the tests, as they should.
- **Builds:** web and relay build. Web lint is clean. The Helm chart lints clean.
- **Relay image:** built and run read-only; health, CORS, opener rejection and the 503 fallbacks checked.
- **Probe page:** driven in headless Chrome in standalone dev mode. The frame check reached the relay, the download check worked, and no page errors.
- **Standalone variant (checkpoint 2):** the relay, web and stub-ADO images built and ran in compose. An end-to-end browser run showed:
  - The right message for a rejected PAT, for a URL not on the allowlist, and for an unknown project.
  - Sign-in as the stub user worked.
  - Checks 1, 8, 9 (tree query → 3 distinct items) and 11 all passed.
  - The PAT was not in the report, not in browser storage and not in cookies, and sign-out cleared it.
- **Tests:** 80 in total: 30 shared, 29 relay, 21 web.
- **Comparison core (checkpoint 9, 2026-12-06):** written test-first; the tests ran red before the code existed.
  - Shared tests: 79 (49 new) for text rules, IDs, multi-value, the run and sheet reading. In total: 129 (79 shared, 29 relay, 21 web); the build passes.
  - Mutation check: N-6, N-8, N-9, EXC-2 (TFS side), EXC-3, the DEC-045 title check, PF-04 provisional results and displayed cell text were each switched off in turn, and each time at least one test failed.
  - The N-6 example in the spec was wrong (a defective spelling drops a letter) and was corrected in `comparison-rules.md` and the tests.
- **Retrieval wiring (checkpoint 10, 2026-12-06):** written test-first.
  - The comparison core now follows DEC-048 (TFS items with no Customer ID are one run note), DEC-049 (hidden rows are compared and marked) and DEC-050 (a formula with no saved result is not compared, with a warning). There are 4 new tests in shared.
  - `web/src/compare/retrieve.ts` runs the saved query capped with `$top` and reads items 200 at a time. A failed batch is retried once and then read one item at a time; anything still unread is listed with ADO's reason. It only reads.
  - Tests: 14 new in web. 3 of them run over HTTP against the stub ADO, which now has a deleted item, a batch that fails once and a capped query. They then feed the result into `compareRun`: the run is incomplete, and Customer only results are provisional.
  - Mutation check: with the retry, the one-at-a-time reads, `$top` or the truncation flag removed, the tests fail.
  - Follow-up fix: "settings out of date" (R-004) is now decided from the query's columns, not from item values. ADO leaves empty fields out, so the old rule flagged a valid field that was empty on every item. 2 new tests; restoring the old rule fails 3.
  - In total: 149 tests (85 shared, 29 relay, 35 web). The lint is clean and the build passes.
- **Production checks under the Cyber policy (2026-12-06):** the production workstation may not run scripts that call internal hosts. Part A runs from the ADO web pages instead (DEC-066). The gaps close inside the extension:
  - The new **probe check 12** (`web/src/probe/integrityProbe.ts`) covers the result cap, an unreadable item (Omit, Fail, single read) and full-read batch timing, through the product's own retrieval code. Its report holds counts, timings and `TF`/`VS` codes only.
  - Tests: 8 new (7 unit, 1 over HTTP against the stub ADO). A version that leaks error message text fails 7 tests.
  - In total: 157 tests (85 shared, 29 relay, 43 web). The lint is clean and the build passes.
  - Q-019 / R-030: answered by precedent. The policy is a hook on the AI assistant's tool calls, and DocGen already runs this way in production.
- **First production results (2026-12-06, reviewed transfer report):** production is **Azure DevOps Server 2022.2**. Saved queries, field types and the process layout behave as designed. Results and precedents are in [phase0-adr.md](phase0-adr.md). The checks the UI couldn't do are answered from DocGen and req2ado code, which already make these calls in production.
  - Three findings to fix: **F-1 (High)**, an unknown field fails every batch read (TF51535); **F-2**, probe check 4's model parameters; **F-3**, suggested picklists accept any value.
  - Answers: Customer IDs match exactly and a trailing dot counts (DEC-067); the Excel report downloads in the browser, as DocGen's export already does in production (DEC-068).
  - **Customer IDs are exact (DEC-069):** the key is the Customer ID as written, string by string; N-9 no longer ignores case or spaces. Tests rewritten first. In total: 170 tests (94 shared, 29 relay, 47 web).
  - **F-1, F-2 and F-3 fixed, test-first** (15 new tests; switching each fix off fails its tests). In total: 171 tests (95 shared, 29 relay, 47 web). The lint is clean and the build passes.
- **Column pairing (checkpoint 11, 2026-12-06):** written test-first.
  - `shared/src/vcrm/mapping.ts`: suggestions for the header row, the Customer ID column and column-to-field pairs (the PM confirms them); `applyMapping` turns the sheet into customer rows with sheet row numbers, the ID exactly as written, hidden marks and formula cells without a value. Pairs are found by header text; a missing or doubled header is reported, not guessed.
  - Sheet reading now reports where the grid starts and where each formula warning sits.
  - Tests: 16 new, including one that runs a real .xlsx through reading, pairing and the comparison. 5 mutations (trimmed ID, ignored ambiguity, wrong row offset, kept blank rows, dropped hidden mark) each fail a test.
  - In total: 187 tests (111 shared, 29 relay, 47 web). The lint is clean and the build passes.
- **UI library prototypes and visual directions (checkpoint 13, 2026-12-06):** in `prototypes/` (throwaway, outside the product build and CI).
  - **Prototype A** (headless TanStack Table and Virtual, our CSS): gate **PASS**, 28 of 28 checks (G-004); 104 KB gzipped.
  - **Prototype B** (Fluent UI v9 with the virtualized DataGrid): gate **FAIL** after 7 workarounds (G-005). Fluent's focus manager adds hidden focusable elements that axe flags, Enter is captured by Fluent, and the header and body columns fall out of line at 1,024 px. 159 KB gzipped. Speed was the same for both.
  - **The owner found the look boring** (grey, flat, spreadsheet-like, no summary, generic ADO): ENERGY raised to 3 (DEC-070), a second bundled typeface allowed (DEC-071), three directions to compare (DEC-072).
  - **Mockup M03**, built on prototype A's stack: Instrument panel, Two-sided ledger, Triage board. Each passes 28 of 28 checks, and all 42 new color pairs pass AA (G-006). Waiting for the owner to pick or mix.
  - Found: DEC-053's title rule is defeated by common words ("the"), so an unrelated title can show as Differs.
  - **Round 2 (owner: "more energy", and it must sit well inside ADO):** ENERGY 4 and MOTION 3 (DEC-073), and the workspace reviewed inside a simulated ADO frame (DEC-074). All three directions pass 28 of 28 inside the frame; all new text colors pass AA; motion switches off under reduced motion (G-007). Waiting for the owner to pick or mix.
  - **Round 3 (owner: the colors are unrelated, wants modern):** palettes from one color system (Radix Colors) by fixed rules (DEC-075). Four palettes, each passing all 41 contrast pairs in light and dark; the triage board passes the full gate in every palette; axe and overflow pass for every direction, palette and theme (G-008). Waiting for the owner to pick a palette and a direction.
  - **Chosen (2026-12-06):** palette P1 Slate + Indigo (DEC-076), the Two-sided ledger (DEC-077), the headless UI library with ADO integration as a requirement (DEC-078). DESIGN.md opens with the chosen direction.
  - **Title check fixed** (DEC-079): common words and requirement boilerplate no longer count as shared, so an unrelated title is flagged. 3 new tests; switching the rule off fails 2. In total: 190 tests (114 shared, 29 relay, 47 web).
- **The first screen (checkpoint 14, 2026-12-06):** setup in four cards and the Two-sided ledger, on the real pipeline. Tested on **fixtures** (`fixtures/`, generated with intended statuses): both workbook layouts in the shared tests, over HTTP against the stub ADO, and in a real browser through the relay (25 checks, G-009). In total: 211 tests (123 shared, 29 relay, 59 web). The lint is clean and the build passes.
  - **Owner: "the app looks bad" (2026-12-07).** The setup view had never been designed. Mockup M04 offers three polished options for the whole flow (Clean, Console, Report) on the fixtures through the product's own model; all pass axe, overflow and keyboard checks (G-010). The owner picked **Clean** (DEC-080). The real screen is rebuilt to match, with Manrope bundled; 26 browser checks pass on the fixtures in both themes at 1,024 and 1,440 px (G-011). A layout review for reading comfort found eight problems, including the page scrolling instead of the ledger and titles cut on almost every row; all are fixed (G-012, 27 checks). The Excel report (OUT-2) exports the four sheets of DEC-039 in the diff colors (G-013, 28 checks).
  - **Owner's task list (2026-12-07, 15 tasks).** Priority 1 gaps closed (G-014, 34 checks): choice fields diffed after the dictionary, revision and date of each work item, query by link, plain query errors, unpaired query columns reported, CSV and empty files. Next, priority 2: filter by field and export the filtered view, saved dictionaries, adding a dictionary entry from the screen, AI structure detection. Filter by changed field and export of the filtered view done (G-015, 35 checks). Saved setup per ADO project done (G-016, 40 checks). A dictionary pair can be added from the inspector, then the comparison runs again (G-017, 42 checks). AI reads the sheet's layout within DEC-083 (G-018, 48 checks). Mockup M05 for writing to TFS (DEC-084): three options, A from the inspector, B review list, C field by field (G-019, 27 checks). The owner picked A (DEC-085); built and checked on the fixtures (G-020, 55 checks). Owner decisions 2026-12-07: dictionaries and setups saved per ADO project (DEC-081, DEC-082); AI structure detection may send headers and about 10 sample rows (DEC-083); **version 1 writes to TFS** (DEC-084, reverses the write part of DEC-001), mockup first. SharePoint/OneDrive input stays future.
  - **Brand and selects (2026-12-07).** The Elbit blue and yellow from the official logo file; a brand-blue header bar; a refined summary bar with a legend; one meaning per status colour across the bar, filters, pills and report; yellow for the brand only (DEC-092). Every select is drawn in the app's style and stays native (DEC-093). 124 e2e checks and axe pass in both themes (G-035).
  - **Help and visible AI (2026-12-08).** A UX pass found the workspace inside ADO in Manrope and navy with shadows, no help or tooltips, counts that did not add up on screen, and AI reachable only from the account menu. Mockup M09 offered three help directions (G-036); the owner picked B plus the tour on first visit (DEC-094). Built: a Help button opening the guide for the screen in view, info marks that open their topic, tooltips on statuses and terms, a line explaining the counts, a five-step tour on the first visit, an AI chip naming the model, the reading stages with what was sent, a "Paired by" column marking AI's pairs, and ADO's blue, font and flat panels inside ADO. 152 e2e checks and axe pass in both themes (G-037). The title row inside a real ADO host is not yet seen.
  - **Icons, level C (2026-12-08).** The owner found the app "too much text, no visuals". DEC-095 settled how icons are made (Fluent UI System Icons plus 10 of ours on Fluent's grid, AI shown reading the sheet, icon-only only for small repeated controls, status symbols in the Excel report); mockup M10 showed three levels of coverage (G-038) and the owner picked C. Built: icons on actions, step marks and step icons, the file chip and drop zone, the five status shapes in filters, legend, pills, chips and field marks, the Customer and TFS side marks, copy / open in TFS / close in the details, and = ≠ ◐ ◑ ! in the report. 194 e2e checks, axe and a 3:1 icon contrast check pass in both themes, standalone and inside ADO (G-039).
  - **Navigation for a new comparison and a returning user (2026-12-08).** The review found no "New comparison", results that stayed current after the setup changed, two ways to start for a returning user, and browser Back leaving the app. DEC-096; mockup M11 (G-040), the owner picked New comparison beside Change setup, two choices for a returning user, and Export kept on out-of-date results. Built: a Setup › Results trail, New comparison (keeps the query, pairs and dictionary), out-of-date results marked with what changed and no TFS update until Compare again, Continue or Start fresh, browser Back standalone, a question before switching project or leaving with results. 224 e2e checks pass (G-041). In-ADO deep links wait for V-014. Follow-ups (G-042): the details panel says why it does not update, the changed step is marked, and the last comparison is kept for the tab (sealed), so a reload brings it back; 242 e2e checks.
  - **UX review fixes (2026-12-09, G-049).** An outside end-to-end UX review (Codex, against the stub) found 9 issues; all confirmed in the code and fixed or decided: TFS unreachable during the update check is "not checked" with Check again, never "would refuse" (was a Blocker); a filtered report's ALM sheet states its scope; a non-workbook named .xlsx is refused and the current results stay; the summary actions wrap at 200% zoom; the Customer ID stays pinned (DEC-034); the tour from the results opens the setup at step 1; Escape closes Help from anywhere; duplicate and missing IDs name the rows and the fix. Owner: results keep opening on All (DEC-035 revised); the check's summary takes the focus. 314 e2e checks.
  - **Error-handling follow-up, Pass 1 (2026-12-09, in progress, uncommitted).** An outside error review found four cases where the app claimed more than it knew; all four reproduced on `a09dcd0` and are fixed: a write whose answer was lost (gateway 502/503/504 or no response) is **Unconfirmed** in the summary, the row and the details, with what TFS has now on its own line and nothing sent again (E01); a confirmed write whose reread failed says the results are from before the update, offers **Read TFS again** (read only) and turns off Update until a fresh read (E02); a failed dictionary save stays "not saved" against the project's last saved pairs, also after reopening, with Save and Discard available and ADO's message behind Details (E03); an incomplete run's provisional rows say **Not verified in TFS** and its warning offers **Retry TFS read**, which reads and compares again with the same file and setup (E04). Stub faults: `POST /_stub/faults`. 39 new e2e checks (screen, browser response, stub state and PATCH counts separately); 424 unit tests, 353 e2e checks on the production build. Gate report comes with Passes 2 and 3.
  - **Component follow-up, Pass 2 (2026-12-09, in progress, uncommitted).** The component review's findings, rechecked at real Chromium zoom (1,024 and 1,440 px, 100% and 200%, light and dark) and fixed: the column-pair table folds the example and where a pair came from under the TFS field when narrow, so selects stay 163 px or wider (were 27 px at 200%) (VCD-01); the Setup bar wraps its status and keeps each button's label on one line (VCD-02); tooltips shift or flip into the window, stay open under the pointer and close on Escape wherever the focus is (VCD-03, also PR #4's tooltip residual); compact labels keep a filtered scope, "Export 1 shown" and "Update 1 shown…" (VCD-04); the file name and query path wrap instead of hiding behind a hover hint (VCD-05); search shows "ID or title" beside the box and is named "Search ID or title", hint text in the secondary colour, 5.79:1 light and 9.06:1 dark (VCD-06); the Help legend uses the workspace's status pills with their shapes (VCD-08); a selected row's highlight and focus ring reach the last column at the far-right scroll (PR #4's ledger residual). **VCD-07 (sign-in): mockup M13 (G-050); the owner picked B (DEC-101), built: the product bar, a Connect › Project trail, Manrope, the theme's surfaces and the workspace's controls, MUI gone from sign-in.** 34 new e2e checks; 424 unit tests, 387 e2e checks on the production build.
  - **Interaction feedback, Pass 3 (2026-12-09, uncommitted, DEC-102, mockup M14 B, G-051).** The confirmation keeps its heading and buttons still while TFS checks, its result groups reveal, and a confirmed result pops its mark and runs up its counts (read once by screen readers, final numbers); the dictionary marks the edited cell, shows Unsaved until the save succeeds and turns Remove into Undo in place; "N of M shown" beside the filters, announced once typing pauses; the file's state beside its name; the focus to the results heading after Compare; Copy turns into Copied for 1.5 s, a refused copy says so; the export toast names its scope. Reduced motion keeps the words and icons only. **Gate G-053: PASS** (re-run; supersedes G-052, which had passed without the five sub-skills), at 1,024 and 1,440 px, 100% and 200% actual Chromium zoom, both themes, and in the in-ADO look: 65 state checks, the component measurements, a 25-control click-through. 436 unit tests; 448 e2e checks on the production build. Not verified: the real ADO Server, remote CI, spoken screen-reader output.
  - **Gaps closed before deployment (2026-12-09, uncommitted, G-053).** The sub-skill review: the base cursor layer (R-39), one-line comments, actors named in three messages. The owner's review: the reread and dictionary rules extracted and unit-tested (`runOutcome.ts`, `dictUnsaved`, 12 tests); a file that cannot be read shows its name with "Not read" in the drop area and in the collapsed step (which showed no error before); the beam grows in on every run; a keyboard Compare rings the results summary; the new elements checked in the in-ADO look, light and dark (axe 0, text 5.94:1 or more).
  - **Small fixes before release (2026-12-09, G-053).** One notice for an incomplete run, naming the unread items; a short reread error ("Azure DevOps did not answer (502)"); a visible label on the dictionary search; MUI loads only with the probe page (the app's startup bundle about 220 KB smaller). 448 e2e checks on the production build.
  - **Performance fixes (2026-12-09, [performance-review-2026-12-09.md](performance-review-2026-12-09.md)).** Dictionary lookups indexed (comparison of 2,000 rows 1.4 s → 0.25 s; no longer grows with the dictionary); kept results gzipped (2,000 rows now fit the tab's storage); query batches, single reads and the dry run 4 in flight; a reread keeps the field metadata; the relay gzips its answers; a bounded word diff; lookup maps in the confirmation and the view; compact column samples. 449 unit tests, 448 e2e checks.
  - **The ALM team leader's concerns (2026-12-08, DEC-100).** Six concerns; three were already met (the dictionary is JSON, invalid rows are never written, closed lists are pick-only). Built for the other three: fields TFS would refuse (read-only, required and empty, over 255 characters, not a number or date) are left out with their reason; the confirmation runs ADO's dry run (`validateOnly`) and updates only what passed; values TFS lacks and values a cascade rules out carry a red "ALM" chip (mockup M12, owner picked B, G-047) in the rows, details, setup and Dictionary; the report adds "Values to fix (ALM)", red cells and a Summary line. 299 e2e checks, including a count of what was sent: nothing for exception rows or refused items (G-048). Waits for B8: the dry run on a real ADO Server.
  - **Version footer and faster releases (2026-12-08).** Every page ends with `VCRM Sync <version> · build <commit> · <date>` (G-046, 273 e2e checks, green in CI on pull request #1; the CI runs also found and fixed a query-row wrap under a fallback font inside ADO). The first release, 0.0.2, succeeded in 24 minutes and published the three images; the release now builds natively per architecture, caches layers, builds the images in parallel and does not test again (DEC-099).
  - **CI/CD (2026-12-08, DEC-099).** The repository is `github.com/elisradevops/ado-vcrm-sync` (private); its secrets were checked by a throwaway run: Docker Hub login and push rights on the three image repos, and the GitHub token's push right. Pull requests run build, lint and test (with a dry-run VSIX), the e2e (259 checks, through `tools/e2e/ci-run.sh`) and the image builds (`🚀 publish`); a push to main bumps the version and pushes the images. The VSIX builder now carries the web build: production makes its VSIX with one `docker run -e OPENWEBUI_URL=…`. Locally verified: the builder (version, date fallback, `config.js` in the VSIX), the web image through the shared writer, the e2e through the CI script, actionlint.
  - **Unmapped choice values are exceptions (2026-12-08, DEC-098).** A suggested list or a multi-value field let an unknown customer code through as valid (F-3), so a row showed as Differs and Update could write it into TFS. Now every choice field requires a pair or a listed value; otherwise the row is an Exception and nothing is written. The workspace reads the form layout (the multivalue control's own Values) and the cascade manifest when it reads the query, and applies cascades per item. Rule N-12; 255 e2e checks (G-044). Then each paired field's acceptable values are fetched from ADO once (picklist API, control Values) and serve mapping and validation alike; a saved pair ADO no longer accepts is asked again (G-045, 259 e2e checks).
  - **No server inside ADO (2026-12-08, DEC-097).** ADO Server is on HTTPS and an HTTP relay is blocked there (mixed content); a new HTTPS DNS name for the relay is slow to get. The page now calls Open WebUI (`OPENWEBUI_URL`, CORS on Open WebUI) and Microsoft Graph (a pasted token) directly; the VSIX is one package and needs no relay. The settings travel in `config.js`; the build fails on anything loaded from outside the package. 247 e2e checks, including AI direct to Open WebUI and SharePoint direct to Graph, and a browser check that an HTTPS page's call to an HTTP address is blocked while HTTPS with CORS works. Waits for V-001 and V-012 on the real server, then checks 3 and 4 directly; the production verification prompt (`docs/prod-verification-prompt.md`, B2, B2b, B5, B7) now asks for them. The relay's `/llm` and `/sp` stay until then (owner); the SharePoint checks exist once, in `shared/`, used by the relay too.
  - **Local Docker port (2026-12-08).** The standalone compose published the web app on host port 8080, which this Mac's company AI proxy (Check Point GenAI Protect) uses for every AI client; they failed with tunnel errors. The web app is now on 8081 (`WEB_PORT`).
- **Release pipeline (checkpoint 12, 2026-12-06):** `.github/workflows/ci.yml` (pull requests: tests, lint, build, test images) and `release.yml` (main: checks, version bump, images `vcrm-sync-web`, `vcrm-sync-relay`, `vcrm-sync-vsix-builder`), as DocGen. Checked locally: the three images build; a web container started with a relay URL gives a VSIX whose `config.js` holds that URL; without one, the builder refuses. Not checked: a run on GitHub (no remote yet); a workflow linter (not run).
- **Bug fixed:** an empty setting (e.g. `OPENWEBUI_BASE_URL=""`, as compose and Helm pass it) crashed the relay at start. Empty values now count as unset, with a test.

## Decisions
Full register: [design/decisions.md](design/decisions.md). This table lists the headline decisions by ID only.

| Date | Decision |
|---|---|
| 2026-12-02 | PF-01 Guided Reconciliation Workspace (approved, stakeholder) |
| 2026-12-02 | PF-02 Virtualized table plus persistent requirement inspector; expandable rows are not the main interaction (approved, stakeholder) |
| 2026-12-02 | PF-03 Comparison Profile, Dictionary and Comparison Run are separate entities (approved, stakeholder) |
| 2026-12-02 | PF-04 Comparison integrity is mandatory; run integrity is separate from per-requirement results (approved, stakeholder) |
| 2026-12-02 | PF-05 No persistence of comparison results or customer content beyond the session (approved, stakeholder) |
| 2026-12-02 | PF-06 AI strategy — OPEN (Q-001) |
| 2026-12-02 | PF-07 UI library chosen only after prototypes; MUI not required (approved, stakeholder) |
| 2026-12-02 | DEC-001–DEC-006 V1 scope: read-only, upload, saved query, dictionary, statuses, extension + standalone (approved, stakeholder) |
| 2026-11-30 / 12-02 | DEC-007–DEC-014, DEC-017 Platform and process decisions (approved, owner) |
| 2026-12-06 | DEC-021 anti-slop is the mandatory UI/UX gate (vendored v4.0.2, mode during, a Delivery Gate report per UI deliverable); DEC-022–DEC-025 the project's rulings on R-03, R-30, marketing rules and em dashes (approved, owner) |
| 2026-12-06 | DEC-026–DEC-031 Design direction (distinct instrument; dials 2/2/2; two-source pairing motif; amber for differences; host font; compact; English UI; status labels; 1,024 px minimum; inspector on the right; standalone follows the OS theme) (approved, owner) |
| 2026-12-06 | DEC-032 Standard diff colors, hybrid convention: Git-style red and green word diff, Beyond Compare-style row status (replaces the amber accent) (approved, owner) |
| 2026-12-06 | DEC-033–DEC-043 Workspace behavior: orange for errors, one mark column per field, opens on Differs, exceptions as a chip and a tab, inline dictionary pairing with history, a styled 4-sheet report, Customer ID fetched if missing, several profiles, new revisions reuse the profile, standalone project picker (approved, owner) |
| 2026-12-06 | DEC-044 Comparison rules N-1 to N-9 (`design/comparison-rules.md`); stakeholder sign-off pending (approved, owner) |
| 2026-12-06 | DEC-045 Further exception types: item not readable, value not allowed, profile out of date, same ID with a different requirement. DEC-046 Standalone shares the extension's store via the relay. N-10 and N-11 added to the comparison rules (approved, owner) |
| 2026-12-06 | DEC-047 The Open WebUI key is held for the session only (approved, owner). DEC-P11 The owner's AI position for the PF-06 discussion: an optional assistant whose proposals carry evidence and need confirmation (proposed) |
| 2026-12-02 | DEC-R01–DEC-R09 Rejected alternatives, incl. plaintext AI keys (R05) and relay report download pending verification (R06) |
| 2026-12-02 | DEC-015, DEC-016, DEC-018–DEC-020 Superseded: MUI 7, five-step wizard, write-back flows, past revisions, motion tokens |

## Risks and open items
Full registers: [design/risks.md](design/risks.md) and [design/open-questions.md](design/open-questions.md). This table lists the highest-severity items.

| Item | Severity | Status |
|---|---|---|
| R-001–R-003 Incomplete ADO retrieval could create false "Only in Excel" rows (silent omissions, 200-item limit, truncation) | High | Mitigated locally: retrieval reports unread items and truncation, and the core marks Customer only as provisional. Not yet seen on a real server (V-checks) |
| R-005–R-008, R-010 Key, HTML, empty/missing and over-normalization risks | High | Comparison rules N-1..N-11 implemented with tests; waiting for stakeholder sign-off |
| R-012 The ADO frame may block report downloads | High | V-010, then Q-006 |
| R-013 Dictionaries can't reach standalone mode | High | Q-012, V-013 |
| R-015 Prod Open WebUI per model family | High (AI stays as an optional helper, DEC-055) | V-004 |
| R-011 The relay allows PATCH beyond read-only V1 | Medium | Superseded: V1 updates TFS (DEC-084); PATCH is used only by that flow, with the revision test |
| R-014 No dark theme or bidi support yet | Medium | Dark theme follows the system or the user's choice; cells use `dir="auto"` and `<bdi>`. Not yet checked inside ADO's own dark theme |
| R-016 The public VCRM corpus isn't built | Medium | Open |
| R-022 No CI, nothing committed | Medium | Closed: on GitHub with CI (build, lint and test; e2e; publish), main at 0.1.0 (`6ea4880`) |
| Q-001 AI strategy (PF-06) | — | Answered: optional helper (DEC-055) |

## Next

1. **Entra app for SharePoint sign-in (DEC-089):** register it (delegated `Files.Read.All`, admin consent, redirect `<relay>/auth/callback`), set the relay's three Entra settings, and check the sign-in popup inside the ADO frame. Until then the Graph Explorer token path is used.
2. **Dev-tool advisories:** vitest is on 5; the tfx-cli advisories (VSIX packaging only) are an accepted risk, [security-review.md](security-review.md) R-2.
3. **Run on a real ADO Server** with the owner: the V1 runtime checklist ([design/runtime-verification.md](design/runtime-verification.md), V-001–V-018), the extension install, and the AI accuracy on production models (V-004).
4. **Production checks** run under the CUI boundary (DEC-063): production Copilot follows [prod-verification-prompt.md](prod-verification-prompt.md), and only the reviewed transfer report comes back here.
