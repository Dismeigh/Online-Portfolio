# DayWeave — database (Phase 1)

| Table | Holds | Notes |
|---|---|---|
| `dw_users` | id (UUID), email (sign-in, unique), name, password hash (`pbkdf2$100000$salt$hash`), prefs JSON (theme, mode, workColor, accent, reduceMotion, onboarded), timestamps, `reset_note` | Max two rows, enforced inside the INSERT itself |
| `dw_sessions` | SHA-256 of the session token, user, created, last seen, expiry, device label | Token itself is only in the HttpOnly cookie |
| `dw_invites` | SHA-256 of invite/reset token, kind, user (for resets), expiry, used | Single use (`UPDATE … WHERE used = 0 … RETURNING`) |
| `dw_fails` | scrambled visitor code, time | 5 wrong tries per 15 minutes |
| `dw_passkeys` | credential id, user, public key, algorithm, name, use count | Private keys never leave the phone |
| `dw_challenges` | one-time passkey challenges | 5 minutes; capped at 50 rows |
| `dw_household` | key/value: name, anniversary, timezone | Shared by both members |

Work shifts (Phase 2) will be one row per dated shift with no recurrence columns at all.
