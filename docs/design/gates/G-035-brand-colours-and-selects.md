# G-035: Brand colours, header bar, summary bar and styled selects (DEC-092, DEC-093)

| Field | Value |
|---|---|
| Deliverable | The Elbit blue and yellow, taken from the official logo file, in the palette, mark, favicon, MUI theme and Excel report. The header is a brand-blue bar (option B). The summary bar is refined (option 1): thin rounded segments with gaps, with a legend and counts under it that replaces "17 of 31 match". Each status colour has one meaning: grey Customer only, blue TFS only, red Differs, amber Exception, green Matches. That holds in the bar, the legend, the filter counts, the status pills and the report. Yellow is used for the brand only. Every `<select>` is drawn in the app's style and keeps the native element. |
| Date | 2026-12-07 |
| Direction | DESIGN.md; the owner's picks: header B and summary bar 1, from three options each (screenshots shown in the session); colours from public sources |
| Evidence | `evidence/G-035/`: results in light and dark at 1,440 px and light at 1,024 px; sign-in, header at 1,024 px and the account menu in both themes; `e2e.txt` (124/124) |
| **Result** | **PASS** |

## Checks

| Check | Result |
|---|---|
| Brand values | `#1B458F` (13 shapes) and `#FDE134` (1 shape) read from `elbitsystems.com/themes/elbit/images/logo-elbit.svg`; two brand listings give the same values |
| R-25 text contrast (light) | Blue text on the canvas 8.70; white on the blue button 9.15; dark text on the yellow avatar 12.48 |
| R-25 text contrast (dark) | Blue text `#768fbc` 5.38; the dark button `#4466a3` is 3.08 against the canvas, with white text on it at 5.71 |
| Non-text contrast of the bar segments against the summary surface (light / dark) | Customer only 3.22 / 3.68; TFS only 8.93 / 5.77; Differs 5.08 / 5.65; Exception 3.49 / 9.05; Matches 3.08 / 5.97 |
| Colour is never the only cue | The legend names each segment and gives its count. The bar is hidden from screen readers because the legend says the same in words. Pills and filters keep their labels. |
| axe: every page in the e2e (sign-in, setup, results light and dark, dialogs, AI setup, drawer) and the account menu open in both themes | 0 violations |
| Styled selects | Keyboard Down then Enter picks an option; the picker opens upward near the bottom of the window; e2e `selectOption` still works on every select |
| 1,024 px and 1,440 px | No horizontal overflow; the legend wraps within its column |
| e2e | 124/124 PASS |
| Unit tests | shared 145, relay 35, web 151: PASS |

## Found and fixed during the build

- Grey meant both "Customer only" (bar) and "Matches" (pill). The Matches pill is now green.
- Customer only and TFS only shared one blue in the pills and filter counts. Customer only is now grey, as the "Customer file" total already was, and the report follows.
- Three bar colours were below 3:1 against the surface: the pale customer grey, the brand blue in dark mode (2.06) and the washed-out green. They now use the neutral solid, the TFS blue for each theme, and a generated `--match` green, which is the first Radix green step that passes 3:1 on both surfaces.
