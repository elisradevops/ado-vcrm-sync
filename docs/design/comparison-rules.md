# Comparison rules (Q-011, DEC-044)

These rules decide when a customer value and a TFS value count as **the same**. They come from the owner's answers on 2026-12-06. **Signed off as written on 2026-12-06** (DEC-062); numbers confirmed by DEC-057, unit groups recorded in DEC-061.

Each rule applies only to the **comparison**. What the app shows always uses the original values, and when two values are equal only after a rule applied, the inspector says which rule did it, e.g. "equal ignoring case". Nothing is silently hidden (R-010, PF-04).

## Rules

| # | Rule | Example: equal | Example: still differs |
|---|---|---|---|
| N-1 | **Ordinary words ignore case** | "The system shall report" = "The System Shall report" | — |
| N-2 | **Units and codes keep their case.** A number followed by a unit, and short mixed-case or all-caps tokens (codes, IDs inside text), compare exactly. | "5 V" = "5 V" | "5 mA" ≠ "5 MA"; "10 ms" ≠ "10 Ms"; "kb" ≠ "kB"; "SRS-12" ≠ "srs-12" inside text |
| N-3 | **Spaces and line breaks are collapsed** before comparing | "within 5  seconds." = "within 5 seconds."; the same text with different line breaks | A missing word |
| N-4 | **Rich text compares as text only.** Formatting (bold, bullets, fonts) is ignored; tables compare by cell text in reading order. | A bold "shall" = a plain "shall" | Different words inside a table cell |
| N-5 | **Lookalike characters are equal:** dash variants (‐ - ‒ – —), quote variants (" " „ ' ' ‚), non-breaking and other spaces, the Hebrew geresh ׳ and an apostrophe, the Hebrew maqaf ־ and a hyphen | "A-T" = "A–T"; “shall” = "shall" | "5%" ≠ "5 percent"; a removed comma |
| N-6 | **Hebrew vowel points (niqqud) are ignored; letters are not** | "דיווח" = the same letters with vowel points added | Different letters, including full against defective spelling: "דיווח" ≠ "דִּוּוּחַ" (one yod fewer) |
| N-7 | **Multi-value fields compare as sets**, after dictionary pairing. Order and separators (`,` `;` `/` newline) don't matter. | "A, T" (paired to Analysis, Test) = "Test; Analysis" | A value present on one side only |
| N-8 | **An empty value against a value differs.** An empty customer cell against a TFS value (or the reverse) is a difference, because the value may have been removed. | — | Customer "" vs TFS "Qualification" |
| N-9 | **Customer IDs match exactly as written** (owner, 2026-12-06, DEC-069). The Customer ID is the key and is compared string by string: case, spaces, invisible marks and a trailing dot all count. Only a blank cell means "no Customer ID". The ID is read from the cell's displayed text (R-005) | "SYS-3.10" = "SYS-3.10" | "sys-3.10" ≠ "SYS-3.10"; "SYS-3.10 " ≠ "SYS-3.10"; "3-1.2.4." ≠ "3-1.2.4"; "007" ≠ "7" |
| N-10 | **Numbers compare by value** (owner, 2026-12-06). Trailing zeros, thousand separators and a leading zero before the decimal point don't matter. The inspector always notes "equal by numeric value" so precision changes stay visible. | "5" = "5.0"; "1,000" = "1000"; "0.5" = ".5" | "5" ≠ "6"; "5 mA" ≠ "5 MA" (N-2 still applies to the unit) |
| N-11 | **A customer column that is empty in the whole file is not compared.** The field is skipped for the run, with a run-level warning ("Test phase is empty in the customer file"). This refines N-8, which applies only when the column has values in other rows. | — | — |
| N-12 | **A customer value in a choice field must pair to, or be, an allowed TFS value** (owner, 2026-12-08, DEC-098). Single or multi-value, a picklist TFS enforces, a suggested one or the multivalue control alike. The allowed values are the field's list, or the multivalue control's own Values, narrowed per item by the project's cascade rules. A value with no valid mapping is an Exception ("no pair in the dictionary"); one that pairs outside the list, or that a cascade rule rules out for the item, is an Exception ("not allowed"). Neither is ever written to TFS. A value **already in TFS** outside the list is compared, never reported (F-3). **DEC-100:** a "not allowed" value says why: TFS's list lacks it (a stale pair, or a value off the list) or a cascade rule rules it out; both are the ALM team's to settle and carry the red ALM chip, while "no pair" stays the user's (amber). | TFS allows Method 1 to 10: "Method 2" = "Method 2"; "Method E" (paired to Method 5) = "Method 5"; "Method 1; Method 3" = "Method 3;Method 1" | "Method alpha" (no pair, not on the list): Exception, whatever TFS holds |

## Still open (Q-011, Q-010)

- How N-2 detects units and codes exactly: a unit list (SI prefixes and common units) plus a token-shape rule. It needs test cases from real VCRMs (corpus, R-016).
- Numbers: decided as N-10. **Caveat:** where precision is meaningful (a tolerance of 5 against 5.0), the difference only appears as an inspector note. Review this with stakeholders.
- Dates and identity fields: not used in V1 comparisons so far; decide when a query column needs them (R-017).

## How rules show in the product

- The matrix shows Matches (=) or Differs (≠) after the rules.
- The inspector notes each rule that applied to a matched field, e.g. "equal after ignoring case (N-1) and spaces (N-3)".
- The report's Differences sheet lists only real differences; the Summary sheet names the rule set version.
- Every rule is a pure function in `shared/`, built test-first with the examples above as test cases (comparison core, R-005–R-010).
