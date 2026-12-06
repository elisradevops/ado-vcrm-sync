# VCRM Sync: Phase 0 audit, existing system and redesign preparation

**Date:** 2026-12-02
**Scope:** the `ado-vcrm-sync` repository as it stands (uncommitted; no commits yet), plus fetched official sources for the platform and the UI libraries.
**Mode:** read-only discovery. No product code was changed for this audit. The benchmarks ran as throwaway scripts outside the repo.

## Evidence labels

**Status labels:**

| Label | Meaning |
|---|---|
| **Implemented + verified** | Code exists and was seen working against a real ADO Server 2022.1. Nothing has reached this yet. |
| **Implemented, not verified** | Code exists, unit tests pass, and in some cases it was exercised locally or against the stub ADO. |
| **Planned** | Only in [requirements.md](requirements.md) or the plan. |
| **Assumed** | Taken for granted, never checked. |
| **Unknown** | Not determined. |

**Source labels:**

| Label | Meaning |
|---|---|
| PRIMARY | An official document, the npm registry or source code that was actually fetched or read |
| SECONDARY | Reported by others |
| WEAK | Inference |
| MEASURED | Run locally on this machine: Node 22 / headless Chromium on Apple silicon |

---

## 1. Executive summary

1. **The repo is a platform-probe skeleton, not a product.** It contains:
   - a pure shared domain package, `shared/` (5 modules);
   - a stateless relay, `relay/` (AI pass-through, ADO forwarding for standalone, dormant SharePoint sign-in);
   - a web app that is only an 11-check **probe page** plus a standalone sign-in.

   **None of the comparison features exist yet:** Excel parsing, the dictionary, matching, normalization, diff, classification, the report and saved settings. So a redesign costs almost nothing in throw-away UI: about 600 lines of probe UI.
2. **What is worth keeping:**
   - the host and transport layer: SDK init, the extension-or-standalone choice, the ADO REST client seam, and relay `/ado` with its allowlist;
   - the metadata logic in `shared/`: the cascade rules (identical to the multivalue control), field types and allowed values, the form-layout scan, query reduction, Customer ID candidates;
   - the relay's guard rails.

   Everything visual is disposable.
3. **The product's hard problems are correctness and rendering, not computation.**
   - MEASURED at 2,000 rows: parsing the Excel takes ~46 ms, normalizing every cell ~14 ms, and diffing every description ~70 ms.
   - Plain HTML for 2,000 rows already takes ~173 ms and 26k DOM nodes, against ~15 ms for 40 rows. A UI library adds to that.
   - So a **virtualized table** is mandatory, while a Web Worker is optional.
4. **Theme and bidirectional text are missing today, whatever the library.**
   - The app hard-codes a light MUI theme (`web/src/main.tsx:6`) and ignores the theme variables ADO already pushes. ADO sends them on init and fires `themeApplied` on change (PRIMARY: the SDK source).
   - There is no `dir` and no `<bdi>` anywhere in `web/src`.
5. **Three platform facts constrain the UI design:**
   - **Overlays stay inside our frame.** Popovers and dialogs are clipped to the iframe. Overlays over the whole page are possible only through ADO host dialogs or panels, each of which needs a separate contribution (PRIMARY).
   - **Downloads and clipboard may be blocked** in the sandboxed frame. This needs a runtime check (check 10).
   - **`azure-devops-ui` (the ADO look) only supports React 16** (PRIMARY: npm peer dependencies). That removes it as a foundation.
6. **The UI library choice is open, and the table decides it.**
   - MUI's free DataGrid caps pages at 100 rows and has no expandable rows or tree data; those need Pro.
   - Fluent has no built-in virtualization.
   - shadcn/ui has no table component.
   - React Aria has the most complete built-in table, with virtualization.
   - Every option means building the core comparison table on a virtualizer, so the decision should follow a table spike, not popularity.
7. **The biggest correctness risks:**
   - **Silent drops.** The planned batch fetch omits inaccessible items, and that would turn real items into false "Only in Excel" rows.
   - **IDs read as numbers.** Leading zeros and "3.10" are lost unless the cell's displayed text is read.
   - **Invisible characters.** Bidi marks (LRM/RLM), NBSP and Unicode forms can make equal Hebrew text compare as Different.
   - **Empty vs missing.**
   - **Multi-value order.**

   None of the normalization exists yet, so all of these are open.
8. **Persistence works in only one mode.**
   - Saved dictionaries and settings are planned in ADO Extension Data, which the SDK reaches **only inside the extension**.
   - Standalone has no equivalent yet. Reaching the same store over REST with a PAT is unverified.

---

## 2. Current system architecture

