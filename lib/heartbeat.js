// Stream heartbeat (dashboard, Streams tab): the viewer count every few minutes while live, plus what happened when
// (game switches, raids, follows, subs, cheers, rewards, deaths), so each stream can be read back as a timeline with
// plain findings: what made viewers stay or leave. When a stream ends, its average and peak viewers, length, follows
// and subs go into Stream stats by themselves (only if that day isn't logged by hand already).
// Stored: stream_beats (viewer counts; numbers only) and stream_marks (what happened; raids keep the raiding channel's
// name, everything else is just the kind, never a viewer's name). Both kept a year.
const DAY = 86400000, GAP = 150000, KEEP = 400 * DAY;
const text = (v, n) => String(v ?? '').replace(/[\u0000-\u001f\u007f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
const dayOf = t => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(t);
const clock = t => new Date(t).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: 'America/New_York' });
let ready = false;
export async function beatTables(db) {
  if (ready) return;
  await db.prepare("CREATE TABLE IF NOT EXISTS stream_beats (id INTEGER PRIMARY KEY AUTOINCREMENT, stream TEXT NOT NULL, at INTEGER NOT NULL, viewers INTEGER NOT NULL, game TEXT NOT NULL DEFAULT '', deaths INTEGER)").run();
  await db.prepare('CREATE INDEX IF NOT EXISTS stream_beats_stream ON stream_beats (stream, at)').run();
  await db.prepare("CREATE TABLE IF NOT EXISTS stream_marks (id INTEGER PRIMARY KEY AUTOINCREMENT, stream TEXT NOT NULL, at INTEGER NOT NULL, kind TEXT NOT NULL, label TEXT NOT NULL DEFAULT '')").run();
  ready = true;
}
// The stream a start time belongs to (same stream if within 15 minutes of one seen in the last 2 days)
async function streamId(db, startedAt, now) {
  const start = Date.parse(startedAt || ''); if (!Number.isFinite(start)) return null;
  const rows = (await db.prepare('SELECT DISTINCT stream FROM stream_beats WHERE at > ?').bind(now - 2 * DAY).all()).results || [];
  return rows.map(r => r.stream).find(s => Math.abs(Date.parse(s) - start) < 15 * 60000) || new Date(start).toISOString();
}
// The stream that's on right now (the latest one with a beat in the last 20 minutes)
async function currentStream(db, now) {
  return (await db.prepare('SELECT stream FROM stream_beats WHERE at > ? ORDER BY at DESC LIMIT 1').bind(now - 20 * 60000).first())?.stream || null;
}
// One viewer-count sample. Safe to call often: at most one every 2.5 minutes per stream.
export async function noteBeat(env, status, now = Date.now()) {
  try {
    if (!status?.live || !Number.isInteger(status.viewers)) return false;
    const db = env.ARCADE; await beatTables(db);
    const id = await streamId(db, status.startedAt, now); if (!id) return false;
    const last = await db.prepare('SELECT at FROM stream_beats WHERE stream = ? ORDER BY at DESC LIMIT 1').bind(id).first();
    if (last && now - last.at < GAP) return false;
    let deaths = null;
    try { const { getDeaths } = await import('./deaths.js'); const d = await getDeaths(db); if (d.game) deaths = d.count; } catch {}
    await db.prepare('INSERT INTO stream_beats (stream, at, viewers, game, deaths) VALUES (?, ?, ?, ?, ?)').bind(id, now, Math.min(status.viewers, 1e6), text(status.game, 60), deaths).run();
    if (Math.random() < 0.02) { await db.prepare('DELETE FROM stream_beats WHERE at < ?').bind(now - KEEP).run(); await db.prepare('DELETE FROM stream_marks WHERE at < ?').bind(now - KEEP).run(); }
    return true;
  } catch { return false; }
}
// Something happened on stream (from live Twitch events). No viewer names: raids keep the raiding channel only.
export async function noteMark(env, kind, label = '', now = Date.now()) {
  try {
    const db = env.ARCADE; await beatTables(db);
    const id = await currentStream(db, now); if (!id) return false;
    await db.prepare('INSERT INTO stream_marks (stream, at, kind, label) VALUES (?, ?, ?, ?)').bind(id, now, kind, text(label, 60)).run();
    return true;
  } catch { return false; }
}

