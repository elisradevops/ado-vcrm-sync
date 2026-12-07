# VCRM Sync: brief for a security review

**For:** the reviewer of the VCRM Sync extension and its relay before production use.
**State:** 2026-12-07, branch `main`. Every statement names the code that makes it true. Items marked **Open** need a decision or a change.

## What the product does

It compares a customer's VCRM spreadsheet with the work items of a TFS saved query, matched by Customer ID, and, on request, writes chosen customer values to those work items. It ships in two forms:

| Form | Where the UI runs | How it reaches TFS |
|---|---|---|
| **Extension** (VSIX, ADO Server 2022.1) | An iframe hub inside ADO | The ADO SDK, with the signed-in user's own token. Scopes: `vso.profile`, `vso.project`, `vso.work_write`, `vso.extension.data_write` (`web/ado-extension/vss-extension.json`) |
| **Standalone** (nginx container) | Its own origin | Through the relay's `/ado` route, with the user's PAT |

The **relay** (`relay/`, Node 22, Express) is stateless. It forwards three kinds of traffic:
- the standalone app's ADO calls;
- AI requests to Open WebUI;
- later, SharePoint file reads.

## Data

- **The customer file** is read in the browser (SheetJS) and is never uploaded.
- **The AI layout reading** sends only the header rows and a few sample rows to Open WebUI (DEC-083), on the route already approved for req2ado.
- **Saved setups** (column pairs, value pairs, query path) are kept in the extension's data store, per project. They hold no secrets.
- **Writes to TFS** happen only through the update flow (DEC-084):
  - the user confirms first;
  - one JSON Patch per work item, starting with `test /rev` against the compared revision;
  - a `System.History` note naming the file;
  - an outcome reported per item (`web/src/update/updateTfs.ts`).

## Secrets

| Secret | Where it lives | Notes |
|---|---|---|
| ADO token (extension) | Held by the ADO SDK | Never stored by us |
| PAT (standalone) | Encrypted at rest in the browser for 30 days, until sign-out (DEC-086, `web/src/session/sessionStore.ts`) | AES-GCM; the key is non-extractable in IndexedDB; a 401 signs out. **Open, R-1:** this is weaker than keeping it in memory only. Script running in the page (XSS) could use the key without reading it. The owner chose it for convenience, as DocGen does; the CSP below is the main guard |
| PAT in transit (standalone) | Browser → relay → TFS, in the `X-Ado-PAT` header | The relay never logs it (pino redaction, `relay/src/logger.ts`). Needs TLS on the relay ingress (`deploy/helm/vcrm-relay/values.yaml`: `tlsSecretName`) |
| Open WebUI key and default model (DEC-090) | Encrypted at rest in the browser (AES-GCM, a non-extractable key in IndexedDB under its own name), one entry per relay; forwarded per request in `X-OpenWebUI-Key` | Kept until Open WebUI refuses it (checked when the workspace opens) or the user removes it; sign-out keeps it. Redacted in relay logs. **Open, R-8:** at rest, as the PAT (R-1); the CSP is the main guard. Where the browser cannot store it safely (not https, no IndexedDB), it lasts for the page only |
| Entra client secret (SharePoint sign-in) | Relay environment / Kubernetes Secret | Only once the Entra app is registered |
| Graph Explorer token (SharePoint, DEC-089) | Pasted by the user; browser memory for the tab only; sent per request in `X-Graph-Token` | The relay checks its shape and uses it as the Graph bearer for `/sp` only, never stores it, and redacts the header in logs. **Open, R-7:** it is a broad delegated token (Files.Read.All, about an hour) issued to Graph Explorer, not to our app |

## Controls

**Relay** (`relay/src/app.ts`, `relay/src/routes/*`):

- **`/ado` forwarding:**
  - only to collection URLs on an allowlist (`ADO_ALLOWED_ORG_URLS`, exact match after normalising);
  - only GET, POST and PATCH;
  - the target must stay under the collection: absolute URLs, `..`, backslashes and schemes are refused;
  - request body at most 5 MB, with a timeout (`ADO_REQUEST_TIMEOUT_MS`).