```mermaid
flowchart LR
  subgraph Browser
    direction TB
    UI["web/ — React 19 + MUI 7.3<br/>App.tsx: chooses mode<br/>ProbePage.tsx (disposable)<br/>StandaloneSignIn.tsx"]
    HS["hostServices.ts<br/>adoRestInAdo / adoRestStandalone<br/>extensionDataManager"]
    REST["probe/adoRest.ts<br/>AdoRest seam (baseUrl + headers)"]
    SH["shared/ (pure TS)<br/>cascade · fieldDomain · formLayout<br/>query · customerId · probe contracts"]
    UI --> HS --> REST
    UI --> SH
  end
  subgraph ADO["ADO Server 2022.1"]
    API["REST API _apis/…"]
    EDS["Extension Data Service"]
  end
  subgraph Relay["relay/ (stateless container)"]
    R1["/ado — standalone forwarding<br/>allowlist, PAT, no cookies"]
    R2["/llm — Open WebUI pass-through<br/>(user's key)"]
    R3["/auth /sp — Graph sign-in<br/>(future, dormant)"]
  end
  OW["Open WebUI (prod: LiteLLM)"]
  G["Microsoft Graph"]
  REST -- "extension: SDK bearer, direct" --> API
  HS -- "extension only (SDK)" --> EDS
  REST -- "standalone: X-Ado-Org-Url + X-Ado-PAT" --> R1 --> API
  UI -- "probe check 4" --> R2 --> OW
  R3 -.-> G
```

### Inventory

| Area | Where | Size | Notes |
|---|---|---|---|
| Entry point | `web/index.html` → `web/src/main.tsx` → `App.tsx` | — | `App` picks ADO or standalone mode (`detectHost()` → `initAdoContext()`) |
| SDK init | `web/src/adoSdk.ts` (copied from the hierarchy viewer) | 296 lines | Bounded init with timeouts, project from `ProjectPageService`, `getFreshAccessToken()`, `resize()`, `notifyLoadFailed()` |
| Host seam | `web/src/hostServices.ts` | 60 | ADO client per mode; Extension Data only inside ADO |
| ADO REST client | `web/src/probe/adoRest.ts` | 67 | Raw fetch: `baseUrl` + per-request `headers()`. Errors are typed (`AdoHttpError`) |
| Shared domain | `shared/src/*` | ~400 + tests | Pure: no I/O, no React. Built to ESM `dist/` |
| Relay | `relay/src/*` | ~760 + tests | Express 4, zod config, pino with redaction. Stateless, in-memory stores, one replica |
| Probe UI | `web/src/ProbePage.tsx`, `probe/*` | ~1,150 | Disposable UI. The probe *functions* can become run-time diagnostics |
| Packaging | `web/ado-extension/vss-extension.json`, `web/Dockerfile`, `relay/Dockerfile`, Helm chart, two compose files | — | VSIX via `tfx`; standalone via nginx with a runtime `config.js` |
| Test tool | `tools/stub-ado/server.mjs` | 84 | Fake collection for the standalone end-to-end run |

**Versions (installed, PRIMARY from `node_modules`):**

| Package | Version |
|---|---|
| react / react-dom | 19.3.1 |
| @mui/material | 7.3.11 |
| @emotion/react | 11.14.0 |
| azure-devops-extension-sdk | 4.2.0 |
| azure-devops-extension-api | 5.281.0 |
| vite | 7.3.8 |
| typescript | 5.9.3 |
| vitest | 3.2.7 |
| zod | 3.25.76 |
| express | 4.22.3 |
| @azure/msal-node | 3.8.10 |

**Not installed, although the plan or docs mention them:** `motion`, `xlsx` (SheetJS), `react-virtuoso`, `zustand`.

### State, persistence, tests and CI

| Topic | Status |
|---|---|
| **State management** | React `useState` only (`ProbePage.tsx:56-72`). No store library, and no product state model exists. |
| **Persistence** | None in the product. Check 5 only writes and deletes test documents. |
| **Tests** | 80 pass: shared 30, relay 29, web 21. Vitest with jsdom for web and supertest for relay. Mutation checks were done on the cascade rule and the null-origin rule. No UI component tests, no accessibility tests, no visual tests. |
| **CI** | **None** (no pipeline file). **No commits yet.** |

### Boundaries

**Good:**
- `shared/` is pure and has no UI or I/O dependency.
- ADO transport sits behind the `AdoRest` seam.
- The relay never reads ADO in extension mode.
- Secrets never reach storage.

**Coupling to fix before product work:**
1. `ProbePage.tsx` holds orchestration state and handlers, about 400 lines of UI and logic mixed. It's disposable, but no product screen should copy the pattern.
2. `adoRest.ts` sits under `probe/`, although it is the product's transport layer.
3. `hostServices.ts` mixes three things: mode detection, the ADO client factory and Extension Data access. A **HostAdapter** interface (§6) would separate them.

### Reusable vs disposable

| Reusable business and platform logic | Disposable presentation |
|---|---|
| `shared/src/cascade.ts`, `fieldDomain.ts`, `formLayout.ts`, `query.ts`, `customerId.ts` | `ProbePage.tsx`, the visual parts of `StandaloneSignIn.tsx` |
| `web/src/adoSdk.ts`, `probe/adoRest.ts`, `standaloneConnect.ts` (its error mapping) | The MUI theme in `main.tsx` |
| The probe functions (`probe/*Probe.ts`), reusable as a built-in "diagnostics" view | Probe card layout and copy |
| The whole relay | — |

---

## 3. Verified capabilities inventory

Nothing has been verified on a real ADO Server yet; the Phase 0 checks are the instrument for that. What has been exercised beyond unit tests:

