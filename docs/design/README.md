# VCRM Sync: product design area

This folder holds documentation only. It records what has been decided, what is still open, what could go wrong, and what still has to be checked on a real server, so that design work starts from an agreed baseline.

| File | Holds | IDs |
|---|---|---|
| [decisions.md](decisions.md) | The decision register: approved, proposed, rejected and superseded decisions | `PF-nn` (approved product foundation), `DEC-nnn` |
| [open-questions.md](open-questions.md) | Decisions deliberately left open, and questions without an answer | `Q-nnn` |
| [risks.md](risks.md) | The technical and product risk register | `R-nnn` |
| [runtime-verification.md](runtime-verification.md) | The platform checklist for the real ADO Server 2022.1 | `V-nnn` |
| [v1-scope.md](v1-scope.md) | The Version 1 scope baseline and the conceptual product model | — |
| [DESIGN.md](DESIGN.md) | Visual and interaction direction for anti-slop (R-37): Design Read, dials, identity. **Open fields still to fill** | — |
| [comparison-rules.md](comparison-rules.md) | When values count as the same: rules N-1 to N-9 with examples (DEC-044) | `N-n` |
| [ui-gate.md](ui-gate.md) | The mandatory UI/UX gate process (anti-slop, DEC-021) | — |
| [gates/](gates/README.md) | Saved Delivery Gate reports, one per UI deliverable, plus the report template | `G-nnn` |

Related documents outside this folder:
- [../requirements.md](../requirements.md): stakeholder requirements (`ADO-`, `CUS-`, `DIC-`, `EXC-`, `CMP-`, `OUT-`, `DEP-`, `FUT-`).
- [../phase0-audit.md](../phase0-audit.md): the Phase 0 audit. It is kept as written, and its recommendations are not decisions.
- [../STATUS.md](../STATUS.md): the one-page status, which points to the IDs here.
- [../phase0-adr.md](../phase0-adr.md): where results from the runtime checks are recorded.

**Two "R" numbering schemes:** `R-nnn` (three digits, e.g. R-001) are this project's **risks**. `R-nn` (two digits, e.g. R-25) are **anti-slop rules** from the vendored skill. `C-1`–`C-5` are anti-slop's craftsmanship principles.

## How entries are classified

Every entry carries one of these labels, so approved and proposed items never blur.

| Label | Meaning |
|---|---|
| **Approved, stakeholder** | Approved by the stakeholders. Requirement IDs, or `PF-nn` in the decision register. |
| **Approved, owner** | Decided by the project owner during planning (technical or process). |
| **Verified fact** | Shown by official source code or documentation, or measured locally. The source is always named. Nothing is verified on a real ADO Server 2022.1 yet. |
| **Proposed** | A recommendation (often from the audit). **Not approved.** |
| **Rejected** | Considered and turned down. The reason is recorded so it isn't reopened by accident. |
| **Superseded** | Replaced by a later decision. The later ID is named. |
| **Open** | Deliberately undecided. It is tracked in [open-questions.md](open-questions.md). |

## Rules

- IDs never change and are never reused. A changed decision gets a new entry, and the old one is marked Superseded.
- A proposed decision becomes approved only through an explicit stakeholder or owner approval, recorded with its date.
- These files describe intent. They never authorise implementation on their own; each piece of work still goes through a checkpoint.
