# ADR 0001: Phase 0 platform results

- **Date:** 2026-12-06 (first production results)
- **Decider:** Eden
- **Servers probed:**
  - own ADO Server 2022.1
  - cloud org (comparison only)
  - prod: **Azure DevOps Server 2022.2** (not 2022.1), checked through the web UI only (DEC-066). Reviewed transfer report, 2026-12-06

Record each item's result from the probe report as: works / works with change / blocked.

| # | Item | Own server | Prod | Notes and evidence |
|---|---|---|---|---|
| 1 | Iframe sandbox and origin | | n/a | origin value, popup allowed? |
| 2 | Popup sign-in through the relay (future) | | | |
| 3 | Graph sharing link and download (future) | | | permission that worked |
| 4 | Relay → Open WebUI (user key, json_schema per model) | | precedent | req2ado proved both production families (claude-opus-5-5, OpenAI/gpt-5.x) with structured output: `req2ado/docs/handoff-prod-prestudy-v2-eval-2026-11-24.md`. Parameters per family come from `req2ado/orchestrator/src/modules/llm/model-capabilities.ts`: Claude uses `max_tokens`, temperature 1, structured output native or through a tool; GPT-5 uses `max_completion_tokens`, temperature 1, strict json_schema; a rejected schema falls back without it (`upstream-negotiation.ts`). **Our check 4 sends `max_tokens` to every model, which is wrong for GPT-5 (F-2).** |
| 5 | Extension Data size limit and etags | | n/a | largest size that round-tripped |
| 6 | States, Removed category, field domains, layout API, cascade | | works with change | Inherited process. The Test Phase field (`Custom.TestPhase`) uses the Microsoft DevLabs multivalue control; its value is one `;`-joined string with no space; the picklist is **suggested** (16 items), so stored values can go beyond the list (F-3). Control Values and allowedValues counts not recorded. |
| 7 | As-of WIQL and batch, revision paging (future) | | | |
| 8 | Customer ID field detection | | works with change | `Custom.CustomerID` in most projects (no second field found). Filled on about 5% of items in a broad query (DEC-048 covers the rest as one note). 20+ ID shapes, mostly numeric and dot-separated, **often ending in a dot** (`9-9.9.9.`); the dot counts (DEC-067). |
| 9 | Saved query: type, columns, distinct items | | works | Flat, tree (5 levels) and direct links all run. Direct links repeat an item under several parents (14,778 rows, 7,983 distinct), which the distinct reduction (ADO-1a) handles. Batch reads: precedent below. |
| 10 | File download from the frame | | works (precedent) | DocGen in production downloads server files with a plain link (`DocumentsTab.jsx`), and its Logs Explorer exports a CSV as a blob with `a.download` (`LogsExplorer.jsx:619`), the same route our Excel report would use. The owner confirms it works in the production frame (DEC-068). |
| 11 | Field types of the query columns | | works | 9 columns, none unsupported. Picklist fields report type `string` with `isPicklist: true`, so `comparisonClass` (which checks `isPicklist` first) classifies them correctly. |

## Precedents from DocGen and req2ado (instead of new production checks)

The production workstation can't run REST scripts (DEC-066). DocGen and req2ado already make these calls in production, so their code is the evidence for:

| Check | Answer | Evidence |
|---|---|---|
| V-016 batch read with an unreadable or deleted item | With `errorPolicy: 'Omit'` the item comes back absent. Without it (ADO's default, `Fail`) the **whole batch fails with 400 TF401232**. Both products detect it by comparing requested and returned IDs, as our retrieval does. | `docgen-data-provider-package/src/modules/TicketsDataProvider.ts:2158-2203`; `req2ado/mcp-ado-server/src/backends/realAdo.ts:270-283` |
| Unknown field in a batch | Asking for a field the project doesn't define fails the **whole batch with TF51535**. An unfiltered single-item GET just omits the field. DocGen drops the field and retries. | `TicketsDataProvider.ts:80-87, 2112-2135`. **Our retrieval doesn't handle this (F-1).** |
| `fields` together with `$expand` | ADO rejects it; DocGen fetches them in two passes. | `TicketsDataProvider.ts:2158` (we don't use `$expand`) |
| API version | DocGen uses `api-version=7.1` against production (2022.2); our 7.0 is also supported there. | `TestDataProvider.ts:111` |
| Batch timing (V-018) | DocGen reads production in 200-ID chunks with bounded concurrency; no timing is on record. Our reads are sequential: slower but gentler. Check 12 measures it once the extension is installed. | `TicketsDataProvider.ts` (p-limit) |
| Relay certificates (V-017) | Node services trust the inspection CA through `NODE_EXTRA_CA_CERTS` (dev: Cato; production network: Netskope). | `req2ado/docker-compose.yml:138-141`; `docgen-api-gate/src/services/SharePointService.ts:16` |
| Q-019, the Cyber policy | The block is a `preToolUse` hook on the **AI assistant's** tool calls, not a browser or network rule. DocGen runs the same way in production: an extension calling its backend from the browser, and the backend calling the TFS. | Copilot's report, 2026-12-06; DocGen's production deployment |

## Findings to fix (from these results)

| ID | Finding | Severity | Effort | Status |
|---|---|---|---|---|
| F-1 | A requested field the project doesn't define (e.g. the Customer ID field in another project) fails every batch with TF51535. Our fallback then reads each item with the same field list, so **every item could end up unread** and every Customer only result provisional. Fix: on TF51535, drop the unknown field once (DocGen's pattern), report it as settings out of date, and keep reading. | High | S | Fixed 2026-12-06: `retrieve.ts` drops an unknown field once and lists it in `unknownFields`; a required field (the Customer ID field) stops the run with its name; single reads go without a field filter. 3 tests |
| F-2 | Probe check 4 sends `max_tokens` to every model; GPT-5 needs `max_completion_tokens` and temperature 1. The AI helper (P2) must reuse req2ado's capability table and negotiation instead of re-learning them. | Medium | S (probe), P2 port | Fixed for the probe 2026-12-06: `shared/src/llm/modelParams.ts` ports req2ado's families and parameters; check 4 uses it. 8 tests. The P2 helper should port negotiation too |
| F-3 | On a **suggested** picklist TFS accepts any value, so "value not allowed" (DEC-054) must not fire there, and a customer value outside the list must still be compared, not only raised as "not in dictionary". `fieldDomain.ts` already knows `allowsCustomValues`; the comparison core doesn't use it yet. | Medium | S | Fixed in the core 2026-12-06: `FieldSpec.openValues` (suggested picklist) keeps unlisted values and never raises "value not allowed". 4 tests. Setting it from `fieldDomain.allowsCustomValues` comes with column pairing (DIC-1) |

## Decision

- Version 1 is upload-only and read-only (2026-12-02), so items 2, 3 and 7 don't block it. Their results inform FUT-1 and the revision features.
- If item 10 is blocked, the Excel report (OUT-2) needs another delivery route.
- Value for `RELAY_ALLOW_NULL_OPENER`:
- Changes to the plan:
