# G-050: Mockup M13, the sign-in in the workspace's look (VCD-07)

| Field | Value |
|---|---|
| Deliverable | `prototypes/m13/` (gate script `prototypes/m13-gate.cjs`): the standalone sign-in restyled with the workspace's tokens, Manrope, form controls and focus ring, in three directions shown side by side or one at a time. **A** the same card as today, restyled; **B** the workspace's blue product bar on top and the two steps as a trail on the card (Connect › Project); **C** the form beside a "What you need" checklist (the address, the token and its two scopes, the relay), so the hints become one list. Every direction keeps today's steps, words, field hints and error messages. States: empty, token refused, connecting, project step. Example values only. |
| Why | Component review VCD-07: with the OS in dark mode the sign-in rendered white (`#FFFFFF`) in Roboto with MUI's floating outlined fields, while the workspace follows the OS (DEC-031) in Manrope. Before: `evidence/G-050/before-signin-dark.png`. |
| Date | 2026-12-09 |
| anti-slop version | 4.0.2 (`80ff9f6`) |
| Mode | during |
| Direction | DESIGN.md complete (owner, 2026-12-06); DEC-031 theme follows the OS; DEC-080 Manrope; DEC-092 palette; DEC-095 icons |
| Design Read | Reading this as: a dense reconciliation workspace for internal engineering PMs, in a distinct-instrument style with its own character inside Azure DevOps, dial ENERGY 4 / RHYTHM 2 / MOTION 3. |
| Themes checked | light and dark (the OS preference, as standalone follows it) |
| Widths checked | 1,440 and 1,024 px, and 512 CSS px (1,024 px at 200% zoom) |
| Evidence | `evidence/G-050/`: the three directions side by side (empty light, token refused dark, project step light), each direction refused at 1,440 and 512 px in both themes, `gate.txt` (124 checks) |
| **Result** | **PASS** (mockup; not delivered as product) |
| Owner's pick | 2026-12-09: **B**, the product bar and the Connect › Project trail (DEC-101) |

## Block 1: Hard Gate

| Rule | Result | Evidence |
|---|---|---|
| R-02 Em dashes in UI text (DEC-025) | PASS | `grep -c "—"` on `m13/App.tsx` and `m13/m13.css`: 0 and 0 |
| R-03 Overflow at and above the minimum width (DEC-022) | PASS | `gate.txt`: "No sideways overflow, no button label spilling" for 3 directions × 4 states × 2 themes × 3 widths (72 checks) |
| R-17 Statistics without a source | PASS | No statistics; "2 projects available" is the example collection's count, labelled example |
| R-18 Fictional testimonials | N/A | DEC-024 |
| R-23 Assets created without confirmation | PASS | No new assets: the existing BrandMark and Fluent icons (`checkmark_circle`, `warning`, `arrow_right`) |
| R-24 Navigation to things that don't exist | PASS | None added; B's trail names the two existing steps |
| R-25 Contrast (both themes) | PASS | contrast-check.py: hints `#60646c` on `#fcfcfd` 5.79:1, `#b0b4ba` on `#111113` 9.06:1; error `#4f3422` on `#fff7c2` 10.47:1, `#ffca16` on `#302008` 10.26:1; trail and wordmark `#1b458f` on `#fcfcfd` 8.93:1, `#768fbc` on `#111113` 5.77:1; C's checklist warning `#ffca16` on `#212225` 10.39:1, `#4f3422` on `#f0f0f3` 10.00:1; axe 0 violations (24 runs) |
| R-26 Controls that do nothing | PASS (mockup) | A static mockup: buttons show their states; the mock bar's Direction, State and Theme lists switch the page. Not wired to sign in, as a mockup |
| R-27 Missing states | PASS | Empty, token refused (error), connecting (loading), project step; incomplete run and partial retrieval are N/A on sign-in |
| R-32 Keyboard and visible focus | PASS | `gate.txt`: Tab goes URL, token, relay, Remember me; the focus ring is the workspace's 2 px solid; the refused token sets `aria-invalid` and is described by the error |
| R-33 Patching via scripts | PASS | Hand-written files only |
| R-34 A theme that breaks | PASS | `gate.txt` "Manrope and the theme's surface": card `#fcfcfd` light, `#111113` dark, all 3 directions and 4 states; screenshots in both themes |
| R-35 Not run, or no recorded click-through | PASS (mockup) | Run on the prototypes' vite server; `gate.txt`, 124 checks; R-35 click-through by code inspection, as the deliverable is a mockup |
| R-36 Fabricated claims | PASS | Copy is today's sign-in copy; C's checklist restates its hints |
| R-37 Without direction | PASS | DESIGN.md complete |
| R-38 Fabricated, realistic-looking content | PASS | `example.local` addresses and "Example values only" in the mock bar |
| R-39 Accessible names, landmarks, reduced motion, zoom | PASS | axe 0 violations; every field has a visible label; the spinner stops under reduced motion; 512 px checked |
| R-40 Media dimensions, performance claims | PASS | No media; no claims |

