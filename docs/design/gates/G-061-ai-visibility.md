# G-061: The AI features, easier to notice (owner, 2026-12-22)

| Field | Value |
|---|---|
| Deliverable | `study/AiReadTag.tsx` (the file summary says AI read the layout), `study/AiChip.tsx` (a tooltip), `study/AiSettingsDialog.tsx` (a link to the guide's AI topic), `study/AiStudyPanel.tsx` (`onApplied`, and the idle offer for a saved layout as a quiet AI card), `workspace/CodeReview.tsx` (the offer where cells need reading, while AI is not set up), `WorkspaceApp.tsx` (the wiring), `workspace.css`. Small additions to existing screens from a UX review and a verified second pass (the plan is DEC-112); no new mockup. |
| Date | 2026-12-22 |
| Themes, widths | light, standalone, 1,440 px (the layout is unchanged from the screens already gated) |
| Evidence | `evidence/G-061/`: `ai-file-summary-tag.png`, `ai-cells-offer.png`, `ai-idle-card.png`, `e2e-click-through.txt` |
| **Result** | **PASS** |

## What was checked
| Check | Result |
|---|---|
| After AI reads a layout the file summary shows "read by AI (fixture-good) · N pairs applied"; Undo removes it | PASS |
| The chip has a tooltip that says what AI does, in every AI state | PASS (unit) and in the browser |
| The AI dialog's link closes it and opens the guide at "How AI helps, and what it sees" | PASS |
| Without AI, cells that need reading show the offer, which opens the Set up AI dialog; with AI set up the offer is not shown and the Ask AI button is | PASS |
| For a saved layout the offer is an AI card with the button inside the "How we read the file" card | seen in a screenshot (not in a numbered check) |
| Unit tests (web 320), lint 0 errors, build; the earlier browser checks | PASS |

## Not checked
Real Open WebUI models; the real ADO hub; whether it actually helps people find the features (no user test; the owner's report is the only evidence).
