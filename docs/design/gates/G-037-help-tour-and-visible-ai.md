# G-037: Help, the first-visit tour, and AI made visible (DEC-094)

| Field | Value |
|---|---|
| Deliverable | The owner's pick from M09 (G-036): **B plus the tour on first visit**. A Help button in the header (in the title row inside ADO) opens the guide for the screen in view as a side panel. Each step and term has an info mark: its tooltip says it in one line, and clicking it opens its topic. The status filters and pills have tooltips, and a line under the summary explains how the counts add up. A five-step tour runs on the first visit in a browser, and the guide can start it again. AI is visible: a chip at the top names the model in use (or says AI is not set up) and opens AI settings; before a file, a note says what AI reads; while reading, three named stages with the rows sent, the model, the elapsed time and Cancel; after, "checked against all N rows", "What AI was sent", and a "Paired by" column that marks each pair AI made with its reason. Code suggestions say they come from matching rules, not AI. The "Setup saved" toast is gone because the summary already says it. Inside ADO the page uses ADO's blue, Segoe UI and flat panels. |
| Date | 2026-12-08 |
| Direction | DESIGN.md; DEC-094; mockup M09 (G-036), direction B plus the tour from C |
| Evidence | `evidence/G-037/`: the walkthrough in light at 1,440 px and dark at 1,024 px (tour, AI step of the tour, setup, guide, after AI, Paired by, What AI was sent, codes, results, filter tooltip, counts topic); `e2e.txt` (152/152) |
| **Result** | **PASS** |

## Checks

| Check | Result |
|---|---|
| e2e | 152/152 PASS (was 124). New: tour start, AI step, Escape ends it and it is remembered, no tour after a reload; AI chip (not set up, model name, opens AI settings); the note before a file; Help opens the guide on its first topic; Escape closes it and focus returns to Help; an info mark opens its own topic; tooltip on keyboard focus, Escape hides it; reading stages; "checked against all 33 rows"; "What AI was sent"; AI tags in Paired by with a reason; "matching rules (not AI)"; the counts line; no "Setup saved" toast; filter tooltips; the results guide; inside ADO font and flat panels |
| axe (18 runs in the e2e): every earlier page, plus the tour, the setup guide, the results guide, and the results inside ADO in light and dark | 0 violations |
| R-25 text contrast, new pairs (light / dark) | Tooltip 15.58 / 15.15; info mark on the surface 8.93 / 5.77; AI tag 7.72 / 4.93; "Set up AI" link in the note 8.39 / 5.32; AI chip and Help on the header bar: white 6.32, "not set up" 5.32. Inside ADO: AI tag 5.91 / 6.68, info mark (dark) 7.16 |
| R-02 em dashes in the changed UI files | 0 |
| R-32 keyboard | Info marks and filters are buttons; tooltips show on focus (WCAG 1.4.13); Escape closes the guide, the tour and a tooltip; focus returns to the opener |
| R-03 1,024 px | No page overflow (e2e, light and dark) |
| Unit tests | shared 146, relay 35, web 151: PASS |
| Console and page errors | None, apart from the expected 404 for "no setup saved yet" (an Extension Data read before the first save; it was there before this change) |

## Inside ADO, approximated

The stand-alone app always has its own header bar, so the e2e adds the in-ADO class to the results page and checks the font, the flat panels and axe in both themes. The title row with the AI chip and Help, as rendered inside a real ADO host, has not been seen; it needs the VSIX on ADO Server, which is still open.

## Found and fixed during the build

- The status-filter tooltip was centred over its button and ran off the left edge of the page. It is now anchored to the button's left edge.
- The info marks sat inside the step headings, so each heading's name became "Customer file i" followed by the tooltip text. The mark now sits beside the heading. Tooltip text is `aria-hidden`: it is still read through `aria-describedby`, and no longer repeated in headings, table headers or the counts line.
- Info marks were named "About this:" plus a whole sentence, which also matched other buttons (a "Compare" search found two). They are now named after their topic, for example "Help: The TFS query".
- The tour's AI step said "the model in use" even when AI was not set up. It now says what AI settings hold.
- In the reading stages, the model name was its own flex item, leaving gaps around it. The line is now one piece of text.
- The calm-setup check (DEC-091) counts the controls on the setup page. The four info marks are optional help, not choices to make, so it does not count them.
- The guide covers the header, as in the mockup (ADO's own side panels do the same); it closes with Close or Escape.
- The first walkthrough's "Customer file" counts line read 31 rows: 24 on both sides, 4 only in the customer file, 3 only in TFS. That matches All (31), and the guide's counts topic says why the file (29) and query (27) totals differ.
