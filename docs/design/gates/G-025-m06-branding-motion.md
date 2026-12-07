# G-025: Mockup M06, branding and motion

| Field | Value |
|---|---|
| Deliverable | Mockup M06 (`prototypes/m06/`), the owner's concerns 2 and 3 (2026-12-07): more life with Framer Motion (the `motion` package, 15.0.1), and branding. It has three brand mark options on the pairing motif (A two halves, B overlap, C ledger) at 16, 32 and 64 px; a branded standalone header (mark, wordmark, organization, project picker, "signed in · 30 days", avatar); and a slim title row for inside ADO, under ADO's own header (DEC-074). There are eight motion items, each with Replay and a "Use this" switch. |
| Date | 2026-12-07 |
| Direction | DESIGN.md: MOTION 3, "expressive where it explains"; rows never animate; reduced motion turns it off. Motion is `LazyMotion` with `domMax` (needed for the filter glide's shared layout) under `MotionConfig reducedMotion="user"`. Colors and type are the product's tokens and Manrope |
| Evidence | `evidence/G-025/`: `click-through.txt` (11 checks, all PASS), full-page screenshots light and dark, the header with each mark, the dialog, 1,024 px |
| **Result** | **PASS** (a mockup for the owner's pick) |

## Notes on the rules

- **The header's two-tone underline** is two flat segments (neutral and indigo): the pairing motif, not a decorative gradient.
- **The step's ring flash** is a single 0.9 s fade on completion, not a lasting glow.
- **The count-up uses motion's imperative `animate()`,** which `MotionConfig` does not reach. It checks `useReducedMotion()` itself, and the gate confirms the numbers show at once under reduced motion.
- **No asset is final** until the owner picks a mark (R-23). The chosen mark becomes the favicon and the extension icon in the build step.
