# ado-vcrm-sync: guidance for AI agents

Read first: `docs/STATUS.md` (current status) and `docs/design/README.md` (decisions, questions, risks, scope).

## UI/UX gate: anti-slop is mandatory (DEC-021)

- **Mode:** this project uses **antislop mode: during** for all UI, web, copy and UI-comment work (an owner decision, 2026-12-06). Don't ask the mode question in this repository.
- **The rules:** the vendored skills in `.claude/skills/` (pinned; see `.claude/skills/VENDOR.md`).
- **Before any UI work:** load the direction from `docs/design/DESIGN.md` (R-37). While it still has open fields, any UI is a **draft without direction** (dials ENERGY 1 / RHYTHM 1 / MOTION 1) and can't be delivered.
- **Every UI deliverable ends with the Delivery Gate report**, saved under `docs/design/gates/`. A report containing a FAIL is not delivered.
- **The project's decisions about specific rules** (DEC-022–DEC-025: minimum width, following the ADO host theme, marketing rules marked N/A, em dashes in UI text only) are recorded in `docs/design/decisions.md`. Apply them exactly; the process is in `docs/design/ui-gate.md`.

## Working rules

- Work in checkpoints: a short plan before each step, then evidence after it. Don't chain steps.
- Writes to ADO only through the update flow of DEC-084: user-confirmed, checked against the compared revision, reported per item. No other write paths (DEC-001 otherwise stands).
- No hard-coded fields (DEC-011). Comparison integrity first (PF-04).
