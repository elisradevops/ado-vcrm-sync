# Version 1 scope baseline

**Baseline date:** 2026-12-02.

Changes to scope go through the decision register ([decisions.md](decisions.md)) with a new entry. This file is then updated to point at it.

## 1. Approved stakeholder requirements (in scope)

The full text is in [../requirements.md](../requirements.md); this section lists the IDs only.

| Area | Requirement IDs | Notes |
|---|---|---|
| ADO side | ADO-1, ADO-1a, ADO-2, ADO-3 | Saved query of any type; its columns; current revision (DEC-002) |
| Customer side | CUS-1, CUS-2 | Upload and sheet choice. **CUS-2 (AI structure detection) is subject to PF-06** |
| Dictionary | DIC-1, DIC-1a, DIC-2, DIC-3, DIC-4 | **DIC-1b (AI proposes) is subject to PF-06** |
| Exceptions | EXC-1, EXC-2, EXC-3 | EXC-4 (further types) is open: Q-010 |
| Comparison | CMP-1, CMP-1a, CMP-2, CMP-3 | Statuses defined in DEC-004 |
| Output | OUT-1, OUT-2, OUT-3 | The report is exported only by an explicit user action (PF-05). The download route is open (Q-006) |
| Deployment | DEP-1, DEP-2 | Extension and standalone (DEC-006) |

## 2. Approved product foundation

These are binding for any design. Full text in [decisions.md](decisions.md).

| ID | Decision |
|---|---|
| PF-01 | A Guided Reconciliation Workspace, not a linear wizard |
| PF-02 | A virtualized comparison table plus a persistent requirement inspector. Selection, filters and scroll are kept. Expandable rows are not the main interaction. |
| PF-03 | Comparison Profile, Dictionary and Comparison Run are separate entities |
| PF-04 | Comparison integrity is mandatory. Run integrity is separate from per-requirement results. |
| PF-05 | Comparison results and customer requirement content are not persisted beyond the session |
| PF-07 | The UI library is chosen only after prototypes. MUI is not required. |
| **PF-06** | **The AI strategy is open.** No AI interaction model, dependency or fallback is final. |

**UI/UX quality gate (DEC-021):** every UI deliverable passes the anti-slop Delivery Gate. During mode, pinned v4.0.2, direction from `DESIGN.md`. The project applies specific rules per DEC-022–DEC-025. See [ui-gate.md](ui-gate.md).

Owner-approved constraints:
- ADO Server 2022.1 only (DEC-007).
- A static VSIX plus a stateless relay (DEC-008).
- Standalone forwarding through the relay with an allowlist, and the PAT kept in memory (DEC-009).
- No hard-coded fields (DEC-011).
- Read-only (DEC-001).

## 3. Out of scope for V1

| Item | Where it's tracked |
|---|---|
| Reading the VCRM from SharePoint or OneDrive | FUT-1 |
| Updating one or all requirements in TFS (including the Removed state, creating new requirements, revert) | FUT-2, FUT-3; superseded plan DEC-018 |
| Comparing against past revisions: a global as-of date, a per-item revision picker, dates read from the file | DEC-019 |
| Persisting comparison results or customer requirement content | PF-05 |
| Storing AI keys in plain text | DEC-R05 |
| Downloading the report through the relay (on hold until verification and a security review) | DEC-R06 |

## 4. Verified technical facts

Nothing below has been verified on a real ADO Server 2022.1 yet; the [runtime checklist](runtime-verification.md) covers that. Each fact names its source.

| Fact | Source |
|---|---|
| On-prem extension frames are sandboxed, so their origin is `"null"` | `azure-devops-extension-sdk` 4.2.0, XDM source comment |
| The SDK writes the host's theme as CSS variables and fires `themeApplied` | SDK source |
| Host dialogs and panels need a separate `ms.vss-web.control` contribution | Microsoft Learn, "using host dialog" (lists Server 2022) |
| Extension Data has collection and user scope, `__etag` concurrency, ids up to 50 characters, and no documented size limit | Microsoft Learn data-storage (`view=azure-devops-2022`) |
| `azure-devops-ui` declares React `^16.8.1` | npm registry (v2.282.0) |
| At 2,000 rows: parse ~46 ms, normalize ~14 ms, diff ~70 ms; plain-DOM render 173 ms and 26k nodes | MEASURED, [../phase0-audit.md](../phase0-audit.md) §11 |
| Allowed values with cascades match the multivalue control's algorithm | `shared/src/cascade.ts` with parity tests |
| Any query type reduces to distinct items | `shared/src/query.ts` with tests; end-to-end run against the stub ADO |
| The standalone relay forwards only to allowlisted collections, refuses path escapes and never forwards cookies | `relay/src/routes/ado.ts` with tests |

## 5. Conceptual product model

**Status:** the separation of these entities is **approved (PF-03)**. The definitions below are a **proposal**: data models, ownership, relationships, persistence and versioning are open (Q-013). Nothing here is implemented.

| Entity | Proposed meaning | Persistence (proposal; bounded by PF-05) |
|---|---|---|
| **Customer Project** | The customer engagement a comparison belongs to. It scopes dictionaries and profiles (DIC-2). | A reference only (e.g. ADO project plus a customer label). Q-013 |
| **Comparison Profile** | *What* to compare: the saved query, the sheet and structure of the customer file, the Customer ID column and field, the dictionary to use, and run options. Reused for repeat runs (OUT-3). | Saved (Q-008, Q-012) |
| **Dictionary** | *How values correspond*: column ↔ field pairs plus value equivalences for one customer project (DIC-1, DIC-1a). Can be reused by several profiles. May need an approval state ("approved dictionaries", PF-05; Q-008). | Saved (Q-008, Q-012) |
| **Comparison Run** | One execution. It records the effective sources and configuration: query ID and definition version, file name and fingerprint, profile and dictionary versions, time, and **run integrity**. | Session only. Whether a minimal run record without customer content may be kept is open (PF-05, Q-013) |
| **Comparison Result** | Per-requirement classification within a run (CMP-1, CMP-1a), field differences (CMP-2), and the original, normalized, missing, empty and unresolved values (DEC-P06). | Session only (PF-05) |
| **Exception** | Something that prevents or qualifies a classification. It is either **run-level** (incomplete retrieval, a truncated query, a stale profile: PF-04) or **requirement-level** (missing ID, duplicate ID, a value not in the dictionary: EXC-1–EXC-3). | Session only |
| **Report** | The Excel export of a run's results and exceptions, created only when the user asks (OUT-2, PF-05). | Leaves the system only through the user's download (Q-006) |

**Proposed relationships, not approved:**
- A Customer Project has 1..n Dictionaries and 1..n Comparison Profiles.
- A Profile refers to one Dictionary.
- A Run uses one Profile (a snapshot of its effective configuration) and produces n Results and n Exceptions.
- A Report renders one Run.
