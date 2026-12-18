# DayWeave — testing

- `tests/dayweave.test.mjs` (runs with `npm test`): invites (dashboard-only, step-up, single use, hashed), two-member cap, signed-out access, dashboard ↔ DayWeave cookie isolation, partner view limits, profile/household validation, cross-site requests, sign-in rate limit and same error for wrong email/password, sessions (list, end, sign-out), password change, owner reset links, passkey challenges and cap, page headers / CSP / sitemap.
- Browser walkthrough (phone size): owner makes invite → join → onboarding → every tab → theme + light mode → security → sign out / in → second person joins → partner shows → third invite refused. Run with the local test server.
- Not yet tested on a real iPhone: Face ID registration and Home Screen install.

- Phase 2 server tests: shifts never repeat, overnight, owner-only, bulk entry and duplicates, private events masked, stale edits refused, personal votes/favorites, grocery bulk add, check-off and sync.
- Phase 2 two-phone walkthrough: shift form, partner shift + private event, Our time, bulk week, calendar views, day view, recipe → meal plan → groceries, suggestions and votes, live check-off seen on the other phone within seconds, "What should we eat?", edit conflict.

## Real-phone checklist (do once on each phone after Phase 6)
His iPhone (Safari) and her Android phone (Chrome):
1. Open the invite link, create the account, add Face ID / fingerprint, sign out and sign back in with it.
2. Add to Home Screen (iPhone: Share → Add to Home Screen; Android: menu → Install app). Open it from the icon.
3. Us → Notifications → Turn on notifications → Send a test. Lock the phone and have the other person tap "Running late": the notification should arrive.
4. Add a photo from the camera roll to a memory. Check it shows on the other phone.
5. Her phone: 📷 on Home → pick a work-schedule screenshot → check the days → add them.
6. Turn on airplane mode, check a grocery item and add one, reopen DayWeave (it should open), turn airplane mode off: the pill should say synced.
7. Surprise Mode: set a passcode, add a gift idea, lock, unlock. The other phone must show nothing.
8. Calendar subscription: Us → Calendar subscription → Add to calendar. Shifts should appear in the phone's calendar within an hour.
