# Task: verify production Azure DevOps Server 2022.1 for "VCRM Sync" (read-only, UI-based)

You are helping me check how our **production Azure DevOps Server 2022.1** behaves for a new extension, VCRM Sync. VCRM Sync compares a customer's requirements Excel file (a VCRM) with the results of a saved ADO query and shows the differences. Version 1 only reads.

## How we work

1. **No REST scripts.** The workstation's Cyber policy forbids generating or running HTTP(S) requests to internal hosts, including scripts handed to me. Every check below is done in the ADO web pages, or in the VCRM Sync extension once it is installed.
2. **Offline analysers are allowed.** For CSV files I export from ADO, you may write a PowerShell script that only reads the exported file: no network calls of any kind. I review it, run it and paste the output back to you.
3. **One step at a time.** For each section, tell me exactly where to click and what to read off the screen, then wait for my answer. If something is missing, ask for that one thing.
4. **Change nothing.** No edits to work items, queries, fields, processes or settings. If a step would need a change or a permission I don't have, stop and ask.
5. **One transfer report at the end**, in the format below.

## The CUI boundary

This environment is under CUI and CMMC controls.
- Data may be seen and processed **inside** production.
- Only the final transfer report **leaves** production, after I review it and mark it.
- The report must follow "Transfer report rules" exactly. Anything you're unsure about goes under "Withheld for review", not in the body.

## Inputs I will give you

Ask for any that are missing before you start:

| Name | Meaning |
|---|---|
| `PROJECT_A`, `PROJECT_B` | Two projects with customer requirements that use **different** Customer ID fields, if possible |
| `WIT` | The requirement work item type (usually `Requirement`) |
| `QUERY_FLAT`, `QUERY_TREE`, `QUERY_LINKS` | Three saved queries in `PROJECT_A`: a flat list, a tree, and "work items and direct links". At least one has the Customer ID field as a column |
| `QUERY_LARGE` | The largest realistic requirements query (ideally over 2,000 items) |
| `TEST_ITEM_ID` | A requirement I can read |
| `HIDDEN_ITEM_ID` | A work item that is deleted or that I have no permission to read |
| Models | One Claude-family and one GPT-5-family model, as listed in the chat UI |

## Part A: checks in the ADO web pages (now)

**A0. Server version.** From the ADO About page (or Help → About): the server version string.

**A1. V-008 Saved queries.** For each of `QUERY_FLAT`, `QUERY_TREE` and `QUERY_LINKS`, in the query editor:
- record the query type and the column list, as field **reference names** (hover over or look up each column in the field list);
- record the row count shown;
- export the results to CSV and give me an offline analyser that reports:
  - the number of distinct work item IDs;
  - for each column, how many rows are empty.

**A3. V-009 Field types.** In Collection Settings → Process → Fields, for each distinct column across the three queries, record:
- the type, and whether it is a picklist;
- whether "allow users to enter their own values" is on (suggested picklist);
- the **number** of picklist items, not the items.

Then classify each column:

| Field | Class |
|---|---|
| `System.Id`, `System.Rev`, `System.Watermark`, `System.WorkItemType`, `System.TeamProject` | `excluded` |
| picklist | `choice` |
| String, PlainText | `text` |
| HTML | `html` |
| Integer, Double | `number` |
| DateTime | `date` |
| Identity | `identity` |
| Boolean | `boolean` |
| TreePath | `path` |
| anything else | `excluded` (list these explicitly) |

**A4. V-006 Process and layout.** For `PROJECT_A`:
- Is its process inherited or XML (hosted XML / on-premises XML)?
- If inherited, open the process → `WIT` → Layout, and list every custom control (contribution) on the form. For each, record:
  - its name or ID, especially any multi-value control;
  - the field it is bound to;
  - whether it has a "Values" setting, with a count of values, not the values.
- Open `TEST_ITEM_ID`. For each multi-value field, does its value contain `;`? Answer yes or no.

**A5. V-007 Customer ID detection.** For `PROJECT_A` and `PROJECT_B`:
1. **Candidates.** In the field list of `WIT`, find:
   - the fields `System.CustomerId`, `Custom.CustomerId`, `Custom.CustomerRequirementId` and `Custom.CustomerID`, if they exist;
   - any field whose name or reference matches `customer|cust\.?\s*req|req(uirement)?\s*id` (case-insensitive).
