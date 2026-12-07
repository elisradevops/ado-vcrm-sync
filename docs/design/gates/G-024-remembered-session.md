# G-024: Remembered sign-in and project (DEC-086)

| Field | Value |
|---|---|
| Deliverable | The owner's request (2026-12-07): "exact session management and project selection like in docgen". Standalone keeps the sign-in like DocGen does, with the token encrypted (AES-GCM, non-extractable key in IndexedDB, ported from DocGen's `secureStorage.js`), for 30 days. A reload or return visit checks the token silently and reopens the last project for that organization; if that project is gone, the project step opens, already signed in. Switching projects is remembered. Sign out removes the session and the key. A token Azure DevOps refuses (on resume or while working) signs out with the reason. On plain http nothing is stored, and sign-in says so. Inside ADO nothing changes: the project comes from the ADO context and the SDK token is used. |
| Date | 2026-12-07 |
| Code | `web/src/session/sessionStore.ts`; `App.tsx` (resume, guard, sign-out); `StandaloneSignIn.tsx` (notices, resume at the project step, last organization URL) |
| Evidence | `evidence/G-024/click-through.txt` (69 checks, all PASS) |
| **Result** | **PASS** |

## Proof

- **Unit tests (5):**
  - The stored entry does not contain the token, and reads back exactly.
  - After 30 days the entry is expired and removed.
  - An entry that cannot be decrypted (the key is gone, or another browser profile) is unreadable and removed.
  - Sign-out removes the entry and the key.
  - Projects are remembered per organization.
- **Browser:**
  - After sign-in, a reload opens Falcon without a sign-in, and the token is not readable in storage.
  - An expiry pushed into the past lands on sign-in with "has expired", the URL filled in.
  - A project switched in the bar is the one reopened after a reload.
  - Sign out removes the entry; a reload then asks to sign in.

## Posture (stated, as DocGen states it)

The key and the ciphertext are both at rest in the browser profile until sign-out or expiry. That is weaker than keeping the token in memory only, and was accepted by the owner for standalone use (DEC-086). It is stronger than DocGen's plain cookies. The Open WebUI key stays session-only (DEC-047).

## Not checked

- Inside a real ADO frame (no stored sign-in there by design).
- Azure DevOps Services token expiry behavior: Services answers a revoked token with a redirect, which the relay already maps to 401.
