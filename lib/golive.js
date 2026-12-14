import { markLiveDay, noteStreamInfo } from './shipcat.js';
import { noteGameTime } from './gametime.js';
// Go-live alerts for viewers: anyone can tap "Notify me when Dismeigh goes live" and get a browser/phone notification.
// Stored: only the push address their browser gives us (and its encryption keys), nothing about who they are.
// Sending happens in small batches (Cloudflare limits how many requests one visit can make), carried on by
// later page views and by the dashboard button. Alerts start from the dashboard ("I'm live") or automatically
// when the stream is detected live (checked at most every 5 minutes), once per stream.
import { pushTables, publicKey, cleanSub, sendOne } from './push.js';
import { channelStatus } from './twitch.js';
const BATCH = 30, GAP = 3 * 3600000;
const get = async (db, k) => (await db.prepare('SELECT value FROM site_settings WHERE key = ?').bind(k).first())?.value ?? null;
const put = (db, k, v) => db.prepare('INSERT INTO site_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').bind(k, v).run();
const getJ = async (db, k) => { try { return JSON.parse(await get(db, k) || 'null'); } catch { return null; } };
const text = (v, max) => String(v ?? '').replace(/[\u0000-\u001f\u007f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);

let ready = false;
export async function goliveTables(db) {
  if (ready) return;
  await pushTables(db);
  await db.prepare('CREATE TABLE IF NOT EXISTS viewer_subs (endpoint TEXT PRIMARY KEY, p256dh TEXT NOT NULL, auth TEXT NOT NULL, created_at INTEGER NOT NULL)').run();
  // What each device wants pings for, as ",live,nights,news," (everyone who signed up before this only gets "live")
  try { await db.prepare("ALTER TABLE viewer_subs ADD COLUMN topics TEXT NOT NULL DEFAULT ',live,'").run(); } catch (e) { if (!/duplicate/i.test(String(e?.message || e))) return; }
  // Scrambled visitor key (same as the other rate limits; never the IP): caps new sign-ups per person per day, so a
  // script can't fill the alert list with fake devices and lock real viewers out
  try { await db.prepare("ALTER TABLE viewer_subs ADD COLUMN visitor TEXT NOT NULL DEFAULT ''").run(); ready = true; }
  catch (e) { if (/duplicate/i.test(String(e?.message || e))) ready = true; }
}
export const viewerKey = env => publicKey(env);
// Topics a viewer can pick. "live" is always on for anyone subscribed.
export const TOPICS = ['live', 'nights', 'news'];
const topicStr = t => `,${['live', ...TOPICS.filter(x => x !== 'live' && Array.isArray(t) && t.includes(x))].join(',')},`;
export const NEW_SUBS_PER_DAY = 5;
export async function subscribe(env, raw, topics, visitor = '') {
  const db = env.ARCADE, sub = cleanSub(raw); if (!sub) return { error: 'This browser can’t get notifications from here.' };
  const known = await db.prepare('SELECT 1 FROM viewer_subs WHERE endpoint = ?').bind(sub.endpoint).first();
  if (!known && visitor && ((await db.prepare('SELECT COUNT(*) AS n FROM viewer_subs WHERE visitor = ? AND created_at > ?').bind(visitor, Date.now() - 86400000).first())?.n || 0) >= NEW_SUBS_PER_DAY) return { error: 'That’s a lot of devices for one day. Try again tomorrow.', status: 429 };
  if (((await db.prepare('SELECT COUNT(*) AS n FROM viewer_subs').first())?.n || 0) >= 50000) return { error: 'Alerts are full right now. Follow on Twitch instead!' };
  await db.prepare('INSERT INTO viewer_subs (endpoint, p256dh, auth, created_at, topics, visitor) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT(endpoint) DO UPDATE SET p256dh = excluded.p256dh, auth = excluded.auth, topics = excluded.topics')
    .bind(sub.endpoint, sub.p256dh, sub.auth, Date.now(), topicStr(topics), String(visitor).slice(0, 80)).run();
  return { ok: true, topics: topicStr(topics).split(',').filter(Boolean) };
}
export async function unsubscribe(env, endpoint) {
  await env.ARCADE.prepare('DELETE FROM viewer_subs WHERE endpoint = ?').bind(String(endpoint ?? '').slice(0, 1000)).run();
  return { ok: true };
}

export async function settings(db) { return { auto: (await get(db, 'golive:auto')) !== '0', message: (await get(db, 'golive:message')) || 'Dismeigh is live! Come hang out on Twitch.' }; }
// Other pings (game nights, big news) use the same batch sender with their own job, topic and limits
export const JOBS = {
  live: { key: 'golive:job', title: 'Dismeigh is live!', url: 'https://twitch.tv/dismeigh', ttl: 2 * 3600000 },
  nights: { key: 'viewer:job:nights', title: 'New game night!', url: '/#gnights', ttl: 24 * 3600000, gap: 20 * 3600000 },
  news: { key: 'viewer:job:news', title: 'News from Dismeigh', url: '/', ttl: 24 * 3600000, gap: 7 * 86400000 },
  // "Stream cancelled" goes to everyone who has live alerts on
  late: { key: 'viewer:job:late', topic: 'live', title: 'Running late', url: '/#schedule', ttl: 3 * 3600000, gap: 6 * 3600000 },
  cancel: { key: 'viewer:job:cancel', topic: 'live', title: 'Stream cancelled', url: '/#schedule', ttl: 12 * 3600000, gap: 12 * 3600000 },
};
export async function startPing(env, topic, { message, url } = {}) {
  const db = env.ARCADE, J = JOBS[topic]; if (!J || topic === 'live') return { error: 'Unknown ping.' };
  const last = await getJ(db, J.key);
  if (last && Date.now() - last.at < J.gap) return { error: topic === 'late' ? 'A running-late heads-up already went out in the last 6 hours.' : topic === 'cancel' ? 'A cancel heads-up already went out in the last 12 hours.' : topic === 'news' ? `Big news pings are limited to one a week. Next one possible ${new Date(last.at + J.gap).toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric', timeZone: 'America/New_York' })}.` : 'A game night ping already went out today.', last };
  const body = text(message, 140); if (!body) return { error: 'Write the message first.' };
  const total = (await db.prepare('SELECT COUNT(*) AS n FROM viewer_subs WHERE topics LIKE ?').bind(`%,${J.topic || topic},%`).first())?.n || 0;
  const job = { at: Date.now(), topic, message: body, url: cleanUrl(url) || J.url, cursor: '', sent: 0, done: false, total };
  await put(db, J.key, JSON.stringify(job));
  return { ok: true, job };
}
const cleanUrl = v => { v = String(v || '').trim(); if (/^\/[a-z0-9/#?=&_.-]{0,120}$/i.test(v)) return v; try { const u = new URL(v); return u.protocol === 'https:' ? u.toString().slice(0, 300) : ''; } catch { return ''; } };
export async function lastPings(db) { const o = {}; for (const t of ['nights', 'news']) o[t] = await getJ(db, JOBS[t].key); return o; }
export async function startAlert(env, { message, force = false, status = null } = {}) {
  const db = env.ARCADE, last = await getJ(db, 'golive:job');
  if (last && !force && Date.now() - last.at < GAP) return { skipped: true, job: last };
  const s = await settings(db);
  const job = { at: Date.now(), message: text(message, 120) || s.message, cursor: '', sent: 0, done: false, total: (await db.prepare('SELECT COUNT(*) AS n FROM viewer_subs').first())?.n || 0 };
  await put(db, 'golive:job', JSON.stringify(job));
  await put(db, 'golive:armed', '0');
  // Pluto writes about stream days in his diary, including what was played (from Twitch, if it answers)
  if (!status) status = await channelStatus(env).catch(() => null);
  await markLiveDay(db, Date.now(), status?.live ? { game: status.game, title: status.title } : null);
  return { ok: true, job };
}
// Send the next batch of each running ping (live, game night, news). Safe to call from anywhere; returns the live job.
export async function workAlert(env, limit = BATCH) {
  let live = null;
  for (const [topic, J] of Object.entries(JOBS)) { const j = await workJob(env, topic, J, limit).catch(() => null); if (topic === 'live') live = j; }
  return live;
}
async function workJob(env, topic, J, limit) {
  const db = env.ARCADE, job = await getJ(db, J.key);
  if (!job || job.done) return job;
  if (Date.now() - job.at > J.ttl) { job.done = true; await put(db, J.key, JSON.stringify(job)); return job; }  // too late to matter
  // Claim this batch so two visits don't send the same one
  const claim = `${job.at}:${job.cursor}:${Math.floor(Date.now() / 60000)}`;  // a stuck batch can be retried a minute later
  const r = await db.prepare("INSERT INTO site_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value WHERE site_settings.value <> excluded.value").bind(`${J.key}:claim`, claim).run();
  if (!r.meta?.changes) return job;
  const rows = (await db.prepare('SELECT endpoint, p256dh, auth FROM viewer_subs WHERE endpoint > ? AND topics LIKE ? ORDER BY endpoint LIMIT ?').bind(job.cursor, `%,${J.topic || topic},%`, limit).all()).results;
  const msg = { viewer: true, title: J.title, body: job.message, url: job.url || J.url };
  await Promise.all(rows.map(s => sendOne(env, s, msg, 'viewer_subs').catch(() => 0)));
  job.sent += rows.length; job.cursor = rows.length ? rows.at(-1).endpoint : job.cursor; job.done = rows.length < limit;
  await put(db, J.key, JSON.stringify(job));
  return job;
}
// Called from page views: checks Twitch at most every 5 minutes; when it goes live, starts the alert once per stream
export async function maybeAutoAlert(env) {
  try {
    const db = env.ARCADE; await goliveTables(db);
    await workAlert(env);
    // The Twitch check runs every 5 minutes even with go-live alerts off, so game time on stream (Game library) and
    // Pluto's diary keep up; the alert itself only goes out when alerts are on
    const auto = (await settings(db)).auto;
    const slot = String(Math.floor(Date.now() / 300000));
    const r = await db.prepare("INSERT INTO site_settings (key, value) VALUES ('golive:check', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value WHERE site_settings.value <> excluded.value").bind(slot).run();
    if (!r.meta?.changes) return;
    const status = await channelStatus(env), live = status.live;
    const auto2 = await import('./automations.js');  // automations: "I go live / offline / switch games" (fires once per stream)
    if (!live) { await put(db, 'golive:armed', '1'); await auto2.streamEnded(env, Date.now(), { confirm: true }); return; }
    await noteGameTime(db, status);
    await auto2.streamStarted(env, status);
    await (await import('./heartbeat.js')).noteBeat(env, status);  // stream heartbeat: viewer count sample
    if (auto && (await get(db, 'golive:armed')) !== '0') { await startAlert(env, { status }); await workAlert(env); }
    else { await noteStreamInfo(db, { game: status.game, title: status.title }); if (!auto) await markLiveDay(db, Date.now()); }  // still live: note a game switch for Pluto's diary
  } catch {}
}
// Live Twitch events (lib/twitchevents.js): Twitch says the stream just started, so do the go-live work now instead of
// waiting for the next 5-minute check: start game time from the exact start, and send the go-live alert (if it's on)
export async function onTwitchLive(env, startedAt) {
  const db = env.ARCADE; await goliveTables(db);
  const fromTwitch = await channelStatus(env, { fresh: true }).catch(() => null);
  // Twitch's own stream list can lag a few seconds behind the event: game time waits for the next check then
  const status = fromTwitch?.live ? { ...fromTwitch, startedAt: startedAt || fromTwitch.startedAt } : null;
  if (status) await noteGameTime(db, status);
  const auto = (await settings(db)).auto;
  if (auto && (await get(db, 'golive:armed')) !== '0') { await startAlert(env, { status: status || { live: false } }); await workAlert(env); }
  else if (!auto) await markLiveDay(db, Date.now(), status ? { game: status.game, title: status.title } : null);
  return status;
}
export async function goliveBoard(env) {
  const db = env.ARCADE;
  const n = async t => (await db.prepare('SELECT COUNT(*) AS n FROM viewer_subs WHERE topics LIKE ?').bind(`%,${t},%`).first())?.n || 0;
  return { count: (await db.prepare('SELECT COUNT(*) AS n FROM viewer_subs').first())?.n || 0, nightsCount: await n('nights'), newsCount: await n('news'), pings: await lastPings(db), job: await getJ(db, 'golive:job'), ...(await settings(db)) };
}
