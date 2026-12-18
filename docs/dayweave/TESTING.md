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
- Guest links and Dinner duel (tests/dayweave.test.mjs, two tests): link stored only as a hash; made-up links find nothing; guests can't swipe before joining; your saved list and the search area stay hidden from guests; names cleaned; nobody sees anyone else's answers; both of you saying yes isn't enough while a friend hasn't; a new link kills the old one while joined friends keep going; the round id alone gets nobody in; another site's page is refused; turning the link off. Dinner duel: pantry ranking with staples, missing list and time; separate from the food round; match notification; guests refused.
- Two-phone + friend walkthrough (t_p12): invite link copied, friend's page (link removed from the address bar, private list absent), friend joins and swipes, Alex sees the friend, all three agree → "You all picked" on both phones and "Everyone picked" on the friend's page; Dinner duel with a real recipe and pantry, cook card, match, "Make it tonight's dinner" and missing items added to groceries; Home cards for both rounds; accessibility checker clean on every new screen; no console errors on any phone.
- Not tested here: the share sheet on real iPhone/Android, and real OpenStreetMap results (both need a real phone and network).
- Recipe snap, Fridge scan, Leftovers (tests/dayweave.test.mjs, three tests): internal and odd links refused (http, IP addresses, localhost, .local, user:pw@, other ports, javascript:), a redirect to an internal address refused, schema.org recipe read with no AI (sections, durations, servings, HTML cleaned), AI fallback for a TikTok-style caption, screenshot read, members only, reading saves nothing; scan dates (no year, impossible dates, too old), one-item mode keeps one, duplicates dropped, members only, unreadable photo → 422, scanning saves nothing; leftovers need a made date, good-until computed, 5 PM reminder the day before (with daylight-saving time checked), either of you can mark eaten, open leftovers first in Dinner duel and finished ones left out.
- Walkthrough (t_p13): recipe from a link and from a screenshot into the form and saved; shelf scan with one item unticked; one-at-a-time scan twice (second tops up the first and keeps its date); leftovers added, "Ate one", Home card, leftover first in Dinner duel, both pick it, "We're eating it tonight" adds dinner and marks it finished; accessibility checker clean on every new screen; no console errors.
- Not tested here: real recipe sites, real Workers AI reading of real photos (both need the live site), and the camera opening on real phones.