| Capability | Evidence | Level |
|---|---|---|
| Standalone sign-in through the relay, with readable errors (bad PAT, URL not on the allowlist, unknown project) | Browser end-to-end run against `tools/stub-ado` | Implemented, not verified on a real server |
| Tree query reduced to distinct items; column discovery; column types classified | Same end-to-end run (checks 9, 11) and `shared/src/query.test.ts` | Implemented, not verified |
| Customer ID candidates ranked by fill rate | End-to-end run (check 8) and `customerId.test.ts` | Implemented, not verified |
| Relay `/ado` guard rails (allowlist, path escape, auth, TLS cause) | `relay/src/ado.test.ts` (8 tests) and a container smoke test | Implemented, not verified |
| File download from a non-iframe page | Headless Chrome, standalone | Says nothing about the iframe (check 10) |
| VSIX packaging | `tfx` build of `elisradevops.ado-vcrm-sync-0.0.1.vsix` | Built, never installed |

---

## 4. Implementation status matrix

Business capabilities, as the prompt's §4 lists them. "Planned" means the code doesn't exist.

| Capability | Status | Evidence / files | Known limits | Tests |
|---|---|---|---|---|
| Flat, tree and linked queries | Implemented, not verified | `shared/src/query.ts` `distinctWorkItemIds`; `web/src/probe/queryProbe.ts` | WIQL result cap (20,000) not handled; query paths only, no picker UI | 4 unit tests + stub end-to-end |
| Distinct work-item retrieval | **Partial** | `queryProbe.ts:66-80` fetches **only the first 200** with `errorPolicy: 'Omit'` | No chunking past 200; omitted items are invisible, which is an integrity risk (§7) | Unit |
| Query column discovery | Implemented, not verified | `queryProbe.ts` (`$expand=all` → `columns`) | Column order, sort and widths not used | Unit + end-to-end |
| Customer ID identification | Partial | `shared/src/customerId.ts` (candidates + `rankCandidates`); check 8 | Key overlap with the VCRM is **not** computed (no VCRM yet); the name pattern is broad (`/customer\|cust\.?\s*req\|req(uirement)?\s*id/i`) | Unit |
| Field metadata | Implemented, not verified | `processProbe.ts` (field definitions, picklists), `shared/src/query.ts` `comparisonClass` | Identity, date and number handling are only *classified*, not normalized | Unit |
| Allowed values and dependent picklists | Implemented, not verified | `shared/src/cascade.ts` (identical to the multivalue control), `fieldDomain.ts` | Assumes the manifest shape; the Values input and AllowCustom are read from the layout | 9 + 10 unit tests |
| Multi-value fields | Partial | `fieldDomain.ts` (kind `multi`, `;` separator), `formLayout.ts` | No normalizer or comparator yet | Unit |
| Excel parsing | **Planned** | — (SheetJS not installed) | Displayed-text reading (`w`), merged headers, hidden rows: all planned | — |
| Sheet selection | Planned | — | — | — |
| Header detection | Planned | — | — | — |
| Structure proposals (AI) | Planned | Relay `/llm` pass-through only (`relay/src/routes/llm.ts`) | No prompt, no schema, no validator | Relay unit (forwarding) |
| Field mappings | Planned | — | — | — |
| Value equivalences | Planned | — | — | — |
| Dictionary persistence | Planned | Extension Data probed only (`extDataProbe.ts`) | Works only inside the extension (§9) | Unit (fake manager) |
| Requirement matching | Planned | — | — | — |
| Normalization | Planned | DocGen precedent (`TicketsDataProvider.ts:1768,1847`), not ported | See §7 | — |
| Duplicate / missing Customer ID | Planned | — | — | — |
| Unknown dictionary values | Planned | — | — | — |
| Text diff generation | Planned | DocGen `htmlDiffUtils.ts` precedent; throwaway benchmark only | — | — |
| Result classification | Planned | — | — | — |
| Excel report | Planned | Download feasibility is check 10 | The iframe may block downloads | — |
| Saved comparison configuration | Planned | — | Persistence per mode (§9) | — |

---

## 5. Azure DevOps extension constraints

Sources, all PRIMARY unless marked: the local SDK 4.2.0 source (`esm/SDK.js`, `esm/XDM.js`), API 5.281.0 `CommonServices.d.ts`, and Microsoft Learn.

