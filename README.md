# Dismeigh Online Portfolio

A personal portfolio and creator hub for Dismeigh, featuring streaming links, car photos, gaming clips, sponsors, a calendar-driven stream schedule, and Denizen Technologies.

## Layout

| Path | What it is |
| --- | --- |
| `dist/` | The website itself (HTML, CSS, images, clips) |
| `functions/api/schedule.js` | `/api/schedule`: reads the stream calendar and returns upcoming streams as JSON |
| `lib/schedule.js` | Calendar parsing (recurring streams, skipped dates, moved dates, cancellations) |
| `package.json` | Pins `ical.js`, which Cloudflare installs for the function |

## Cloudflare Pages deployment

Connect this GitHub repository to a **Cloudflare Pages** project using Git integration (Workers & Pages → Create → Pages → Connect to Git).

| Setting | Value |
| --- | --- |
| Production branch | `main` |
| Framework preset | None |
| Build command | `exit 0` |
| Build output directory | `dist` |
| Root directory | Leave blank |

Then under **Settings → Variables and Secrets**, add:

| Variable | Value |
| --- | --- |
| `TURNSTILE_SITE_KEY` and `TURNSTILE_SECRET` | Optional spam check on the forms that message you (`lib/turnstile.js`). In Cloudflare: **Turnstile → Add widget**, hostnames `denizen-dismeigh.com` and `www.denizen-dismeigh.com`, mode **Managed**. Paste the site key and the secret here (secret as an encrypted secret). Needs both; with either missing the forms work without the check. |
| `CALENDAR_FEED_URL` | Optional, only for the one-time "bring over past streams" button in the dashboard's Streams tab (the old Calendar.online ICS link). The stream schedule itself now lives in the dashboard. Safe to delete after importing. |

Redeploy once after adding the variable. Every push to `main` deploys automatically.

### Custom domain

`www.denizen-dismeigh.com` and `denizen-dismeigh.com` are connected as custom domains on the Pages project (project name `online-portfolio`). The site moved off GitHub Pages in November 2026.

### DayWeave (/dayweave/)
A private planner for Dismeigh and his girlfriend with its own invite-only accounts (two at most), separate from the dashboard sign-in. Invite and reset links come from Dashboard → DayWeave. Code: `dist/dayweave/`, `lib/dayweave.js`, `functions/api/dw/`. Docs: `docs/dayweave/`.

### Stash (/dashboard/stash/)

Dismeigh's private budget app (spending, bills, goals, shifts and paydays, sleep, side hustles and more), behind the
dashboard sign-in. It's **end-to-end encrypted**: every item is encrypted in the browser (AES-256-GCM) before it's
sent, and the server only stores ciphertext in `stash_docs` (`lib/stash.js`, migration 42). The data key is kept only
"wrapped" by the Stash password (PBKDF2, 600k rounds), a recovery key, and optionally a Face ID passkey (WebAuthn PRF).
Changing the lock or erasing Stash needs a fresh Face ID / code. Stash locks itself after 10 minutes in the
background. AI help (receipt photos, quick log, Ask) runs on Workers AI: only what one request needs is sent, nothing
is kept, capped at 150 a day. The page ships no inline code (every handler is registered in `app.js`), so the strict
Content Security Policy applies unchanged. It can be added to a phone's Home Screen as its own app (own manifest).
Tests: `tests/stash.test.mjs`.

- **Income from the dashboard:** `GET /api/admin/stash?income=YYYY-MM-DD` lists Ko-fi tips and client/care-plan payments since that day; the phone files them as encrypted income (ids `kofi_*` / `pay_*`, never twice), sorted into side hustles. Starts from the day it's turned on unless you ask for the last 30 days.
- **Bank (Chime):** SpotMe limit draws a floor on the forecast and the bank card; MyPay advances are logged with the instant fee (3%, $2–$5) and paid back automatically from the next paycheck.
- **Overdraft guardian:** the phone sends only alert times and a level (`{action:'alerts'}`, stored as `stash:alerts`, not backed up); `maybeStashAlert` on a page visit sends push kind `stash` with the generic text "Stash needs a look". No amounts leave the phone.
- **Browser check:** `python3 scripts/stash-check.py` (runs in the Screenshot checks workflow) makes, edits and deletes every kind of data through the real forms and confirms each survives a reload and unlock, taps every button on every screen, and checks panels fit a phone screen.

