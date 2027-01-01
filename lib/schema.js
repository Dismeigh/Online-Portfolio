// Database schema in one place. Every table and column the site uses, as a numbered list of changes that runs once per
// database (version kept in site_settings 'schema:version'). The middleware runs it before any function, then hands
// functions a database wrapper that skips the old per-feature "CREATE TABLE IF NOT EXISTS" / "ADD COLUMN" checks, so a
// normal request makes no schema calls at all. To change the schema: add a new entry at the END of MIGRATIONS (never
// edit an old one), and keep the feature's own CREATE/ALTER too (it's what the local test server uses).
export const MIGRATIONS = [
  // 1: every table and index as of Nov 30, 2026
  [
    "CREATE TABLE IF NOT EXISTS site_settings (key TEXT PRIMARY KEY, value TEXT NOT NULL)",
    "CREATE TABLE IF NOT EXISTS visitors (key TEXT PRIMARY KEY, n INTEGER NOT NULL, created_at INTEGER NOT NULL)",
    "CREATE TABLE IF NOT EXISTS guestbook (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, message TEXT NOT NULL, ip TEXT NOT NULL, created_at INTEGER NOT NULL, hidden INTEGER NOT NULL DEFAULT 0, pinned INTEGER NOT NULL DEFAULT 0)",
    "CREATE TABLE IF NOT EXISTS log_reactions (entry_id INTEGER NOT NULL, kind TEXT NOT NULL, n INTEGER NOT NULL, PRIMARY KEY (entry_id, kind))",
    "CREATE TABLE IF NOT EXISTS log_reacted (entry_id INTEGER NOT NULL, visitor TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (entry_id, visitor))",
    "CREATE TABLE IF NOT EXISTS admin_fails (who TEXT NOT NULL, at INTEGER NOT NULL)",
    "CREATE TABLE IF NOT EXISTS runs (id TEXT PRIMARY KEY, ip TEXT NOT NULL, started_at INTEGER NOT NULL, used INTEGER NOT NULL DEFAULT 0, game TEXT NOT NULL DEFAULT 'bounty')",
    "CREATE TABLE IF NOT EXISTS scores (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, score INTEGER NOT NULL, seconds REAL NOT NULL, ip TEXT NOT NULL, created_at INTEGER NOT NULL, game TEXT NOT NULL DEFAULT 'bounty')",
    "CREATE TABLE IF NOT EXISTS questions (id INTEGER PRIMARY KEY AUTOINCREMENT, q TEXT NOT NULL, name TEXT NOT NULL DEFAULT '', at INTEGER NOT NULL, answer TEXT NOT NULL DEFAULT '', answered_at INTEGER, hidden INTEGER NOT NULL DEFAULT 0, visitor TEXT NOT NULL DEFAULT '')",
    "CREATE TABLE IF NOT EXISTS ask_votes (q INTEGER NOT NULL, visitor TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (q, visitor))",
    "CREATE TABLE IF NOT EXISTS auto_backups (id TEXT PRIMARY KEY, at INTEGER NOT NULL, size INTEGER NOT NULL, data TEXT NOT NULL)",
    "CREATE TABLE IF NOT EXISTS link_clicks (day TEXT NOT NULL, link TEXT NOT NULL, n INTEGER NOT NULL, PRIMARY KEY (day, link))",
    "CREATE TABLE IF NOT EXISTS link_pages (day TEXT NOT NULL, page TEXT NOT NULL, link TEXT NOT NULL, n INTEGER NOT NULL, PRIMARY KEY (day, page, link))",
    "CREATE TABLE IF NOT EXISTS quote_requests (id INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER NOT NULL, name TEXT NOT NULL, contact TEXT NOT NULL, service TEXT NOT NULL, budget TEXT, timeline TEXT, links TEXT, message TEXT NOT NULL, visitor TEXT, status TEXT NOT NULL DEFAULT 'new', keep INTEGER NOT NULL DEFAULT 0)",
    "CREATE TABLE IF NOT EXISTS jobs (id INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER NOT NULL, updated INTEGER NOT NULL, client TEXT NOT NULL, contact TEXT, service TEXT, price TEXT, stage TEXT NOT NULL, due TEXT, notes TEXT, request_id INTEGER)",
    "CREATE TABLE IF NOT EXISTS payments (id INTEGER PRIMARY KEY AUTOINCREMENT, day TEXT NOT NULL, job_id INTEGER, amount_cents INTEGER NOT NULL, method TEXT NOT NULL, note TEXT)",
    "CREATE TABLE IF NOT EXISTS expenses (id INTEGER PRIMARY KEY AUTOINCREMENT, day TEXT NOT NULL, amount_cents INTEGER NOT NULL, category TEXT NOT NULL, note TEXT)",
    "CREATE TABLE IF NOT EXISTS auditions (id INTEGER PRIMARY KEY AUTOINCREMENT, project TEXT NOT NULL, role TEXT, sent TEXT, deadline TEXT, status TEXT NOT NULL, link TEXT, notes TEXT, updated INTEGER NOT NULL)",
    "CREATE TABLE IF NOT EXISTS clip_reacts (clip INTEGER NOT NULL, kind TEXT NOT NULL, visitor TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (clip, kind, visitor))",
    "CREATE TABLE IF NOT EXISTS clip_react_rate (visitor TEXT NOT NULL, hour INTEGER NOT NULL, n INTEGER NOT NULL, PRIMARY KEY (visitor, hour))",
    "CREATE TABLE IF NOT EXISTS clip_votes (month TEXT NOT NULL, visitor TEXT NOT NULL, clip INTEGER NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (month, visitor))",
    "CREATE TABLE IF NOT EXISTS collab_requests (id INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER NOT NULL, name TEXT NOT NULL, contact TEXT NOT NULL, kind TEXT NOT NULL, link TEXT NOT NULL DEFAULT '', message TEXT NOT NULL, replied INTEGER NOT NULL DEFAULT 0, visitor TEXT NOT NULL DEFAULT '')",
    "CREATE TABLE IF NOT EXISTS client_errors (sig TEXT PRIMARY KEY, msg TEXT NOT NULL, src TEXT NOT NULL, line INTEGER NOT NULL, page TEXT NOT NULL, browser TEXT NOT NULL, first INTEGER NOT NULL, last INTEGER NOT NULL, n INTEGER NOT NULL, fixed_at INTEGER NOT NULL DEFAULT 0)",
    "CREATE TABLE IF NOT EXISTS client_error_rate (visitor TEXT NOT NULL, hour INTEGER NOT NULL, n INTEGER NOT NULL, PRIMARY KEY (visitor, hour))",
    "CREATE TABLE IF NOT EXISTS feedback (id INTEGER PRIMARY KEY AUTOINCREMENT, type TEXT NOT NULL, message TEXT NOT NULL, page TEXT NOT NULL DEFAULT '', width INTEGER, browser TEXT NOT NULL DEFAULT '', contact TEXT NOT NULL DEFAULT '', at INTEGER NOT NULL, visitor TEXT NOT NULL DEFAULT '', done INTEGER NOT NULL DEFAULT 0)",
    "CREATE TABLE IF NOT EXISTS game_nights (id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT NOT NULL, game TEXT NOT NULL, at INTEGER NOT NULL, minutes INTEGER NOT NULL DEFAULT 120, slots INTEGER NOT NULL, note TEXT NOT NULL DEFAULT '', open INTEGER NOT NULL DEFAULT 1, created INTEGER NOT NULL)",
    "CREATE TABLE IF NOT EXISTS game_signups (id INTEGER PRIMARY KEY AUTOINCREMENT, night INTEGER NOT NULL, name TEXT NOT NULL, visitor TEXT NOT NULL, at INTEGER NOT NULL, UNIQUE (night, visitor))",
    "CREATE TABLE IF NOT EXISTS game_champs (id INTEGER PRIMARY KEY AUTOINCREMENT, night INTEGER, game TEXT NOT NULL, at INTEGER NOT NULL, winner TEXT NOT NULL DEFAULT '', moment TEXT NOT NULL DEFAULT '', created INTEGER NOT NULL)",
    "CREATE TABLE IF NOT EXISTS viewer_subs (endpoint TEXT PRIMARY KEY, p256dh TEXT NOT NULL, auth TEXT NOT NULL, created_at INTEGER NOT NULL)",
    "CREATE TABLE IF NOT EXISTS kofi_payments (message_id TEXT PRIMARY KEY, type TEXT NOT NULL, amount_cents INTEGER NOT NULL, currency TEXT NOT NULL, at INTEGER NOT NULL)",
    "CREATE TABLE IF NOT EXISTS log_reports (entry_id INTEGER NOT NULL, visitor TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (entry_id, visitor))",
    "CREATE TABLE IF NOT EXISTS meet_checkins (meet TEXT NOT NULL, visitor TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (meet, visitor))",
    "CREATE TABLE IF NOT EXISTS push_subs (endpoint TEXT PRIMARY KEY, p256dh TEXT NOT NULL, auth TEXT NOT NULL, kinds TEXT NOT NULL, label TEXT, created_at INTEGER NOT NULL)",
    "CREATE TABLE IF NOT EXISTS reviews (id INTEGER PRIMARY KEY AUTOINCREMENT, job_id INTEGER NOT NULL UNIQUE, rating INTEGER NOT NULL, text TEXT NOT NULL, name TEXT NOT NULL, service TEXT NOT NULL DEFAULT '', at INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'new')",
    "CREATE TABLE IF NOT EXISTS cat_feeds (day TEXT NOT NULL, visitor TEXT NOT NULL, PRIMARY KEY (day, visitor))",
    "CREATE TABLE IF NOT EXISTS cat_spots (day TEXT NOT NULL, visitor TEXT NOT NULL, PRIMARY KEY (day, visitor))",
    "CREATE TABLE IF NOT EXISTS page_views (day TEXT NOT NULL, path TEXT NOT NULL, n INTEGER NOT NULL, PRIMARY KEY (day, path))",
    "CREATE TABLE IF NOT EXISTS admin_log (at INTEGER NOT NULL, event TEXT NOT NULL, place TEXT NOT NULL, device TEXT NOT NULL)",
    "CREATE TABLE IF NOT EXISTS secret_counts (id TEXT PRIMARY KEY, n INTEGER NOT NULL)",
    "CREATE TABLE IF NOT EXISTS search_terms (day TEXT NOT NULL, term TEXT NOT NULL, n INTEGER NOT NULL, misses INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (day, term))",
    "CREATE TABLE IF NOT EXISTS secret_events (at INTEGER NOT NULL, id TEXT NOT NULL)",
    "CREATE TABLE IF NOT EXISTS referrers (day TEXT NOT NULL, source TEXT NOT NULL, n INTEGER NOT NULL, PRIMARY KEY (day, source))",
    "CREATE TABLE IF NOT EXISTS streams (id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT NOT NULL, start TEXT NOT NULL, minutes INTEGER NOT NULL, repeat TEXT NOT NULL DEFAULT 'none', days TEXT NOT NULL DEFAULT '', until TEXT NOT NULL DEFAULT '', skips TEXT NOT NULL DEFAULT '[]', link TEXT NOT NULL DEFAULT '', note TEXT NOT NULL DEFAULT '', created INTEGER NOT NULL)",
    "CREATE TABLE IF NOT EXISTS stream_stats (id INTEGER PRIMARY KEY AUTOINCREMENT, day TEXT NOT NULL, title TEXT NOT NULL DEFAULT '', minutes INTEGER, avg REAL, peak INTEGER, follows INTEGER, chatters INTEGER, views INTEGER, note TEXT NOT NULL DEFAULT '', created INTEGER NOT NULL)",
    "CREATE TABLE IF NOT EXISTS suggestions (id INTEGER PRIMARY KEY AUTOINCREMENT, kind TEXT NOT NULL, text TEXT NOT NULL DEFAULT '', game TEXT NOT NULL DEFAULT '', context TEXT NOT NULL DEFAULT '', link TEXT NOT NULL DEFAULT '', name TEXT NOT NULL DEFAULT '', at INTEGER NOT NULL, visitor TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT 'new')",
    "CREATE INDEX IF NOT EXISTS guestbook_recent ON guestbook (hidden, created_at DESC)",
    "CREATE INDEX IF NOT EXISTS guestbook_ip ON guestbook (ip, created_at)",
    "CREATE INDEX IF NOT EXISTS runs_ip ON runs (ip, started_at)",
    "CREATE INDEX IF NOT EXISTS scores_game ON scores (game, created_at)",
    "CREATE INDEX IF NOT EXISTS scores_rank ON scores (score DESC)",
    "CREATE INDEX IF NOT EXISTS scores_week ON scores (created_at, score DESC)",
    "CREATE INDEX IF NOT EXISTS kofi_payments_at ON kofi_payments (at)"
  ],
  // 2: columns added to older tables over time (each is skipped if it's already there)
  [
    "ALTER TABLE guestbook ADD COLUMN stamp TEXT NOT NULL DEFAULT ''",
    "ALTER TABLE guestbook ADD COLUMN bday INTEGER NOT NULL DEFAULT 0",
    "ALTER TABLE questions ADD COLUMN votes INTEGER NOT NULL DEFAULT 0",
    "ALTER TABLE questions ADD COLUMN voting INTEGER NOT NULL DEFAULT 0",
    "ALTER TABLE jobs ADD COLUMN needs TEXT",
    "ALTER TABLE jobs ADD COLUMN token TEXT",
    "ALTER TABLE jobs ADD COLUMN client_note TEXT",
    "ALTER TABLE jobs ADD COLUMN invoice TEXT",
    "ALTER TABLE jobs ADD COLUMN inv_token TEXT",
    "ALTER TABLE jobs ADD COLUMN agreement TEXT",
    "ALTER TABLE jobs ADD COLUMN agr_token TEXT",
    "ALTER TABLE jobs ADD COLUMN ref_code TEXT",
    "ALTER TABLE quote_requests ADD COLUMN ref_job INTEGER",
    "ALTER TABLE collab_requests ADD COLUMN night TEXT NOT NULL DEFAULT ''",
    "ALTER TABLE game_signups ADD COLUMN wait INTEGER NOT NULL DEFAULT 0",
    "ALTER TABLE viewer_subs ADD COLUMN topics TEXT NOT NULL DEFAULT ',live,'",
    "ALTER TABLE guestbook ADD COLUMN reviewed INTEGER NOT NULL DEFAULT 0",
    "ALTER TABLE guestbook ADD COLUMN held INTEGER NOT NULL DEFAULT 0"
  ],
  // 3: real-world speed (lib/vitals.js)
  [
    "CREATE TABLE IF NOT EXISTS vitals (day TEXT NOT NULL, page TEXT NOT NULL, dev TEXT NOT NULL, metric TEXT NOT NULL, bucket INTEGER NOT NULL, n INTEGER NOT NULL, PRIMARY KEY (day, page, dev, metric, bucket))",
  ],
  // 4: business card funnel (lib/cardfunnel.js)
  [
    "CREATE TABLE IF NOT EXISTS card_events (day TEXT NOT NULL, event TEXT NOT NULL, n INTEGER NOT NULL, PRIMARY KEY (day, event))",
  ],
  // 5: new subscribers in the stream stats log
  [
    "ALTER TABLE stream_stats ADD COLUMN subs INTEGER",
  ],
  // 6: sponsor deals, tracked links and reports (lib/sponsors.js)
  [
    "CREATE TABLE IF NOT EXISTS sponsor_deals (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, package TEXT NOT NULL DEFAULT '', start_day TEXT NOT NULL, end_day TEXT NOT NULL, link TEXT NOT NULL, code TEXT NOT NULL UNIQUE, token TEXT, segments TEXT NOT NULL DEFAULT '[]', note TEXT NOT NULL DEFAULT '', created INTEGER NOT NULL)",
    "CREATE TABLE IF NOT EXISTS sponsor_taps (code TEXT NOT NULL, day TEXT NOT NULL, n INTEGER NOT NULL, uniq INTEGER NOT NULL, PRIMARY KEY (code, day))",
    "CREATE TABLE IF NOT EXISTS sponsor_tap_seen (code TEXT NOT NULL, day TEXT NOT NULL, visitor TEXT NOT NULL, PRIMARY KEY (code, day, visitor))",
  ],
  // 7: rounds of changes on client jobs
  [
    "ALTER TABLE jobs ADD COLUMN rounds INTEGER",
    "ALTER TABLE jobs ADD COLUMN changes TEXT",
  ],
  // 8: proposals with options on client jobs
  [
    "ALTER TABLE jobs ADD COLUMN proposal TEXT",
    "ALTER TABLE jobs ADD COLUMN prop_token TEXT",
  ],
  // 9: client file drop (lib/jobfiles.js; the files themselves are in R2)
  [
    "CREATE TABLE IF NOT EXISTS job_files (id INTEGER PRIMARY KEY AUTOINCREMENT, job_id INTEGER NOT NULL, name TEXT NOT NULL, type TEXT NOT NULL, size INTEGER NOT NULL, at INTEGER NOT NULL, need TEXT NOT NULL DEFAULT '', rkey TEXT NOT NULL)",
  ],
  // 10: intake questions and milestones on client jobs; case studies (lib/cases.js)
  [
    "ALTER TABLE jobs ADD COLUMN intake TEXT",
    "ALTER TABLE jobs ADD COLUMN milestones TEXT",
    "CREATE TABLE IF NOT EXISTS case_studies (id INTEGER PRIMARY KEY AUTOINCREMENT, job_id INTEGER, title TEXT NOT NULL, tag TEXT NOT NULL DEFAULT '', summary TEXT NOT NULL DEFAULT '', points TEXT NOT NULL DEFAULT '', link TEXT NOT NULL DEFAULT '', image_key TEXT, image_type TEXT, review TEXT, published INTEGER NOT NULL DEFAULT 0, sort INTEGER NOT NULL DEFAULT 0, at INTEGER NOT NULL)",
  ],
  // 11: one inbox (lib/inbox.js) and security-rule reports (lib/csp.js)
  [
    "CREATE TABLE IF NOT EXISTS inbox_state (key TEXT PRIMARY KEY, state TEXT NOT NULL, until INTEGER, at INTEGER NOT NULL)",
    "CREATE TABLE IF NOT EXISTS csp_reports (sig TEXT PRIMARY KEY, directive TEXT NOT NULL, blocked TEXT NOT NULL, page TEXT NOT NULL, sample TEXT NOT NULL DEFAULT '', first INTEGER NOT NULL, last INTEGER NOT NULL, n INTEGER NOT NULL)",
  ],
  // 12: trash (lib/trash.js)
  [
    "CREATE TABLE IF NOT EXISTS trash (id INTEGER PRIMARY KEY AUTOINCREMENT, kind TEXT NOT NULL, ref TEXT NOT NULL DEFAULT '', label TEXT NOT NULL, data TEXT NOT NULL, at INTEGER NOT NULL)",
  ],
  // 13: free check-up counts (lib/checkups.js)
  [
    "CREATE TABLE IF NOT EXISTS checkup_events (day TEXT NOT NULL, event TEXT NOT NULL, n INTEGER NOT NULL, PRIMARY KEY (day, event))",
  ],
  // 14: the ship's cat stopped being fed (its diary is made from the date now): clear out the old feeding data
  [
    'DROP TABLE IF EXISTS cat_feeds',
    'DROP TABLE IF EXISTS cat_spots',
    "DELETE FROM site_settings WHERE key LIKE 'cat:%'",
  ],
  // 15: "Built by Denizen Technologies" badge visits, per job per day (lib/badges.js)
  [
    "CREATE TABLE IF NOT EXISTS badge_taps (day TEXT NOT NULL, job_id INTEGER NOT NULL, n INTEGER NOT NULL, PRIMARY KEY (day, job_id))",
  ],
  // 16: giveaways with a fair draw (lib/giveaways.js)
  [
    "CREATE TABLE IF NOT EXISTS giveaways (id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT NOT NULL, prize TEXT NOT NULL, rules TEXT NOT NULL DEFAULT '', ends_at INTEGER NOT NULL, created INTEGER NOT NULL, seed TEXT NOT NULL, seed_hash TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'open', winners TEXT NOT NULL DEFAULT '[]', drawn_at INTEGER)",
    "CREATE TABLE IF NOT EXISTS giveaway_entries (id INTEGER PRIMARY KEY AUTOINCREMENT, giveaway_id INTEGER NOT NULL, ticket INTEGER NOT NULL, name TEXT NOT NULL, visitor TEXT NOT NULL, at INTEGER NOT NULL)",
  ],
  // 17: the ship's cat is called Pluto now: rename the log entries it already signed
  [
    "UPDATE guestbook SET name = 'Pluto, the ship\u2019s cat' WHERE ip = 'ship-cat'",
  ],
  // 18: Pluto's photo corner (lib/plutophotos.js)
  [
    "CREATE TABLE IF NOT EXISTS pluto_photos (id INTEGER PRIMARY KEY AUTOINCREMENT, rkey TEXT NOT NULL, type TEXT NOT NULL, w INTEGER NOT NULL, h INTEGER NOT NULL, caption TEXT NOT NULL DEFAULT '', sort INTEGER NOT NULL DEFAULT 0, at INTEGER NOT NULL)",
  ],
  // 19: the Bounty Board was taken off the site: clear its saved list
  [
    "DELETE FROM site_settings WHERE key IN ('content:bounties', 'content_at:bounties')",
  ],
  // 20: home page clips swapped in the dashboard (lib/clipslots.js)
  [
    "CREATE TABLE IF NOT EXISTS clip_slots (slot INTEGER PRIMARY KEY, vkey TEXT NOT NULL, vtype TEXT NOT NULL, pkey TEXT, ptype TEXT, label TEXT NOT NULL DEFAULT '', at INTEGER NOT NULL)",
  ],
  // 21: This or that votes (lib/thisorthat.js)
  [
    "CREATE TABLE IF NOT EXISTS tot_polls (id INTEGER PRIMARY KEY AUTOINCREMENT, prompt TEXT NOT NULL, a TEXT NOT NULL, b TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'queued', sort INTEGER NOT NULL DEFAULT 0, started INTEGER, ended INTEGER, a_n INTEGER NOT NULL DEFAULT 0, b_n INTEGER NOT NULL DEFAULT 0)",
    "CREATE TABLE IF NOT EXISTS tot_votes (poll INTEGER NOT NULL, visitor TEXT NOT NULL, pick INTEGER NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (poll, visitor))",
  ],
  // 22: ghost tracker (lib/ghosts.js)
  [
    "CREATE TABLE IF NOT EXISTS ghost_rounds (id INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER NOT NULL, ghost TEXT NOT NULL, guess TEXT NOT NULL DEFAULT '', map TEXT NOT NULL DEFAULT '', level TEXT NOT NULL DEFAULT '', died INTEGER NOT NULL DEFAULT 0, money INTEGER NOT NULL DEFAULT 0, crew TEXT NOT NULL DEFAULT '[]', chat_top TEXT NOT NULL DEFAULT '')",
    "CREATE TABLE IF NOT EXISTS ghost_guesses (round INTEGER NOT NULL, login TEXT NOT NULL, name TEXT NOT NULL, ghost TEXT NOT NULL, PRIMARY KEY (round, login))",
  ],
  // 23: This or that became the Your Choice stream vote (2 to 4 games, set times, a stream night): the starter questions go
  [
    "ALTER TABLE tot_polls ADD COLUMN options TEXT NOT NULL DEFAULT '[]'",
    "ALTER TABLE tot_polls ADD COLUMN closes INTEGER",
    "ALTER TABLE tot_polls ADD COLUMN stream_id INTEGER",
    "ALTER TABLE tot_polls ADD COLUMN stream_date TEXT NOT NULL DEFAULT ''",
    "ALTER TABLE tot_polls ADD COLUMN stream_title TEXT NOT NULL DEFAULT ''",
    "ALTER TABLE tot_polls ADD COLUMN counts TEXT NOT NULL DEFAULT '[]'",
    "ALTER TABLE tot_polls ADD COLUMN winner TEXT NOT NULL DEFAULT ''",
    "DELETE FROM tot_votes",
    "DELETE FROM tot_polls",
    "DELETE FROM site_settings WHERE key IN ('tot:seeded', 'tot:auto')",
  ],
  // 24: collab planner (lib/collab.js)
  [
    "CREATE TABLE IF NOT EXISTS collab_plans (id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT NOT NULL, note TEXT NOT NULL DEFAULT '', nights TEXT NOT NULL DEFAULT '[]', minutes INTEGER NOT NULL DEFAULT 120, show_all INTEGER NOT NULL DEFAULT 1, decided TEXT NOT NULL DEFAULT '', created INTEGER NOT NULL)",
    "CREATE TABLE IF NOT EXISTS collab_people (id INTEGER PRIMARY KEY AUTOINCREMENT, plan INTEGER NOT NULL, name TEXT NOT NULL, token TEXT NOT NULL UNIQUE, answers TEXT NOT NULL DEFAULT '{}', note TEXT NOT NULL DEFAULT '', updated INTEGER)",
  ],
  // 25: the Crew TV guide was removed: clear its saved usual nights and Twitch schedule cache
  [
    "DELETE FROM site_settings WHERE key IN ('crew:usual', 'crew:guide')",
  ],
  // 26: letters to the editor (lib/letters.js)
  [
    "CREATE TABLE IF NOT EXISTS letters (id INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER NOT NULL, name TEXT NOT NULL DEFAULT '', body TEXT NOT NULL, visitor TEXT, status TEXT NOT NULL DEFAULT 'new', issue TEXT NOT NULL DEFAULT '', reply TEXT NOT NULL DEFAULT '', reply_by TEXT NOT NULL DEFAULT '')",
  ],
  // 27: Dear Pluto: letters can be addressed to Pluto, who answers them in his own column
  [
    "ALTER TABLE letters ADD COLUMN to_pluto INTEGER NOT NULL DEFAULT 0",
  ],
  // 28: game recommendations from the Shelf page (lib/gamerecs.js)
  [
    "CREATE TABLE IF NOT EXISTS game_recs (id INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER NOT NULL, game TEXT NOT NULL, gkey TEXT NOT NULL, why TEXT NOT NULL DEFAULT '', name TEXT NOT NULL DEFAULT '', visitor TEXT, status TEXT NOT NULL DEFAULT 'new', reply TEXT NOT NULL DEFAULT '', answered INTEGER, also INTEGER NOT NULL DEFAULT 0)",
  ],
  // 29: recommendations can be anime too (lib/gamerecs.js)
  [
    "ALTER TABLE game_recs ADD COLUMN kind TEXT NOT NULL DEFAULT 'game'",
  ],
  // 30: support desk requests from client project pages (lib/support.js)
  [
    "CREATE TABLE IF NOT EXISTS support_tickets (id INTEGER PRIMARY KEY AUTOINCREMENT, job_id INTEGER NOT NULL, at INTEGER NOT NULL, kind TEXT NOT NULL, message TEXT NOT NULL, plan TEXT NOT NULL, due INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'open', reply TEXT, replied INTEGER, closed INTEGER, nudged INTEGER NOT NULL DEFAULT 0)",
    "CREATE INDEX IF NOT EXISTS support_job ON support_tickets (job_id, at)",
  ],
  // 31: monthly care-plan invoices and renewal dates on client jobs (lib/care.js)
  [
    "ALTER TABLE jobs ADD COLUMN care TEXT",
    "ALTER TABLE jobs ADD COLUMN renewals TEXT",
    "CREATE TABLE IF NOT EXISTS care_bills (id INTEGER PRIMARY KEY AUTOINCREMENT, job_id INTEGER NOT NULL, month TEXT NOT NULL, number TEXT NOT NULL, issued TEXT NOT NULL, cents INTEGER NOT NULL, label TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'unpaid', token TEXT, pay_link TEXT, pay_label TEXT, paid_day TEXT, opened INTEGER, nudged INTEGER)",
    "CREATE UNIQUE INDEX IF NOT EXISTS care_bills_month ON care_bills (job_id, month)",
  ],
  // 32: measured results on case studies (PageSpeed scores and daily "is it up?" checks; lib/cases.js)
  [
    "ALTER TABLE case_studies ADD COLUMN results TEXT",
    "ALTER TABLE case_studies ADD COLUMN uptime TEXT",
  ],
  // 33: live Twitch events: overlay alerts (kept 2 days) and the raid log (lib/twitchevents.js)
  [
    "CREATE TABLE IF NOT EXISTS twitch_events (id INTEGER PRIMARY KEY AUTOINCREMENT, msg_id TEXT NOT NULL UNIQUE, at INTEGER NOT NULL, type TEXT NOT NULL, name TEXT NOT NULL, detail TEXT NOT NULL)",
    "CREATE TABLE IF NOT EXISTS twitch_raids (id INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER NOT NULL, login TEXT NOT NULL, name TEXT NOT NULL, viewers INTEGER NOT NULL)",
  ],
  // 34: stream heartbeat: viewer count every few minutes while live, and what happened when (lib/heartbeat.js)
  [
    "CREATE TABLE IF NOT EXISTS stream_beats (id INTEGER PRIMARY KEY AUTOINCREMENT, stream TEXT NOT NULL, at INTEGER NOT NULL, viewers INTEGER NOT NULL, game TEXT NOT NULL DEFAULT '', deaths INTEGER)",
    "CREATE INDEX IF NOT EXISTS stream_beats_stream ON stream_beats (stream, at)",
    "CREATE TABLE IF NOT EXISTS stream_marks (id INTEGER PRIMARY KEY AUTOINCREMENT, stream TEXT NOT NULL, at INTEGER NOT NULL, kind TEXT NOT NULL, label TEXT NOT NULL DEFAULT '')",
  ],
  // 35: decoys (honeytokens): who touched bait, blocked from the API and dashboard for a day (lib/decoys.js)
  [
    "CREATE TABLE IF NOT EXISTS decoy_hits (id INTEGER PRIMARY KEY AUTOINCREMENT, who TEXT NOT NULL, at INTEGER NOT NULL, until INTEGER NOT NULL, bait TEXT NOT NULL, targeted INTEGER NOT NULL, place TEXT NOT NULL DEFAULT '')",
    "CREATE INDEX IF NOT EXISTS decoy_hits_who ON decoy_hits (who, until)",
  ],
  // 36: tamper-evident audit trail of dashboard changes (lib/audit.js)
  [
    "CREATE TABLE IF NOT EXISTS admin_audit (id INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER NOT NULL, path TEXT NOT NULL, action TEXT NOT NULL DEFAULT '', summary TEXT NOT NULL DEFAULT '', device TEXT NOT NULL DEFAULT '', place TEXT NOT NULL DEFAULT '', sensitive INTEGER NOT NULL DEFAULT 0, prev TEXT NOT NULL, hash TEXT NOT NULL)",
  ],
  // 37: The Journey So Far (/journey/): milestones and their pictures (lib/journey.js)
  [
    "CREATE TABLE IF NOT EXISTS journey_items (id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT NOT NULL, when_text TEXT NOT NULL DEFAULT '', sort_date TEXT NOT NULL DEFAULT '', category TEXT NOT NULL DEFAULT 'personal', summary TEXT NOT NULL DEFAULT '', story TEXT NOT NULL DEFAULT '', pages TEXT NOT NULL DEFAULT '[]', links TEXT NOT NULL DEFAULT '[]', video TEXT NOT NULL DEFAULT '', audio TEXT NOT NULL DEFAULT '', featured INTEGER NOT NULL DEFAULT 0, published INTEGER NOT NULL DEFAULT 0, sort INTEGER NOT NULL DEFAULT 0, at INTEGER NOT NULL, updated INTEGER NOT NULL)",
    "CREATE TABLE IF NOT EXISTS journey_media (id INTEGER PRIMARY KEY AUTOINCREMENT, item_id INTEGER NOT NULL, rkey TEXT NOT NULL, type TEXT NOT NULL, w INTEGER NOT NULL, h INTEGER NOT NULL, alt TEXT NOT NULL DEFAULT '', sort INTEGER NOT NULL DEFAULT 0, at INTEGER NOT NULL)",
    "CREATE INDEX IF NOT EXISTS journey_media_item ON journey_media (item_id, sort)",
  ],
  // 38: Journey milestones get a subtitle and a "publish on" date (scheduled publishing)
  [
    "ALTER TABLE journey_items ADD COLUMN subtitle TEXT NOT NULL DEFAULT ''",
    "ALTER TABLE journey_items ADD COLUMN publish_at INTEGER NOT NULL DEFAULT 0",
  ],
  // 39: Transmissions (/transmissions/): Dismeigh's posts, with an optional cover picture (lib/transmissions.js)
  [
    "CREATE TABLE IF NOT EXISTS transmissions (id INTEGER PRIMARY KEY AUTOINCREMENT, slug TEXT NOT NULL UNIQUE, title TEXT NOT NULL, summary TEXT NOT NULL DEFAULT '', body TEXT NOT NULL DEFAULT '', category TEXT NOT NULL DEFAULT 'log', cover_rkey TEXT NOT NULL DEFAULT '', cover_type TEXT NOT NULL DEFAULT '', cover_w INTEGER NOT NULL DEFAULT 0, cover_h INTEGER NOT NULL DEFAULT 0, cover_alt TEXT NOT NULL DEFAULT '', published INTEGER NOT NULL DEFAULT 0, publish_at INTEGER NOT NULL DEFAULT 0, at INTEGER NOT NULL, updated INTEGER NOT NULL)",
    "CREATE INDEX IF NOT EXISTS transmissions_live ON transmissions (published, publish_at)",
  ],
  // 40: the dashboard inbox keeps a private note per item (lib/inbox.js)
  [
    "ALTER TABLE inbox_state ADD COLUMN note TEXT NOT NULL DEFAULT ''",
  ],
  // 41: stream alert sign-ups remember a scrambled visitor key, to cap new sign-ups per person per day (lib/golive.js)
  [
    "ALTER TABLE viewer_subs ADD COLUMN visitor TEXT NOT NULL DEFAULT ''",
  ],  // 42: Stash, the end-to-end encrypted budget app (/dashboard/stash/, lib/stash.js): ciphertext only, plus a daily AI counter
  [
    "CREATE TABLE IF NOT EXISTS stash_docs (k TEXT PRIMARY KEY, v TEXT NOT NULL, at INTEGER NOT NULL)",
    "CREATE TABLE IF NOT EXISTS stash_ai (day TEXT PRIMARY KEY, n INTEGER NOT NULL)",
  ],
  // 43: DayWeaver, the private planner for Dismeigh and his girlfriend (/dayweave/, lib/dayweave.js): its own accounts and sessions
  [
    "CREATE TABLE IF NOT EXISTS dw_users (id TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE, name TEXT NOT NULL, pw TEXT NOT NULL, prefs TEXT NOT NULL DEFAULT '{}', created INTEGER NOT NULL, updated INTEGER NOT NULL, pw_at INTEGER NOT NULL, reset_note INTEGER NOT NULL DEFAULT 0)",
    "CREATE TABLE IF NOT EXISTS dw_sessions (h TEXT PRIMARY KEY, user_id TEXT NOT NULL, created INTEGER NOT NULL, seen INTEGER NOT NULL, expires INTEGER NOT NULL, label TEXT NOT NULL DEFAULT '')",
    "CREATE TABLE IF NOT EXISTS dw_invites (h TEXT PRIMARY KEY, kind TEXT NOT NULL, user_id TEXT NOT NULL DEFAULT '', created INTEGER NOT NULL, expires INTEGER NOT NULL, used INTEGER NOT NULL DEFAULT 0)",
    "CREATE TABLE IF NOT EXISTS dw_fails (who TEXT NOT NULL, at INTEGER NOT NULL)",
    "CREATE TABLE IF NOT EXISTS dw_passkeys (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, pk TEXT NOT NULL, alg INTEGER NOT NULL, name TEXT NOT NULL, created INTEGER NOT NULL, last INTEGER, count INTEGER NOT NULL DEFAULT 0)",
    "CREATE TABLE IF NOT EXISTS dw_challenges (ch TEXT PRIMARY KEY, kind TEXT NOT NULL, user_id TEXT NOT NULL DEFAULT '', exp INTEGER NOT NULL)",
    "CREATE TABLE IF NOT EXISTS dw_household (k TEXT PRIMARY KEY, v TEXT NOT NULL)",
    "CREATE INDEX IF NOT EXISTS dw_sessions_user ON dw_sessions (user_id)",
  ],
  // 44: DayWeaver Phase 2 records (shifts, events, meals, recipes, suggestions, groceries) and the change counter for live sync (lib/dayweave-data.js)
  [
    "CREATE TABLE IF NOT EXISTS dw_items (id TEXT PRIMARY KEY, kind TEXT NOT NULL, owner TEXT NOT NULL, date TEXT NOT NULL DEFAULT '', data TEXT NOT NULL, version INTEGER NOT NULL DEFAULT 1, created INTEGER NOT NULL, updated INTEGER NOT NULL, updated_by TEXT NOT NULL DEFAULT '', deleted INTEGER NOT NULL DEFAULT 0)",
    "CREATE INDEX IF NOT EXISTS dw_items_kind_date ON dw_items (kind, date)",
    "CREATE TABLE IF NOT EXISTS dw_changes (seq INTEGER PRIMARY KEY AUTOINCREMENT, kind TEXT NOT NULL, at INTEGER NOT NULL)",
  ],
  // 45: DayWeaver Phase 5: phone notifications, notification center, automation history, calendar feed tokens, activity history (lib/dayweave-notify.js, lib/dayweave-activity.js)
  [
    "CREATE TABLE IF NOT EXISTS dw_push (endpoint TEXT PRIMARY KEY, user_id TEXT NOT NULL, p256dh TEXT NOT NULL, auth TEXT NOT NULL, created INTEGER NOT NULL)",
    "CREATE TABLE IF NOT EXISTS dw_inbox (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id TEXT NOT NULL, cat TEXT NOT NULL, title TEXT NOT NULL, body TEXT NOT NULL DEFAULT '', act TEXT NOT NULL DEFAULT '', arg TEXT NOT NULL DEFAULT '', at INTEGER NOT NULL, read INTEGER NOT NULL DEFAULT 0, snooze INTEGER NOT NULL DEFAULT 0, k TEXT NOT NULL)",
    "CREATE UNIQUE INDEX IF NOT EXISTS dw_inbox_key ON dw_inbox (user_id, k)",
    "CREATE TABLE IF NOT EXISTS dw_autolog (id INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER NOT NULL, rule TEXT NOT NULL, user_id TEXT NOT NULL, result TEXT NOT NULL)",
    "CREATE TABLE IF NOT EXISTS dw_ics (h TEXT PRIMARY KEY, user_id TEXT NOT NULL, created INTEGER NOT NULL)",
    "CREATE TABLE IF NOT EXISTS dw_activity (id INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER NOT NULL, user_id TEXT NOT NULL, kind TEXT NOT NULL, item_id TEXT NOT NULL, action TEXT NOT NULL, summary TEXT NOT NULL, before TEXT NOT NULL DEFAULT '', bdate TEXT NOT NULL DEFAULT '', ver INTEGER NOT NULL DEFAULT 0, private_to TEXT NOT NULL DEFAULT '', undone INTEGER NOT NULL DEFAULT 0)",
    "CREATE INDEX IF NOT EXISTS dw_activity_at ON dw_activity (at)",
  ],
  // 46: DayWeaver Phase 6: ids of changes already applied, so a change sent again after being offline isn't applied twice
  [
    "CREATE TABLE IF NOT EXISTS dw_ops (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, at INTEGER NOT NULL)",
  ],
  // 47: DayWeaver "Hey Siri" shortcut keys, stored only as a hash (lib/dayweave-hooks.js)
  [
    "CREATE TABLE IF NOT EXISTS dw_hooks (id TEXT PRIMARY KEY, h TEXT NOT NULL UNIQUE, user_id TEXT NOT NULL, name TEXT NOT NULL, created INTEGER NOT NULL, used INTEGER NOT NULL DEFAULT 0)",
  ],
  // 48: DayWeaver's "already sent" record for notifications, kept apart from the bell so clearing one never re-sends it
  [
    "CREATE TABLE IF NOT EXISTS dw_sent (user_id TEXT NOT NULL, k TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (user_id, k))",
    "CREATE TABLE IF NOT EXISTS dw_inbox (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id TEXT NOT NULL, cat TEXT NOT NULL, title TEXT NOT NULL, body TEXT NOT NULL DEFAULT '', act TEXT NOT NULL DEFAULT '', arg TEXT NOT NULL DEFAULT '', at INTEGER NOT NULL, read INTEGER NOT NULL DEFAULT 0, snooze INTEGER NOT NULL DEFAULT 0, k TEXT NOT NULL)",
    "INSERT OR IGNORE INTO dw_sent (user_id, k, at) SELECT user_id, k, at FROM dw_inbox WHERE k != ''",
  ],
  [
    "CREATE TABLE IF NOT EXISTS dw_presence (uid TEXT PRIMARY KEY, until_ms INTEGER NOT NULL)",
  ],
  [
    "CREATE TABLE IF NOT EXISTS dw_decisions (id TEXT PRIMARY KEY, creator TEXT NOT NULL, partner TEXT NOT NULL, title TEXT NOT NULL, choices TEXT NOT NULL, first_vote TEXT, second_vote TEXT, created INTEGER NOT NULL)",
    "CREATE TABLE IF NOT EXISTS dw_visits (uid TEXT PRIMARY KEY, since_id INTEGER NOT NULL, latest INTEGER NOT NULL, opened INTEGER NOT NULL)",
    "CREATE TABLE IF NOT EXISTS dw_imports (id TEXT PRIMARY KEY, owner TEXT NOT NULL, actor TEXT NOT NULL, week TEXT NOT NULL, ids TEXT NOT NULL, created INTEGER NOT NULL, undone INTEGER NOT NULL DEFAULT 0)",
  ],
  [
    "CREATE TABLE IF NOT EXISTS dw_suggestions (id TEXT PRIMARY KEY, author TEXT NOT NULL, title TEXT NOT NULL, detail TEXT NOT NULL, stage TEXT NOT NULL DEFAULT 'Proposed', votes TEXT NOT NULL DEFAULT '[]', version INTEGER NOT NULL DEFAULT 1, created INTEGER NOT NULL)",
  ],
  [
    "CREATE TABLE IF NOT EXISTS dw_trace (token TEXT PRIMARY KEY,uid TEXT,nid INTEGER,due INTEGER,checked INTEGER,submitted INTEGER,accepted INTEGER,received INTEGER,opened INTEGER,outcome TEXT)",
    "CREATE INDEX IF NOT EXISTS dw_trace_uid ON dw_trace(uid,checked)",
    "CREATE TABLE IF NOT EXISTS dw_reports (id TEXT PRIMARY KEY,uid TEXT,at INTEGER,body TEXT)",
    "CREATE TABLE IF NOT EXISTS dw_clients (session_id TEXT PRIMARY KEY,uid TEXT,at INTEGER,build INTEGER,latency INTEGER,failed INTEGER,queued INTEGER,errors TEXT)",
    "CREATE TABLE IF NOT EXISTS dw_watches (id TEXT PRIMARY KEY, uid TEXT NOT NULL, rule TEXT NOT NULL, seen TEXT NOT NULL, active INTEGER NOT NULL, UNIQUE(uid,rule))",
    "CREATE TABLE IF NOT EXISTS dw_offers (id TEXT PRIMARY KEY, sender TEXT NOT NULL, recipient TEXT NOT NULL, plan TEXT NOT NULL, state TEXT NOT NULL, rev INTEGER NOT NULL, updated INTEGER NOT NULL)",
    "CREATE TABLE IF NOT EXISTS dw_portrait_art (id TEXT PRIMARY KEY, names TEXT, image TEXT)",
  ],
  ["CREATE TABLE IF NOT EXISTS dw_delivery (token TEXT PRIMARY KEY,device TEXT,state TEXT,at INTEGER)"],
  // DayWeaver Weaver (lib/dayweave-weaver.js): each person's opt-in choices and today's request count. It has to be a
  // migration: once the schema is current, the site skips CREATE TABLE at runtime, so the table was never made in production.
  ["CREATE TABLE IF NOT EXISTS dw_weaver (uid TEXT PRIMARY KEY, flags TEXT NOT NULL DEFAULT '{}', day TEXT, used INTEGER NOT NULL DEFAULT 0)"],
  [
    'CREATE TABLE IF NOT EXISTS dw_little(day TEXT PRIMARY KEY, code TEXT NOT NULL, entry TEXT NOT NULL, version INTEGER NOT NULL DEFAULT 1)',
    "CREATE TABLE IF NOT EXISTS dw_little_marks(day TEXT NOT NULL,uid TEXT NOT NULL,star INTEGER DEFAULT 0,reaction TEXT DEFAULT '',note TEXT DEFAULT NULL,PRIMARY KEY(day,uid))"
  ],
  // Expiry-led covering index for the security gate: active blocks only, no scan of expired history.
  ["CREATE INDEX IF NOT EXISTS decoy_hits_until_who ON decoy_hits (until, who)"],
];
export const SCHEMA_VERSION = MIGRATIONS.length;
const DDL = /^\s*(CREATE (UNIQUE )?(TABLE|INDEX) IF NOT EXISTS|ALTER TABLE \w+ ADD COLUMN)\b/i;
const current = new WeakSet();  // databases already brought up to date by this server
export async function migrate(db) {
  if (current.has(db)) return true;
  await db.prepare('CREATE TABLE IF NOT EXISTS site_settings (key TEXT PRIMARY KEY, value TEXT NOT NULL)').run();
  const have = Number((await db.prepare("SELECT value FROM site_settings WHERE key = 'schema:version'").first())?.value) || 0;
  for (let v = have; v < MIGRATIONS.length; v++) {
    for (const sql of MIGRATIONS[v]) {
      try { await db.prepare(sql).run(); }
      catch (e) { if (!/duplicate column/i.test(String(e?.message || e))) throw e; }
    }
    await db.prepare("INSERT INTO site_settings (key, value) VALUES ('schema:version', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").bind(String(v + 1)).run();
  }
  current.add(db);
  return true;
}
// A stand-in for skipped schema statements: answers like D1 would, without touching the database
const NOOP = { bind() { return this; }, run: async () => ({ success: true, meta: { changes: 0 } }), all: async () => ({ success: true, results: [] }), first: async () => null, raw: async () => [], _noop: true };
// Wrap the D1 binding so schema statements are skipped once the schema is current
export function skipSchema(db) {
  if (!db || db._schemaWrapped) return db;
  return new Proxy(db, {
    get(target, prop) {
      if (prop === '_schemaWrapped') return true;
      if (prop === 'prepare') return sql => (current.has(target) && DDL.test(String(sql)) ? NOOP : target.prepare(sql));
      if (prop === 'batch') return list => { const real = list.filter(s => !s?._noop); return real.length ? target.batch(real) : Promise.resolve([]); };
      const v = Reflect.get(target, prop); return typeof v === 'function' ? v.bind(target) : v;
    },
  });
}
