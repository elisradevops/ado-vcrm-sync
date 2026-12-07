# G-033: AI set up once, stored, and used automatically (DEC-090)

| Field | Value |
|---|---|
| Deliverable | The owner's requirement (2026-12-07): AI configurable on the first login and in settings, the key stored unless it expires or is rotated, and AI actually used. **Set up AI** opens on the first sign-in when the relay has AI: paste the Open WebUI key (with where to create it), "Check the key and load models", pick the default model, Save; or "Not now" (asked again at the next sign-in). **AI settings** (account menu; the title row inside ADO) show whether the key works and the model, and let you replace the key, change the model or remove the key. The key and model are stored encrypted in the browser (their own IndexedDB key, so sign-out keeps them), and checked when the workspace opens; a key Open WebUI refuses shows "no longer accepts your key" with a way to paste a new one. A file with a new layout is **read by AI on its own**, with progress and Cancel. The parts that pass the whole-sheet checks are applied as the starting point, with "Undo" and "Read the layout again"; what fails is listed. Without AI set up, the Columns step offers "Set up AI". |
| Date | 2026-12-07 |
| Direction | DESIGN.md; product patterns (dialog as the dictionary drawer and update confirmation, notes, inline actions). The owner asked for the implementation directly |
| Evidence | `evidence/G-033/`: Set up AI before and after checking the key, AI settings, AI's reading applied, light and dark; `e2e.txt` (110/110) |
| **Result** | **PASS** |

## Checks

| Check | Result |
|---|---|
| axe: Set up AI; setup with AI's reading applied | 0 violations |
| e2e (new AI section): the first sign-in asks; a wrong key gets a plain message; models load; the key is stored encrypted, never as text; a new layout is read automatically and a bad answer's failing parts are listed and not used; AI settings name the working model; switching the model and reading again applies the good answer; Undo puts the earlier choices back; only header rows and 10 sample rows are sent; after a reload the stored key is used without asking; a rotated key is caught with a way to paste a new one; "Remove the key" clears it | PASS |
| Unit tests: settings encrypted per relay; unreadable entries removed; "Not now" per tab; the key check (works, refused, model gone, unreachable) | PASS (7) |

## Found and fixed during the build

- **The automatic reading did not start in development**: a "once" guard in a ref survived React's development double run and skipped the real run. The reading now starts when the panel mounts and its cleanup cancels it.
- **AI settings offered only the saved model** after the first save; the dialog now keeps the full model list.
- **Two "Read again" buttons** (the query's and the AI's); the AI's is now "Read the layout again".
