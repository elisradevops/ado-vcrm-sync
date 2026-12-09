# Performance review, 2026-12-09

Scope: the runtime paths of VCRM Sync: reading the query from Azure DevOps, the comparison, the results screen, the update flow, the report and the relay. Symbols: R customer rows, N TFS items, F compared fields, v values per cell, P dictionary pairs per field, A allowed values per field, k work items updated, E row exceptions, C query columns, L words in a text field.

Measured with the real comparison core and view model on synthetic runs shaped like the Falcon fixture (60-word descriptions, 6 choice fields), in Node on a MacBook (V8, as in Chrome). ADO latency, the relay's network hop and browser rendering are not in these figures.

## Findings and fixes

| # | Area | Before | After | Change |
|---|---|---|---|---|
| 1 | Matching values to the dictionary (`mapValue`, `compareRun`, `toView`, `valuesNeedingPairs`) | O(R·F·v·(P+A)) normalizations | O(R·F·v) | One lookup per dictionary and per allowed list, by comparison form, built once (`indexOfAllowed`, cached per object; the first match wins as before) |
| 2 | Results kept for the tab (`resultStore`, DEC-096) | O(R·F) text, over the tab's storage at 2,000 rows | Same order, about 4% of the size | Gzipped (fflate) before it is sealed; the previous format still opens |
| 3 | Reading the query (`retrieveQuery`) | ⌈N/200⌉ calls in sequence | the same calls, 4 in flight | The first batch alone (it finds fields the project lacks), then the rest a few at a time, kept in the query's order |
| 4 | Reading TFS again after an update or a retry | the whole pipeline: query, items, C field definitions, C picklists, type fields, form layout, cascade rules | query and items only, when the columns are unchanged | `loadQuery(…, previous)` keeps the field metadata; an edited query is read in full |
| 5 | ADO's dry run before an update | k checks in sequence | 4 in flight | The real writes stay one at a time (DEC-085) |
| 6 | Relay answers to the browser | uncompressed | gzip when the client accepts it, above 1 KB, JSON and text | Node's own zlib; no new dependency |
| 7 | Word diff in the details (`wordDiff`) | O(L₁·L₂) time and memory (100M cells at 5,000 words) | shared start and end trimmed; a typed table up to 4M cells (16 MB) | Beyond the cap the differing middle is marked changed as a whole |
| 8 | Row lookups in the update confirmation | O(k·R) per render, k renders | O(k) per render | One map per dialog, and one per update run |
| 9 | Exceptions per row (`toView`) | O(R·E) | O(R + E) | Indexed by row and work item; the run's order kept |
| 10 | Items left out of a batch | single reads in sequence | 4 in flight | Same pool as #3 |
| 11 | Example values per column | O(N·C) references | O(C) | A few values and the first holding ";", which is all the field-kind check reads |

## Measured

| | Before | After |
|---|---|---|
| Comparison, 2,000 rows, P = 60, A = 100 | 1,407 ms | 253 ms |
| Comparison, 2,000 rows, P = 300, A = 400 | 5,889 ms | 247 ms |
| Comparison, 20,000 rows | 14.2 s | 2.4 s |
| View, 2,000 / 20,000 rows | 227 ms / 2.5 s | 32 ms / 249 ms |
| Values needing pairs, 2,000 rows | 215 ms | 17 ms |
| Kept results, 2,000 rows (sealed text) | 11.6 M characters | 0.42 M characters |
| Kept results, 20,000 rows | 116.6 M characters | 4.17 M characters |
| Word diff, two different 5,000-word texts | 816 ms, 100M-cell table | 1 ms |
| Relay, an 8-item batch | 3,661 bytes | 757 bytes (gzip) |

Chromium's sessionStorage on an http origin held 5.1 M characters and refused 9.9 M (measured), so the 2,000-row comparison now fits with room to spare.

## Unchanged, already fine

Filtering and search (O(R) per keystroke: 0.2 ms at 2,000 rows), grouping by Customer ID (hash maps), the virtualized ledger, the report writer (shared strings de-duplicated), dictionary and setup saves (one document), field metadata reads (C requests in parallel).

## Tests

13 new unit tests (lookups, gzip and the previous format, reads in flight and their order, the reread, column samples, the dry run in flight and after a cancel, relay compression, long-text diffs). 449 unit tests and 448 e2e checks on the production build pass.
