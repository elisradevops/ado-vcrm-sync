# UI/UX gate: anti-slop (DEC-021)

anti-slop is the mandatory quality gate for every piece of UI, interaction and user-facing copy in VCRM Sync.
- **Rules:** vendored and pinned in `.claude/skills/` (v4.0.2; see `VENDOR.md`).
- **Mode:** during.

## What the gate applies to

Each of these counts as a **UI deliverable** and ends with its own gate report:
- Wireframes and interaction specs that show UI, including mockups and HTML pages.
- Prototypes for choosing the UI library (PF-07, DEC-P08).
- Every product UI increment.
- User-facing copy: labels, messages, empty and error states, report column names and exported text.

These are **not** in scope:
- Backend and relay code.
- `shared/` domain logic.
- Tests.
- Docs that aren't UI.

Code comments in UI code fall under the `antislop-code` skill.

## Entry conditions (before any UI work)

1. **Direction (R-37).** [DESIGN.md](DESIGN.md) is loaded. While its required fields are open, any UI is a **draft without direction**:
   - it uses the honest default dials, ENERGY 1 / RHYTHM 1 / MOTION 1;
   - it is labeled as a draft;
   - it can't be delivered.

   A draft may still be shown for discussion.
2. **Design Read.** Declare one line before generating: `Reading this as: <screen kind> for <audience>, in a <visual language> style, dial ENERGY n / RHYTHM n / MOTION n.`
3. **Assets (R-23).** Ask before creating any logo, icon set, illustration, statistic or navigation structure. Otherwise use an honest placeholder.
4. **Product rules apply alongside anti-slop:**
   - PF-01: a workspace, not a wizard.
   - PF-02: a virtualized table plus a persistent inspector.
   - PF-04: show run integrity.
   - PF-05: nothing persisted.
   - DEC-P05 (bidi), if approved.

## Delivery Gate (exit condition)

Run it **before** handing anything over. Use [gates/TEMPLATE.md](gates/TEMPLATE.md) and save the report as `gates/G-nnn-<short-name>.md`.

- **All four blocks** of the core skill's Delivery Gate: Hard Gate, Purpose-Gate, Liveliness, Craftsmanship & Quality Locks.
- **Every PASS cites concrete evidence**, for example:
  - the contrast checker's output;
  - a recorded click-through of every control (R-35);
  - the names of keyboard-path tests;
  - screenshots of both themes.

  A PASS with no evidence counts as a FAIL.
- **Any FAIL means the deliverable isn't delivered.** Fix it, run the gate again, save a new report.
- **Mark N/A items with their reason**, citing DEC-024. Never leave an item blank.

### How the project applies specific rules

| Rule | Project decision |
|---|---|
| R-03 Mobile responsiveness | DEC-022: check at the **minimum supported width** (Q-017) and above: no horizontal page overflow, no text escaping its container. Phones are out of scope. Wide tables scroll inside their own container. |
| R-30 Do not clone | DEC-023: deriving colors from the ADO host theme variables is allowed. The identity motif, accent and typography must be our own. |
| R-15, R-18, R-28, hero/landing parts of R-05 | DEC-024: N/A with the reason "internal reconciliation tool, not a marketing page". The remaining parts of R-05 (template layouts, uniform rhythm) still apply. |
| R-02 Em dashes | DEC-025: forbidden in all UI text, including exported report text. Documentation follows the rule's carve-out. |
| R-21, R-34 Dark mode, both themes | Both themes must work. Extension: the theme follows the ADO host (DEC-P04, V-003). Standalone: a light/dark toggle. Gate evidence: screenshots of both themes. |
| R-25 Contrast | Check every color pair: `python3 .claude/skills/antislop-human/contrast-check.py <fg> <bg>`. Includes status and diff colors in both themes. |
| R-27 UI states | For this product, that means empty, loading (including the 10–90 s AI wait if AI stays in, PF-06), error, **incomplete run (PF-04)** and **partial retrieval**. |
| R-32 Keyboard | Covers the matrix and inspector keyboard model (PF-02). A visible focus state. Escape closes any in-frame overlay. |

## Automated checks (planned with CI, DEC-P09)

The mechanical items are checked by automation. The full report is still written by hand or by the agent.

| Check | Covers |
|---|---|
| A grep over UI strings and translations for `—` | R-02 / DEC-025 |
| axe-core in Playwright, in light and dark themes | R-25 (partly), R-39 |
| Keyboard-path Playwright tests (Tab, Enter, Escape, arrow keys in the matrix) | R-32 |
| Playwright at the minimum width (Q-017): no horizontal scroll | R-03 / DEC-022 |
| Click-through recording of every control | R-35 |

## Roles

- **Gate run:** whoever builds the deliverable (the agent or a developer) runs the gate and writes the report.
- **Delivery:** the owner reviews the report and the deliverable. Only a report with no FAIL can be accepted.
- **Rule conflicts (R-37 procedure):** if DESIGN.md or the owner asks for a named slop pattern, name the element and the rule it conflicts with, then ask. Record the answer as a decision (`DEC-nnn`).
