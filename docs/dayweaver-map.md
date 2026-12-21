# DayWeaver: where things live, and what to check before pushing

DayWeaver is the private couples' app at `/dayweave/`. This page covers what loads when the app opens, which
file does what, and the checks that keep updates from breaking it. Read the checklist first.

## Before you push (every DayWeaver change)

Each of these broke at least once in Builds 92–103. The tests catch all of them, but only if someone looks at them.

1. **Run `npm test` and make sure nothing new fails.** Cloudflare publishes every push to main right away, so the
   tests are the only thing standing between a mistake and your phones. On a dev machine, the 5 stream-schedule tests fail for
   local reasons; on GitHub every test should pass. A red ✗ on a commit means something is broken.
2. **Bump the build in all four places together:** `dist/dayweave/version.json` (`version` and `release`),
   `CACHE` in `dist/dayweave/sw.js`, `data-build="…"` on the `recovery.js` tag in `dist/dayweave/index.html`, and
   the `?v=` of every file you changed. If `data-build` is stale, a failed start tries to restore an old version.
3. **New database table → add a migration at the end of `MIGRATIONS` in `lib/schema.js`.** Don't run
   `CREATE TABLE` at request time. Once the schema is current, the site skips those statements, so the table never
   gets made in production.
4. **New table, or new browser-storage key → add it to `lib/privacy-map.js`** (`TABLES` / `DEVICE`), saying what is
   kept and for how long. `tests/privacy.test.mjs` checks this.
5. **Calling `Module.thing()` from another file → make sure the module returns `thing`.** These modules are
   `const Name=(()=>{ … return {…} })()`. A name missing from that `return` only fails in the browser.
   `tests/dayweaver-modules.test.mjs` checks this.
6. **Changed a behavior on purpose → update the test that described the old one**, in the same commit, with a line
   saying why. Don't delete it.
7. **Private data stays private.** The other person's private items are masked in `forViewer`
   (`lib/dayweave-data.js`); owner-only kinds go in `OWNER_ONLY`. AI features send only what both people agreed to
   share, and store no questions or answers.

## What loads when the app opens (measured Dec 21, Build 103)

- 52 JS/CSS files in a fixed order (see `index.html`): 1.15 MB as written, about 394 KB compressed as the site
  serves them.
- The first open on a phone downloads those files. After that, the service worker serves them from the phone.
  A repeat open was ready in about 0.5 s, or 1.1 s with the CPU slowed 4× to act like an older phone.
- **Not loaded at startup:** `scenes/` (2.5 MB, only the scene you picked) and `reader/` (5.9 MB, the on-phone
  schedule reader, only when you scan a schedule).
- The biggest startup files are `motion.js` (scene animation, 134 KB), `couple.js` (116 KB), `activities.js`
  (111 KB) and `moments-tools.js` (90 KB). To make the first open lighter, start there: load a feature's file
  when its screen first opens, not at startup.

## The app in the browser (`dist/dayweave/`)

