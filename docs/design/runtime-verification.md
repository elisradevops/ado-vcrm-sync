# Platform runtime verification checklist

These are the checks to run on the real **ADO Server 2022.1**, inside the installed extension and, where noted, standalone. Each check settles something the audit could only infer.

How to record results:
- Record each result in [../phase0-adr.md](../phase0-adr.md), plus the probe report JSON (the probe page's **Copy report**).
- When a result decides an open question, update the linked `Q-` or `R-` entry.

Two kinds of check:
- **Probe**: the probe page has a button for it.
- **Manual**: use browser developer tools while the hub is open.

**Before you start**
- The VSIX is installed in a test collection, and the hub opens under **Boards → VCRM Sync**.
- The relay is deployed with these set:
  - `RELAY_ALLOWED_OPENERS` = the ADO Server origin;
  - `OPENWEBUI_BASE_URL`;
  - for standalone, `ADO_ALLOWED_ORG_URLS` with your collection URL.
- You have **3 saved queries**: one flat, one tree, one with direct links. At least one has the Customer ID field as a column.
- You have **a test work item** you can read. For V-016, also one you **can't** read (another area without permission) or a deleted one.
- Your browser is the one PMs will use (Q-015).

## Version 1 checks

| ID | Check | How | Evidence to capture | Decides | Result |
|---|---|---|---|---|---|
| V-001 | Iframe sandbox attributes and the origin the frame reports | Probe check 1. Manual: in devtools, select the hub `<iframe>` and copy its `sandbox` attribute | Origin (`"null"` or a URL); whether `allow-popups`, `allow-downloads`, `allow-same-origin` and `allow-modals` are present; whether localStorage works | `RELAY_ALLOW_NULL_OPENER`; R-012; R-020; **DEC-097: needed before production**: Open WebUI's CORS can allow the ADO origin only if the frame reports it (allowing `null` is unsafe); IndexedDB and sessionStorage for the stored key and the kept results | |
| V-002 | Hub size and scrolling | Manual: resize the browser and scroll a long page inside the hub | Whether the hub fills the content area, whether scrolling happens inside the frame, whether `SDK.resize()` is needed | Layout of the workspace (Q-002) | |
| V-003 | Host theme variables and dark mode | Manual (no probe button yet). In devtools, look for the `<style>` the SDK injects under `:root`, then switch ADO to the dark theme (profile → Theme) and watch for a `themeApplied` event | List of `--…` variable names; whether dark mode changes them live; whether a theme name is available | DEC-P04; Q-003 | |
| V-004 | Production Open WebUI with a user key, for each model family | Probe check 4 with at least one Claude-family and one GPT-5-family model | Status per model; whether `json_schema` was honoured; latency | R-015. Only relevant if PF-06 keeps AI | |
| V-005 | Extension Data limits and concurrency | Probe check 5 | Largest document that round-trips; stale `__etag` rejected; user scope works | Q-008; Q-012 | |
| V-006 | Process metadata and field domains | Probe check 6 (Requirement type + test work item ID) | Process customization type (inherited or XML); whether the form layout can be read; resolved domains for the choice and multi-value fields; cascade manifest present | R-024; Q-011 | |
| V-007 | Customer ID field detection | Probe check 8 in 2 or more projects | Best candidate and fill rate per project | Q-014 | |
| V-008 | Saved query: type, columns, distinct items | Probe check 9 with each of the 3 query types | Query type; columns; whether a Customer ID column is present; distinct item count; values readable | DEC-002 feasibility; Q-014 | |
| V-009 | Field types of the query columns | Probe check 11 after V-008 | Comparison class for each column; any `excluded` or unknown types | Q-011 | |
| V-010 | File download from the frame | Probe check 10: try both buttons, then confirm whether the file arrived | Which route works, if any | Q-006; R-012 | |
| V-011 | Clipboard | Manual: on the probe page, **Copy report**. Also try copying a text selection with Ctrl+C | Whether async clipboard works; whether selection copy works | R-020 | |
| V-012 | Response headers on extension assets | Manual: Network tab, open `index.html` and a `.js` asset from the extension path | `Content-Security-Policy`, `X-Frame-Options` and other headers | Bundling rules; inline-script policy; **DEC-097: needed before production**: no `connect-src` that blocks Open WebUI or Graph from the hub | |
| V-013 | Extension Data reachable from standalone | Manual from a terminal (no probe button): call the Extension Data REST endpoint for this extension with a PAT: `GET {collection}/_apis/ExtensionManagement/InstalledExtensions/elisradevops/ado-vcrm-sync/Data/Scopes/Default/Current/Collections/vcrm-probe/Documents?api-version=7.0-preview.1` (route template from `azure-devops-extension-api` `ExtensionManagementClient.js:131`; the API version is an assumption) | Status code and body. Whether it works with PAT scopes Work Items (Read) and Extension Data (Read) | Q-012 | |
| V-014 | Host services on Server 2022 | Manual in the hub's devtools console, using the SDK. Do **not** enable host dialogs without a separate contribution. | Whether `GlobalMessagesService.addToast` shows a toast; whether `HostNavigationService.setHash` and `onHashChanged` work; whether `openMessageDialog` works | Notifications and deep links (Q-002) | |
| V-015 | Keyboard and focus | Manual: focus inside the hub, then press ADO shortcuts (`?`, `/`) and plain keys | Whether host shortcuts fire while focus is inside the frame; where focus starts | Keyboard navigation for the matrix (PF-02) | |
| V-016 | What a batch read does with an unreadable or deleted item | Probe check 12 with a deleted or unreadable item ID (and the saved query from check 9). It records the Omit batch entry, the Fail result and the single-read code | Whether the item is omitted silently or reported with an error | R-001; PF-04 | |
| V-017 | Standalone against the real TFS | Standalone compose (no stub), with your collection on `ADO_ALLOWED_ORG_URLS` | Sign-in works; certificate trust (`NODE_EXTRA_CA_CERTS` needed?); the minimum PAT scopes that work | DEP-2; DEC-009 | |
| V-018 | Large queries | Probe check 12 on the largest realistic query (over 2,000 items if one exists). It records the batch count, min/median/max and total time, and any truncation (DEC-052: `$top=5` is checked first) | Time to read; any truncation or time-outs | R-003 | |

## Future checks (not needed for V1)

| ID | Check | How | Decides |
|---|---|---|---|
| V-F01 | Popup sign-in through the relay | Probe check 2. Needs the Entra registration, which is deferred (DEC-017) | FUT-1 (SharePoint) |
| V-F02 | Graph sharing link and download | Probe check 3 | FUT-1 |
| V-F03 | As-of queries and revision paging | Probe check 7 | Past-revision comparison (DEC-019) |
| V-F04 | Removed-state transition with `validateOnly` | The probe check 6 option. Writes nothing, but it's a write-path concern | FUT-2, FUT-3 |

## Done when

- Every V1 check has a result in `phase0-adr.md`.
- The registers have been updated.
- Production repeats V-004, V-006, V-008, V-009, V-010 and V-017 before P1 closes.
