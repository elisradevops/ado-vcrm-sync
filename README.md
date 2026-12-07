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

Then open http://localhost:8080 and sign in with:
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

## AI (DEC-083, DEC-090)

When the relay has an Open WebUI address (`OPENWEBUI_BASE_URL`), the first sign-in asks to **Set up AI**:

1. Paste your Open WebUI key. The dialog links straight to Open WebUI: your name › Settings › Account › API keys. The link uses the relay's `OPENWEBUI_PUBLIC_URL`, the address people open Open WebUI at, or `OPENWEBUI_BASE_URL` when that is not set. Set it when the relay reaches Open WebUI by an internal name (Docker `host.docker.internal`, a cluster service).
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

The relay reads the latest version of the file with that token; the link is saved with the project's setup, the token never is.

## Release and production install (DEC-064, as DocGen)

**CI.** Every pull request to `main` runs the tests, lint and build (`.github/workflows/ci.yml`). It then pushes test images tagged `<version>-main-<sha>`.

**Release.** Every push to `main` runs the same checks and bumps the version in a `[skip ci]` commit (`.github/workflows/release.yml`). It then pushes three images, tagged `<version>` and `latest`:

| Image | Purpose |
|---|---|
| `elisradevops/vcrm-sync-web` | The web app (nginx). Writes `config.js` from `RELAY_URL` and `ADO_URL` at start |
| `elisradevops/vcrm-sync-relay` | The relay |
| `elisradevops/vcrm-sync-vsix-builder` | Packages a VSIX from production's own web files |

The repository secrets are `DOCKERHUB_USERNAME`, `DOCKERHUB_TOKEN` and `ELISRADEVOPS_ACCESS_TOKEN` (for the version-bump commit).

**Production VSIX.** Production builds its own VSIX, so it carries production's relay URL:
1. Run the web image with `RELAY_URL` set to production's relay.
2. Run `sh web/deploy/vsix/build-extension-from-container.sh <web-container> [out-dir] [builder-image]`. It copies the web files out of the container and packages them with the builder image.
3. Install the VSIX from the output folder. Its version is the build time (`YYYY.MMDD.HHMM`, UTC), so each build installs over the last one.

The builder refuses web files that have no `RELAY_URL` in `config.js`.

## Running the Phase 0 probe

1. **Relay.** Deploy it with an HTTPS URL. Set `RELAY_ALLOWED_OPENERS` to the ADO Server origin, for example `https://tfs.company.local`, and set `OPENWEBUI_BASE_URL` (check 4).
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

## Rules this code keeps

- No field is hard-coded. Field kinds, allowed values, cascades and the write format all come from ADO metadata (`shared/src/fieldDomain.ts`).
- ADO reads and writes run in the browser with the user's own identity. The relay never calls ADO.
- The relay doesn't store anything. Open WebUI keys and tokens are never logged.
