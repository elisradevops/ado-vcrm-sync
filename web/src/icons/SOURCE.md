# Icons in VCRM Sync (DEC-095)

## `fluent/`: Microsoft Fluent UI System Icons

- Package: `@fluentui/svg-icons` 1.1.347, from npm, 2026-12-08. Licence: MIT (the package's `package.json`); source repository: github.com/microsoft/fluentui-system-icons.
- The npm package ships no LICENSE file; `fluent/LICENSE` is the repository's MIT licence text, copied 2026-12-08.
- Only the icons used are copied, 20 px, `regular` (outline) and `filled`, unchanged.

## `own/`: drawn for VCRM Sync

Drawn on Fluent's 20 px grid (live area 2 to 18, 1 px strokes, round caps and joins), each with an outline and a filled variant. Concepts Fluent has no icon for:

| Icon | Meaning | Shape |
|---|---|---|
| `status-matches` | Matches | circle with = |
| `status-differs` | Differs | circle with ≠ |
| `status-customer` | Customer only | circle, left half solid (the customer side is on the left) |
| `status-tfs` | TFS only | circle, right half solid (the TFS side is on the right) |
| `status-exception` | Exception | diamond with ! (not Fluent's warning triangle, which stays for app warnings) |
| `side-customer` | The customer side | a page with a folded corner and text lines |
| `side-tfs` | The TFS side | a work-item card with ADO's colour bar on its left edge |
| `vcrm-file` | The customer's VCRM | a page with a two-column matrix whose right column holds check marks |
| `column-pair` | A column paired with a TFS field | a column, an arrow, a field tag |
| `ai-read` | AI reading the layout | a sheet with a scan line across it and scan corners |
| `alm-stop` | A value TFS lacks: the ALM team's to settle (DEC-100) | an octagon with a bar, apart from the circles and the diamond of the statuses |
| `expand` | Open the details in a window | two corners pulled apart along a diagonal |

The filled `vcrm-file` and `ai-read` cut their inner lines out with an SVG mask; `Icon` gives each mask an id unique on the page (the `__ID__` placeholder). The filled `side-tfs` cuts its colour bar out of the card with an even-odd path, and the filled `alm-stop` its bar out of the octagon.