### Under the Hood (/under-the-hood/)

"Building Dismeigh" case file plus two free tools in `dist/hood.js`: the Discord server builder and the theme
builder (with WCAG contrast checks, CSS export and share links). Both run only in the browser; "Send with a quote
request" hands a short summary to the Work page's quote form through sessionStorage (`dm-blueprint`), and nothing
is sent until the visitor submits. The case file's numbers are checked by a test, so update them if it fails.

### Transmissions and Captain's Quarters (hidden until ready)

- **Transmissions** (`/transmissions/`, posts at `/transmissions/<slug>/`, RSS at `/transmissions/feed.xml`): written in
  the dashboard (Content tab → Transmissions) with drafts, a "publish on" date and a cover picture (cleaned of photo
  data in the browser). `lib/transmissions.js`, migration 39. The body uses a few simple marks and is only ever turned
  into page elements by `dist/transmissions.js`, never inserted as HTML. New posts also appear on The Signal.
- **Captain's Quarters** (`/gear/`): the gear list (Content tab → Captain's Quarters).
- Both stay hidden everywhere (404, no menu links, not in search or the sitemap) until they're live: Transmissions once
  a post is published and its day has come; Captain's Quarters once it's switched on and has at least one item.
  `lib/livepages.js` decides; `/api/livepages` tells the menu (links carry `data-when`), and `/sitemap.xml` is served
  by `functions/sitemap.xml.js`, adding them when live.

### Work With Dismeigh (/work/)

