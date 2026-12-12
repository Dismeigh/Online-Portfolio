// Game time on stream, timed automatically. Each time the site checks Twitch while Dismeigh is live (about every 5
// minutes from site visits, and from /api/live, which the home page and overlays ask), it notes the stream's start
// time and the game being played. Each stream becomes a list of game stretches, so switching games mid-stream splits the
// time. Stored in site_settings 'cat:gametime' as { [streamStart]: { day, segs: [{ game, from, to }] } } (last 400 days).
// Streams the site never saw live fall back to the minutes logged in Stream stats, split across that day's games.
const KEY = 'cat:gametime', DAY = 86400000, GAP = 20 * 60000;
const dayOf = t => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(t);
const cleanGame = g => String(g || '').replace(/[\u0000-\u001f\u007f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 50);

export async function readGameTime(db) {
  try { const v = JSON.parse((await db.prepare('SELECT value FROM site_settings WHERE key = ?').bind(KEY).first())?.value || '{}'); return v && typeof v === 'object' ? v : {}; } catch { return {}; }
}

// Call with a live status ({ live, startedAt, game }; exact: true when Twitch said the game just changed). Safe to call often: it only writes when a minute or more has passed.
export async function noteGameTime(db, status, now = Date.now()) {
  try {
    if (!status?.live) return false;
    const game = cleanGame(status.game), start = Date.parse(status.startedAt || '');
    if (!game || !Number.isFinite(start) || start > now + 60000 || now - start > 2 * DAY) return false;
    const all = await readGameTime(db);
    // Same stream if it started within 15 minutes of one we have (without Twitch keys, the start time is worked out from
    // the uptime and drifts a little between checks)
    const id = Object.keys(all).find(k => Math.abs(Date.parse(k) - start) < 15 * 60000) || new Date(start).toISOString();
    const s = all[id] || (all[id] = { day: dayOf(start), segs: [] });
    const last = s.segs.at(-1);
    if (!last) s.segs.push({ game, from: start, to: now });  // first look: count from the stream's start
    else if (now - last.to < 60000 && last.game === game) return false;  // nothing worth saving yet
    else if (last.game === game) last.to = Math.max(last.to, now);
    else if (status.exact) { last.to = Math.max(last.to, now); s.segs.push({ game, from: now, to: now }); }  // live Twitch events: the exact moment of the switch
    else {  // switched games: split the time since the last check down the middle (we don't know the exact moment)
      const mid = now - last.to > GAP ? last.to : Math.round((last.to + now) / 2);
      last.to = Math.max(last.to, mid); s.segs.push({ game, from: mid, to: now });
    }
    if (s.segs.length > 40) s.segs = s.segs.slice(-40);
    const cut = now - 400 * DAY;
    for (const k of Object.keys(all)) if (!(Date.parse(k) >= cut)) delete all[k];
    await db.prepare('INSERT INTO site_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').bind(KEY, JSON.stringify(all)).run();
    return true;
  } catch { return false; }
}

// Minutes per game per day: { day: { game: minutes } }, from the timed streams, plus logged Stream stats minutes
// (split evenly across the day's games) for days the site didn't time.
export function minutesByDay(timed, days) {
  const out = {};
  for (const s of Object.values(timed || {})) for (const g of s.segs || []) {
    const m = Math.max(0, (g.to - g.from) / 60000); if (!m || !s.day) continue;
    (out[s.day] ||= {})[g.game] = ((out[s.day] ||= {})[g.game] || 0) + m;
  }
  for (const [d, x] of Object.entries(days || {})) {
    if (out[d] || !x.minutes || !x.games?.length) continue;
    out[d] = {}; for (const g of x.games) out[d][g] = x.minutes / x.games.length;
  }
  return out;
}
