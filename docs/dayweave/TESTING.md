# DayWeave — testing

- `tests/dayweave.test.mjs` (runs with `npm test`): invites (dashboard-only, step-up, single use, hashed), two-member cap, signed-out access, dashboard ↔ DayWeave cookie isolation, partner view limits, profile/household validation, cross-site requests, sign-in rate limit and same error for wrong email/password, sessions (list, end, sign-out), password change, owner reset links, passkey challenges and cap, page headers / CSP / sitemap.
- Browser walkthrough (phone size): owner makes invite → join → onboarding → every tab → theme + light mode → security → sign out / in → second person joins → partner shows → third invite refused. Run with the local test server.
- Not yet tested on a real iPhone: Face ID registration and Home Screen install.

- Phase 2 server tests: shifts never repeat, overnight, owner-only, bulk entry and duplicates, private events masked, stale edits refused, personal votes/favorites, grocery bulk add, check-off and sync.
- Phase 2 two-phone walkthrough: shift form, partner shift + private event, Our time, bulk week, calendar views, day view, recipe → meal plan → groceries, suggestions and votes, live check-off seen on the other phone within seconds, "What should we eat?", edit conflict.
