# G-053: Error handling, component fixes and interaction feedback, re-run (supersedes G-052)

| Field | Value |
|---|---|
| Why a re-run | G-052 was run against the core skill only. Reading the five vendored sub-skills found misses that G-052 had passed: R-39's base cursor layer (no pointer on `label[for]` and checkboxes, no not-allowed on disabled inputs), new comments of two and three lines and a decorative `/* ---- … ---- */` banner (antislop-code), and actorless passives in three new messages (antislop-copywriting). The owner's review also named open gaps: unit tests for the reread and dictionary rules, the unreadable-file error away from the file name, the beam not replaying on every run, no visible focus after a keyboard Compare, and the in-ADO look unchecked. All are fixed below; G-052's PASS no longer stands on its own. |
| Deliverable | Product increment on top of PR #4 (`a09dcd0`), uncommitted. **Pass 1**, the error review: VCRM-E01 an unconfirmed write, E02 a failed reread after a confirmed write, E03 a failed dictionary save, E04 an incomplete run's wording and retry. **Pass 2**, the component review: VCD-01 to VCD-08 (VCD-07 built as DEC-101 after mockup M13, G-050) and PR #4's ledger residual. **Pass 3**, interaction feedback (DEC-102, mockup M14 B, G-051): the steady confirmation and lively result, the dictionary's edit marks, the shown count, the file's state, Copied and the export's scope. Files: `web/src/update/updateTfs.ts`, `web/src/workspace/{WorkspaceApp,Ledger,DictionaryDrawer,marks}.tsx`, `web/src/workspace/workspace.css`, `web/src/help/{Help,topics}.tsx`, `web/src/StandaloneSignIn.tsx`; tests in `web/src/update/updateTfs.test.ts`, `web/src/update/runOutcome.test.ts` (with the extracted rules in `web/src/update/runOutcome.ts`), `web/src/workspace/model.test.ts` (`dictUnsaved`), `tools/e2e/workspace-fixture.cjs`, test controls in `tools/stub-ado/server.mjs` (`POST /_stub/faults`). |
| Date | 2026-12-09 |
| anti-slop version | 4.0.2 (`80ff9f6`) |
| Mode | during |
| Direction | DESIGN.md complete; DEC-073 dials; DEC-084/DEC-100 the update flow; DEC-087 the dictionary; DEC-035 (revised) results open on All; DEC-069 exact Customer IDs; DEC-101 the sign-in; DEC-102 the feedback |
| Design Read | Reading this as: a dense reconciliation workspace for internal engineering PMs, in a distinct-instrument style with its own character inside Azure DevOps, dial ENERGY 4 / RHYTHM 2 / MOTION 3. |
| Themes checked | light and dark (standalone follows the OS; the toggle) |
| Widths checked | 1,440 and 1,024 px at 100% and 200% **actual Chromium zoom** (an extension calling `chrome.tabs.setZoom`; 200% gives 720 and 512 CSS px), on the production build |
| Evidence | `evidence/G-053/` (after the fixes): `after/` screenshots, in-ADO included (`gaps-in-ado-light.png`, `-dark.png`); `zoom/` every new state at 1,024 px 200% dark and 1,440 px 100% light, with `zoom-states.txt` (65 checks: 8 states × 8 combinations, and page errors); `component-measure-after.jsonl` (VCD-01 to 08 and the ledger, 8 combinations each); `click-through.webm` and `click-through.txt` (25 controls); `e2e-run.txt` (448 checks). The before evidence is in `evidence/G-052/before/` and `evidence/G-052/component-measure-before.jsonl`. |
| **Result** | **PASS** |

## What was checked first

The error review ran on source identical to `a09dcd0` (a file-by-file diff of `web/src`, `shared/src`, `relay`, `tools/stub-ado`); the component review on `9c61bac`, whose differences touch no layout file. Every finding reproduced on the current checkout before any change: Pass 1 by the new e2e cases (`before/e01-…`, `e02-…`, `e04-…`; E03's first run stopped at its own failure, so its before image is the review's), Pass 2 by the zoom harness (`component-measure-before.jsonl`). None was already resolved.

