# Risks register

**Severity:**
- **High:** it could produce wrong results or block V1.
- **Medium:** it hurts quality or scope.
- **Low:** an annoyance.

**Status:** Open · Mitigation proposed · Mitigated · Closed.

Most of the risks below come from the Phase 0 audit (§7) and are re-framed per PF-04 and the review on 2026-12-02. One distinction runs through them:
- **Run integrity** asks whether the whole run is trustworthy.
- **Classification** asks what a single requirement's result is.

## Comparison integrity

| ID | Risk | Kind | Severity | Mitigation (proposed unless noted) | Status |
|---|---|---|---|---|---|
| R-001 | **Silent batch omissions.** The probe's `workitemsbatch` uses `errorPolicy: 'Omit'` (`web/src/probe/queryProbe.ts:74`), so deleted or unreadable items disappear without notice and would look like "Only in Excel". | Run integrity | High | Compare the requested IDs with the returned ones. Record every missing ID as a run-level issue. While any are missing, no "Only in Excel" result is authoritative (PF-04). | Mitigated locally: retrieval reads omitted items one at a time and lists the unread ones; the core marks Customer only provisional (tested, including the stub ADO). Real-server check pending |
| R-002 | **Only the first 200 IDs are fetched today** (probe). | Run integrity | High | Fetch in batches of 200 until every ID is read. The run is complete only when every batch succeeded. | Mitigated locally: items are read 200 at a time (tested). Real-server check pending |
| R-003 | **Truncated or failed queries:** the WIQL result cap (20,000), time-outs, partial failures. | Run integrity | High | Detect truncation and failed batches. The run is marked incomplete and its classifications are shown as non-authoritative (PF-04). | Mitigated locally: the query runs with `$top`, a full result is flagged truncated, and the core marks the run incomplete (tested). Real-server check pending |
| R-004 | **The query or field metadata changed since the profile was saved:** a column removed, a picklist renamed. | Run integrity | Medium | Check the profile against live metadata when a run starts, and list the gaps before comparing. | Partly mitigated: a mapped field that isn't among the query's columns is reported as out of date and not compared (tested). Item values aren't used, because ADO leaves empty fields out. A check of picklist values against live metadata is still open |
| R-005 | **IDs read as numbers from Excel:** "3.10" becomes 3.1, "007" becomes 7. | Classification (key) | High | Read each cell's displayed text. Keep the original key text next to the matching key. | Mitigated in `readSheet.ts` (displayed text, tested). The original key text is kept on the row |
| R-006 | **Variants of the same key:** case, spacing, NBSP, full-width characters, invisible bidi marks. | Classification (key) | High | One documented key rule (Q-011). Show the original value with the key that was used to match. | Open |
| R-007 | **HTML vs plain text:** a formatting-only change counts as Different. | Classification | High | A text projection rule for html fields (Q-011). The original HTML is kept for display. | Open |
| R-008 | **Empty, missing and unresolved values mixed up:** an empty cell, an unmapped column, an absent field, an unresolved value. | Classification | High | Model these four states separately. An unmapped column means "not compared", never "equal". | Open |
| R-009 | **Multi-value order and separators:** "A,T" vs "T; A". | Classification | Medium | Compare as sets, with the separators defined per field domain. | Open |
| R-010 | **Over-normalization erases real engineering differences** (mitigated by N-2: units and codes keep their case, DEC-044), e.g. case in codes, punctuation in values, unit spacing. | Classification | High | Field-specific rules only (DEC-P06), reviewed with stakeholder examples. Show "equal after normalization" so the user can see what was ignored. | Open |
| R-017 | **Identity, date and number fields** are classified (`shared/src/query.ts` `comparisonClass`) but have no comparator yet: display name vs unique name, time zones, "1" vs "1.0". | Classification | Medium | A comparator per class (Q-011). | Open |
| R-018 | **Cascade validity:** a value that is allowed on its own but invalid in the item's resulting state. | Classification | Medium | Use the existing `allowedValuesFor` (`shared/src/cascade.ts`) and report the result as an exception, not as Identical or Different (Q-010). | Open |
| R-029 | **CUI leaving production.** Production is a CUI/CMMC enclave. Check results, logs, error text, field names or a real VCRM could reach dev, the repo or an AI tool outside production. | Data handling | High | Only reviewed, marked transfer reports leave production (DEC-063): measures and codes only, `Custom.*` names aliased, no values or message text. Real VCRMs never come to dev; the corpus is public or synthetic (R-016). Relay logs already redact credentials; they must also never log requirement content. | Mitigated by process (DEC-063); a relay log check is still to do |
| R-030 | **The Cyber policy may block the extension itself.** The workstation policy already blocks scripts that call internal hosts. If it also covers in-browser calls from an extension, or the relay's calls to the TFS and Open WebUI, VCRM Sync can't run in production. | Platform | High | Low (was High) | Mostly closed by precedent: the policy is a hook on AI-assistant tool calls, and DocGen runs this way in production (Q-019) |