## Block 2: Purpose-Gate

| Rule | Result | Reason / evidence |
|---|---|---|
| R-01 Gradients and glow | PASS | None |
| R-04 Icons | PASS | An arrow on Connect (the next step), a warning on the refusal (with words), checkmarks on C's scopes (met or not, with words) |
| R-06 Typography | PASS | Manrope (DEC-080), as the workspace |
| R-07 Background patterns | PASS | None |
| R-08 Button arrows | PASS | Connect only: it moves to the next step |
| R-09 Badges | PASS | None |
| R-10 Glassmorphism | PASS | None |
| R-12 Shadow | PASS | The workspace's card shadow, one level |
| R-13 Glow | PASS | None |
| R-14 Identical cards | PASS | One card per direction |
| R-19 Animations | PASS | Only the connecting spinner (work in progress); still under reduced motion. The product's card rise stays as it is |
| R-22 Illustrations | PASS | None |

## Block 3: Liveliness

| Item | Result | Evidence |
|---|---|---|
| Dials declared | PASS | Design Read above |
| The output matches the dials | PASS | ENERGY 4 kept to the product colour and weight contrast; sign-in stays calm, as a form should |
| One focal point per screen | PASS | The form; Connect is the one primary action |
| Whitespace is structural | PASS | One grid gap per card (14 px), the workspace's spacing |
| One deliberate accent | PASS | The Elbit blue (DEC-092): wordmark, primary button, B's bar and trail |
| An identity motif | PASS | The BrandMark (two sides) and, in B, the workspace's own bar |
| Design Read declared before generating | PASS | Declared at the start of this work (session, 2026-12-09) |

## Block 4: Craftsmanship and Quality Locks

| Item | Result | Evidence |
|---|---|---|
| C-1 Intentionality | PASS | Each direction names its reason in the file header |
| C-2 Functional completeness | PASS | All four states, both themes |
| C-3 Content-driven composition | PASS | C turns the existing hints into the checklist; no new copy beyond its heading |
| C-4 Resilience | PASS | 3 widths, both themes, keyboard (gate.txt) |
| C-5 Evidence over claims | PASS | `gate.txt`, screenshots, contrast figures above |
| R-05 Template layouts or uniform rhythm | PASS | A single card, the product's own pattern |
| R-11 Radius variation | PASS | The workspace's two radii (`--r`, `--r-sm`) |
| R-15 Generic CTAs | N/A | DEC-024 (Connect and Open project say what happens) |
| R-16 Buzzwords | PASS | None |
| R-20 Still generic if the name were swapped | PASS | The BrandMark, the product bar (B) and the token-scope checklist (C) are this product's |
| R-21 Dark mode forced, or the toggle deferred | PASS | Follows the OS (DEC-031); the mock bar's Theme list stands in for the toggle |
| R-29 Palette size | PASS | The workspace palette only |
| R-30 A clone of a popular product | PASS | Not MUI's look any more; the workspace's own |
| R-31 Every major decision has a one-line reason | PASS | File header of `m13/App.tsx` |

## Fixes before delivery

None needed.
