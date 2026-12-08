# DESIGN.md: VCRM Sync direction

This file is the design direction that anti-slop requires (R-37, DEC-021).

**Status:** the direction was set by the owner on 2026-12-06 (four rounds of questions). On the same day the diff colors were changed to the standard convention (DEC-032). It is enough to move UI past "draft without direction". Concrete values are still **OPEN (proposal later)**: exact colors, spacing and sizes. Each comes in a design proposal, checked with the contrast checker and the Delivery Gate.

## Chosen direction (owner, 2026-12-06): read this first

Three rounds of mockups (M03) ended in these choices. Where a section below says otherwise, this block wins.

| Item | Choice | Source |
|---|---|---|
| Dials | ENERGY 4 / RHYTHM 2 / MOTION 3 | DEC-073 |
| Layout | **The Two-sided ledger.** Each matrix row reads Customer ID, Customer title (Customer side), the comparison seam (pair mark and field marks), work item, TFS title (TFS side). The header balances the Customer total against the TFS total, with the two-sided beam between them: Customer only, in both (by status), TFS only. Inspector on the right, Customer and TFS side by side, its header tinted by status | DEC-077, `prototypes/m03/?d=ledger&p=p1` |
| Palette | **P1 with the Elbit brand (DEC-092)**: Radix Slate for surfaces, lines and text; the Elbit blue `#1B458F` for the product colour, focus, selection and the TFS side; the Elbit yellow `#FDE134` for the brand only (header, mark, avatar), never a status. Status colours keep one meaning each: red Differs and removed, green Matches and added, amber Exception, grey the customer side, blue the TFS side. Tints step 3, solids step 9, text step 11 with a step-12 fallback for AA. (Was Slate + Indigo, DEC-075.) | DEC-075, DEC-076, DEC-092, `web/scripts/make-palette.mjs` |
| Diff colors | Git convention in the palette's red and green: removed struck through, added underlined | DEC-075 |
| Look | **M04 option 1, Clean**: setup as one column of steps with a sticky Compare bar; results with a strip of key numbers over the beam; status pills and changed-field chips; inspector with differing fields first | DEC-080, `prototypes/m04/?o=clean` |
| Typography | **Manrope** for the stand-alone app, bundled; **Segoe UI inside ADO** (DEC-094); monospace for IDs | DEC-080 (replaces Source Serif 4 from DEC-077), DEC-094 |
| Motion | Summary bars settle in 500 ms when numbers change; the inspector slides in over 180 ms; rows never animate; reduced motion turns it all off | DEC-073 |
| Inside ADO | No product bar inside the hub (ADO's breadcrumb names it); a title row with the AI chip and Help. ADO's blue `#0078d4` for actions, focus, selection and the TFS side (text in `#005a9e`, AA), Segoe UI, flat panels with 4 px corners; the Elbit colours stay on the mark only. Host theme; fits the hub width at 1,024 px | DEC-074, DEC-094 |
| Help | A Help button opens the guide for the screen in view as a side panel; an info mark beside each step and term gives a one-line tooltip and opens its topic; tooltips show on hover and focus and hide on Escape (WCAG 1.4.13); a five-step tour on the first visit in a browser, restartable from the guide. AI is always visible: the chip names the model, and every pair AI made is marked with its reason | DEC-094, G-037 |
| Icons | Fluent UI System Icons (MIT, ADO's own family) plus 10 of ours on Fluent's 20 px grid, in `web/src/icons/`; outline by default, filled for what is active, pressed or done. Each status has its own shape in its colour (= and ≠ in a circle, the half of its side, a diamond), so it reads without colour; the Customer and TFS side marks head both sides of every pair. AI is a sheet being read, not sparkles. Icon-only only for copy, open in TFS and close in the details, each named with a matching tooltip; main actions keep their words. The Excel report starts each status with = ≠ ◐ ◑ ! in its colour | DEC-095, G-038, G-039 |
| UI library | Headless: TanStack Table and TanStack Virtual with our own CSS on the tokens | DEC-078 |

Each field names where it came from:
- **(owner 2026-12-06):** your answers.
- **(DEC/PF-nnn):** an earlier decision.
- **OPEN (proposal later):** still to be proposed.

## 1. Product and audience

- **What it is:** a reconciliation workspace (PF-01). A PM compares a customer's VCRM spreadsheet with the Requirements returned by a saved Azure DevOps query (DEC-002). It reads only (DEC-001).
- **Who uses it:** internal project managers in an engineering organization, on desktop, inside the Azure DevOps Server 2022.1 hub (DEC-006). Also standalone, for testing.
- **Main job:** triage 250 to 2,000 requirements quickly and correctly. Find what differs, what is missing, and what could not be compared.
- **Content:** dense tabular data and long requirement text, often mixing Hebrew and English.

## 2. Design Read (owner 2026-12-06)

> Reading this as: a dense reconciliation workspace for internal engineering PMs, in a distinct-instrument style with its own character inside Azure DevOps, dial ENERGY 4 / RHYTHM 2 / MOTION 3 (revised by DEC-073).

**Character:** a distinct instrument with its own character. It is clearly its own product inside ADO, yet restrained enough for long sessions. The character comes from how it shows the two sources and their differences, not from decoration (R-01, R-10, R-13).

Dial: ENERGY 4 / RHYTHM 2 / MOTION 3 (raised by DEC-070 and DEC-073)

## 3. Dials (owner 2026-12-06)

| Dial | Value | Reason |
|---|---|---|
| ENERGY | **4 · Bold** (DEC-073, owner 2026-12-06; was 3, before that 2) | Confident: strong color for state, a real run summary with a visual breakdown, depth between surfaces and typographic contrast for numbers and headings. The matrix stays calm and readable; the data is still the focus. |
| RHYTHM | **2 · Consistent, with a few breaks** | One shared grid and treatment, broken deliberately at key moments: the run summary, the integrity banner, the inspector's side-by-side difference. |
| MOTION | **3 · Expressive where it explains** (DEC-073; was 2) | Short transitions only where they explain change: the inspector opening, filter counts updating, run progress. **Rows in the matrix never animate.** `prefers-reduced-motion` reduces everything to instant changes (R-39). Durations and easing: OPEN (proposal later), within the 100–400 ms range researched on 2026-11-30. |

## 4. Identity (owner 2026-12-06)

| Element | Value | Reason |
|---|---|---|
| **Identity motif** | **Two-source pairing.** Everything is shown as a pair: Customer on one side, TFS on the other, with one consistent mark between them (matches / differs / missing on one side). The same pairing repeats in the matrix, the inspector, counts, filters and the exported report. | The product exists to compare two sources. Making the pair the visual signature turns its core idea into its identity (R-20, R-31). |
| **Diff colors (DEC-032)** | **The standard diff convention, hybrid.** In the inspector, the left side (Customer) is red with strikethrough and the right side (TFS) is green with underline, as in Git side-by-side diffs. Matrix status follows Beyond Compare: a red ≠ for differs, blue-violet for one side only, a grey = for matches. | Engineers read these colors without learning anything new. Red marks the key moment (what differs). Green and blue-violet are semantic colors, not decoration (R-29, one deliberate accent). |
| **Typography** | **The host font:** Segoe UI, the face ADO uses, with the system's Hebrew fallback. Plus a **monospace face for IDs and codes only** (Customer IDs, work item numbers, field reference names). Tabular numerals for counts. | Native readability inside ADO, nothing extra to load, and Hebrew coverage from the system. The typography deliberately does **not** carry the character; the pairing motif and the standard diff colors do (R-06, DEC-032). |
| **Density** | **Compact.** Matrix rows about 28–32 px, many requirements visible at once. Long text is truncated in the matrix and shown in full in the inspector. | Triage of up to 2,000 rows (PF-02, predictable row heights). |

## 5. Color

- **Base colors come from the ADO host theme variables** in the extension (DEC-023, DEC-P04). Standalone mirrors them with its own light and dark sets.
  - Standalone **follows the OS** (`prefers-color-scheme`), with a light/dark toggle. The choice is remembered only where browser storage works (owner 2026-12-06).
  - Both themes must work (R-21, R-34).
- **Diff colors (DEC-032):** checked on 2026-12-06 with `contrast-check.py`, all AA in both themes. Re-check after V-003 shows the real host backgrounds.

  | Use | Light | Dark |
  |---|---|---|
  | Differs mark (≠) | white on `#a4262c` (7.26:1) | `#1f1f1f` on `#f1707b` (5.76:1) |
  | Removed word, left (struck) | `#a4262c` on `#fde7e9` (6.15:1) | `#ffb3b8` on `#4a1f22` (8.21:1) |
  | Added word, right (underlined) | `#0b6a0b` on `#dff6dd` (5.96:1) | `#a6e3a1` on `#1d3a20` (8.42:1) |
  | One side only (mark and glyph) | white on `#4f46b8` (7.24:1) | `#1f1f1f` on `#a99dff` (7.03:1) |
  | Matches (=) | secondary text, grey | secondary text, grey |
  | Warning: errors, integrity, exceptions (DEC-033), always with "!" and text | `#8f4700` on white (6.84:1), on banner `#fff1e0` (6.16:1) | `#ffb86b` on `#252423` (9.09:1), on banner `#3a2610` (8.41:1) |

- **Status colors:** Matches, Differs, Customer only, TFS only, Exception, Incomplete run.
  - Differs uses the red mark, the one-side-only statuses use blue-violet, and Matches uses grey (DEC-032).
  - Exception and Incomplete run use the error red, always with a banner or text.
  - Every status always carries a second cue (icon, text or mark), never color alone (R-25).
  - Values: **OPEN (proposal later)**.
- **Palette size:** host neutrals, host blue for focus and selection, and the semantic diff set: red, green, blue-violet (DEC-032). The diff set is an established convention, which gives R-29 its written reason.

## 6. Layout and interaction

- **Structure:** a workspace with a virtualized comparison matrix and a **persistent, resizable inspector on the right** (owner 2026-12-06; PF-02). Inside the inspector, the two-source pairing shows as Customer and TFS columns. Selection, filters and scroll position are kept.
  - Navigation between setup and results, a new comparison and a returning user: **DEC-096** (a Setup › Results trail, out-of-date results marked, Continue or Start fresh). Exceptions and the report stay inside the results page. In-ADO deep links wait for V-014 (Q-002).
- **Minimum supported width: 1024 px** (owner 2026-12-06; DEC-022, Q-017). Below 1,280 px the inspector may narrow; below 1,024 px it stacks under the matrix. No horizontal page overflow at or above 1,024 px. Phones are out of scope. Check it against the real hub width in V-002.
- **Overlays stay inside the frame:** they flip at edges, and Escape closes them (finding E5; R-32).
- **Run integrity** is always visible, and incomplete runs are never presented as authoritative (PF-04).
- **Bidi:** the UI chrome is English, left to right (owner 2026-12-06). Hebrew appears only in content, with `dir="auto"` per text cell and `<bdi>` around IDs and codes (DEC-P05).

## 7. Copy and voice (owner 2026-12-06)

- **UI language:** English.
- **Voice:** precise and plain. Short, engineering-register sentences; exact counts; no exclamation marks. Errors give the cause and the fix. Example: "3 items could not be read. The comparison is incomplete."
- **Status names in the UI:** **Matches / Differs / Customer only / TFS only** (DEC-027). They map to the requirements' Identical / Different / Only in Excel / Only in TFS.
- No em dashes in UI text (DEC-025). No buzzwords (R-16). Things are named as PMs know them: requirement, Customer ID, query, dictionary.

## 8. Explicitly out

- A linear wizard (PF-01).
- Expandable rows as the main interaction (PF-02).
- Marketing-page patterns such as a hero, testimonials, an FAQ or generic CTAs (DEC-024).
- Decorative gradients, glow or glass (R-01, R-10, R-13).
- Animated matrix rows.
- Diff colors used for anything other than diff meaning.
- Fabricated numbers or sample data presented as real (R-17, R-38).
