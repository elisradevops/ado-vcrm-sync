# G-043: No server inside ADO (DEC-097)

| Field | Value |
|---|---|
| Deliverable | Inside ADO the page calls Open WebUI and Microsoft Graph itself over HTTPS, so the VSIX is one package with no relay. **AI:** with `OPENWEBUI_URL` set (config.js, or `VITE_OPENWEBUI_URL` at build), the key goes as a Bearer token to Open WebUI's `/api/models` and `/api/chat/completions`; the allowed models (`LLM_ALLOWED_MODELS`), a two-minute limit and the user's cancel apply in the page; errors name Open WebUI, and an unreachable one names CORS and HTTPS for the administrator. **SharePoint:** a pasted Graph token goes from the page to Graph (`/shares`, the item, its pre-authenticated download address, which gets no token), with the link and download-address checks and the 50 MB cap now in `shared/`; `SHAREPOINT=off` hides the source. **Deployment:** the web container writes the new settings into config.js and lists only those hosts in its CSP; `RELAY_URL` is optional; the VSIX builder needs config.js, no longer a relay. **One package:** `npm run build` fails if the app would load anything from outside the package or names an unreviewed host. **Probe:** check 4 runs directly when an Open WebUI address is set; check 3 runs directly with a pasted token. |
| Date | 2026-12-08 |
| Direction | DEC-097; DEC-064 (VSIX from the container); DEC-083, DEC-089, DEC-090; CUI: data still goes only to the approved Open WebUI route |
| Files | `shared/src/source/graphUrlGuard.ts` (+ test), `shared/src/probe.ts`; `web/src/runtimeConfig.ts` (+ test), `study/aiStudy.ts` (+ test), `aiSettings.ts`, `AiSettingsDialog.tsx`, `AiStudyPanel.tsx`, `source/sharepoint.ts` (+ test), `workspace/SharePointSource.tsx`, `WorkspaceApp.tsx`, `probe/relayProbes.ts`, `ProbePage.tsx`, `scripts/check-bundle.mjs`, `package.json`; `web/deploy/env-uri-init.sh`, `web/deploy/vsix/*`; compose, Helm; `tools/stub-ado/server.mjs` (CORS on its Open WebUI); e2e; README |
| Evidence | `evidence/G-043/`: the probe page with the direct checks (light, dark) and `gate.txt`; `e2e.txt`; `mixed-content.txt` |
| **Result** | **PASS** |

## Checks

| Check | Result |
|---|---|
| e2e | 247/247 PASS (was 242). New: with an Open WebUI address, AI is offered without the relay and links to that address; only the allowed models are offered; the layout is read by Open WebUI called from the page, with no call to the relay; an Open WebUI the page cannot reach says so, naming CORS and HTTPS. SharePoint: the token goes to Graph only, the download address gets none, nothing goes through the relay |
| Mixed content, in a real browser | An HTTPS page (standing in for ADO Server) calling an HTTP relay is blocked ("Mixed Content"); the same page calling HTTPS Open WebUI with CORS gets 200 (`mixed-content.txt`) |
| Deployment, in the web image | With `OPENWEBUI_URL`, `LLM_ALLOWED_MODELS`, `SHAREPOINT=On`: config.js holds them and the CSP `connect-src` lists the relay, Open WebUI, Graph and the SharePoint hosts. With no relay and `SHAREPOINT=off`: config.js is written, a note says the standalone page cannot sign in, and the CSP lists only Open WebUI |
| Bundle check | The real build passes; a test copy with an outside script fails with exit 1; a build with `VITE_OPENWEBUI_URL` bakes the address in and passes |
| Probe page | Check 4 directly against the stub's Open WebUI: PASS; check 3 directly with a pasted token: PASS; axe light and dark: 0 violations |
| Unit tests | shared 151, relay 35, web 183 (new: the address checks and the sharing-link encoding, equal to the relay's; direct AI: route choice, Bearer key, no streaming, allowed models, unreachable, cancel; Graph direct: resolve, download without the token, refusals; config.js read at start; the SharePoint switch): PASS |
| Lint, type check, build | 0 errors, 0 warnings; build passes with the bundle check |

## Found and fixed during the build

- The runtime settings were read from config.js once, when the module loaded; a unit test caught that they could not be read again. They are now read when asked.
- The VSIX builder refused files without `RELAY_URL`, which would have blocked a VSIX with no relay. It now needs config.js, notes a missing `OPENWEBUI_URL` and warns on an `http://` one.
- The standalone image's CSP allowed connections only to the relay; direct calls would have been blocked there. It now lists Open WebUI and, with SharePoint on, Graph and the SharePoint hosts.
- The probe page, never gated before, failed axe: no main landmark, an `h6` between the `h1` and the `h2`s, and white labels on MUI's green, orange and light-blue chips below 4.5:1. Fixed (6.55:1, 7.16:1, 7.4:1).
- `AbortSignal.any` and `AbortSignal.timeout` are newer than the browsers the build targets (Edge and Chrome 92); the time limit uses one controller instead.

## Not settled by this gate

- **On the real server, before production:** V-001 (the hub's origin must be the ADO server, not `null`; allowing `null` in Open WebUI's CORS would be unsafe), V-012 (no `connect-src` limit on the extension's pages), then checks 3 and 4 directly against production Open WebUI with its CORS set and against Graph. Whether production reaches SharePoint Online at all.
- That SharePoint's download addresses accept browser calls is Microsoft's documented use, tested here against a stand-in, not against SharePoint Online.
- ~~The SharePoint address checks exist twice~~ Resolved after this gate (2026-12-08): the relay imports them from `@vcrm-sync/shared/graph`, a separate entry that loads nothing else from `shared/`; its image builds `shared/` too. Relay tests 35/35, and the live relay refuses a non-SharePoint link with the shared message.
- The relay's `/llm` and `/sp` routes stay, unused inside ADO, until their removal is approved.
