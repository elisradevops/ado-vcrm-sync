# G-046: The app version in a footer

| Field | Value |
|---|---|
| Deliverable | A slim footer at the bottom of every page, standalone and inside ADO: `VCRM Sync <version> · build <commit> · <date>` (owner's pick, 2026-12-08, from the ASCII mockup: "Version and build"). The version is the root `package.json`'s, which the release bumps before the images build; the build is the commit (CI and the Docker builds pass it, local builds read git, else "dev"); the date is the build's, UTC. It sits after the page's scroll area in the full-height workspace, so it never scrolls away or covers content; the build ID is selectable for support. The sign-in page shows the same line under its card, and the Help guide ends with it. |
| Date | 2026-12-08 |
| Direction | DEC-099 (versions come from the release); DESIGN.md muted text and rules; DEC-094 inside ADO |
| Files | `web/vite.config.ts` (`define`), `web/src/appInfo.ts` (+ test), `web/src/workspace/AppFooter.tsx`, `WorkspaceApp.tsx`, `workspace.css`, `web/src/StandaloneSignIn.tsx`, `web/src/help/Help.tsx`; `APP_COMMIT` build arg in `web/Dockerfile` and the VSIX builder; e2e |
| Evidence | `evidence/G-046/footer.png`; `e2e.txt` (the run through `tools/e2e/ci-run.sh`, as CI runs it) |
| **Result** | **PASS** |

## Checks

| Check | Result |
|---|---|
| e2e | 269/269 PASS (was 259). New: the footer on the sign-in page and on setup names this version (from `package.json`) and a 7-character build; on the results it sits below the content, on screen, with no page overflow, in light and dark, standalone and inside ADO, at 1,440 and 1,024 px; axe 0 violations on those four results pages |
| Unit tests | web 193 (new: the line with version, build and date; "dev" without a commit; this build carries the root `package.json`'s version) |
| Docker builds | The web image and the VSIX builder carry the commit passed as `APP_COMMIT` (seen in the built bundle) |
| Lint, type check, build | 0 errors, 0 warnings; build passes with the bundle check |

## Not settled by this gate

- The extension version a production VSIX run sets with `-e VERSION=` can differ from the app version the footer shows; the release keeps them equal by default.