// ---------- Reading a stream back ----------
const avg = xs => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
const near = (beats, from, to) => beats.filter(b => b.at >= from && b.at <= to).map(b => b.viewers);
const one = n => Math.round(n * 10) / 10;
const stop = t => (/[.!?]$/.test(t) ? t : `${t}.`);
const mins = ms => { const m = Math.round(ms / 60000); return m >= 60 ? `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, '0')}m` : `${m} min`; };
export function readStream(beats, marks) {
  if (!beats.length) return null;
  const start = Date.parse(beats[0].stream), end = beats.at(-1).at, vs = beats.map(b => b.viewers);
  const peak = beats.reduce((a, b) => (b.viewers > a.viewers ? b : a), beats[0]);
  const summary = { start: new Date(start).toISOString(), minutes: Math.round((end - start) / 60000), avg: one(avg(vs)), peak: peak.viewers,
    follows: marks.filter(m => m.kind === 'follow').length, subs: marks.filter(m => ['sub', 'resub'].includes(m.kind)).length + marks.filter(m => m.kind === 'gift').reduce((a, m) => a + (Number(m.label) || 1), 0) };
  // game stretches from the samples
  const games = []; for (const b of beats) { const g = b.game || 'Unknown'; if (games.at(-1)?.game !== g) games.push({ game: g, from: b.at, to: b.at }); else games.at(-1).to = b.at; }
  const findings = [], big = d => Math.abs(d) >= Math.max(2, 0.2 * Math.max(1, Math.abs(d) + 1));
  findings.push({ kind: 'peak', text: stop(`Peak: ${peak.viewers} viewer${peak.viewers === 1 ? '' : 's'} at ${clock(peak.at)}, ${mins(peak.at - start)} in${peak.game ? `, during ${peak.game}` : ''}`) });
  // game switches (not in the first 10 minutes)
  for (const g of games.slice(1)) {
    if (g.from - start < 10 * 60000) continue;
    const before = avg(near(beats, g.from - 15 * 60000, g.from - 1)), after = avg(near(beats, g.from + 60000, g.from + 15 * 60000));
    if (before == null || after == null) continue;
    const d = after - before;
    if (Math.abs(d) >= 2 && Math.abs(d) >= 0.2 * before) findings.push({ kind: d < 0 ? 'down' : 'up', at: g.from, text: `Switching to ${g.game} at ${clock(g.from)}: about ${Math.round(before)} → ${Math.round(after)} viewers over the next 15 minutes.` });
  }
  // raids: how big a bump, and how long the raiders stayed
  for (const r of marks.filter(m => m.kind === 'raid')) {
    const before = avg(near(beats, r.at - 10 * 60000, r.at)); if (before == null) continue;
    const after = beats.filter(b => b.at > r.at && b.at <= r.at + 10 * 60000), top = Math.max(0, ...after.map(b => b.viewers));
    if (top < before + 2) continue;
    const back = beats.find(b => b.at > r.at + 60000 && b.viewers <= before + 1);
    findings.push({ kind: 'raid', at: r.at, text: `${r.label.replace(/\s*\+\d+$/, '') || 'A'} raid at ${clock(r.at)}: ${Math.round(before)} → ${top} viewers. ${back ? `Most raiders stayed about ${mins(back.at - r.at)}.` : 'Plenty of them stayed to the end.'}` });
  }
  // death streaks (3+ deaths in 10 minutes) that pulled viewers in
  for (let i = 0; i < beats.length; i++) {
    const a = beats[i]; if (a.deaths == null) continue;
    const b = beats.find(x => x.at >= a.at + 8 * 60000 && x.at <= a.at + 12 * 60000 && x.deaths != null);
    if (!b || b.deaths - a.deaths < 3) continue;
    const later = avg(near(beats, b.at, b.at + 10 * 60000));
    if (later != null && later - a.viewers >= 2) { findings.push({ kind: 'up', at: a.at, text: `During a ${b.deaths - a.deaths}-death streak around ${clock(a.at)}, viewers rose ${a.viewers} → ${Math.round(later)}. Chaos is good content.` }); i = beats.indexOf(b); }
  }
  // the opening and the ending
  const firstHalfHour = near(beats, start, start + 30 * 60000);
  if (firstHalfHour.length >= 3 && peak.at - start > 60 * 60000) findings.push({ kind: 'note', text: `Viewers kept building for ${mins(peak.at - start)}, so your biggest crowd comes later. Save your best moments for after the first hour.` });
  const lastHalf = near(beats, end - 30 * 60000, end), endStart = lastHalf[0], endEnd = lastHalf.at(-1);
  if (summary.minutes > 90 && lastHalf.length >= 3 && endStart >= 3 && endEnd <= endStart * 0.6) findings.push({ kind: 'down', at: end - 30 * 60000, text: `The last half hour lost viewers (${endStart} → ${endEnd}). This stream may have run a bit long.` });
  // follows by game
  const fl = marks.filter(m => m.kind === 'follow');
  if (fl.length >= 2) {
    const by = {}; for (const f of fl) { const g = games.find(x => f.at >= x.from && f.at <= x.to + GAP * 2)?.game || 'Unknown'; by[g] = (by[g] || 0) + 1; }
    const top = Object.entries(by).sort((a, b) => b[1] - a[1])[0];
    if (top && Object.keys(by).length > 1) findings.push({ kind: 'note', text: stop(`${fl.length} follows; ${top[1]} came during ${top[0]}`) });
  }
  if (findings.length === 1) findings.push({ kind: 'note', text: `A steady one: viewers stayed between ${Math.min(...vs)} and ${Math.max(...vs)}.` });
  return { summary, games, findings };
}
export async function heartbeatBoard(env, want) {
  const db = env.ARCADE; await beatTables(db);
  const list = ((await db.prepare('SELECT stream, MIN(at) AS first, MAX(at) AS last, AVG(viewers) AS avg, MAX(viewers) AS peak, COUNT(*) AS n FROM stream_beats GROUP BY stream ORDER BY stream DESC LIMIT 30').all()).results || [])
    .filter(s => s.n >= 2).map(s => ({ id: s.stream, day: dayOf(Date.parse(s.stream)), minutes: Math.round((s.last - Date.parse(s.stream)) / 60000), avg: one(s.avg), peak: s.peak }));
  const id = list.find(s => s.id === want)?.id || list[0]?.id;
  let stream = null;
  if (id) {
    const beats = ((await db.prepare('SELECT stream, at, viewers, game, deaths FROM stream_beats WHERE stream = ? ORDER BY at').bind(id).all()).results || []);
    const marks = ((await db.prepare('SELECT at, kind, label FROM stream_marks WHERE stream = ? ORDER BY at').bind(id).all()).results || []);
    stream = { id, beats: beats.map(b => ({ at: b.at, v: b.viewers, g: b.game, d: b.deaths })), marks, ...readStream(beats, marks) };
  }
  // by game, last 10 streams: average viewers and follows per hour streamed
  const recent = list.slice(0, 10).map(s => s.id), byGame = {};
  if (recent.length) {
    const q = recent.map(() => '?').join(',');
    const beats = (await db.prepare(`SELECT stream, at, viewers, game FROM stream_beats WHERE stream IN (${q}) ORDER BY stream, at`).bind(...recent).all()).results || [];
    const marks = (await db.prepare(`SELECT stream, at FROM stream_marks WHERE kind = 'follow' AND stream IN (${q})`).bind(...recent).all()).results || [];
    for (let i = 0; i < beats.length; i++) {
      const b = beats[i], next = beats[i + 1]?.stream === b.stream ? beats[i + 1] : null, g = b.game || 'Unknown';
      const x = byGame[g] || (byGame[g] = { game: g, ms: 0, vsum: 0, n: 0, follows: 0 });
      x.vsum += b.viewers; x.n++; if (next) x.ms += Math.min(next.at - b.at, 10 * 60000);
      x.follows += marks.filter(m => m.stream === b.stream && m.at >= b.at && (!next || m.at < next.at)).length;
    }
  }
  const games = Object.values(byGame).filter(g => g.ms >= 20 * 60000).map(g => ({ game: g.game, hours: one(g.ms / 3600000), avg: one(g.vsum / g.n), followsPerHour: one(g.follows / (g.ms / 3600000)) })).sort((a, b) => b.avg - a.avg);
  return { streams: list, stream, games };
}
// When a stream ends: put its numbers in Stream stats, unless that day is already logged (never overwrites by-hand numbers)
export async function finishStream(env, now = Date.now()) {
  try {
    const db = env.ARCADE; await beatTables(db);
    const id = (await db.prepare('SELECT stream FROM stream_beats WHERE at > ? ORDER BY at DESC LIMIT 1').bind(now - 12 * 3600000).first())?.stream;
    if (!id) return null;
    const done = await db.prepare("SELECT value FROM site_settings WHERE key = 'beat:finished'").first();
    if (done?.value === id) return null;
    await db.prepare("INSERT INTO site_settings (key, value) VALUES ('beat:finished', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").bind(id).run();
    const beats = (await db.prepare('SELECT stream, at, viewers, game, deaths FROM stream_beats WHERE stream = ? ORDER BY at').bind(id).all()).results || [];
    const marks = (await db.prepare('SELECT at, kind, label FROM stream_marks WHERE stream = ? ORDER BY at').bind(id).all()).results || [];
    const r = readStream(beats, marks); if (!r || beats.length < 3) return null;
    const day = dayOf(Date.parse(id));
    const { statTables, changeStats } = await import('./streamstats.js'); await statTables(db);
    if (await db.prepare('SELECT 1 FROM stream_stats WHERE day = ?').bind(day).first()) return null;
    const title = beats.at(-1).game ? [...new Set(beats.map(b => b.game).filter(Boolean))].join(' + ') : '';
    await changeStats(db, { action: 'save', day, title, minutes: r.summary.minutes, avg: r.summary.avg, peak: r.summary.peak, follows: r.summary.follows, subs: r.summary.subs, note: 'Filled in by the stream heartbeat.' });
    return r.summary;
  } catch { return null; }
}
