# Vendored skills: anti-slop

| Field | Value |
|---|---|
| Source | https://github.com/miqdadbadjuber/anti-slop |
| Version | 4.0.2 |
| Commit | `80ff9f6b59470c45bc1766d00e32c941449c97b8` (2026-12-04) |
| Vendored | 2026-12-06 |
| License | MIT (`antislop/LICENSE`); `antislop-ui` and `antislop-human` also carry `LICENSE-web-quality-skills` |
| Integrity | `sha256(antislop/SKILL.md)` = `9acf5027ac34a5d1ba3e863210e7bf8f6197aa4be4bbf16f849644bcdd2f9eae` |

**Skills taken:** `antislop` (core), `antislop-ui`, `antislop-human`, `antislop-copywriting`, `antislop-layoutmobile`, `antislop-code`.

**Not taken:**
- `antislop-pixel`: it copies existing sites and uses web fetch, which we don't need.
- The plugin manifests and the contrast MCP server. The same checker runs as a plain script: `python3 .claude/skills/antislop-human/contrast-check.py <fg> <bg>`. It makes no network calls (it imports only `os`, `re`, `sys`).

**Why vendored and pinned:** anti-slop is the mandatory UI/UX gate for this project (decision DEC-021). Everyone on the repo must apply the same rule set, and every update must be a reviewed change.

**Updating:**
1. Read the upstream changes since the pinned commit.
2. Re-copy the six folders at the new commit.
3. Update this file (commit, version, date, hash).
4. Record what changed for the gate in `docs/design/ui-gate.md`.

Don't edit the vendored files by hand. Project-specific decisions about the rules live in `docs/design/decisions.md` (DEC-021–DEC-025), not here.