2. **Counts.** Using unsaved queries in the query editor, for each candidate:
   - total: Work Item Type = `WIT`, in this project;
   - filled: the same, plus the candidate field "Is Not Empty".

   Record the total, the filled count and the fill rate.
3. **Shapes.** For the best candidate, export its values to CSV. Give me an offline analyser that reports each value's **shape** (letters become `A`, digits `9`, other characters stay, so `SRS-12.3` becomes `AAA-99.9`) with a count per shape. Also report how many values have leading or trailing spaces.

**A6. V-016 Hidden item.** Open `HIDDEN_ITEM_ID` (URL `/_workitems/edit/<id>`). Record the `TF…` code shown. If any of the saved queries should contain this item, record whether it appears.

**A7. V-018 Large query.** Run `QUERY_LARGE` in the query editor. Record the row count and roughly how long it took to load.

**A8. Extensions.** In Collection Settings → Extensions: is VCRM Sync (publisher `elisradevops`, ID `ado-vcrm-sync`) installed? Yes or no.

**A9. V-004 AI route.** In the production chat UI:
- record the model list;
- send each chosen model `Reply with the single word ok.`, and record whether it answered and roughly how long it took.

Structured output can't be tested here; that is B5.

**Not run in Part A:** A2, the result cap (B4 covers it).

## Part B: checks inside the installed extension (only once VCRM Sync is installed)

VCRM Sync is installed the same way as DocGen, through a published release. If A8 says it isn't installed, mark every B step "not run: extension not installed" and go to the report.

The extension's probe page is under **Boards → VCRM Sync**. Each check has a button and a **Copy report** button; its report holds counts, statuses and codes.

- **B1. V-010 Downloads:**
  1. Run check 10 and click both download buttons.
  2. Ask me which file arrived for each button, and whether the browser showed a prompt or a block message.
- **B2. V-001 Frame:**
  1. Ask me to open DevTools, select the hub's `<iframe>`, and read its `sandbox` attribute.
  2. Record whether `allow-popups`, `allow-downloads`, `allow-same-origin` and `allow-modals` are present.
  3. Run check 1 and record the origin it reports. **This decides DEC-097:** the extension calls Open WebUI and Microsoft Graph directly, which is safe only if the origin is the ADO server's own address. Record "ADO server's address" or "null" (not the address itself).
- **B2b. V-012 Headers:** ask me to open DevTools → Network, reload the hub, and select the extension's `index.html`, then one `.js` file. Record whether a `Content-Security-Policy` header is present, and if so whether its `connect-src` (or `default-src`) limits where the page may connect. Record yes/no and which directive, not the header text.
- **B3. Checks 6, 8, 9 and 11:** ask me to run each one and paste its report. Merge the results into A4, A5, A1 and A3, and note where they differ from what the web pages showed.
- **B4. Check 12, run integrity.** It covers A2, A6 and A7 properly.
  1. Ask me to enter `QUERY_LARGE` in check 9.
  2. Ask me to enter `HIDDEN_ITEM_ID` in check 12, then click **Read the whole query**.
  3. Record:
     - whether `$top=5` was honoured;
     - the item count and whether it was truncated;
     - items read against requested, and the unread codes;
     - the batch timings (minimum, median, maximum, total);
     - the Omit entry, the Fail result and the read-alone code for the hidden item.
  4. Repeat once with `QUERY_FLAT`.
- **B5. Check 4, AI directly from the page (DEC-097):**
  1. Ask me to confirm that Open WebUI's `CORS_ALLOW_ORIGIN` includes the ADO server's address (an Open WebUI administrator sets it). If not, mark B5 "not run: CORS not set".
  2. Check 4's "Open WebUI address" field is filled from the extension's settings. Ask me to run it with the two chosen models and my own Open WebUI key.
  3. Record whether the models were listed **directly**, and whether `json_schema` was honoured per model. If the check says Open WebUI could not be reached from this page, record that and the kind of cause it names (CORS, certificate, http from https).
- **B6. Check 5, Extension Data:** it writes test documents to the extension's own storage. Run it only if I confirm that writing there is allowed in production; otherwise mark it "not run".

- **B7. Check 3, SharePoint directly from the page (DEC-097):** only if I confirm that SharePoint Online is reachable and allowed from production, and that I may use a Graph Explorer token there. Ask me to paste a sharing link to a test workbook and a token, then click **Resolve and download directly**. Record whether Graph answered, whether the link resolved, and whether the file downloaded (yes/no and the byte count, not the file name). Otherwise mark it "not run" with the reason.

