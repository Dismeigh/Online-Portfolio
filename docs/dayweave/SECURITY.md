# DayWeave — security (Phase 1)

- Invite-only: links come only from the dashboard, need a fresh Face ID / authenticator code, expire in 72 hours, work once, and are stored hashed. No public sign-up.
- Two members max, enforced by the database insert (a leftover invite can't add a third person).
- Passwords: 10+ characters, PBKDF2-SHA256 (100k rounds, per-user salt). Wrong email and wrong password give the same answer and take the same time. 5 wrong tries per 15 minutes per visitor.
- Sessions: random 256-bit token, HttpOnly + Secure + SameSite=Strict, path `/api/dw`, stored hashed, 30 days rolling; list and sign out devices in Settings → Security. Changing the password signs out every other device.
- Every state change needs a same-site request (Origin check) on top of SameSite cookies.
- Passkeys (Face ID): WebAuthn with user verification required, one-time challenges, copied-key detection.
- Recovery: the dashboard owner can make a one-time reset link (24 hours, needs Face ID / code). Using it signs that person out everywhere and their Security screen says a reset happened. This means the owner *can* reset the other account; it's visible when it happens.
- Page: `noindex`, `no-referrer`, `no-store`, not framable, strict CSP, not in the sitemap. The URL being unlisted is not treated as protection: all data needs a session.
- Partner view: `me` returns only the partner's name and colors — never their email or anything else.
- Surprise Mode (Phase 4) is end-to-end encrypted on the writer's phone (AES-GCM key wrapped with a PBKDF2-SHA256 600k-round key from a separate Surprise passcode). The server keeps ciphertext only; secret and vault rows are never returned to the other member, give "not found" to their edits, silently ignore their deletes, and don't appear in sync (tested). Deleted secrets have their ciphertext wiped. The busy block for a surprise date is a private event titled only "Busy".
- Photos: re-encoded on the phone (drops EXIF/GPS); the server checks the real file type and refuses any with EXIF/XMP data; stored under private/ in R2 with random keys that are never sent to the browser; served only to signed-in members with private caching; files deleted from R2 when the photo is deleted (tested).
- Private calendar events only expose a busy block.

## Phase 2
- Shifts and events can only be changed or deleted by the person they belong to (server-checked).
- Private events: the partner receives only date, times and "busy" — title, notes and location never leave the server for them (tested).
- Private and unrevealed surprise notes: never sent to the partner (filtered out on the server); the partner gets "not found" if they try to save one, can't change a shared note's visibility, and only the writer can reveal (tested). Household items (chores, pantry, pets, vehicles, routines) are shared by design. No money fields exist in any item type.
- Votes and recipe favorites can only be set for yourself; saving a suggestion can't rewrite votes.
- Every edit carries the version it was based on; a stale edit gets a 409 with the current record.
- Recipe links must be https; all text is length-limited and stripped of control characters; up to 6,000 records per kind.
- Schedule screenshots: members only, real image type checked, read by Workers AI and never stored; the model's answer is strictly validated (dates, times, short place text) and only shown for review — nothing is saved until the person approves it. Text in the picture is treated as data (prompt says so, and the output can only become date/time/place fields).
- Notifications: each person's notification center, settings and devices are their own (tested). Phone notifications are encrypted end to end (RFC 8291) and only go to Apple/Google/Mozilla/Microsoft push services. Reminders never read Surprise Mode, and the other person's private events only count as busy (tested). The timed check (GET /api/dw/tick) needs no secret: it only runs due work at most every 5 minutes and returns nothing private.
- Activity history: private items' history is only shown to their owner; undo refuses if anything changed since (tested). Search re-checks matches against what the person is allowed to see, so private titles can't be found or counted (tested).
- Calendar feed: a random 48-character link stored only as a hash; turning it off or making a new one stops the old link; the other person's private events show as busy and surprises are never included (tested).
- Offline copy: kept in the phone's IndexedDB under the signed-in person's id, holding only what the server already let that person see (never the other person's private details or Surprise Mode plaintext), and deleted on sign-out. The Surprise Mode key is stored only if "keep unlocked on this phone" is chosen, as a non-extractable key, and deleted on lock or sign-out. The service worker never caches /api/.
- Retried changes: operation ids are per person (one person can't replay or block the other's), kept 14 days (tested).
- Date Night Draft swipes: the other person's swipe on an idea is withheld by the server until you've swiped on it (tested); swipes only change through idea-swipe.
- Shift-end notes: the body is withheld by the server until the unlock time; a total surprise isn't listed at all; search, export and history never expose a sealed note (tested).
- Voice notes: members only; real audio type checked (WebM, MP4/M4A, Ogg); random private R2 keys never sent to the browser; a voice note on a sealed shift-end note isn't listed or playable for the recipient until it unlocks (tested); deleted files are removed from R2. The microphone is allowed by Permissions-Policy only on /dayweave/ (and NEXUS), and only used when the person taps record.
- Safe home: check-ins are a status the person sets by tapping; reminders only use the confirmed shift end time; no location is collected.
- Mood weather: only the owner can set it; the other person's past moods are withheld by the server (only today and yesterday are shared); not in history or search (tested).
- What should we eat?: only a rounded search point (2 decimals) is sent from the server to OpenStreetMap's Overpass and Nominatim services; the phone's location is asked only when "where I am now" is chosen, rounded on the phone, used for that one search and not stored (the round keeps only the label "Where you were"); the home area is a rounded town/ZIP point. Geolocation is allowed by Permissions-Policy only on /dayweave/. Each person's swipes are withheld from the other (only a count is shared); rounds stay out of history and search and are deleted after 7 days (tested).