## Outcome per finding

| Finding | Before | After (evidence) |
|---|---|---|
| VCRM-E01 unconfirmed write | "0 updated, 1 not updated"; row and inspector "Not updated" | "0 work items updated, 1 unconfirmed"; row **Unconfirmed**; inspector "TFS now: revision 8, Matches" on its own line; nothing sent again. Browser 504, stub saved once, 1 real PATCH (e2e VCRM-E01 ×7) |
| VCRM-E02 reread failed | "could not be read again" beside "TFS was read again"; Update enabled | "1 work item updated. The results could not be refreshed, so they show TFS from before the update" with **Read TFS again**; Update off ("Read TFS again to update") until a fresh read; one real PATCH (e2e VCRM-E02 ×9) |
| VCRM-E03 dictionary save | Save and Discard off; reopened "All changes saved" | "1 change not saved. Azure DevOps could not be reached…", ADO's message behind Details; Save and Discard on; kept across reopening; retry saved; project kept Qualification until then (e2e VCRM-E03 ×7) |
| VCRM-E04 incomplete run | "Not in TFS"; no retry | **Not verified in TFS**; **Retry TFS read** reads and compares with the same file (29 rows); Excel still "Incomplete"; no PATCH; focus to the results heading (e2e VCRM-E04 ×8) |
| VCD-01 column pairing | selects 27 px at 200%; Setup 86 px sideways | selects ≥ 163 px everywhere (244 at 1,024/200%); example and provenance fold under the field; no overflow |
| VCD-02 Setup bar | labels spill at 200% | status on its own line; each button whole |
| VCD-03 tooltips | 111 px clipped; vanish under the pointer | 0 px clipped; stay open under the pointer; Escape hides them wherever the focus is; keyboard focus shows them |
| VCD-04 compact scope | "Export", "Update 1 in TFS…" | "Export 1 shown", "Update 1 shown…"; the file holds 1 row |
| VCD-05 source names | truncated, hover only | wrap, in full, for mouse and keyboard |
| VCD-06 search | placeholder only, 4.49:1 / 4.09:1 | "ID or title" beside the box, kept while typing; named "Search ID or title"; 5.65:1 / 8.45:1 |
| VCD-07 sign-in | white in dark, Roboto, MUI fields | DEC-101: product bar, Connect › Project trail, Manrope, the theme's surfaces, workspace controls and focus; page background follows the theme |
| VCD-08 Help legend | 0 of 5 shapes | 5 of 5, the workspace's `StatusPill` |
| Ledger residual (PR #4) | last cell 149 to 246 px past the highlight | 0 px; ID pinned; 2 px focus ring intact |
| PR #4 tooltip residual | clipped at 200% | covered by VCD-03 |
| Feedback: TFS updates | | heading and buttons hold still while checking (≤ 1 px); groups reveal (fx-in); confirmed result: mark pops (fx-pop), counts run up (Count), sentence read once; unconfirmed and refresh failure keep their own words |
| Feedback: dictionary | | edited cell marked 1.2 s with the select keeping focus; **Unsaved** until saved; Undo in Remove's place and width with the focus; saved confirmed in the footer |
| Feedback: filters and search | | "5 of 31 shown" at once, matching Export and Update; focus stays; typing never replays the emphasis; announced once typing pauses |
| Feedback: file and Compare | | the state beside the name: Reading workbook, Layout ready, Needs review, and for a file that cannot be read its name with **Not read** and the error, in the drop area and in the collapsed step (that view showed no error before); the beam grows in on every run, retries included; focus to the results heading after Compare, with the focus ring on the summary after a keyboard Compare (none after a mouse click) |
| Feedback: copy and export | | a check named "Copied" for 1.5 s; a refused copy in words; "Exported 1 shown requirement · …" |

## Block 1: Hard Gate

| Rule | Result | Evidence |
|---|---|---|
| R-02 Em dashes in UI text (DEC-025) | PASS | `git diff -U0 -- web/src \| grep "^+" \| grep -c "—"`: 0 |
| R-03 Overflow at and above the minimum width (DEC-022) | PASS | Phones and the 44 px tap target are out of scope (DEC-022: 1,024 px minimum, desktop). `zoom-states.txt` 64 of 64 (no overflow, no label spilling or off screen, 8 combinations per state); `component-measure-after.jsonl` page and Setup overflow 0 in all 8 |
| R-17 Statistics without a source | PASS | Counts are the comparison's own (`N of M shown`, update counts from TFS's answers) |
| R-18 Fictional testimonials | N/A | DEC-024 |
| R-23 Assets created without confirmation | PASS | Existing Fluent icons only |
| R-24 Navigation to things that don't exist | PASS | None added |
| R-25 Contrast | PASS | Inside ADO (approximation, e2e "Gap 6"), the new texts measured in the page: light 5.94 to 16.39:1, dark 8.00 to 14.36:1 (file state, shown count, search label, update results, dictionary failure and saved). Standalone, contrast-check.py: search label `#60646c` 5.65:1 on its background (light), `#b0b4ba` 8.45:1 (dark), hints in the placeholder colour 5.79:1 / 9.06:1; "Needs review" `#4f3422` on `#f9f9fb` 10.81:1, on `#fcfcfd` 11.09:1, `#ffca16` on `#18191b` 11.49:1, on `#111113` 12.32:1; "Unsaved" `#4f3422` on `#fff7c2` 10.47:1, `#ffca16` on `#302008` 10.26:1; success marks `#193b2d` 11.71:1 / 12.01:1, `#3dd68c` 9.38:1 / 10.06:1; count emphasis `#1b458f` 8.93:1, `#768fbc` 5.77:1; sign-in error 10.47:1 / 10.26:1; axe 0 violations on every new screen (e2e `R-39/R-25 axe …`) |
| R-26 Controls that do nothing | PASS | `click-through.txt`: 25 controls, each with its effect |
| R-27 Missing states | PASS | Error: E01–E04 and their recoveries; loading: checking, writing, reading again, Saving…, Reading workbook, Connecting…; empty: All changes saved, no Differs left; incomplete run and partial retrieval: E04 |
| R-32 Keyboard and visible focus | PASS | e2e: focus to the check's summary (G-049), to the results heading after Compare and after a retry; Undo keeps focus (Enter); filters and search keep focus; the edited select keeps focus; tooltips on focus and Escape; the project picker by keyboard (type, Enter); the pinned ledger row keeps its 2 px ring; Escape order kept (tooltip, list, then Help) |
| R-33 Patching via scripts | PASS | Source edits only; generated `palette.css` untouched |
| R-34 A theme that breaks | PASS | Every state in both themes (`zoom/`, e2e both schemes) |
| R-35 Not run, or no recorded click-through | PASS | `npm run build` (with the bundle check) and `tools/e2e/ci-run.sh` on the production build; `click-through.webm` and `click-through.txt` recorded on the final build, 25 of 25 |
| R-36 Fabricated claims | PASS | Write outcomes say only what TFS answered: Unconfirmed never claims a failure or a success |
| R-37 Without direction | PASS | DESIGN.md complete |
| R-38 Fabricated, realistic-looking content | PASS | Fake ADO with the Falcon fixture, test only |
| R-39 Accessible names, landmarks, reduced motion, zoom | PASS | Base cursor layer: pointer on `button, select, summary, .drop, label[for]`, checkboxes and radios; not-allowed on disabled buttons, selects and inputs (`workspace.css`, one rule). Every new field has a visible label (search "ID or title", the sign-in fields, Project). axe 0; live regions say each result once (the running counts are hidden from screen readers, the final sentence is read); reduced motion: no element animates or transitions (e2e "DEC-102 Reduced motion"); 200% actual zoom |
| R-40 Media dimensions, performance claims | PASS | No media; animations on opacity and transform except the 1.2 s cell tint |

