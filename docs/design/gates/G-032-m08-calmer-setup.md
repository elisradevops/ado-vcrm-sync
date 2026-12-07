# G-032: Mockup M08, a calmer setup page (direction A)

| Field | Value |
|---|---|
| Deliverable | Mockup M08 (`prototypes/m08/`) for the owner's concern (2026-12-07): the setup page is "overwhelming, not welcoming" for engineers and PMs. It is one page that shrinks as you go (PF-01, not a wizard). It opens with a short promise and only the two inputs that matter (the TFS query and the customer file) side by side. Each finished input collapses to one summary line with "Change". What the app worked out (header row, Customer ID column, 4 of 5 column pairs) is one sentence, and only what needs a person is asked (the unpaired column). Likely value pairs are offered to accept, never applied silently, and only codes with no likely value are asked. All column pairs, the AI layout reading, file details and the Dictionary are one click away. The Compare bar names the single next step, and only that step's button is primary. A returning user sees the last comparison first, with "Compare again with the latest file". |
| Date | 2026-12-07 |
| Direction | DESIGN.md, the Clean look (DEC-080), product classes plus `m08.css`. Primary sources: NN/g [Progressive Disclosure](https://www.nngroup.com/articles/progressive-disclosure/) (defer advanced options; helps learnability, efficiency and error rate); GOV.UK [Check answers](https://design-system.service.gov.uk/patterns/check-answers/) and [Summary list](https://design-system.service.gov.uk/components/summary-list/) (a Change link per answer, with hidden text naming it; return to the summary after changing); NN/g [4 Principles to Reduce Cognitive Load in Forms](https://www.nngroup.com/articles/4-principles-reduce-cognitive-load/) and [The EAS Framework](https://www.nngroup.com/articles/eas-framework-simplify-forms/) (don't ask what you already know; prefill or suggest), with the caution that users rarely change defaults, which is why value pairs are suggestions to accept |
| Evidence | `evidence/G-032/`: `click-through.txt` (18 checks, all PASS); start, after the query and file, and ready, light and dark; returning user; 1,024 px; `today-filled.png` (the current page at the same point, for comparison) |
| **Result** | **PASS** (a mockup for the owner's approval) |

## Measured against today's page, after a query and a file

| | Today | M08 |
|---|---|---|
| Controls in view | 26 | 10 |
| Words | 413 | 177 |
| Page height | 2.2 screens | 1.1 screens |

The estimate given to the owner was about 8 controls and about 150 words. Controls landed at 10 and words at 177. Cutting further would remove meaning: the promise, two summaries, one sentence, one question, the suggestions, one code question and the next step. The gate checks the real aim: about half of today, or less, on each count.

## Checks

| Check | Result |
|---|---|
| axe: start and after the query and file, light and dark; returning user | 0 violations |
| 1,024 px | No horizontal overflow |
| Flow: one next step at the start; summaries with named Change; the column question; suggestions offered and then accepted; only Sim left; every column one click away; Change reopens one input; returning user goes straight to the remaining question | PASS |
| Console errors | none |

## What building it needs beyond layout

- **Value suggestions** need a new deterministic matcher: a code against the field's allowed values, by first letters, abbreviation (QT for Qualification, ATP for Acceptance) and the project's saved pairs. It needs tests on the Falcon and Orion codes, and it never applies a pair by itself.
- **The column question** ("Its text looks like Description") needs a content-based hint for columns the header name does not match. Long free text points to a rich-text field such as Description. Without a confident hint, the question offers the field list instead of a suggestion.
- **"Compare again with the latest file"** works for a SharePoint link (it reads the latest version). For an upload, the query is prefilled and the file is asked for again, because the browser cannot reopen a local file.
