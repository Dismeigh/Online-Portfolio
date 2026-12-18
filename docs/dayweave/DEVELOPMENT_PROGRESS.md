# DayWeave — progress

## Phase 1 — foundation ✅ (Dec 17, 2026)
Accounts (invite-only, max two, password + Face ID), sessions and devices, owner invite/reset page in the dashboard, onboarding, household settings, Modern Slate / Woven Home / Soft Evening in dark, light and automatic, work schedule colors, floating navigation with Home, Calendar (month view), Create, Lists and Us, Add to Home Screen, offline shell, docs and tests.

Shown as "Coming soon": every module from Phase 2 on.

## Phase 2 — daily life ✅ (Dec 17, 2026)
Work shifts (dated only — the server refuses any repeat fields; overnight; several per day; statuses incl. day off, PTO, sick, vacation), bulk entry for a week (each day saved as its own shift, duplicates skipped), calendar month / week / agenda with filters, day view, calendar events (shared or private — the partner only gets a busy block), Our time (only from confirmed days; unknown otherwise; events count as busy), Home with real schedules, Our time, meals and grocery count, meal planner (breakfast/lunch/dinner per day, who's eating, who's cooking, copy and move), recipe library (ingredients parsed from plain lines, steps, favorites per person), suggestions with personal votes, "What should we eat?", grocery list with aisles, quick add ("2 lb chicken"), check-off, assignment, "add what the next 7 days of meals need" (combines matching ingredients, skips what's already listed, never removes manual items), live sync every 5 seconds, edit conflicts refused instead of overwritten.

Not yet: pantry-aware grocery math and shopping mode extras (Phase 3), leftovers tracking (Phase 3), schedule screenshot import (Phase 5).

## Phase 3 — household ✅ (Dec 17, 2026)
Chores (one-time or repeating daily / weekly on chosen days / monthly; me, partner, either, both or take turns — turns pass automatically; checklists; undo; history; no scores), routines (ordered steps, ticked off per day), pantry and household inventory (locations, quantities, running-low level, use-by dates, change history; running-low items go to groceries in one tap), shopping mode (big checkboxes, progress, "put it away" adds what was bought to the pantry and records the trip), "We made it" on a planned meal (review which ingredients come out of the pantry — never automatic, no unit conversion), notes (shared, just me, surprise with reveal now or on a date; color, pin per person, checklist, archive, search — private and unrevealed surprise notes never leave the server for the partner), pets (profile, care tasks, care history, vet visits, weight log), garage (vehicles, maintenance by miles and/or months, service / repair / mod history, inspection, registration and insurance dates — no costs). Home shows responsibilities, today's routines, pet care and a "Heads up" card (vehicle reminders, expiring and running-low items). "Today" for chores and routines follows the household time zone.

Not yet: notifications for routines and reminders (Phase 5), leftovers tracking, Surprise Mode end-to-end encryption (Phase 4 — Phase 3 surprise notes are protected by the server).

## Phase 4 — relationship and travel ✅ (Dec 18, 2026)
Our Story (time together, next anniversary, milestones, on-this-day memories, a small celebration on the anniversary that's skipped with reduced motion), date nights (idea library with categories, personal favorites, "pick one for us", free evenings worked out from confirmed schedules, plans go on the shared calendar and Home, past dates can be saved as memories), memories and timeline (photos, year filters, search, favorites, milestones, links to trips, dates and bucket list items), photo albums (upload, captions, reorder, cover, download, remove; photos are shrunk and re-saved on the phone so location and camera data are dropped, the server refuses any that still carry it, and they're stored privately in R2 and only served to the two of you), bucket list (completing one offers to add it to the timeline), shared wishlist (no prices), countdowns (yearly, pinned per person, on Home; the anniversary and trips are added automatically), trips (itinerary by day, places, bookings typed in by you, packing split by person or shared, before-we-go checklist, cover photo, on the calendar, countdown, trip memories; no budgets, expenses or documents), and Surprise Mode.

Surprise Mode is end-to-end encrypted: a key made on the phone, locked with a separate Surprise passcode (PBKDF2, 600,000 rounds, AES-GCM). The server stores only ciphertext and never sends it, or any sign that it changed, to the other person. Gift ideas, surprise dates (optionally blocking the time as "busy"), birthday/anniversary plans, private notes and checklists. Reveal is manual by default; automatic reveal happens when the writer next opens DayWeave with Surprise Mode unlocked (or "keep unlocked on this phone" on). Older Phase 3 private notes can be moved in and encrypted. A forgotten passcode can't be recovered — only reset (deletes the surprises).

Not yet: countdown and departure reminders (Phase 5 notifications), photos inside Surprise Mode items.

## Added before Phase 5 (Dec 18, 2026)
- Work shifts from screenshots: choose one or more screenshots of a work-schedule app; Cloudflare Workers AI (Llama 4 Scout, falling back to Llama 3.2 Vision) reads the days, times and workplace; the year is worked out from the weekday; "No shift scheduled" days become days off. Everything is shown for review and editing first — nothing is saved until approved, each day is its own shift (never repeating), and days already on the calendar are skipped. The image is read once and not stored; 60 reads a day for the household.
- Restaurants: date ideas in the Restaurants group get "Want to try / Been there", "We went!", a personal "would you go back?" for each of you, a map link, "Pick one for us" (leans toward favorites), and adding a whole pasted list at once (lines starting with ✓ go in as been there).

## Later phases
5 notifications, Running Late, Weekly Weave, search, automations, schedule screenshot import · 6 offline editing, conflict handling, full security and device testing.

## Known limits
Plus Jakarta Sans / Inter files aren't bundled yet (system font used). Native Home Screen widgets aren't possible for a web app. iPhone web apps can't sync in the background; data refreshes when the app opens.
