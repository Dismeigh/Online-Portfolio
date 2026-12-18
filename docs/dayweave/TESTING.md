# DayWeave — testing

- `tests/dayweave.test.mjs` (runs with `npm test`): invites (dashboard-only, step-up, single use, hashed), two-member cap, signed-out access, dashboard ↔ DayWeave cookie isolation, partner view limits, profile/household validation, cross-site requests, sign-in rate limit and same error for wrong email/password, sessions (list, end, sign-out), password change, owner reset links, passkey challenges and cap, page headers / CSP / sitemap.
- Browser walkthrough (phone size): owner makes invite → join → onboarding → every tab → theme + light mode → security → sign out / in → second person joins → partner shows → third invite refused. Run with the local test server.
- Not yet tested on a real iPhone: Face ID registration and Home Screen install.
