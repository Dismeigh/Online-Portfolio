// Live co-pilot (stream remote on the laptop): short hints while live, from the stream heartbeat (lib/heartbeat.js),
// live Twitch events (lib/twitchevents.js) and past streams. Signed-in only; read-only (stores nothing new).
const M = 60000;
const mins = ms => { const m = Math.round(ms / M); return m >= 60 ? `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, '0')}m` : `${m} min`; };
const avg = xs => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
// When viewers usually start fading: for each past stream, the first sample after its peak that's below 70% of the peak
// and stays there. The median over the last 6 streams that faded.
export function fadePoint(streams) {
  const points = [];
  for (const b of streams) {
    if (b.length < 8) continue;
    const start = Date.parse(b[0].stream), peakI = b.reduce((pi, x, i) => (x.viewers > b[pi].viewers ? i : pi), 0), peak = b[peakI].viewers;
    if (peak < 3) continue;
    const i = b.findIndex((x, j) => j > peakI && b.slice(j).every(y => y.viewers < peak * 0.7));
    if (i > 0) points.push(b[i].at - start);
  }
  if (points.length < 2) return null;
  points.sort((a, b) => a - b);
  return { at: points[Math.floor(points.length / 2)], of: points.length };
}
export async function copilot(env, now = Date.now()) {
  const db = env.ARCADE, { beatTables } = await import('./heartbeat.js'); await beatTables(db);
  const cur = await db.prepare('SELECT stream FROM stream_beats WHERE at > ? ORDER BY at DESC LIMIT 1').bind(now - 15 * M).first();
  if (!cur) return { live: false, hints: [], thanks: [] };
  const id = cur.stream, start = Date.parse(id), elapsed = now - start;
  const beats = (await db.prepare('SELECT at, viewers, game FROM stream_beats WHERE stream = ? ORDER BY at').bind(id).all()).results || [];
  const nowV = beats.at(-1)?.viewers ?? 0, hints = [];
  // 1. viewers sliding over the last 15 minutes
  const was = avg(beats.filter(b => b.at >= now - 20 * M && b.at <= now - 12 * M).map(b => b.viewers));
  if (was != null && was - nowV >= 2 && nowV <= was * 0.7) hints.push({ id: `drop-${Math.floor(now / (15 * M))}`, kind: 'warn', text: `Viewers dipped from about ${Math.round(was)} to ${nowV} in the last 15 minutes. Good moment to shake it up: a Your Choice vote, a challenge, or ask chat a question.` });
  // 2. raids, subs, cheers, follows from the last few minutes (names are public Twitch names; only Dismeigh sees this)
  const ev = ((await db.prepare("SELECT id, at, type, name, detail FROM twitch_events WHERE at > ? AND type IN ('raid', 'follow', 'sub', 'resub', 'gift', 'cheer') ORDER BY at").bind(now - 10 * M).all().catch(() => ({ results: [] }))).results || [])
    .map(e => { let d = {}; try { d = JSON.parse(e.detail); } catch {} return { ...e, ...d }; });
  for (const r of ev.filter(e => e.type === 'raid' && e.at > now - 4 * M)) hints.push({ id: `raid-${r.id}`, kind: 'go', text: `${r.name} is raiding with ${r.viewers}! Say hi, and give a 20-second rundown of what's going on so they stay.` });
  const thanks = ev.filter(e => e.type !== 'raid').map(e => ({ id: e.id, at: new Date(e.at).toISOString(), text: { follow: `${e.name} followed`, sub: `${e.name} subscribed`, resub: `${e.name} resubscribed${e.months ? ` (${e.months} months)` : ''}`, gift: `${e.name} gifted ${e.count || 1} sub${(e.count || 1) === 1 ? '' : 's'}`, cheer: `${e.name} cheered ${e.bits} bits` }[e.type] }));
  // 3. a new high for the month
  const month = await db.prepare('SELECT MAX(viewers) AS v FROM stream_beats WHERE at > ? AND stream != ?').bind(now - 30 * 86400000, id).first();
  if (nowV >= 4 && month?.v != null && nowV > month.v) hints.push({ id: `high-${nowV}`, kind: 'go', text: `${nowV} viewers: your best this month. Great time to mention the Discord or the site while the room is full.` });
  // 4. getting near where past streams usually fade
  const past = (await db.prepare('SELECT DISTINCT stream FROM stream_beats WHERE stream != ? ORDER BY stream DESC LIMIT 6').bind(id).all()).results || [];
  const pastBeats = [];
  for (const p of past) pastBeats.push((await db.prepare('SELECT stream, at, viewers FROM stream_beats WHERE stream = ? ORDER BY at').bind(p.stream).all()).results || []);
  const fade = fadePoint(pastBeats);
  if (fade && elapsed >= fade.at - 15 * M && elapsed <= fade.at + 30 * M) hints.push({ id: `fade-${id}`, kind: 'warn', text: `You're at ${mins(elapsed)}. In ${fade.of} of your recent streams, viewers started drifting off around ${mins(fade.at)}. Save something good for now, or plan a strong ending.` });
  // 5. no follows yet well into the stream
  const connected = !!(await db.prepare("SELECT 1 FROM site_settings WHERE key = 'twitch:es'").first());  // follows are only known with Twitch connected
  const follows = (await db.prepare("SELECT COUNT(*) AS n FROM stream_marks WHERE stream = ? AND kind = 'follow'").bind(id).first())?.n || 0;
  if (connected && elapsed >= 45 * M && elapsed <= 75 * M && !follows && nowV >= 3) hints.push({ id: `ask-${id}`, kind: 'tip', text: `${mins(elapsed)} in with no follows yet. A quick, friendly "follow if you're enjoying it" works better than you'd think.` });
  return { live: true, startedAt: id, elapsed: Math.round(elapsed / M), viewers: nowV, game: beats.at(-1)?.game || '', hints, thanks };
}
