# DayWeaver — database (Phase 1)

| Table | Holds | Notes |
|---|---|---|
| `dw_users` | id (UUID), email (sign-in, unique), name, password hash (`pbkdf2$100000$salt$hash`), prefs JSON (theme, mode, workColor, accent, reduceMotion, onboarded), timestamps, `reset_note` | Max two rows, enforced inside the INSERT itself |
| `dw_sessions` | SHA-256 of the session token, user, created, last seen, expiry, device label | Token itself is only in the HttpOnly cookie |
| `dw_invites` | SHA-256 of invite/reset token, kind, user (for resets), expiry, used | Single use (`UPDATE … WHERE used = 0 … RETURNING`) |
| `dw_fails` | scrambled visitor code, time | 5 wrong tries per 15 minutes |
| `dw_passkeys` | credential id, user, public key, algorithm, name, use count | Private keys never leave the phone |
| `dw_challenges` | one-time passkey challenges | 5 minutes; capped at 50 rows |
| `dw_household` | key/value: name, anniversary, timezone | Shared by both members |

## Phase 2

| Table | Holds | Notes |
|---|---|---|
| `dw_items` | every Phase 2 record: `kind` (shift, event, meal, recipe, idea, gitem), owner, date, validated JSON fields, version, timestamps, soft-delete time | Each kind has a strict field list in `lib/dayweave-data.js`; unknown fields are dropped. Shifts have no recurrence fields and saving one with repeat fields is refused. |
| `dw_changes` | running counter of changes (kind + time) | The app polls it to refresh within ~5 seconds |

Why one table: D1 has no row-level security, so access rules live in one place in code (owner-only kinds, private-event masking, per-person votes and favorites) instead of being repeated per table. Versions stop one person's edit from silently overwriting the other's.
