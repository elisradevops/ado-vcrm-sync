# G-031: The customer file from SharePoint or OneDrive (task 13, DEC-089)

| Field | Value |
|---|---|
| Deliverable | The Customer file step offers **Upload** or **SharePoint / OneDrive**. Paste the file's link and give access: "Sign in with Microsoft" when the relay has its Entra app, or a **Graph Explorer token** (owner's request). There is an "Open Graph Explorer ↗" link and a one-line how-to. The page shows the token's account and expiry, catches an expired token before it is used, and keeps the token for the tab only. "Read the file" reads the latest version through the relay. The file then goes through the same reading as an upload, with its name, row count, the latest version's date, who changed it, and "Open in SharePoint ↗". The link is saved with the project's setup; the token never is. |
| Date | 2026-12-07 |
| Direction | DESIGN.md; existing step patterns (the filter-style switch, labelled fields, notes, the inline action row). The owner asked for the implementation directly, so there was no separate mockup |
| Evidence | `evidence/G-031/`: before and after reading, light and dark at 1,440 px, light at 1,024 px (from the Docker build, under its CSP); `e2e.txt` (97/97) |
| **Result** | **PASS** |

## Checks

| Check | Result |
|---|---|
| axe on the SharePoint panel | 0 violations |
| Docker build under the Content-Security-Policy, light and dark, 1,024 px | Read works; 0 CSP violations; no horizontal overflow |
| e2e: Graph Explorer link opens a new tab; an expired token is caught; account and expiry shown; latest version read with who changed it; "Open in SharePoint"; the token sent only in `X-Graph-Token`, cleaned of "Bearer"; the file compares like an upload; the link saved and the token not; the token kept when going to the results and back; a refused token says to copy a new one; next time the link is filled in and the token is not | PASS (13 new checks) |
| Relay tests: the token used as the Graph bearer without a sign-in or Entra; a malformed token refused before Graph; an expired token passed on as 401; CORS allows the header | PASS (35) |
| Web unit tests: token cleaning and reading, resolve and download through the relay, folder links refused, errors explained, the relay's sign-in status | PASS (143) |

## Found and fixed during the build

- **The pasted token was lost** when going to the results and back, because the panel remounted. Token and sign-in now live in the workspace's memory for the tab.
- **Unstyled inputs.** Inputs without a `type` (the dictionary's "Customer code") or with `type="url"` (the link) had the browser's default style; the input rule now covers both.

## Not verified

- **Against Microsoft Graph itself.** No real token was available here. The relay's calls are covered by unit tests with Graph's responses, and the page's by the e2e with the relay's responses.
- **Microsoft sign-in through our own Entra app:** waits for the app registration, and for a check of the popup inside the ADO frame.
