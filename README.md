# VCRM Sync

An Azure DevOps Server 2022.1 extension for project managers. It compares a customer's VCRM spreadsheet with the Requirements in ADO, and the PM approves each update, new requirement or removal before anything is written.

**Status: Phase 0.** This build contains only the platform probe that checks the design's assumptions on a real server. The requirements are in [docs/requirements.md](docs/requirements.md). Version 1 is read-only and takes an uploaded file. The full plan is in `~/.claude/plans/this-is-is-new-declarative-map.md`.

## Layout

| Folder | What it is |
|---|---|
| `shared/` | Pure domain code shared by web and relay: cascade rules (ported from the multivalue control), field-domain resolution, form-layout scan, Customer ID detection, probe contracts |
| `web/` | The UI (React 19, MUI 7, Vite). The same build ships as the VSIX and as the standalone image (nginx) |
| `relay/` | A small stateless service (Express): Open WebUI calls (`/llm`), ADO forwarding for the standalone variant (`/ado`), and, for later, Microsoft sign-in and SharePoint (`/auth`, `/sp`). No database |
| `tools/stub-ado/` | A fake ADO collection for local and CI testing of the standalone variant (dev only) |
| `deploy/` | Helm chart for the relay (same cluster as DocGen/req2ado) and a dev-only compose file (relay, Open WebUI, Ollama) |

## Commands

```bash
npm install
npm test                 # builds shared, then runs the shared, relay and web tests
npm run build
npm run package -w web   # → web/ado-extension/out/elisradevops.ado-vcrm-sync-<ver>.vsix
docker build -f relay/Dockerfile -t vcrm-relay .
docker build -f web/Dockerfile -t vcrm-web .      # standalone variant
```

**End to end** (a real browser over the whole flow on the fixtures, with axe): start the stub ADO, a relay that allows it, and the web dev server, then run the test. Screenshots and `click-through.txt` go to `<tmp>/vcrm-sync-e2e` unless you pass a folder.

```bash
npx playwright install chromium   # once
node tools/stub-ado/server.mjs &  # :8090
RELAY_PUBLIC_URL=http://localhost:8787 RELAY_ALLOWED_OPENERS=http://localhost:5175 \
  ADO_ALLOWED_ORG_URLS=http://localhost:8090/DefaultCollection OPENWEBUI_BASE_URL=http://localhost:8090 \
  node relay/dist/server.js &     # :8787 (after npm run build)
npm run dev -w web &              # :5175
npm run e2e [-- <out-dir>]        # E2E_RELAY=<url> if the relay is elsewhere
```

## Standalone variant (DEP-2)

The same app runs outside Azure DevOps, as DocGen does: open the web image, sign in with a collection URL, project and personal access token (kept in memory only), and use it as in the extension. ADO Server blocks cross-origin browser calls, so the relay forwards them (`/ado`, with the `X-Ado-Org-Url` and `X-Ado-PAT` headers DocGen uses).

**Try it locally against the fake ADO:**

```bash
docker compose -f deploy/compose/docker-compose.standalone.yml --profile stub up -d --build
```

Then open http://localhost:8081 and sign in with:
- Collection URL: `http://stub-ado:8090/DefaultCollection`
- Project: `Falcon`
- PAT: `stub-pat`

Try check 9 with the query `Shared Queries/VCRM`.

**Against a real TFS**, leave out `--profile stub` and set these in `.env`:
- `ADO_ALLOWED_ORG_URLS`: the collection URLs the relay may forward to. It refuses every other URL.
- `RELAY_ALLOWED_OPENERS`: the web app's origin.
- `RELAY_URL`: as the browser reaches the relay.
- `NODE_EXTRA_CA_CERTS`: if TFS uses a company CA (mount the certificate).

The PAT needs **Work Items (Read)** and **Project and Team (Read)**.

**On the cluster:** set `standaloneWeb.enabled=true` and `config.ADO_ALLOWED_ORG_URLS` in the Helm chart.

## Inside ADO there is no server (DEC-097)

ADO Server is on HTTPS, and a browser blocks calls from an HTTPS page to an HTTP address (mixed content). So inside ADO the page calls everything itself, over HTTPS: ADO (as before), **Open WebUI** and **Microsoft Graph**. The VSIX is one package; the relay is needed only by the standalone variant, to reach ADO.