## Platform and security

| ID | Risk | Severity | Mitigation | Status |
|---|---|---|---|---|
| R-011 | **The relay allows more than read-only V1 needs:** `/ado` accepts PATCH, used only by the probe's `validateOnly` check. | Medium | DEC-P03: restrict `/ado` to GET and POST for V1. | Mitigation proposed |
| R-012 | **The ADO frame may block file downloads** (the sandbox may lack `allow-downloads`), which affects the Excel report. | High | V-010, then Q-006. A relay download is on hold (DEC-R06). | Mitigated by precedent: DocGen's blob export works in the production frame (DEC-068). Check 10 confirms once installed |
| R-013 | **Dictionaries can't reach standalone mode:** Extension Data is available through the SDK only inside the extension. | High | Q-012, V-013. | Open |
| R-014 | **No dark theme and no bidi support yet.** The ADO theme variables are unused (`web/src/main.tsx:6`); there is no `dir` and no `<bdi>`. | Medium | DEC-P04, DEC-P05, V-003. | Open |
| R-015 | **The production Open WebUI may refuse requests** from some model families: user API keys, `json_schema` support, parameter rules. | High, if AI stays in V1 (PF-06) | V-004 for each model family; port req2ado's client. | Open |
| R-016 | **The public VCRM test corpus isn't built**, and the comparison core needs it for test-first work. | Medium | Build the generator with known correct answers (DEC-013). | Open |
| R-019 | **Pop-ups and dialogs are clipped to the frame.** Page-level dialogs need a separate host contribution. | Medium | Design within the frame (Q-002). V-014 checks the host dialogs and panels. | Open |
| R-020 | **Clipboard may be blocked** in the sandboxed frame. | Low | V-011, with a copy fallback. | Open |
| R-021 | **AI waits of 10–90 seconds** could block work. | Medium | Depends on PF-06. Never block the workspace on an AI call. | Open |
| R-022 | **No CI and no commits**, so nothing enforces the tests. | Medium | DEC-P09. | Open |
| R-023 | **Rendering cost at 2,000 rows.** MEASURED: plain DOM takes 173 ms and creates 26k nodes. | Medium | DEC-P07: render only the visible rows, and compute diffs for those rows only. | Open |
| R-024 | **The process model may be hosted XML**, with no form-layout API, which weakens multi-value detection. | Medium | V-006; the data-probe fallback exists (`shared/src/fieldDomain.ts`). | Open |
| R-025 | **Corporate browsers may be too old** for some UI options, e.g. Tailwind v4 needs Chrome 111 or later. | Low | Q-015. | Open |

## UI/UX gate

| ID | Risk | Severity | Mitigation | Status |
|---|---|---|---|---|
| R-026 | **anti-slop is tuned for marketing and web pages**, so rules can be misapplied to a dense data tool. Examples: forced "liveliness" in a table, or treating density as slop. | Medium | Project rulings DEC-022–DEC-025. `DESIGN.md` sets the dials for a work tool. N/A items need a written reason. | Mitigation proposed |
| R-027 | **The gate becomes a ritual:** PASS lines without evidence. | Medium | Every PASS cites concrete evidence (a click-through recording, the contrast checker output, test names). Mechanical items are automated in CI (DEC-P09). | Open |
| R-028 | **The vendored rules go stale or are changed by hand** | Low | Pinned commit plus a hash in `.claude/skills/VENDOR.md`; updates only through the documented procedure | Mitigated |