## Block 2: Purpose-Gate

| Rule | Result | Reason / evidence |
|---|---|---|
| R-01 Gradients and glow | PASS | None added |
| R-04 Icons | PASS | Each new icon states something with words beside it: the warning on E01/E02/E04/E03, the check on a confirmed result, Copied, Layout ready |
| R-06 Typography | PASS | Manrope everywhere, sign-in included (DEC-080) |
| R-07 Background patterns | PASS | None |
| R-08 Button arrows | PASS | Connect only (the next step) |
| R-09 Badges | PASS | Unconfirmed (an outcome TFS did not confirm), Unsaved (edits the project does not have), Layout ready / Needs review (the file's state) |
| R-10 Glassmorphism | PASS | None |
| R-12 Shadow | PASS | The workspace's shadows only |
| R-13 Glow | PASS | None |
| R-14 Identical cards | PASS | None added |
| R-19 Animations | PASS | Each has one purpose (DEC-102, G-051): group reveal = what the check decided; pop and run-up = TFS confirmed it; cell tint = which pair changed; count emphasis = a filter click changed the scope; file state fade = the state arrived; Copied = the clipboard took it. 100 to 1,200 ms, existing tokens; rows never move; no idle motion |
| R-22 Illustrations | PASS | None |

## Block 3: Liveliness

| Item | Result | Evidence |
|---|---|---|
| Dials declared | PASS | Design Read above |
| The output matches the dials | PASS | MOTION 3 at its upper end where the owner picked it (DEC-102 B); ENERGY 4 unchanged |
| One focal point per screen | PASS | Results keep the summary; each notice carries one action |
| Whitespace is structural | PASS | Existing spacing; wrapped actions keep their gaps |
| One deliberate accent | PASS | The product blue; green only for a confirmed success |
| An identity motif | PASS | The two-sided beam acknowledges a run; the sign-in carries the product bar |
| Design Read declared before generating | PASS | Declared before the first edit (2026-12-09) |

## Block 4: Craftsmanship and Quality Locks

| Item | Result | Evidence |
|---|---|---|
| C-1 Intentionality | PASS | Each change cites its finding or decision in a code comment |
| C-2 Functional completeness | PASS | R-27 above |
| C-3 Content-driven composition | PASS | Messages carry the real counts, revisions, scope and the next step |
| C-4 Resilience | PASS | 8 display combinations, keyboard, reduced motion, failures injected at each boundary |
| C-5 Evidence over claims | PASS | Evidence folder above |
| R-05 Template layouts or uniform rhythm | PASS | No new layouts beyond the sign-in card (DEC-101) |
| R-11 Radius variation | PASS | The two workspace radii |
| R-15 Generic CTAs | N/A | DEC-024 (Read TFS again, Retry TFS read, Export 1 shown say what happens) |
| R-16 Buzzwords | PASS | None |
| R-20 Still generic if the name were swapped | PASS | Copy names TFS, revisions, the dictionary and the query |
| R-21 Dark mode | PASS | Sign-in now follows it too (VCD-07) |
| R-29 Palette size | PASS | The generated palette only |
| R-30 A clone of a popular product | PASS | MUI's look removed from sign-in |
| R-31 Every major decision has a one-line reason | PASS | DEC-101, DEC-102, DEC-035 note; comments in code |

## Sub-skill checklists (vendored v4.0.2)

| Skill | Result | Evidence |
|---|---|---|
| antislop-copywriting | PASS | No buzzwords, fabricated facts, quotation-mark emphasis, caps, chatbot or keynote patterns in the new copy. Actors named where known: "TFS did not confirm the update, so it may or may not have saved it", "TFS could not be read again, so the results show it from before the update", "Azure DevOps did not save the setup". "Nothing was sent again" keeps the passive (the actor, the app itself, adds nothing). Plain verbs, real counts |
| antislop-code | PASS | Every new comment one line, stating a fact the code does not show (a decision ID, a constraint, a WCAG criterion); the decorative CSS banner replaced by a plain line. The stub's `/_stub/faults` contract keeps one line per control: an API contract, which the skill preserves |
| antislop-human | PASS | Contrast measured per pair (R-25 above), non-text contrast by the e2e icon check (3:1, light and dark, standalone and in ADO); focus ring on every control in both themes, and the summary ring after a keyboard Compare; keyboard paths (R-32); states perceivable in words (R-27); 200% zoom without clipping (`zoom-states.txt`); R-39 cursor layer; reduced motion |
| antislop-ui | PASS | No new decorative patterns: no glow, gradient, glass, emoji, decorative dots or stripes. The selected row's left bar is the existing selection mark (DEC-077), not decoration |
| antislop-layoutmobile | N/A | DEC-022: phones are out of scope; the minimum is 1,024 px and 200% zoom (512 CSS px), checked above |

## Fixes before delivery

Found by this gate's own checks (G-052 and this re-run) and fixed before the PASS:
- The confirmation's buttons moved 4 px between checking and the result. The first two fixes tried were wrong: the measurement was taken during the dialog's 340 ms entrance. They were reverted, and the check now waits for the entrance. With the reserved body, the buttons hold still (≤ 1 px).
- At 200% zoom, "Retry TFS read" broke inside its button, and then the warning icon sat alone on its own line. The notice now wraps with the button whole and the text beside its icon (`zoom-states.txt`, 65 of 65).
- Escape did not hide a tooltip shown by hover while focus was elsewhere (WCAG 1.4.13). Fixed in `Tip`.
- The search field's accessible name lacked a space ("SearchID or title"). Fixed.
- G-052's misses listed under "Why a re-run": the R-39 cursor layer, the comment length and banner, the three passives; and the owner's gaps: `runOutcome.ts` with 8 unit tests and `dictUnsaved` with 4 (unit tests 424 → 436), the failed file beside its name in both views (e2e "Gap 3" ×3), the beam on every run ("Gap 4"), the keyboard focus ring after Compare ("Gap 5" ×2), the in-ADO look ("Gap 6", light and dark, axe 0 on three states each).

## Small fixes before release (owner, 2026-12-09)

| Fix | Evidence |
|---|---|
| An incomplete run shows one notice: the warning names the unread work items, and the core's duplicate note is not repeated | e2e "One notice for an incomplete run, naming the work item" |
| A failed reread says "Azure DevOps did not answer (502)." instead of the long query message (the loader's wrapped error is unwrapped) | e2e "A failed reread says it in a few words" |
| The dictionary search shows "Code or TFS value" beside the box, named "Search Code or TFS value" (R-39 visible label), fitting the drawer at 200% | e2e "The dictionary search has a visible label…", "At 200% the dictionary search fits the drawer" |
| MUI and its global baseline load only with the probe page: the probe page carries its own theme and loads on demand; `main.tsx` no longer wraps the app; the forced `vendor-mui` chunk is gone, so React no longer ships inside it. Entry: index plus the ADO SDK chunk, about 1,094 KB instead of about 1,314 KB | e2e "MUI stays out of the app…", "The probe page still opens, loading MUI only then"; `after/probe-page-lazy.png`; build output |

Lint 0; 436 unit tests; 448 of 448 e2e checks on the production build; `zoom-states.txt` 65 of 65 after these fixes.

## Performance fixes (owner, 2026-12-09)

[performance-review-2026-12-09.md](../../performance-review-2026-12-09.md). One visible change: in the details panel, two long texts whose differing middle exceeds 4M table cells (about 1,000 words on each side) are marked changed as a whole instead of word by word (`wordDiff`, unit tests "long texts"); every other diff reads as before. No layout, colour or copy changed. 449 unit tests and 448 e2e checks on the production build pass after the fixes.

## Not verified

- The real Azure DevOps Server, including how it answers `validateOnly` and how a real gateway times out (V-002, B8 in `docs/prod-verification-prompt.md`).
- Remote CI. Nothing is pushed.
- Spoken screen-reader output (live regions checked in the DOM only), and browsers other than Chromium.
- Inside the real ADO hub: the in-ADO look is checked through the class approximation the e2e already uses (DEC-094), not in the hub itself (V-002).