| # | Finding | Evidence | Impact | Confidence | Runtime check |
|---|---|---|---|---|---|
| E1 | **Extension frames are sandboxed with origin "null" on-prem.** | SDK XDM source comment: "For messages coming from sandboxed iframes the origin will be set to the string 'null'. This is how onprem works." | localStorage and sessionStorage may throw. Browser MSAL is out (already designed around). Relay CORS needs `RELAY_ALLOW_NULL_OPENER`. | High | Check 1 |
| E2 | **The host pushes its theme as CSS variables** on init (`applyTheme` defaults to true) and fires `themeApplied` on change. | SDK source: writes `:root{--name:value}`; listens for `themeChanged`, dispatches `themeApplied`. Names are host-defined; azure-devops-ui's SCSS suggests `--background-color`, `--text-primary-color`, `--palette-*`, `--status-*`. | The app can follow ADO light/dark and accent colors with any library, by mapping those variables to its own tokens. Today it ignores them (`main.tsx:6`). | High (mechanism); Medium (variable names on Server 2022) | Add a check: list the injected variables |
| E3 | **There is no explicit dark/light flag.** `GlobalizationContext.theme` exists in the type definitions. | Learn API reference | Detect dark mode from the luminance of `--background-color`, or from that field if Server 2022 fills it. | Medium | Yes |
| E4 | **Hub sizing:** `resize()` is documented for form controls; no doc covers hub iframe sizing. | Learn custom-control doc | Assume the hub fills the content area and scrolls internally. `requestResize()` exists but may be unnecessary. | Low | Yes |
| E5 | **Overlays cannot escape the iframe.** True page-level modals exist only via `HostPageLayoutService.openCustomDialog` / `openPanel`, which need a **separate `ms.vss-web.control` contribution** and return data only on close. | Learn "using host dialog" (header lists Server 2022) | Design for in-frame popovers that flip at the edges. Avoid flows that depend on page-level modals. Avoid side panels that need the full window. | High | Panel availability on 2022: yes |
| E6 | **Host messages:** `GlobalMessagesService.addToast` / `addBanner` and `HostNavigationService` (`setHash`, `onHashChanged`, `openNewWindow`, `setDocumentTitle`) exist in API 5.281. | `CommonServices.d.ts` | Deep links (hash state) and host toasts are possible. The API is newer than Server 2022, so unsupported calls may fail or hang: time-box them. | High (API); Unknown (on 2022) | Yes |
| E7 | **Keyboard:** host shortcuts fire only while focus is outside inputs; keystrokes inside the iframe don't reach the host. | Learn keyboard-shortcuts (PRIMARY); propagation (SECONDARY) | The app can own shortcuts (e.g. j/k row navigation) while focused. Focus starts outside the frame. | Medium | Yes |
| E8 | **File download is undocumented.** Without `allow-downloads`, `<a download>` with a blob URL is blocked. `openNewWindow(blobUrl)` likely fails (the blob belongs to the null origin). | SDK comment + Microsoft Q&A (SECONDARY) | The Excel report (OUT-2) may need a relay endpoint that returns `Content-Disposition: attachment` (a stateless POST-and-return). | Medium | **Check 10** |
| E9 | **Clipboard:** async `navigator.clipboard` likely rejected under the null origin; `execCommand('copy')` on a user gesture usually works. | SECONDARY | "Copy ID / copy row" needs a fallback. | Medium | Yes |
| E10 | **Extension Data Service:** collection or user scope, isolated per extension, `__etag` concurrency (−1 = last write wins), ids ≤ 50 chars, no documented size limit. No extra manifest scope needed. | Learn data-storage (`view=azure-devops-2022`) | Suitable for dictionaries and settings inside the extension. The size limit is unknown. | High | Check 5 |
| E11 | **CSP:** no documented host CSP for extension assets; the official sample uses inline script and a CDN. | Learn add-hub sample (WEAK for Server 2022) | Bundle everything (air-gapped servers); avoid CDNs; keep inline script out. | Low | Inspect response headers |
| E12 | **`azure-devops-ui` requires React 16** (`react ^16.8.1`, v2.282.0). Its public repo was last pushed 2023-12. | npm registry, GitHub API | Can't be the foundation on React 19. "ADO-native look" must come from host CSS variables plus our own components. | High | — |

---

## 6. Standalone deployment constraints

**How it works today**
- **Image:** the standalone image serves the same build with nginx. `env-uri-init.sh` writes `config.js` (`RELAY_URL`, `ADO_URL`).
- **Sign-in:** `StandaloneSignIn` takes the collection URL, project and PAT. `standaloneConnect.ts` checks `connectionData` and the project through relay `/ado`. The browser never calls ADO directly, because ADO Server doesn't allow cross-origin calls.
- **Relay guard rails:**
  - exact `ADO_ALLOWED_ORG_URLS` matching (credentials, query strings and other collections are refused);
  - path escapes rejected, including encoded `%2e%2e`;
  - only GET, POST and PATCH;
  - no cookies forwarded;
  - the PAT is redacted from logs;
  - a rejected PAT (203 + HTML) becomes 401;
  - TLS causes are reported by name.

**Differences from extension mode**

| Concern | Extension | Standalone | Gap |
|---|---|---|---|
| Auth | SDK token, refreshed per call | PAT in memory; a reload asks again | Acceptable. Deliberately stricter than DocGen, which keeps it in a cookie |
| Project | From the host | Typed at sign-in | No project picker yet |
| Theme | Host CSS variables (unused today) | None | Needs its own light/dark toggle, with storage guarded by try/catch |
| Persistence | Extension Data via the SDK | **None yet** | See §9 |
| Downloads and clipboard | May be blocked (E8, E9) | Normal browser | The report path may differ per mode |
| Overlays | Clipped to the iframe | Whole window | Design for the stricter case |

**Feasibility of a common shell with host adapters: high.** The seam half-exists: `AdoRest` takes `baseUrl` + `headers()` per mode. Recommended interface for the design phase:

```ts
interface HostAdapter {
  kind: 'extension' | 'standalone';
  ado: AdoRest;          // transport
  store: SettingsStore;  // dictionaries / settings (§9)
  theme: ThemeSource;    // host CSS variables vs. own toggle
  files: FileOutput;     // download / save-as strategy (E8)
  notify?: Notifier;     // host toast vs. in-app
  context: { collectionUri: string; project: string; user?: string };
}
```

Both modes then share every screen.

---

## 7. Comparison integrity risks