| File | What it does |
|---|---|
| `recovery.js` | Loaded first. If the app fails to start, asks the service worker for the last good build. |
| `sw.js` | Service worker: offline copy of the app, push notifications, Android share target (`/dayweave/share-in`). |
| `weave.js` | App shell: sign-in, joining by invite, onboarding, navigation, syncing (`pollSync`), the snapshot. |
| `start.js` | Starts the app after every other file has loaded, then tells `recovery.js` it started. |
| `refine.js` (`Refine`) | Navigation, sheets, foreground lifecycle, in-app sounds, release channel, lock and blur. |
| `appearance.js` (`DWLook`), `gallery.js`, `living.js`, `motion.js` (`DWRender`), `coast.js`, `edition.js` | Scenic themes: the artwork, animation layers and the Home foreground. Looks only; no household data. |
| `dashboard.js` | Home and its card layout. |
| `timeline.js`, `threads.js`, `calendar.js` | The day timeline, calendar ribbons, the calendar, shifts and events. |
| `rest.js` (`DWRest`), `match.js` (`DWMatch`), `sleep.js` | Household clock math, finding shared free time, sleep windows. |
| `shifts.js` + `reader/` | Reads a work-schedule screenshot on the phone. The image never leaves the device. |
| `kitchen.js` | Meals, recipes, cook-along, groceries. |
| `household.js`, `organize.js` (`Organize`) | Chores, tasks, routines, pantry; the dock and section layout. |
| `feeding.js` (`DWFeedSlot`), `pets.js` | Which meal a feeding counts for (shared with the server), and the pet hub. |
| `couple.js` | Photos, date ideas, plans together. |
| `activities.js` | Loose plans, Free/Paid activities, Find places nearby, weather. |
| `moments.js`, `moments-tools.js`, `letters.js` | Moments, the draft swiper, the year in review, handwritten letters. |
| `pulse.js`, `together.js`, `companion.js` (`Companion`) | Check-ins, shared views, the daily brief. |
| `assist.js`, `planning.js`, `guide.js` (`DayGuide`) | Quick entry, the planner's draft parser, the on-phone assistant (read-only; changes go through editors). |
| `notices.js` | The bell: inbox, swipe to clear, snooze, notification reliability. |
| `organizer.js` (`Commands`) | Running late, status, search, activity history. |
| `atlas.js` (`Atlas`) | The More hub. |
| `weaver.js` (`Weaver`) | The opt-in Weaver AI screen. |
| `diagnostics.js` (`HealthPanel`) | Delivery and health diagnostics. |
| `symbols.js` | Icons. |
| `fitness.js`, `fitness.css` (`Fitness`) | Private Fitness tracker for one member (More → Just for you). Shown only when `me` says `fitness: true`; its records stay in memory, never in `D`. Train has "Import a plan" (pasted text → routines with weekdays) and Today shows the day's scheduled workout. |

## The server (`lib/` and `functions/api/dw/`)

All requests go through `functions/api/dw/[action].js` → `lib/dayweave.js` (accounts, sessions, routing).

| File | What it does |
|---|---|
| `dayweave-data.js` | Saving and loading every item kind (`dw_items`), validators (`V`), per-person masking (`forViewer`). |
| `dayweave-activity.js` | Who changed what, kept 90 days, with undo. |
| `dayweave-notify.js` | Reminders, the bell, push, the minute tick (`runTick`), the "already sent" record (`dw_sent`). |
| `dayweave-clash.js` | Schedule clashes for plans, events and surprises (never pet feeding). |
| `dayweave-pets.js`, `dayweave-sitter.js` | Fed already?, and the pet-sitter link. |
| `dayweave-hooks.js` | "Hey Siri" shortcut keys (stored only as a hash) and what each phrase does. |
| `dayweave-questions.js`, `dayweave-question-set.js` | The daily question: 320 built-in, plus AI-written and your own. |
| `dayweave-share.js` | Share to DayWeaver. |
| `dayweave-eat.js`, `dayweave-spots.js`, `dayweave-weather.js`, `dayweave-room.js` | What should we eat or do (incl. Old favorites), places nearby, weather, and "Read the room" (energy, rain, sunset shaping a vote). |
| `dayweave-recipe.js`, `dayweave-pantry.js`, `dayweave-schedule.js` | Recipe snap, fridge scan, schedule screenshots (drafts only; nothing saved until you confirm). |
| `dayweave-fit.js` | Fitness: who has it (dashboard, `dw:fitOwner`), its validators, photo/label/barcode reads, Open Food Facts lookups, recipe estimates, weekly check-in. Its kinds are SELF_ONLY. |
| `dayweave-weaver.js` | Weaver AI: opt-in per kind of information, 15 a day, stores no questions or answers (`dw_weaver`). |
| `dayweave-planning.js`, `dayweave-shared.js`, `dayweave-diagnostics.js` | Planner helpers, shared helpers, delivery receipts. |
| `workers/dayweaver/` | The once-a-minute clock that runs reminders on time. |