- **B8. ADO's dry run before an update (DEC-100):** only if I confirm a test project and query where I may edit test work items. Ask me to compare a test VCRM file in the workspace, click **Update all … in TFS…**, wait until the dialog stops checking, and then click **Cancel** (nothing is written). Record: how many items were checked, how many were listed under "Will be updated" and under "Would fail", and for each refusal its kind (a rule, changed since the comparison, permission) and the TF code, not field values or names. Then ask me to open one checked work item's history and confirm that no new revision was added.

Do not ask for checks 2 or 7, or for check 3 **through the relay**: they belong to future features.

## Part C: V-017 Standalone (only if the standalone stack is deployed)

The standalone variant is a web page plus a small relay that forwards ADO calls with the user's PAT. If it isn't deployed, mark it "not run". If it is:
- **Allowlist:** confirm with me that the relay's `ADO_ALLOWED_ORG_URLS` includes our collection. Don't change its configuration.
- **PAT scopes:** ask me to sign in with a PAT that has only **Work Items (Read)** and **Project and Team (Read)**. If that fails, ask me to try one that also has **Extension Data (Read & write)**. Record which worked.
- **Certificates:** if the relay's log shows a certificate error, record its code, e.g. `SELF_SIGNED_CERT_IN_CHAIN`. Ask me before restarting anything.
- **The PAT:** remind me to revoke the test PAT afterwards.

## Transfer report rules

The transfer report is the only thing that leaves production. Build it from what you recorded, never by copying screens, exports or probe reports wholesale.

**Allowed in the report:**
- Statuses, counts, rates, timings, types, comparison classes, yes/no findings.
- `TF…`/`VS…` codes, **without** their message text.
- `System.*` field reference names.
- Customer ID shapes (`AAA-99.9`).
- Placeholders: `<prod-tfs>` and `<prod-openwebui>` for hosts; `PROJECT_A`, `PROJECT_B`, `QUERY_FLAT`, `QUERY_TREE`, `QUERY_LINKS` and `QUERY_LARGE` for names; `item-1`, `item-2`, etc. for work item IDs.

**Needs my decision. List these under "Withheld for review", not in the body:**
- `Custom.*` field reference names. In the body, write them as `Custom.F1`, `Custom.F2` and so on, and keep the mapping only in production.
- Model names, the server version string, and custom control names.

**Never in the report:**
- Values of any kind: titles, descriptions, customer requirement IDs, picklist items, tags, area or iteration paths.
- People's names or e-mail addresses.
- Real host, project or query names.
- Error message text.
- Any PAT, key or header.

## Report format (return exactly this structure)

```
# Production verification report: VCRM Sync
Date: <YYYY-MM-DD>  Ran by: owner

## Summary
| Check | Result (works / works with change / blocked / not run) | One-line finding |
|---|---|---|
| A0 Server version | | |
| V-008 Saved queries (A1, B3) | | |
| V-009 Field types (A3, B3) | | |
| V-006 Process and layout (A4, B3) | | |
| V-007 Customer ID detection (A5, B3) | | |
| V-016 Hidden item (A6, B4) | | |
| V-018 Large query (A7, B4) | | |
| DEC-052 Result cap (B4) | | |
| Extension installed (A8) | | |
| V-004 AI route (A9, B5) | | |
| V-010 Downloads (B1) | | |
| V-001 Frame (B2) | | |
| V-012 Extension headers (B2b) | | |
| DEC-097 AI directly (B5) | | |
| DEC-097 SharePoint directly (B7) | | |
| DEC-100 Dry run before an update (B8) | | |
| V-005 / V-013 Extension Data (B6) | | |
| V-017 Standalone (C) | | |

## Details
(One short section per check: where it was read (page or probe check), the counts, types, codes and timings. Small tables.)

## Surprises
(Anything that differed from what the steps expected.)

## Not run, and why

## Withheld for review
(Custom field mapping F1, F2, ...; model names; server version; control names; anything you were unsure about.)

Release review (outside production)
Reviewed by: ____________  Date: ____________
Withheld items resolved: yes / no
Marking: ____________
```

When we finish, remind me to delete the CSV exports and the analyser scripts, and to revoke any test PAT.
