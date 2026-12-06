# Decision register

Labels are defined in [README.md](README.md). Newest approvals come first within each group.

## Product foundation: approved by the stakeholders, 2026-12-02

| ID | Decision | Status | Notes |
|---|---|---|---|
| PF-01 | **Guided Reconciliation Workspace.** The main interaction model is a workspace, not a linear five-step wizard. Contextual guidance may help with first-time setup, but the application must support non-linear reconciliation. | Approved, stakeholder | Supersedes DEC-016 (five-step wizard) |
| PF-02 | **Persistent requirement inspector.** The main comparison experience is a virtualized comparison table plus a persistent requirement inspector. Expandable table rows are **not** the main interaction. Inspecting a requirement keeps the selection, filters and scroll position. | Approved, stakeholder | Changes the UI-library criteria (Q-004, Q-005). The audit's "expandable rows" assumption is superseded. |
| PF-03 | **Separate product entities.** Comparison Profile, Dictionary and Comparison Run are distinct concepts. Their data models, ownership, relationships, persistence and versioning are still to be designed. | Approved, stakeholder | Details open: Q-013. Glossary: [v1-scope.md](v1-scope.md#conceptual-product-model) |
| PF-04 | **Comparison integrity (mandatory principle).** Incomplete or failed source retrieval never silently produces authoritative classifications. Run-level integrity is kept separate from the results of individual requirements. | Approved, stakeholder | Risks R-001–R-004 |
| PF-05 | **Comparison results are not persisted.** Version 1 keeps no comparison results or customer requirement content beyond the active session, unless separately approved. Saved comparison profiles, approved dictionaries and user preferences stay in the agreed scope. The Excel report is exported only by an explicit user action. | Approved, stakeholder | Constrains Q-008 and Q-012 |
| PF-06 | **AI strategy.** Whether AI is optional, how the manual fallback works, the AI interaction model and its dependency requirements. | **Approved** (DEC-055) | As DEC-P11. Answered by the owner for the stakeholders, 2026-12-06 |
| PF-07 | **UI library chosen only after prototypes.** No final UI component library until the intended interaction design has been defined and evaluated through representative prototypes. MUI is not a required dependency. | Approved, stakeholder | Supersedes DEC-015 (MUI 7). Q-004 |

## Scope and requirements: approved by the stakeholders

| ID | Decision | Status | Source |
|---|---|---|---|
| DEC-001 | Version 1 is **read-only** and takes an **uploaded** file. Writing to TFS, the SharePoint/OneDrive source and past-revision comparison are future work. | Approved, stakeholder | Meeting, 2026-12-02. Requirements FUT-1–FUT-3 |
| DEC-002 | The TFS side is a **saved query of any type** (flat, tree, direct links), reduced to its distinct work items. The compared fields are the query's columns, at the **current revision**. | Approved, stakeholder | ADO-1, ADO-1a, ADO-2, ADO-3 (2026-12-02) |
| DEC-003 | The **dictionary** holds column ↔ field pairs plus value equivalences. It belongs to one customer project, is saved for reuse, and is set by the user. | Approved, stakeholder | DIC-1, DIC-1a, DIC-2, DIC-4. **"AI proposes" (DIC-1b) is subject to PF-06** |
| DEC-004 | Statuses: Identical, Different, **Only in Excel**, **Only in TFS**, plus exception alerts (missing ID, duplicate ID excluded, value not covered by the dictionary). | Approved, stakeholder | CMP-1, CMP-1a, EXC-1–EXC-3. Semantics: Q-010 |
| DEC-005 | The **tool admin** (our team) sets up each collection once; PMs define their own query and dictionary. | Approved, stakeholder | DIC-3 |
| DEC-006 | The tool runs **as an ADO extension and standalone** (DocGen style). | Approved, stakeholder | DEP-1, DEP-2 |

## Platform and architecture: approved by the owner

| ID | Decision | Status | Date / source |
|---|---|---|---|
| DEC-007 | Target **ADO Server 2022.1 only**. A cloud organization is used only for comparison while probing. | Approved, owner | 2026-11-30 |
| DEC-008 | Deployment: a **static VSIX plus one stateless relay** on the DocGen/req2ado cluster (one replica, no database). | Approved, owner | 2026-11-30. Alternatives rejected: DEC-R01, DEC-R02 |
| DEC-009 | **Standalone:** the relay forwards ADO calls (`/ado`) to an allowlist of collection URLs. The PAT stays in memory only. | Approved, owner | 2026-12-02 |
| DEC-010 | DocGen's backend is **not** reused at runtime. Reusing its SharePoint endpoints is revisited when FUT-1 is scheduled. | Approved, owner | 2026-12-02. DEC-R04 |
| DEC-011 | **No hard-coded fields.** Field kind, allowed values, multi-value storage and cascades come from ADO metadata. | Approved, owner | 2026-11-30. `shared/src/fieldDomain.ts` |
| DEC-012 | Each user uses **their own Open WebUI key**, on the AI data route req2ado has approved. | Approved, owner | 2026-11-30. *Persistence of the key is not decided:* Q-009 and DEC-R05 |
| DEC-013 | **Test data:** public VCRM sources plus generated layouts, with known correct answers. Real customer files are not shared. | Approved, owner | 2026-11-30. Corpus not built: R-016 |
| DEC-014 | **Governance:** a checkpoint before and after each step. Status lives in `STATUS.md` and the tracker; decisions and risks live in this register. | Approved, owner | 2026-12-02 |
| DEC-017 | A **new repository** (`ado-vcrm-sync`). The Entra app registration is deferred until SharePoint (FUT-1) is scheduled. | Approved, owner | 2026-11-30 / 2026-12-02 |

## UI/UX quality gate: approved by the owner, 2026-12-06

| ID | Decision | Status | Notes |
|---|---|---|---|
| DEC-021 | **anti-slop is the mandatory UI/UX gate.** It is vendored and pinned at v4.0.2, commit `80ff9f6`, in `.claude/skills/` (see `VENDOR.md`). The mode is **during**: the rules apply while designing and building. Every UI deliverable (wireframe, prototype, increment) ends with the Delivery Gate PASS/FAIL report, saved in `docs/design/gates/`. A FAIL is not delivered. `docs/design/DESIGN.md` must supply the direction (R-37). | Approved, owner | Process: [ui-gate.md](ui-gate.md). The skills `antislop-pixel` and the plugin's contrast MCP server are not used. |
| DEC-022 | **R-03 (mobile responsiveness) applies down to a declared minimum width.** Below that width the layout reflows without overflow. Phones are out of scope: a desktop-oriented tool inside the ADO hub. | Approved, owner (override of R-03) | Exact width: Q-017 |
| DEC-023 | **R-30 (don't clone popular products): following the ADO host theme is host integration, not cloning.** The app's colors derive from the CSS variables ADO injects (DEC-P04). Its identity (motif, accent, typography) is still our own. | Approved, owner (override recorded under R-37) | V-003 |
| DEC-024 | **Rules for marketing pages are N/A**: FAQ (R-28), testimonials (R-18), generic CTA wording (R-15), hero and landing layouts (part of R-05). Each gate report marks them N/A with this reason; they are never skipped silently. | Approved, owner | [gates/TEMPLATE.md](gates/TEMPLATE.md) |
| DEC-025 | **No em dashes in UI text (R-02)**: every user-facing string, including labels, messages, the report and exported text. Documentation follows the rule's own carve-out. | Approved, owner | CI check planned (DEC-P09) |

## Design direction: approved by the owner, 2026-12-06 (four rounds of questions)

| ID | Decision | Status | Notes |
|---|---|---|---|
| DEC-026 | **The direction in [DESIGN.md](DESIGN.md):** a distinct instrument with its own character; ENERGY 2 / RHYTHM 2 / MOTION 2; identity motif **two-source pairing**; one accent, **amber, reserved for differences**; typography is the **host font** (Segoe UI) plus monospace for IDs, with identity carried by the motif and the accent; density **compact** | Approved, owner | Satisfies R-37 for direction. Concrete values (colors, spacing, timings) are still proposals, checked in each gate. Answers most of Q-003. |
| DEC-027 | **The UI language is English, left to right.** Hebrew appears in content only, per cell. | Approved, owner | Not RTL chrome. DEC-P05 covers content bidi |
| DEC-028 | **Status labels in the UI: Matches / Differs / Customer only / TFS only.** They map one to one to the requirement terms Identical / Different / Only in Excel / Only in TFS (CMP-1, CMP-1a) in filters, the inspector and the report. | Approved, owner | Different wording from the stakeholder requirements: Q-018 asks the stakeholders to confirm |
| DEC-029 | **Minimum supported width: 1,024 px.** Below 1,024 the inspector stacks under the matrix. Phones are out of scope. | Approved, owner | Answers Q-017; to be checked against the real hub width (V-002). Applies DEC-022 |
| DEC-030 | **Inspector: a persistent, resizable panel on the right of the matrix**, showing Customer and TFS as paired columns | Approved, owner | Answers part of Q-005 (the table implementation is still open) |
| DEC-032 | **Standard diff colors, hybrid convention** (replaces the amber accent in DEC-026). **Inspector word diff, Git style:** the left side (Customer) is red with strikethrough; the right side (TFS) is green with underline. As in side-by-side diff tools, the colors follow position. **Matrix and filter status, Beyond Compare style:** Differs is a red ≠; Customer only and TFS only are blue-violet, with the hollow side of the pair mark showing which side is missing; Matches is a grey =. Every color keeps its glyph or line style, never color alone (R-25). | Approved, owner, 2026-12-06 | It uses conventions engineers already know. Palette reason for R-29: this is a semantic diff set, not decoration. Errors and integrity issues share the red family but always come with a banner and text. Contrast checked in both themes (G-002). |
| DEC-033 | **Errors and run-integrity problems use a warning orange**, separate from the red that means "differs". Each carries a "!" mark plus a banner or text. Red stays reserved for diff meaning. | Approved, owner, 2026-12-06 | The exact orange values go through the contrast checker in the next mockup iteration |
| DEC-034 | **Matrix columns: one mark column (≠ / =) per compared field.** Customer ID, work item and title are pinned; with many fields the matrix scrolls horizontally inside its own container | Approved, owner | Answers part of Q-005 |
| DEC-035 | **When a run finishes, the workspace opens on the Differs filter** | Approved, owner | |
| DEC-036 | **Exceptions appear in two places.** Row-level exceptions (duplicate ID, missing ID, value not in the dictionary) get their own filter chip and "!" rows in the matrix. Run-level integrity problems get a banner, and all exceptions are listed in the Exceptions tab. | Approved, owner | Supports PF-04 |
| DEC-037 | **Unpaired values are paired inline from the inspector:** "Pair "EMI" with…", choosing from the allowed TFS values. The pairing saves to the dictionary and the run compares again immediately. | Approved, owner | Answers part of Q-008. The dictionary panel is not planned for V1 |
| DEC-038 | **Any PM on the customer project may change its dictionary.** Changes save immediately, and the dictionary keeps a change history (who, when, what). There is no separate approval step: the "approved dictionary" of PF-05 is the current saved dictionary. | Approved, owner | Answers part of Q-008. Storage is still open (Q-012) |
| DEC-039 | **The Excel report has four sheets:** Summary (query, file, dictionary version, date, integrity state, counts), Differences (one row per differing field), One side only (Customer only and TFS only), and Exceptions. It is **styled with the same diff colors**: rich-text red and green words, and the red ≠. | Approved, owner | Needs an xlsx writer that supports rich text (ExcelJS is a candidate, not yet chosen). The download route is still open (Q-006) |
| DEC-040 | **If the query has no Customer ID column, the app reads that field for the query's items itself** (the detected field, confirmed once), tells the user, and leaves the query unchanged. | Approved, owner | Answers Q-014 |
| DEC-041 | **Several comparison profiles per customer project.** The workspace opens the last-used profile, with a switcher in the header. | Approved, owner | Answers part of Q-013 |
| DEC-042 | **A new revision of the customer file reuses the profile.** The app checks that the headers match the saved structure and warns about any change before comparing. | Approved, owner | |
| DEC-043 | **Standalone: after the collection URL and PAT, the user picks the project from a list** of the projects the PAT can read | Approved, owner | Answers Q-016 |
| DEC-044 | **Comparison rules N-1 to N-9** ([comparison-rules.md](comparison-rules.md)). Ordinary words ignore case, but units and codes keep it ("5 mA" ≠ "5 MA"). Spaces and line breaks collapse. Rich text compares as text only. Lookalike characters are equal, Hebrew niqqud is ignored, multi-value fields compare as sets, and an empty value against a value differs. Customer IDs match ignoring case and spaces, read from the displayed cell text. Every rule that applied is shown in the inspector. | Approved, owner, 2026-12-06 | Answers most of Q-011. Stakeholder sign-off on the examples and the open points (unit detection, numbers, empty whole columns) are still pending N-9 replaced by DEC-069 (IDs exact) |
| DEC-045 | **Further exception types (fills EXC-4):** (1) **Item not readable**: a TFS item in the query couldn't be read (run level, PF-04). (2) **Value not allowed in TFS**: the paired value isn't allowed for that item, including dependent picklists (row level). (3) **Profile out of date**: a mapped column or field no longer exists (run level, checked before comparing, DEC-042). (4) **Same ID, different requirement**: IDs match but the titles are entirely different, such as a renumbered requirement (row level, flagged for review instead of plain Differs). | Approved, owner, 2026-12-06 | Stakeholders should confirm, since EXC-4 is a stakeholder requirement. How "entirely different" is measured is open (Q-010) |
| DEC-046 | **Standalone uses the same profile and dictionary store as the extension**: the extension's ADO Extension Data, reached through the relay with the user's PAT | Approved, owner, 2026-12-06 | Answers Q-012, pending V-013. **This affects DEC-P03:** besides read-only GET/POST for ADO data, the relay must allow writes, but only to this extension's data route, never to work items |
| DEC-047 | **The Open WebUI key is held for the session only.** The PM pastes it once per session and nothing is stored. | Approved, owner, 2026-12-06 | Answers Q-009, consistent with DEC-012 and DEC-R05 |
| DEC-048 | **TFS items in the query with no Customer ID** are not compared and not listed row by row. One run-level note gives their count and lets the PM open the list. | Approved, owner, 2026-12-06 | Replaces the per-item missing-ID exception for the TFS side; EXC-1 stays per row for the customer file |
| DEC-049 | **Hidden rows in the customer file are compared** like any other row and carry a "hidden in Excel" mark. | Approved, owner, 2026-12-06 | Nothing the customer sent is dropped unseen |
| DEC-050 | **A formula cell with no saved result** makes that field on that row "not compared", with a warning. It is never treated as empty (N-8). | Approved, owner, 2026-12-06 | Prevents a false Differs when the file wasn't recalculated |
| DEC-051 | **Unread work items:** a failed batch is retried once, then the remaining items are fetched one by one. Anything still unread is listed, the run is marked incomplete, and Customer only results are provisional (PF-04). | Approved, owner, 2026-12-06 | R-001, R-002 |
| DEC-052 | **A query that hits the ADO result cap** is compared as returned, marked incomplete (Customer only provisional), and the PM is told to narrow the query. | Approved, owner, 2026-12-06 | R-003 |
| DEC-053 | **"Entirely different titles" (DEC-045):** the two titles share no word of 3 or more letters, after the comparison rules. | Approved, owner, 2026-12-06 | Answers the open part of DEC-045 for V1; added to the stakeholder sign-off list (Q-010) |
| DEC-054 | **A dictionary pair that leads to a value TFS doesn't allow** makes the row an exception, not a Differs. | Approved, owner, 2026-12-06 | Confirms DEC-045 (2) as built |
| DEC-055 | **AI is an optional helper (resolves PF-06):** exactly as DEC-P11. Everything works without AI; every AI proposal shows its evidence and waits for the PM to confirm it. | Approved, owner for the stakeholders, 2026-12-06 | Answers Q-001. Unblocks P2 |
| DEC-056 | **Status labels confirmed:** Matches / Differs / Customer only / TFS only in the UI **and** the exported report (DEC-028). | Approved, owner for the stakeholders, 2026-12-06 | Answers Q-018 |
| DEC-057 | **Numbers compare by value, confirmed (N-10):** "5" equals "5.0", and the inspector notes "equal by numeric value". | Approved, owner for the stakeholders, 2026-12-06 | Closes the numbers part of Q-011 |
| DEC-058 | **Dictionary ownership:** any PM on the customer project may edit its dictionary, with no approval step. Every change records who and when, and earlier versions can be viewed. | Approved, owner for the stakeholders, 2026-12-06 | Q-008 ownership and versioning; confirms DEC-038. Storage limits still depend on V-005 and V-013 |
| DEC-059 | **The four further exception types are confirmed (EXC-4):** item not readable, value not allowed in TFS, settings out of date, same ID on a different requirement (DEC-045). | Approved, owner for the stakeholders, 2026-12-06 | Closes EXC-4 |
| DEC-060 | **The "different requirement" title rule is confirmed for V1** (DEC-053: no shared word of 3+ letters). | Approved, owner for the stakeholders, 2026-12-06 | Closes the measure in Q-010 |
| DEC-061 | **Units and codes in the customers' VCRMs** (N-2) include all four groups: electrical (V, mA, W, dBm, Ω, Hz–GHz), time and data (s, ms, µs, ns, b, B, kB, MB, bps), physical (m, mm, kg, g, °C, K, Pa, psi, N) and project codes inside text (SRS-12, ICD-3, BIT, ATP, QT). | Approved, owner for the stakeholders, 2026-12-06 | No real examples were given; the corpus (R-016) should cover all four groups |
| DEC-062 | **The comparison rules N-1 to N-11 are signed off as written** ([comparison-rules.md](comparison-rules.md)). Later changes come as new decisions. | Approved, owner for the stakeholders, 2026-12-06 | Closes Q-011 |
| DEC-063 | **The CUI boundary.** Production is under CUI and CMMC controls. Data may be processed inside production; **only a sanitized transfer report, reviewed and marked by the owner, leaves it.** Production checks work this way: production GitHub Copilot writes PowerShell scripts, the owner runs them, and Copilot writes the transfer report from their output ([prod-verification-prompt.md](../prod-verification-prompt.md)). The dev repo and dev sessions hold only reviewed reports. Real customer VCRMs never come to dev; the test corpus is public or synthetic (R-016). | Approved, owner, 2026-12-06 | R-029 |
| DEC-064 | **Deployed like DocGen.** CI on `main` bumps the version and publishes versioned images: the web app (nginx, with the relay URL injected at start), the relay, and a **vsix-builder** image. Production pulls the images and builds its own VSIX with its own settings, then installs it under change control. Nothing built by hand on a dev machine goes into production. | Approved, owner, 2026-12-06 | Precedent: `docgen-frontend/.github/workflows/release.yml`, `src/deployment/dockerfile.vsix-builder`. Needs the first commit (work-item ID) and DEC-P09 (CI) |
| DEC-065 | **The production AI route is authorized for CUI content**, the same as req2ado. The AI helper (DEC-055) may send VCRM content to production Open WebUI. | Approved, owner, 2026-12-06 | Removes the CUI question from P2. Dev uses only the public or synthetic corpus |
| DEC-066 | **Production checks without workstation scripts.** The production workstation's Cyber policy blocks any script, even one the user runs, that calls internal hosts over HTTP(S). So Part A of the production checks is done in the ADO web pages, with CSV exports analysed offline inside production. The gaps it leaves (result cap, batch behaviour for an unreadable item, batch timing, structured AI output, Extension Data) close in Part B, inside the installed extension: probe check 12 (new) and checks 4 and 5. | Approved, owner, 2026-12-06 | Depends on Q-019. Precondition: the DocGen-style release (DEC-064) |
| DEC-067 | **Customer IDs match exactly apart from N-9.** A trailing dot is part of the ID: `3-1.2.4.` and `3-1.2.4` are different IDs. | Approved, owner, 2026-12-06 | Answers Q-020. Many production IDs end in a dot (phase0-adr.md, item 8) |
| DEC-068 | **The Excel report downloads in the browser** (a blob with `a.download`), as DocGen's Logs Explorer export already does inside the production extension. No relay download route is needed (DEC-R06 stays). | Approved, owner, 2026-12-06 | Answers Q-021 and V-010 by precedent; R-012 mitigated |
| DEC-069 | **The Customer ID is the key, compared string by string, exactly as written.** Everything else on the row is the value. No case folding, no space or invisible-mark cleanup; a trailing dot counts. Only a blank cell means "no Customer ID"; items without one are normal (DEC-048). | Approved, owner, 2026-12-06 | **Replaces the ID part of DEC-044 (old N-9: ignore case and spaces)** and includes DEC-067. The production test queries were not a real project, so their ID statistics don't drive rules |
| DEC-031 | **Standalone theme follows the OS** (`prefers-color-scheme`), with a light/dark toggle; the choice is remembered only where storage works | Approved, owner | R-21, R-34. In the extension, the host theme applies (DEC-P04) |

## Proposed: not approved

Mostly from the Phase 0 audit, adjusted by the 2026-12-02 review.

| ID | Proposal | Why | Depends on |
|---|---|---|---|
| DEC-P01 | A **HostAdapter** seam (ADO transport, settings store, theme source, file output, notifications, context), so both deployments share every screen | Audit §6 | Q-007, Q-012 |
| DEC-P02 | Move the ADO REST client (`web/src/probe/adoRest.ts`) out of `probe/` into a product module | Audit §2 | — |
| DEC-P03 | **Restrict the relay to the read-only V1 contract** (amended by DEC-046: write methods are allowed only on this extension's Extension Data route): `/ado` allows GET and POST only (POST is needed for read-only WIQL and `workitemsbatch`), and PATCH is removed. PATCH is used today only by the probe's `validateOnly` check, a future write-path concern. `/auth` and `/sp` stay off unless explicitly configured. | Review, 2026-12-02 | R-011 |
| DEC-P04 | **Theme from the host:** map the ADO CSS variables the SDK injects to the app's tokens, with a light/dark toggle in standalone | Audit E2 | V-003 |
| DEC-P05 | **Bidi display rules:** `dir="auto"` on each text cell; `<bdi>` around IDs and codes; invisible bidi controls removed only in the *comparison* projection, never in what is displayed | Audit §15 | Q-010 |
| DEC-P06 | **Field-specific normalization:** each field type gets a narrow, documented rule, keeping the original, normalized, missing, empty and unresolved values apart. No broad transforms that could erase real engineering differences. | Review, 2026-12-02 | Q-011, R-005–R-010 |
| DEC-P07 | **Virtualized rendering, with diffs computed only for what is on screen.** No Web Workers, incremental engines or extra caching until a measured need exists. The comparison core stays independent of rendering and runtime choices. | Audit §11 + review | Q-005 |
| DEC-P08 | **Evaluate UI libraries by prototype** against PF-02's interaction (virtualized matrix, predictable row heights, resizable persistent inspector, keyboard navigation, preserved state), inside the real ADO iframe | PF-07 | Q-004, Q-005 |
| DEC-P09 | Add **CI** (lint, build, test) with the first commit | Audit §2 | First work-item ID |
| DEC-P10 | If AI stays in scope (PF-06), a single **sample builder** is the only path to the model, a test guards it, and deterministic validator verdicts are shown as the evidence instead of model "confidence" | Audit A3–A4 | PF-06, Q-001 |

| DEC-P11 | **Owner's position for the PF-06 stakeholder discussion (2026-12-06), not approved:** AI is an **optional assistant**, and everything works without it (manual structure and dictionary). It can: detect the sheet structure, propose column ↔ field pairs, propose value pairs the deterministic rules can't pair, and summarize a long difference. Each proposal shows its evidence (sample values, how many rows fit) and stays pending until the PM confirms it; confirmed pairs go into the dictionary. A difference summary sits next to the real word diff, never replaces it, and is labeled as written by AI. | Approved as DEC-055, 2026-12-06 | DEC-P10 (sample builder), R-015, R-021 |

## Rejected

| ID | Alternative | Reason | Date |
|---|---|---|---|
| DEC-R01 | **Pure VSIX with no backend** | The on-prem iframe runs with origin `null`, which breaks browser MSAL. Open WebUI would need CORS `*` and API keys. ADO Server refuses cross-origin calls in standalone mode. | 2026-11-30 |
| DEC-R02 | **Next.js all-in-one** | The UI must ship inside the VSIX, and the server side is small. A static build plus a small relay fits better. | 2026-11-30 |
| DEC-R03 | **`azure-devops-ui` as the UI foundation** | It declares React 16 only (`^16.8.1`, v2.282.0) and its public repository was last updated in 2023-12. Verified fact, npm registry and GitHub API. | 2026-12-02 |
| DEC-R04 | **Hosting this tool in DocGen's backend** | DocGen has no AI integration, and hosting there would tie the release cycles of two products together. | 2026-12-02 |
| DEC-R05 | **Storing AI API keys in plain text** (e.g. user-scope Extension Data) | Stakeholder review 2026-12-02. Credential persistence stays open: Q-009. | 2026-12-02 |
| DEC-R06 | **Report download through the relay**, until iframe download limits are verified and the security review is done | Stakeholder review 2026-12-02. The question is open (Q-006); this is a hold, not a permanent no. | 2026-12-02 |
| DEC-R07 | **Expandable table rows as the main interaction** | PF-02 | 2026-12-02 |
| DEC-R08 | **A linear wizard as the product structure** | PF-01 | 2026-12-02 |
| DEC-R09 | **Silently classifying items as "Only in Excel" when retrieval was incomplete** | PF-04 | 2026-12-02 |

## Superseded

| ID | Original decision | Replaced by | Date |
|---|---|---|---|
| DEC-015 | MUI 7 as the UI kit | PF-07 | 2026-11-30 → 2026-12-02 |
| DEC-016 | A five-step wizard (Source → Structure → Values → Review → Apply) | PF-01, PF-02 | 2026-11-30 → 2026-12-02 |
| DEC-018 | Write-back flows: Apply, the "Removed" state, creating new requirements, reverting a batch | DEC-001 (Version 1 is read-only); these become future work (FUT-2, FUT-3) | 2026-11-30 → 2026-12-02 |
| DEC-019 | Past-revision comparison: a global as-of date, a per-item revision picker, as-of dates read from the file | DEC-001, ADO-3 (current revision only); this becomes future work | 2026-11-30 → 2026-12-02 |
| DEC-020 | Motion library choice and its timing tokens (the 2026-11-30 plan) | Visual identity is open again: Q-003 | 2026-11-30 → 2026-12-02 |