The professional hub: four areas up top (Development & Technology, Voice Acting, Content & Collaborations, Community
Building), each linking to its own place (rates, builder and quote form below; /voice/ and /casting/; the press kit's
collab and sponsorship forms at /press/#collab and /press/#sponsor; the 757 Anime Club case file and /crew/). Voice is
quoted per project (`/work/?service=voice#quote`), never from the website price list.

### Home page layout (after the profile, sponsors and Support & Shop)

Trailer (when on) → Ship's Console (live status, next stream, the follower goal, which always shows; the co-op, streak,
On this day and death counter rows only appear when they apply) → This Week's Streams (game nights only when one is
scheduled) → The Signal → Gaming Clip Chaos (tabs: Featured Clips, the site-hosted clips, default; YouTube, from
`/api/youtube`) → Currently in Session (built from the game library, Currently watching, the music spotlight, the
Garage build and The Signal; no editor of its own) → The Journey So Far → Explore the Ship (Bounty Run, Your Choice
while a vote is open, Ship's Log). The full game-night Hall of Fame is on `/crew/#hall-of-fame`.
There's no automatic first-visit tour: Pluto gives it when asked ("Show me around", or `/?tour=1`).

### Ship Configuration, forms and the inbox

- **Ship Configuration** (footer button, or `#settings` on any page): every visitor preference in one panel, saved on
  the device only (Pluto, his unprompted comments, his hats, less motion, the title intro, holiday looks, falling effects,
  the cursor), plus a link to alerts and "Restore defaults". It uses the same `dm-*` keys as before, so nothing reset.
  Switches only turn things off; the device's reduce-motion setting always wins. There are no sound effects on the site.
- **Public forms** use `window.dmSubmit` (app.js): the button is locked while sending, "sent" only appears when the
  server accepted the request, errors move focus to the field to fix, and results are announced to screen readers.
  Each form keeps its own fields, wording and server-side checks (bot trap, timing, rate limits).
- **Dashboard inbox** (`lib/inbox.js`): adds voice inquiries, Ship's Log entries held for an OK, Dispatch letters and
  game/anime recommendations; categories, search, sorting, Open/Snoozed/Resolved/Archived views, status labels (New,
  Read, Waiting on them, Replied, Resolved, Archived) and a private note per item (migration 40). Labels never send
  anything, and nothing here makes anything public.

### Performance and cleanup (December 2026)

Measured with `/tmp`-style Playwright runs against the local dev server (outside services blocked so runs are
comparable; median of 3, uncompressed sizes from the browser's resource timing):

| Page | Before | After |
|---|---|---|
| Home (desktop) | 56 requests, 5 duplicated; script 103 ms; main-thread tasks 702 ms | 50 requests, none duplicated; script 76 ms; tasks 409 ms |
| Home (phone) | script 86 ms; tasks 441 ms | script 53 ms; tasks 372 ms |
| The Signal (desktop) | layout shift 0.476 (the footer jumped when posts loaded) | 0.002 |
| Ship map | 18 requests (What's new fetched twice); layout shift 0.037 | 17 requests; 0 |

What changed: `dmGet` (app.js, home.js, log.js) gives each address one request per page view; "Since you were
last here" only fetches when it has something to show; lists that load later hold their space; 51 CSS selectors for
removed features were deleted (old homepage Shelf, wallpapers, extras grid, old Hall of Fame layout and others).
Checked and kept: every API endpoint has a caller (the dashboard builds some names in code); every media file is
referenced. Not done: converting the fonts to .woff2 (needs a compression library this environment can't install;
`fonttools` with `brotli` can do it: `pyftsubset` or `fontTools.ttLib` with `flavor='woff2'`).

### Navigation

The top bar, its dropdowns and the footer come from one list in `scripts/nav.mjs` (with `DESC`: the short plain-language line under themed names in the dropdowns, like "The Signal: Latest news & updates"): six sections (Watch, About,
Voice, Work, Garage, Explore). Edit the list, then run `node scripts/nav.mjs` to write it into every page. The
tests fail if a page's menu is out of date or links to a page that doesn't exist. The Ship map tags each room
with the same sections.

## Twitch live status

`/api/live` (`functions/api/live.js`, `lib/twitch.js`) tells the site, the go-live alerts and the dashboard health light whether Dismeigh is live.
It asks Twitch directly when these two secrets are set, and falls back to decapi.me otherwise:

- `TWITCH_CLIENT_ID` and `TWITCH_CLIENT_SECRET`: from a free app at dev.twitch.tv/console (Register Your Application, OAuth redirect `http://localhost`, category Website Integration, client type Confidential).

## Stream schedule

Add, move or cancel streams in the Calendar.online calendar. The site picks up changes within about five minutes. It shows the next stream (or "On Now" while one is running) and up to four more in the next 90 days, in Eastern time.

## Private dashboard and Ko-fi goal bar

`/dashboard/` is Dismeigh's private dashboard (not linked anywhere, not indexed). It switches the Ko-fi goal bar on and off,
sets what it's for, the amount, and whether it also shows in the Garage.

Secrets (Pages project → Settings → Variables and Secrets), then redeploy:

- `DASHBOARD_PASSWORD`: the dashboard password, 12+ characters. Changing it logs out every session.
- `KOFI_VERIFICATION_TOKEN`: from Ko-fi → Settings → More → API. Set Ko-fi's webhook URL to `https://www.denizen-dismeigh.com/api/kofi`.

Login is two steps: the password, then a 6-digit code from an authenticator app (set up on the first login).
Maintenance mode (Site tab) swaps every public page for the "Ship's in the shop" page (`dist/maintenance.html`, served with a 503) via `functions/_middleware.js` and `lib/maintenance.js`. The dashboard, all `/api/` routes (Ko-fi webhook included) and static files keep working. Private notes live in `lib/notes.js` (Notes tab, owner-only).

Phone alerts (Alerts tab) use Web Push from `lib/push.js`: the site's push key is made on first use and stored encrypted with the dashboard password (changing the password means turning alerts on again). Alerts go out for Ship's Log entries, Ko-fi payments (amount only), goal milestones and failed logins (at most every 10 minutes). Alert text is end-to-end encrypted; only Apple/Google/Mozilla/Microsoft push addresses are accepted.

Lost the phone? Use one of the backup codes (Logins tab → Backup codes; each works once in place of the 6-digit code). No codes left? Change `DASHBOARD_PASSWORD`: that signs out every session, resets two-step login and voids old backup codes.

How it works: `lib/admin.js` (password + authenticator code, signed HttpOnly cookie for 12 hours, 5 wrong tries per 15 minutes), `lib/kofi.js`
(webhook, goal, progress), `functions/api/admin/*` (login, twostep, logout, goal), `dist/dashboard.js`, `dist/qr.js`, `functions/api/kofi.js`, `functions/api/goal.js`, `dist/goal.js`.
Ko-fi payments keep only amount, type, currency and time (tables `kofi_payments`, `site_settings` in the ARCADE D1 database).

### Everything else in the dashboard

Tabs: Overview (private stats), Ko-fi goal, Content (bounties, pinned clip, quotes, lore, verdicts, crew), Ship's Log
moderation (pin, hide, delete), Arcade (remove scores or every score under a name), Banner & looks (site-wide banner,
force or turn off holiday looks), Logins (last 90 days of logins and failed tries).

- Content saved from the dashboard lives in D1 (`site_settings`, keys `content:*`) and wins over the JSON files in `dist/`.
  Until a section is saved once, the site keeps using its file. The site reads content from `/api/content/<name>`.
- Stats: `/api/hit` counts views per page per day (table `page_views`), with no IP, cookie or browser details.
- The dashboard installs as its own app (`/dashboard/manifest.webmanifest`, scope `/dashboard/`).

### The Journey, Pluto the guide and the intro trailer

- **The Journey So Far** (`/journey/`): milestones written in the dashboard (Content tab) become numbered sessions.
  Tables `journey_items` and `journey_media` (migration 37, `lib/journey.js`); pictures in R2 under `public/journey/`,
  cleaned of photo data. Drafts never leave the dashboard (`/journey/?preview=1` shows them to you). Up to 3 featured
  milestones appear on the homepage. APIs: `/api/journey`, `/api/journeyimg`, `/api/admin/journey`.
- **Pluto, the site guide**: tap Pluto, then "Ask Pluto about Dismeigh". Answers come from your own answers
  (Content tab → Pluto the guide) and from public site data (live, schedule, games, Journey, What's new), never made
  up. Runs entirely in the visitor's browser (`dist/pluto-guide.js`, loaded only when opened); nothing typed is sent.
  Chat commands (`!zoomies` etc.) move Pluto on the homepage and the stream overlay; see `scripts/pluto-check.py`.
- **Intro trailer** ("More Than Meets the Eye"): hidden until you add a video (upload or YouTube) and switch it on
  (Content tab → Intro trailer). Poster, captions (WebVTT) and transcript supported; nothing loads until play.
  Settings in `site_settings` (`trailer`, `trailer:vtt`), files in R2 under `public/trailer/` (`lib/trailer.js`).
  How to make the trailer: [docs/intro-trailer-production.md](docs/intro-trailer-production.md).
- **The Signal** (`/signal/`, homepage section, Ship map board): one feed. Your What's New posts (Content tab →
  What's new, now with category, pin, draft and a future date for scheduling) plus automatic entries from YouTube,
  finished streams, Journey chapters, the current event and game nights (`lib/signal.js`). Content tab → The Signal
  switches sources off, hides single entries or whole categories, and sets how many show on the homepage (a mix: at
  most 2 per category). Drafts and future posts are never public. APIs: `/api/signal`, `/api/admin/signal`.
- **Footer odometer**: shows a real creator statistic instead of the visitor count (Site tab → Creator statistic):
  days since the channel began, streams on the schedule, or hours/streams tracked live (`lib/creatorstat.js`,
  `/api/creatorstat`). The visitor total is still counted, privately: it only shows in that dashboard card.
- **Journey extras**: subtitles, scheduled chapters ("Publish on", hidden until that day), and a "From the archives"
  section with Flight jacket patches and Rewind years.
- **Pluto's secret hints**: "Give me a hint" gets a clue for a secret this visitor hasn't found (read from their own
  browser), "bigger hint" a nudge, never the answer (Content tab → Pluto the guide → Secret hints). "What should I
  explore next?" suggests a deck they haven't visited. What's new answers come from The Signal.
