# VCRM Sync: comparison tool requirements

**Source:** stakeholder meeting summary, 2026-12-02.
**Status:** draft. Answers from 2026-12-02 are included. The open questions at the end need answers before this replaces the plan's scope.

## Purpose

The tool compares a customer's requirements spreadsheet (the VCRM) with the matching Requirements in Azure DevOps (TFS). It shows which items are identical and which differ, and it alerts on anything it could not compare. Version 1 reads only: it never changes TFS.

## 1. ADO side

| ID | Requirement |
|---|---|
| ADO-1 | The user chooses an existing ADO **query**. Its results are the set of TFS items to compare. |
| ADO-1a | **Any query type** is accepted (flat list, tree, direct links). The tool reduces the results to the set of distinct work items and ignores the links for the comparison. |
| ADO-2 | The fields compared on the TFS side are the **columns defined in that query**. |
| ADO-3 | The comparison uses each item's **current revision**. |

## 2. Customer side

| ID | Requirement |
|---|---|
| CUS-1 | The user uploads an Excel file and **chooses the sheet** to compare. |
| CUS-2 | An AI model identifies the sheet's **structure**: the header row, the Customer ID column, and the other columns. The user can review and correct what it found. |

## 3. Dictionary

The dictionary says which customer column corresponds to which TFS field, and which values count as equal.

| ID | Requirement |
|---|---|
| DIC-1 | Each dictionary entry pairs a customer column with a TFS field. Example: `Test Phase: [Excel].[Ver. Level] == [TFS].[Test Phase]`; `Verification Method: [Excel].[V. Method] == [TFS].[Verification Method]`. |
| DIC-1a | For choice fields, an entry also holds **value equivalences**, for example Excel `T` == TFS `Test` and Excel `QT` == TFS `Qualification`. |
| DIC-1b | The AI **proposes** both the column ↔ field pairs and the value equivalences. Nothing applies until the user confirms it. |
| DIC-2 | The dictionary belongs to **one customer project**. It is not global to the tool. |
| DIC-3 | The **tool admin** (our team) prepares the infrastructure once per collection: the AI connection and the defaults. Each PM then chooses their own query and defines their own dictionary. |
| DIC-4 | Dictionaries are **saved** so a later comparison can reuse them (see OUT-3). |

## 4. Exception alerts

The tool lists every row it could not compare and says why. It never skips anything silently.

| ID | Alert | Handling |
|---|---|---|
| EXC-1 | **Customer ID missing** (in Excel or in TFS) | Shown as an exception; the row is not compared. |
| EXC-2 | **Customer ID duplicated** | Every row with that ID is shown as an exception and **left out of the comparison**. |
| EXC-3 | **A value the dictionary does not cover**: an Excel or TFS value that has no equivalent in the dictionary | Shown as an exception so the user can extend the dictionary. It is not reported as an ordinary difference. |
| EXC-4 | Further alert types | To be defined (the meeting summary ended with "…"). |

## 5. Comparison

| ID | Requirement |
|---|---|
| CMP-1 | Each matched item is marked **Identical** or **Different**. |
| CMP-1a | A Customer ID found on one side only gets its own status: **Only in Excel** (a new customer requirement) or **Only in TFS** (the customer dropped it). Both have a filter and appear in the Excel report. |
| CMP-2 | For a Different item, the tool shows a **diff** of each field that differs (VCRM value next to the TFS value, with the changed words highlighted). |
| CMP-3 | The user can **filter** the results by status (Identical, Different, Only in Excel, Only in TFS, Exception), for example to show only changed items. |

## 6. Display and output

| ID | Requirement |
|---|---|
| OUT-1 | The results are shown **on screen**, online. |
| OUT-2 | The comparison can be **exported as an Excel report** of the changes. |
| OUT-3 | **Comparison settings are saved** for repeat comparisons: the query, the sheet, the structure and the dictionary. |

## 7. Deployment variants

| ID | Requirement |
|---|---|
| DEP-1 | The tool runs as an **Azure DevOps Server 2022.1 extension** (a hub in the project). |
| DEP-2 | The same tool also runs **standalone**, outside Azure DevOps, for easy testing, as DocGen does: a deployable web image where the user signs in with an ADO URL, project and PAT. |

## 8. Future (not in version 1)

| ID | Requirement |
|---|---|
| FUT-1 | The customer file is read from a **SharePoint / OneDrive location** instead of being uploaded. |
| FUT-2 | **Update one requirement** in TFS from the comparison. **Moved into version 1 (DEC-084, owner, 2026-12-07).** |
| FUT-3 | **Update all requirements** in TFS from the comparison. **Moved into version 1 (DEC-084, owner, 2026-12-07).** |

## Open questions

| # | Question | Status |
|---|---|---|
| Q1 | Rows found on one side only | **Answered 2026-12-02:** two extra statuses (CMP-1a) |
| Q2 | Does the dictionary map values as well as fields? | **Answered 2026-12-02:** yes, both (DIC-1a, DIC-1b) |
| Q3 | Who prepares the infrastructure? | **Answered 2026-12-02:** the tool admin (DIC-3) |
| Q4 | Further exception types (EXC-4) | Open |
| Q5 | How far to narrow the plan and Phase 0 for this read-only, upload-only version 1 | **Answered 2026-12-02:** the build plan drops write-back, SharePoint and past revisions. Phase 0 adds three version-1 checks (query definition, download from the iframe, field types of the query columns) and runs the existing checks except sign-in and SharePoint. The Entra registration waits until SharePoint is scheduled. |
| Q6 | Which query types are accepted? | **Answered 2026-12-02:** all of them (ADO-1a) |
| Q7 | Reuse DocGen's backend? | **Answered 2026-12-02:** no. The separate relay stays: version 1 needs only an AI relay, which DocGen doesn't have. Reusing DocGen's SharePoint endpoints is revisited when FUT-1 is scheduled. |