Comparison correctness matters more than visual completeness. Nothing below is implemented yet, so each item is a **design requirement** for P1, with a test to write first.

| # | Risk | How it misclassifies | Mitigation to specify | Confidence |
|---|---|---|---|---|
| C1 | **Batch omissions**: `workitemsbatch` with `errorPolicy: 'Omit'` silently drops deleted or inaccessible items (`queryProbe.ts:74`) | An item in the query but not returned becomes "Only in Excel" (false) | Compare the requested IDs with the returned ones; list each missing ID as an exception ("could not read #123: no access / deleted"); never classify it as a difference | High |
| C2 | **Only the first 200 IDs** are fetched today | Everything beyond 200 becomes "Only in Excel" | Chunk all IDs in batches of 200 with bounded concurrency (hierarchy-viewer precedent) | High |
| C3 | **IDs read as numbers from Excel** ("3.10" becomes 3.1, "007" becomes 7) | Matches fail, giving one "Only in Excel" plus one "Only in TFS" for the same requirement | Read each cell's displayed text (SheetJS `w`); never use raw numbers for keys | High |
| C4 | **Key canonicalization**: case, surrounding spaces, NBSP, full-width characters, invisible bidi marks (U+200E/U+200F/U+202A–202E/U+2066–2069) | False "Only in…" pairs | One canonical-key function: NFC, strip bidi controls, NBSP → space, trim, collapse spaces, case rule per profile. Show the raw key next to the canonical one | High |
| C5 | **HTML vs plain text** (Description) | Formatting-only edits counted as Different, the DocGen false positive | Compare the text projection (strip tags, decode entities, unify line breaks); diff on words; render the original HTML only for display | High |
| C6 | **Unicode and Hebrew**: precomposed vs decomposed niqqud, geresh vs apostrophe, maqaf vs hyphen | Different when visually identical | NFC plus a small, documented equivalence table; flag "normalized-equal" so users can see why | Medium |
| C7 | **Empty vs missing**: an empty Excel cell, a missing column, an absent field on the item, or an empty string | "Different" for "not provided"; or Identical hiding a removed value | Distinguish `absent` / `empty` / `value` in the model; a column not mapped means "not compared", never "equal" | High |
| C8 | **Multi-value order and separators** ("A,T" vs "T; A"; `A;B` storage) | Different for the same set | Compare as sets after splitting on `, ; / newline +`; the separator rule comes from the field domain | High |
| C9 | **Values not in the dictionary** (EXC-3) | Reported as a Difference instead of a dictionary gap | A separate exception class; the comparison of that field is "undetermined", not Different | High |
| C10 | **Duplicate IDs on either side** (EXC-2) | Arbitrary pairing | Exclude all rows of a duplicated key on both sides; list them | High |
| C11 | **Identity, date and number fields** (`comparisonClass` classifies but doesn't normalize) | Display name vs unique name; timezone; "1" vs "1.0" | Per-class comparators: identity → unique name; date → UTC date at the stated precision; number → numeric equality | Medium |
| C12 | **Query or metadata changes between runs** (columns added or removed, picklist renamed) | A saved dictionary silently maps to a missing field; stale equivalences | Validate the saved settings against live metadata at run start; show "settings out of date" items before comparing | Medium |
| C13 | **WIQL result cap** (20,000) and query time-outs | Partial ADO side, so false "Only in Excel" | Detect truncation (count = cap) and stop with an exception; never compare a partial side | Medium |
| C14 | **Cascade validity**: a value allowed alone but not in the item's resulting state | Reported Identical/Different while the value is invalid in ADO | Evaluate `allowedValuesFor` on the resulting state (shared logic exists) and flag invalid combinations | Medium |
| C15 | **Partial runs**: some batches fail mid-run | A mixed comparison | Classify only when both sides loaded completely; otherwise show a run-level failure | High |

---

## 8. AI integration findings

| # | Finding | Evidence | Impact | Confidence | Runtime |
|---|---|---|---|---|---|
| A1 | **The only AI code is a pass-through**: `POST /llm/chat` → `{OPENWEBUI_BASE_URL}/api/chat/completions` with `stream:false`, the user's key as bearer, an optional model allowlist, a 600 s timeout, and abort when the client disconnects. `/llm/models` filters by allowlist. | `relay/src/routes/llm.ts` | No prompt architecture, no structured-output validation, no retries or model-capability handling yet. | High | — |
| A2 | **Planned port (not done):** req2ado's client (`model-capabilities.ts`, `upstream-negotiation.ts`, `portable-schema.ts`, fake-proxy tests) handles per-family parameter rules, learns constraints from 400s, and keeps schemas portable. | req2ado repo (verified earlier) | Without it, Claude and GPT-5 families will reject some requests (temperature, `max_tokens` vs `max_completion_tokens`, schema features). | High | Check 4 per family |
| A3 | **"The whole file is never sent" is true only because nothing is sent yet.** Nothing enforces it. | — | A single **sample builder** must be the only path to the model (headers, N head/tail rows, per-column stats, distinct values ≤ K, cell length caps), with a test that fails if a full sheet passes through. | High | — |
| A4 | **Confidence scores aren't calibrated.** | General LLM behaviour; req2ado experience | Show proposals as **evidence** (sample matches, fill rate, a validator verdict computed over the whole sheet), not as a probability. "High/Medium/Low" should derive from deterministic checks. | High | — |
| A5 | **The app can work fully without AI.** Every AI output (structure, field pairs, value equivalences) has a deterministic or manual path: header detection by pattern, exact and case-insensitive value matching, saved synonyms, manual mapping. | Design (planned) | Manual-first, AI-assisted. The AI only pre-fills, so AI outages degrade speed, not function. | High | — |
| A6 | **Malformed responses**: check 4 only parses `choices[0].message.content` as JSON and checks one field. | `relayProbes.ts` (`runOpenWebUiProbe`) | The product validator must reject an unknown column index, a duplicate target or an unknown field, then re-ask once with the problem codes (req2ado precedent) or fall back to manual. | High | — |
| A7 | **Latency 10–90 s** (plan). The relay timeout is 600 s, and abort reaches upstream. | `llm.ts` | The UI needs stages, elapsed time and Cancel, and must keep working while the AI runs (the structure step can stay editable). | Medium | Check 4 timings on prod |

---

## 9. Persistence and dictionary findings

Nothing is stored by the product today. Planned stores:

| Data | Planned location | Scope / owner | Lifetime | Sharing | Security | Versioning / concurrency | Works standalone? |
|---|---|---|---|---|---|---|---|
| Customer dictionary (field pairs + value equivalences) | Extension Data, collection scope | Per customer project; editable by PMs | Until deleted | Everyone with the extension | Plain JSON, ADO permissions | `__etag` optimistic; history must be designed (no built-in versions) | **No** (SDK only) |
| Comparison settings (query, sheet, structure, dictionary reference) | Extension Data | Per project | Until deleted | Shared | Same | `__etag` | **No** |
| User preferences (theme override, column widths) | Extension Data user scope; browser storage as a guarded fallback | Per user | — | Private | Low | Last write wins | Browser storage only |
| Open WebUI key | User-scope Extension Data (plan) | Per user | Until replaced | Private to the user, but stored server-side in plain text | **Medium**: a secret at rest in ADO | — | **No**; standalone would need memory-only entry |
| Comparison results | Not persisted (recomputed); exported as Excel | — | Session | Via the report | Contains customer requirement text | — | Yes |
| PAT (standalone) | Memory only | Session | Tab lifetime | — | Never stored (verified end to end) | — | Yes |

**Key open decision (D-P1).** How standalone gets the same dictionaries:
- (a) the Extension Data **REST** endpoint through relay `/ado` with the PAT. This needs the extension installed in that collection, and the route is unverified;
- (b) export and import of a dictionary file;
- (c) dictionaries in an ADO artifact both modes can reach. Examples: a work item, a wiki page, or a repo file.

The audit can't settle it without a runtime test of (a). A new stateful backend is **not** assumed.

---

## 10. UI dependency and migration analysis

### Current dependency on MUI: shallow
- 12 symbols: `Alert`, `Box`, `Button`, `Card`, `CardContent`, `CircularProgress`, `CssBaseline`, `Stack`, `TextField`, `ThemeProvider`, `Typography`, `createTheme`.
- 4 files.
- No MUI X, no `styled`, and one theme object.
- No design tokens, no RTL setup, no table, no Motion.
- **Migration cost from the current code is near zero for any option.** The real cost is building the product UI, whichever library.

### Options, evaluated against this repo's needs

The needs:
- A 250–2,000-row virtualized table with expandable diff rows.
- Hebrew/English bidi text.
- Light/dark following the ADO host variables.
- In-iframe overlays under the null origin.
- React 19 and an air-gapped bundle.

Sources: npm, mui.com, ui.shadcn.com, react-aria.adobe.com, the fluentui GitHub repo, bundlephobia (SECONDARY for sizes).

| Criterion | A. MUI (custom design system) | B. shadcn/ui + Tailwind v4 | C. React Aria Components | D. Fluent UI v9 (azure-devops-ui excluded) |
|---|---|---|---|---|
| License | MIT core. Data Grid Pro $299 and Premium $599 per developer per year | MIT throughout (shadcn, Tailwind, Radix/Base UI, TanStack) | Apache-2.0 | MIT |
| React 19 | Yes (peer ^17–^19). Note: **MUI 9.6 is current**; v7 is a past major (last 7.3.11, May 2026) | Yes (Radix and Base UI peers include 19) | Yes (peer ^19) | Yes (peer <20; issue #34768 closed) |
| Large table | Free DataGrid: pages ≤ 100 rows; virtualization, tree and master-detail are **Pro**. Otherwise a custom table plus a virtualizer | None. The docs guide uses **TanStack Table v9 + TanStack Virtual**; you build expand and ARIA | **Built-in Table** with nested rows, sorting, resizing, sticky header, and a `Virtualizer` for both axes. Variable-height rows need `estimatedRowSize` | DataGrid without virtualization. Add-on `@fluentui-contrib/react-data-grid-react-window` (community, react-window 1.x) |
| RTL / bidi | `direction:'rtl'` + stylis RTL plugin (all or nothing per cache); portals need `dir`. Per-element `dir="auto"` is still ours | Logical utilities, `rtl:` variants; the CLI's RTL transform; portals need `dir` by hand | Locale-aware RTL including keyboard behaviour (`I18nProvider`) | `FluentProvider dir`; portals inherit direction |
| Theming / host variables | CSS-variables mode + `colorSchemeSelector`; storage guarded by try/catch | CSS-first tokens; map host variables in CSS easily | Unstyled: our tokens, any styling method | Token CSS variables; built-in light/dark; Fluent look, not ADO Server's |
| Overlays in an iframe | Portal `container` prop | Radix `Portal container`; no iframe docs | `UNSAFE_PortalProvider`; no iframe docs | `targetDocument`, `Portal mountNode` |
| Accessibility evidence | Not fetched this round | Inherited from Radix/Base UI; no test statement found | **Strongest documented**: VoiceOver, JAWS, NVDA, TalkBack | Not fetched this round |
| Bundle (whole package, gzip, SECONDARY) | 147 kB (+121 kB grid) | radix-ui 74 kB / base-ui 166 kB; components copied in | 279 kB (before tree-shaking) | 321 kB |
| Browser floor | Modern | **Tailwind v4: Chrome 111, Safari 16.4, Firefox 128** | Modern | Modern |
| Maintenance model | Dependency; major upgrade pending (7 → 9) | Copied-in code: we own it and pull fixes by hand | Dependency with regular releases (1.22, Oct 2026) | Dependency, active (published today) |
| Fit for the core table | Weak free / good paid | Assembled | **Best built-in** | Weak |

**Not a recommendation yet.** The deciding question is "which option lets us build *the* comparison table best?" A one-day **table spike** answers it: 2,000 rows, variable-height expandable diff rows, sticky header, keyboard navigation, Hebrew rows, host theme variables, inside the real ADO iframe. Spike C (React Aria) against B (TanStack + Tailwind); A only with Pro or a virtualizer.

**Unverified:**
- whether the React Aria virtualizer works together with nested rows and variable-height rows;
- tree-shaken bundle sizes;
- behaviour of every option under the opaque-origin sandbox;
- whether React Aria has Hebrew strings;
- whether `azure-devops-ui` runs with React 19 if forced.

---

## 11. Performance findings

**MEASURED** with throwaway scripts in the session scratchpad: Node 22 and headless Chromium on Apple silicon, synthetic VCRM, 12 columns, descriptions of 60–120 words, about 30% Hebrew words. A slower corporate PC may be 2–4× slower; that factor is an estimate.

| Rows | xlsx size | Parse (SheetJS 0.20.3, displayed text) | Normalize all cells | Word diff all descriptions | p95 per pair | 400-word pair | Distinct IDs | Cascade check |
|---|---|---|---|---|---|---|---|---|
| 250 | 341 KB | 14.6 ms | 2.6 ms | 11.4 ms | 0.1 ms | 0.4 ms | 0.3 ms | 0.2 ms |
| 500 | 672 KB | 19.6 ms | 4.9 ms | 17.9 ms | 0.1 ms | 0.4 ms | 0.0 ms | 0.2 ms |
| 1,000 | 1.3 MB | 30.0 ms | 8.4 ms | 34.8 ms | 0.1 ms | 0.4 ms | 0.1 ms | 0.4 ms |
| 2,000 | 2.6 MB | 45.2 ms | 14.5 ms | 69.9 ms | 0.1 ms | 3.1 ms | 0.2 ms | 0.3 ms |

**Rendering, MEASURED.** Plain HTML table, all rows in the DOM, 8 cells with diff markup per row:

| Rows in DOM | Render + layout | DOM nodes |
|---|---|---|
| 40 (≈ a virtualized viewport) | 14.5 ms | 526 |
| 250 | 20.8 ms | 3,256 |
| 1,000 | 94.5 ms | 13,006 |
| 2,000 | 172.7 ms | 26,006 |

**Conclusions:**
1. **Computing the whole comparison is cheap** (< 150 ms at 2,000 rows). Recompute incrementally per changed dictionary entry only if it shows up in profiling.
2. **Rendering dominates.**
   - Plain DOM already takes 173 ms and 26k nodes at 2,000 rows. A React component library multiplies that (estimate, not measured).
   - Filtering or re-sorting would re-render everything.
   - **Virtualization is required**, with ≈40 rows on screen.
   - Generate diffs **lazily**, for expanded or visible rows only. The 400-word pair costs ~3 ms, so 2,000 eager diffs inside rendering would hurt.
3. **A Web Worker is optional.** It is worth it for parsing files above ~5 MB and for the full comparison pass if slower PCs exceed ~100 ms. Measure on a target PC before adding it.
4. **The network dominates the ADO side:** 2,000 items take 10 batch calls of 200. Show progress by batch.
5. **The AI wait (10–90 s)** is the longest wait. Design it as a non-blocking background step.

---

## 12. Security and privacy considerations

| Item | Status | Note |
|---|---|---|
| PAT (standalone) | Memory only; never in the report, storage or cookies (verified end to end) | Stricter than DocGen's cookie |
| Relay as a proxy | Exact allowlist; path-escape rejection; no cookies; methods limited; PAT redacted from logs | Good. Missing: rate limiting, audit logging of who forwarded what |
| Open WebUI key | Forwarded per request, never logged. The plan stores it in user-scope Extension Data (**plain text at rest** in ADO) | Decide: memory-only entry, or accept it at rest |
| Data sent to AI | Nothing yet. Must be restricted to a sample builder (A3). The req2ado route covers it (approved 2026-11-30) | The sample can still hold customer text |
| Excel report | Contains customer requirement text | It leaves the system through the user's download; no server copy |
| Relay CORS | Allowlist; `*` only for an allowed "null" origin with no credentials | Security rests on the bearer token or key, not CORS |
| Graph / SharePoint | Dormant (future); popup flow with one-time handle code, nonce, PKCE, pre-auth cookie | Inherits DocGen's reviewed design |
| Supply chain | `xlsx` must come from the SheetJS CDN tarball (npm 0.18.5 has CVE-2023-30533 and CVE-2024-22363) | Not installed yet |
| Repo hygiene | No commits, no CI, so tests are not enforced | Add CI with the first commit |

---

## 13. Reusable versus replaceable components

| Keep | Replace freely | Keep as diagnostics |
|---|---|---|
| `shared/*` (cascade, fieldDomain, formLayout, query, customerId) | `ProbePage.tsx` and its card UI | `web/src/probe/*Probe.ts` → an admin "Diagnostics" view |
| `adoSdk.ts` (init, token, resize, load-failed) | The `main.tsx` MUI theme | Probe contracts (`shared/src/probe.ts`) |
| `AdoRest` (move it out of `probe/`) | `StandaloneSignIn` visuals (keep `standaloneConnect.ts`) | `tools/stub-ado` (grow it into a test fixture server) |
| Relay (all routes, guard rails, tests) | MUI itself, if the table spike says so | — |
| Packaging (VSIX, both Dockerfiles, Helm, compose) | — | — |

---

## 14. Technical blockers and unresolved questions

**Blockers that need a runtime check on Server 2022.1**

| # | Question | Where it's answered |
|---|---|---|
| 1 | Downloads from the iframe | Check 10; otherwise relay `Content-Disposition` |
| 2 | Exact sandbox attributes and the origin | Check 1 |
| 3 | Theme variable names, and the dark flag (`themeData`) | New check needed |
| 4 | Host toast, banner and panel availability on Server 2022 | New check needed |
| 5 | Extension Data size limit; REST reachability from standalone (D-P1) | Check 5, plus a new check |
| 6 | Prod Open WebUI: user keys and `json_schema` per model family | Check 4 |
| 7 | Hosted-XML vs inherited process: form-layout API availability | Check 6 |

**Open product and technical questions**
- Q4: further exception types.
- How dictionaries reach standalone (D-P1).
- Where the Open WebUI key lives.
- The browser floor of target PCs, which matters for Tailwind v4.
- The table spike outcome (library choice).
- Whether version 1 needs a project picker in standalone.

---

## 15. Recommendations for the next product design phase

1. **Design around the comparison table, not the wizard.**
   - The core job is triaging 250–2,000 rows. Prototype the results workspace first: filters by status and exception, row detail with the diff, keyboard navigation.
   - Make setup (file, query, structure, dictionary) a compact, editable side or top section of the same workspace instead of five full-screen steps.
   - **Evaluate the "hybrid": guided first-run setup, then a persistent workspace.** It fits repeat runs with saved settings (OUT-3) better than a linear wizard. Constraints: in-frame overlays only (E5), and no page-level side panel without a separate contribution.
2. **Run a one-day table spike** in the real ADO iframe, on React Aria Table vs TanStack + Tailwind, before choosing a library (§10).
3. **Write the comparison core test-first in `shared/`:** C1–C15 as executable specs, including a public-corpus fixture set. It's independent of the UI choice and carries most of the product risk.
4. **Theme from the host.** Map the ADO CSS variables to app tokens, with a standalone toggle. Add a probe check that lists the injected variables.
5. **Bidi rules:** `dir="auto"` per text cell, `<bdi>` for IDs and codes, invisible bidi controls stripped before comparing, never stripped when displaying.
6. **Add the `HostAdapter` seam (§6) and move `AdoRest` out of `probe/`.** Both are small structural moves that unblock a shared shell.
7. **AI as assistance with evidence:** the sample builder as the only model input; deterministic validator verdicts as the confidence signal; a full manual path.
8. **Add CI with the first commit.**

---

## What we must preserve

- The version 1 requirements (read-only; saved query; per-project dictionary of fields and values; the statuses and exceptions; diff, filter and Excel report; saved settings).
- The two deployments with one codebase.
- The relay's guard rails and the memory-only PAT.
- `shared/` metadata logic (cascade parity with the multivalue control).
- No hard-coded fields.
- Desktop, light and dark, Hebrew and English.

## What we can safely replace

- The probe UI and every visual decision so far.
- The five-step wizard concept.
- MUI and its theme.
- The planned (not installed) `motion`, `react-virtuoso` and `zustand` choices.

## What we need to investigate

- Runtime blockers 1–7 (§14).
- The table spike.
- How dictionaries reach standalone (D-P1).
- Target-PC performance and the browser floor.
- Whether React Aria virtualization works with variable-height expanded rows.

## Decisions that should stay open

- UI library.
- Information architecture (workspace vs hybrid vs wizard).
- Visual direction.
- Where dictionaries live for standalone.
- Where the Open WebUI key lives.
- Worker vs main thread (measure first).
- Q4 exception types.