- **Open WebUI:** give the web container `OPENWEBUI_URL`, its HTTPS address as the browser reaches it (and, optionally, `LLM_ALLOWED_MODELS`, comma-separated). On Open WebUI, set `CORS_ALLOW_ORIGIN` to the ADO server's origin, for example `https://tfs.company.local` (exact, no path), plus the standalone page's origin if it is used.
- **SharePoint/OneDrive:** a pasted Graph Explorer token goes from the page to Graph directly. `SHAREPOINT=off` hides the source where the network does not reach SharePoint Online; not set, it is on when a relay is set.
- **Before production, on the real server:** probe check 1 must show the hub's origin is the ADO server, not `null` (V-001); allowing `null` in CORS would be unsafe. Check the extension's response headers for a `Content-Security-Policy` that limits `connect-src` (V-012). Then run check 4 directly against Open WebUI, and check 3 with a pasted token.
- **One package:** `npm run build` fails if the built app would load anything from outside the package, or names a host not on the reviewed list (`web/scripts/check-bundle.mjs`).
- If a server is ever needed in production again, serve it as a path on an existing HTTPS host (for example DocGen's ingress), not under a new DNS name.

## AI (DEC-083, DEC-090)

When an Open WebUI address is set (`OPENWEBUI_URL` on the web container, called directly; or, standalone only, the relay's `OPENWEBUI_BASE_URL`), the first sign-in asks to **Set up AI**:

1. Paste your Open WebUI key. The dialog links straight to Open WebUI: your name › Settings › Account › API keys. Directly, the link is `OPENWEBUI_URL`; through the relay it is the relay's `OPENWEBUI_PUBLIC_URL`, or `OPENWEBUI_BASE_URL` when that is not set.
2. Check it.
3. Pick the default model.

The key and model are stored encrypted in that browser until Open WebUI stops accepting the key, or you remove it in **AI settings**: the account menu, or the title row inside ADO. From then on, a customer file with a new layout is read by AI automatically. You confirm the result, or Undo it. Only the header rows and 10 sample rows are sent.

## The customer file from SharePoint or OneDrive (DEC-089)

In the Customer file step, choose **SharePoint / OneDrive**, paste the file's link, and give access in one of two ways:

- **Sign in with Microsoft**, once the relay has its Entra app: set `ENTRA_TENANT_ID`, `ENTRA_CLIENT_ID` and `ENTRA_CLIENT_SECRET`. The app needs the delegated `Files.Read.All` permission with admin consent, and the redirect URI `<RELAY_PUBLIC_URL>/auth/callback`.
- **A Graph Explorer token**, which needs no app registration:
  1. Open [Graph Explorer](https://developer.microsoft.com/en-us/graph/graph-explorer) (the page links to it) and sign in.
  2. Under "Modify permissions", consent to `Files.Read.All`.
  3. Copy the token from "Access token" and paste it into the page.

  It lasts about an hour and is kept only in that browser tab.

With a pasted token the page reads the latest version from Graph itself (DEC-097); with a Microsoft sign-in, the relay does. The link is saved with the project's setup, the token never is.

## Release and production install (DEC-064, DEC-099: as the hierarchy viewer and DocGen)

The code lives at `github.com/elisradevops/ado-vcrm-sync` (private).

**CI** (`.github/workflows/ci.yml`), on every pull request to `main`:

| Check | What it does |
|---|---|
| `🔨 build, lint & test` | Tests (shared, relay, web), lint, build (with the bundle check), then the VSIX packaged as a dry run and attached to the run (`vsix-preview`) |
| `🧪 e2e` | The Playwright e2e against the stub ADO, the relay and the built web app (`sh tools/e2e/ci-run.sh`, which also runs locally); screenshots attached (`e2e-results`) |
| `🚀 publish` | The three images built, not pushed. The required check of this name resolves on pull requests too, as in the siblings |

**Release** (`.github/workflows/release.yml`), on every push to `main`: a version bump in a `[skip ci]` commit and the release VSIX attached to the run (job `🔖 version`), then the three images built in parallel (jobs `🚀 publish (…)`), tagged `<version>` and `latest`. It does not test again: pull requests run every check, and `main` is protected. The image build stages run natively, with only the last stage per architecture, and Docker layers are cached:

| Image | Purpose |
|---|---|
| `elisradevops/vcrm-sync-web` | The standalone web app (nginx). Writes `config.js` from `RELAY_URL`, `ADO_URL`, `OPENWEBUI_URL`, `LLM_ALLOWED_MODELS` and `SHAREPOINT` at start, and a CSP that allows only those |
| `elisradevops/vcrm-sync-relay` | The relay (standalone only) |
| `elisradevops/vcrm-sync-vsix-builder` | Makes the VSIX: carries the web build and the release version |

The repository secrets are `DOCKERHUB_USERNAME`, `DOCKERHUB_TOKEN` and `ELISRADEVOPS_ACCESS_TOKEN` (for the version-bump commit; it must be allowed to push to `main`).

**Production VSIX: one step.** It carries production's settings in `config.js` (DEC-097); no relay is needed:

```
docker run --rm -e OPENWEBUI_URL=https://<open-webui> [-e LLM_ALLOWED_MODELS=a,b] [-e SHAREPOINT=off] \
  -v "$PWD/out:/out" elisradevops/vcrm-sync-vsix-builder:<version>
```

Install the VSIX from `out/`. Its version is the release's; `-e VERSION=1.2.3` sets another, and `-e VERSION=` a date-based one (`YYYY.MMDD.HHMM`, UTC). Without `OPENWEBUI_URL` the builder notes that the VSIX has no AI; with an `http://` address it warns that an HTTPS ADO Server blocks it.

## Create the VSIX

Both routes run the same script and give the same package.

**Without Docker** (Node 22; Windows included):

```bash
npm ci
OPENWEBUI_URL=https://<open-webui> npm run vsix -- --version 1.2.3
```

**With Docker:**

```bash
docker build -f web/deploy/vsix/dockerfile.vsix-builder -t vcrm-vsix-builder .
docker run --rm -e OPENWEBUI_URL=https://<open-webui> -e VERSION=1.2.3 -v "$PWD/out:/out" vcrm-vsix-builder
```

**From Azure DevOps Server:** run `azure-pipelines-vsix.yml` by hand and download the `vsix` artifact.

`OPENWEBUI_URL` adds the AI features; `LLM_ALLOWED_MODELS` and `SHAREPOINT` are optional. Run these from the repo root; the package is in `web/ado-extension/out/` or `out/`. Without a version, a date based one is used (`YYYY.MMDD.HHMM`, UTC). An update must have a **higher** version than the installed extension, so if the installed one is date based, stay with dates. In PowerShell, set the setting first with `$env:NAME = "value"`. `vsix-build-info.txt`, next to the package, records what went into it.

## Running the Phase 0 probe

1. **Relay (only for the relay checks; DEC-097: checks 3 and 4 also run directly, with no relay).** Deploy it with an HTTPS URL. Set `RELAY_ALLOWED_OPENERS` to the ADO Server origin, for example `https://tfs.company.local`, and set `OPENWEBUI_BASE_URL` (check 4).
   - If the iframe sends the origin `null`, check 1 shows it. Set `RELAY_ALLOW_NULL_OPENER=true` in that case.
   - No Entra registration is needed for version 1.
2. **Extension.** Install the VSIX in a test collection. The hub appears under **Boards → VCRM Sync**.
3. **Probe.** Open the hub, enter the relay URL, and run the checks. Checks marked **Future** (2, 3 and 7) belong to features moved out of version 1 and can be skipped.
   - Check 9 needs a saved query: one of each type (flat, tree, direct links) if possible, including one with the Customer ID field as a column.
   - Check 11 uses the columns from check 9.
   - Check 10 asks you to confirm that the test file arrived.
   - Check 6 accepts an optional test work item ID. The Removed check uses `validateOnly`, so nothing is saved.
4. **Report.** Click **Copy report** and fill in `docs/phase0-adr.md` from it.
5. **Prod.** Run checks 4, 6, 9, 10 and 11 once more on the production server before P1 is closed.

Out of ADO (`npm run dev -w web`), the page runs in standalone mode with a collection URL, a project and a PAT. That mode is useful for checks 6–8. Check 5 runs only inside ADO.

## Updating TFS (DEC-084, DEC-100)

The only write path. The PM confirms; the confirmation first asks ADO to check each update without saving it (`validateOnly=true`), then lists what will be updated and what would fail, and only the items that passed are written, one JSON Patch each, with `test /rev` and a history note. Fields ADO would refuse by their metadata (read-only, required and empty, too long, not a number or date) are left out with their reason; rows with exceptions are never written. Values TFS lacks are marked for the ALM team on screen and in the report's "Values to fix (ALM)" sheet. In the stub, `POST /_stub/rules`, `POST /_stub/field-flags` and `GET /_stub/patches` play ADO's rules and show what was sent.

## Rules this code keeps

- No field is hard-coded. Field kinds, allowed values, cascades and the write format all come from ADO metadata (`shared/src/fieldDomain.ts`).
- ADO reads and writes run in the browser with the user's own identity. The relay never calls ADO.
- The relay doesn't store anything. Open WebUI keys and tokens are never logged.