- **CORS** answers only allowed openers (`RELAY_ALLOWED_OPENERS`). Access rests on the PAT or the Open WebUI key, not on CORS.
- **`/llm`:** only models on `LLM_ALLOWED_MODELS`; the model list is filtered to them. The keyless `/llm/status` says whether AI is set up and, for the key link, the address people open Open WebUI at (`OPENWEBUI_PUBLIC_URL`, else `OPENWEBUI_BASE_URL`). That is an address, not a secret; the page keeps only an http(s) one.
  - The relay passes Open WebUI's response body through unchanged, errors included (`relay/src/routes/llm.ts`).
  - The page shows only fixed messages chosen by status and error code (`explainLlmError`, `web/src/study/aiStudy.ts`), never the upstream text.
- **`/sp`:** download URLs must be SharePoint or OneDrive content hosts (`relay/src/graphUrlGuard.ts`); a pasted Graph Explorer token must look like a token (printable, no spaces, bounded) or the request is refused before Graph is called.
- **Headers:** helmet (CSP off, since the relay serves an API, not pages), no `x-powered-by`.

**Standalone web** (`web/deploy/nginx.conf`, `web/deploy/env-uri-init.sh`):

- **Content-Security-Policy, new:**

  ```text
  default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline';
  img-src 'self' data: blob:; font-src 'self' data:;
  connect-src 'self' <relay origin>; frame-ancestors 'none'; base-uri 'none';
  form-action 'self'; object-src 'none'
  ```

  The relay origin is written at container start from `RELAY_URL`.
- **Why inline styles stay allowed:** MUI and the motion layer set styles at run time. No inline or eval script is allowed; zod runs without code generation (`shared/src/zodConfig.ts`).
- **Checked on the Docker build:** the whole flow ran with zero CSP violations (sign-in, query, file, compare, Excel export, session resume).
- **Other headers:** `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`; `config.js` and `index.html` are not cached.

**Error text:** a failed ADO call shows its status and TF code with a plain explanation, never the server's own message, which can name work items (DEC-063).

## Dependencies

- **Production:** `npm audit --omit=dev` reports **0 vulnerabilities** after the 2026-12-07 upgrades:
  - zod 4.6.7, which closes GHSA-mrhx-c7xc-m3w5 (high);
  - @azure/msal-node 7.2.4, which removes the flagged uuid.
- **Development and packaging:** vitest is on 5.1.2, which closes the critical tinypool and @vitest/mocker advisories. **Accepted, R-2:** every remaining advisory in the full `npm audit` comes through tfx-cli, the VSIX packager. Every version is flagged, through archiver, tmp, cross-spawn, glob and uuid. It runs only when the VSIX is packaged (in CI and on developer machines), never in the product.

## Open points for the reviewer

| # | Point | Proposed handling |
|---|---|---|
| R-1 | PAT encrypted at rest in the standalone browser (DEC-086) | Accept with the CSP, or require memory-only sessions in production |
| R-2 | tfx-cli advisories (packaging tool only) | Accepted by the owner (2026-12-07): kept to VSIX packaging; vitest upgraded to 5 |
| R-3 | The relay has no rate limiting | Rely on the ingress (rate limit per client IP), or add a per-route limit in the relay |
| R-4 | `RELAY_ALLOW_NULL_OPENER=true` answers CORS with `*` for `Origin: null` (the ADO Server iframe may send it; Phase 0 item 1 decides) | Off by default; turn on only if the real server needs it. The route still requires the PAT or key |
| R-5 | `GET /probe/echo` (Phase 0 diagnostic: echoes the Origin and Sec-Fetch headers) | Harmless, but remove it once Phase 0 closes |
| R-6 | AI sample rows leave the browser for Open WebUI | Approved route (as req2ado); the AI step is optional and off when the relay has no Open WebUI address |
| R-8 | The Open WebUI key stored in the browser (DEC-090) | Accept with the CSP, as R-1; the user can remove it in AI settings; a refused key is not kept in use |
| R-7 | Graph Explorer tokens pasted into the page (DEC-089) | Kept to memory and per-request use; once the Entra app is registered, prefer its sign-in, and consider turning the token path off by configuration |

## Not yet built

- **SharePoint sign-in through our own Entra app.** The relay's `/auth` (authorization code with PKCE, `@azure/msal-node`) and the page's popup are built (DEC-089); they need the app registration (delegated `Files.Read.All`), admin consent and a check that the popup works from inside the ADO frame. The token cache is in memory only, so restarting the relay means signing in again. Until then, the Graph Explorer token path works.
- **Verification on a real ADO Server 2022.1.** All checks so far ran against the stub ADO and the Docker build.
