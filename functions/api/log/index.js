import { guard, json, sameOrigin, visitorKey, weekStart } from '../../../lib/arcade.js';
import { humanCheck } from '../../../lib/turnstile.js';
import { cleanName, cleanMessage, LOG_NAME_MAX } from '../../../lib/guestbook.js';
import { checkWave } from '../../../lib/logshield.js';
import { alert } from '../../../lib/push.js';
import { pausedResponse } from '../../../lib/kill.js';

let ready = false;
export async function ensureTable(db) {
  if (ready) return;
  await db.batch([
    db.prepare('CREATE TABLE IF NOT EXISTS guestbook (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, message TEXT NOT NULL, ip TEXT NOT NULL, created_at INTEGER NOT NULL, hidden INTEGER NOT NULL DEFAULT 0, pinned INTEGER NOT NULL DEFAULT 0)'),
    db.prepare('CREATE INDEX IF NOT EXISTS guestbook_recent ON guestbook (hidden, created_at DESC)'),
    db.prepare('CREATE INDEX IF NOT EXISTS guestbook_ip ON guestbook (ip, created_at)'),
    db.prepare('CREATE TABLE IF NOT EXISTS log_reactions (entry_id INTEGER NOT NULL, kind TEXT NOT NULL, n INTEGER NOT NULL, PRIMARY KEY (entry_id, kind))'),
    db.prepare('CREATE TABLE IF NOT EXISTS log_reacted (entry_id INTEGER NOT NULL, visitor TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (entry_id, visitor))'),
  ]);
  try { await db.prepare("ALTER TABLE guestbook ADD COLUMN stamp TEXT NOT NULL DEFAULT ''").run(); } catch {}  // already there
  try { await db.prepare('ALTER TABLE guestbook ADD COLUMN bday INTEGER NOT NULL DEFAULT 0').run(); } catch {}  // birthday wishes: the year, kept forever
  ready = true;
}
// Base stamps, plus holiday ones the log page only offers during that holiday look (they stay on the entry afterwards)
export const STAMPS = ['rocket', 'cowboy', 'wrench', 'car', 'controller', 'moon', 'star', 'alien', 'mic', 'coffee',
  'party', 'heart', 'clover', 'chick', 'firework', 'pumpkin', 'ghost', 'turkey', 'snowflake', 'gift', 'cake'];
// Entries expire after 60 days unless pinned (pinned = 1 keeps one forever and puts it on top).
export const KEEP_DAYS = 60;
const cutoff = () => Date.now() - KEEP_DAYS * 86400000;
export const REACTIONS = ['fire', 'lol', 'rocket', 'cowboy'];
export const latest = async db => {
  const rows = (await db.prepare(
    'SELECT id, name, message, created_at, pinned, stamp, ip FROM guestbook WHERE hidden = 0 AND (pinned = 1 OR created_at > ?) ORDER BY pinned DESC, created_at DESC LIMIT 50').bind(cutoff()).all()).results;
  const counts = {};
  if (rows.length) {
    const r = await db.prepare(`SELECT entry_id, kind, n FROM log_reactions WHERE entry_id IN (${rows.map(() => '?').join(',')})`).bind(...rows.map(x => x.id)).all();
    for (const x of r.results) (counts[x.entry_id] ||= {})[x.kind] = x.n;
  }
  return rows.map(r => ({ id: r.id, name: r.name, message: r.message, at: new Date(r.created_at).toISOString(), pinned: !!r.pinned, stamp: STAMPS.includes(r.stamp) ? r.stamp : '', reactions: counts[r.id] || {}, ...(r.ip === CAT_IP ? { cat: true } : {}) }));
};

// Pluto, the ship's cat, signs the log once a week (a real entry, so people can react to it; Dismeigh can hide it like any other).
// Its lines are dealt like a deck, one per week, so they don't repeat for a while. Nobody else can sign as the cat.
export const CAT_NAME = 'Pluto, the ship\u2019s cat', CAT_IP = 'ship-cat';
const CAT_LINES = [
  'Paw print. The cat walked across the guestbook. It would like more visitors, please.',
  'The cat sat on the keyboard and this came out: hjkkkkkkkk. We think it means hi.',
  'Reminder from the cat: the warm spot on top of the PC is reserved. Thank you for your cooperation.',
  'The cat has inspected every visitor this week. You may stay.',
  'Meow. (Translation: whoever left the box out, thank you. It is my box now.)',
  'Red dots caught this week: zero. Next week for sure.',
  'The cat read every message in this log. It didn’t understand any of them, but it liked the vibes.',
  'Weekly report: ship still floating, captain still loud, snacks still not shared.',
  'The cat says: drink some water, take a break, and pet a cat if you can find one.',
  'Spotted: you, reading this. The cat sees all. Have a good week.',
  'This week the cat napped in four new spots. One of them was the laundry. Sorry.',
  'Thank you to everyone who petted the cat this week. Purrrr.',
  'The cat would like it known that it was NOT the one who knocked the controller off the desk. (It was.)',
  'If the stream gets loud, the cat is under the couch. Say hi anyway.',
];
const catLineFor = week => {
  const n = CAT_LINES.length, cycle = Math.floor(week / n), order = [...CAT_LINES.keys()];
  let h = 2166136261 + cycle; const rnd = () => { h = Math.imul(h ^ (h >>> 15), 2246822507) ^ Math.imul(h ^ (h >>> 13), 3266489909); return ((h ^= h >>> 16) >>> 0) / 4294967296; };
  for (let i = n - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
  return CAT_LINES[order[week % n]];
};
export async function catSignsLog(db, now = Date.now()) {
  try {
    const start = weekStart(now), week = Math.round((start - Date.UTC(2026, 10, 30, 5)) / (7 * 86400000));
    if (week < 0) return;
    // One per week, even if two people load the page at the same moment
    const lock = await db.prepare("INSERT OR IGNORE INTO site_settings (key, value) VALUES (?, '1')").bind(`log:cat:${week}`).run();
    if (!lock.meta?.changes) return;
    await db.prepare("INSERT INTO guestbook (name, message, ip, created_at, stamp, bday, hidden, held) VALUES (?, ?, ?, ?, '', 0, 0, 0)").bind(CAT_NAME, catLineFor(week), CAT_IP, now).run();
  } catch {}
}

// Birthday wall: entries signed on April 12 (Eastern time) are kept forever and shown on /birthday/, grouped by year
const bdayYear = (now = Date.now()) => { const d = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(now); return d.slice(5) === '04-12' ? Number(d.slice(0, 4)) : 0; };
export const birthdayWall = async db => {
  const rows = (await db.prepare('SELECT name, message, created_at, stamp, bday FROM guestbook WHERE hidden = 0 AND bday > 0 ORDER BY bday DESC, created_at ASC LIMIT 2000').all()).results;
  const years = {};
  for (const r of rows) (years[r.bday] ||= []).push({ name: r.name, message: r.message, at: new Date(r.created_at).toISOString(), stamp: STAMPS.includes(r.stamp) ? r.stamp : '' });
  return { years, today: bdayYear() > 0 };
};

// GET /api/log -> { entries: [{ id, name, message, at, pinned }] } (pinned first, then newest, up to 50). ?birthday=1 -> the birthday wall
export const onRequestGet = guard(async ({ env, request }) => {
  await ensureTable(env.ARCADE);
  if (new URL(request.url).searchParams.get('birthday')) return json(await birthdayWall(env.ARCADE));
  await catSignsLog(env.ARCADE);
  return json({ entries: await latest(env.ARCADE), birthday: bdayYear() > 0 });
});

// POST /api/log { name, message, stamp, elapsed, website } -> { ok, entries }
export const onRequestPost = guard(async ({ request, env, waitUntil }) => {
  { const stop = await pausedResponse(env, 'log'); if (stop) return stop; }  // pause switch (dashboard)
  if (!sameOrigin(request)) return json({ error: 'Not allowed.' }, 403);
  const db = env.ARCADE; await ensureTable(db);
  let body; try { body = await request.json(); } catch { return json({ error: 'Bad request.' }, 400); }
  { const no = await humanCheck(env, request, body); if (no) return json(no, 400); }  // Turnstile (lib/turnstile.js), when switched on
  // Bot traps: a hidden field people never fill in, and a minimum time on the form
  if (body?.website) return json({ ok: true, entries: await latest(db) });
  if (!(Number(body?.elapsed) >= 3000)) return json({ error: 'Take a second, then try again.' }, 400);
  const n = cleanName(body?.name, LOG_NAME_MAX); if (n.error) return json({ error: n.error, field: 'name' }, 400);
  if (/^(the\s*)?ships?['’\s]*s?\s*cat$|^pluto\b/i.test(n.name.trim())) return json({ error: 'That name belongs to Pluto, the ship’s cat. Pick another!', field: 'name' }, 400);
  const m = cleanMessage(body?.message); if (m.error) return json({ error: m.error, field: 'message' }, 400);
  const ip = await visitorKey(request, env); const now = Date.now();
  const recent = await db.prepare('SELECT COUNT(*) AS day, MAX(created_at) AS last FROM guestbook WHERE ip = ? AND created_at > ?').bind(ip, now - 86400000).first();
  if (recent?.last && now - recent.last < 60000) return json({ error: 'One entry a minute, captain. Try again shortly.' }, 429);
  if ((recent?.day || 0) >= 5) return json({ error: 'That’s plenty of log entries for today. Come back tomorrow!' }, 429);
  // Troll wave protection: during a sudden burst of posts, new entries wait for Dismeigh's OK (lib/logshield.js)
  const wave = await checkWave(db, ip, now);
  await db.prepare('INSERT INTO guestbook (name, message, ip, created_at, stamp, bday, hidden, held) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').bind(n.name, m.message, ip, now, STAMPS.includes(body?.stamp) ? body.stamp : '', bdayYear(now), wave.held ? 1 : 0, wave.held ? 1 : 0).run();
  const job = wave.raised ? alert(env, 'log', { title: 'Ship\u2019s Log shield is up', body: 'A lot of people posted at once. New entries are waiting for your OK for the next hour.', tab: 'guestbook' })
    : wave.held ? Promise.resolve() : alert(env, 'log', { title: 'New Ship\u2019s Log entry', body: `${n.name}: ${m.message.slice(0, 120)}`, tab: 'guestbook' });
  if (waitUntil) waitUntil(job); else await job;
  if (wave.held) return json({ ok: true, held: true, entries: await latest(db) });
  // Now and then, clear out expired entries for good (pinned ones stay)
  if (Math.random() < 0.1) {
    await db.prepare('DELETE FROM guestbook WHERE pinned = 0 AND bday = 0 AND created_at < ?').bind(cutoff()).run();
    await db.prepare('DELETE FROM log_reactions WHERE entry_id NOT IN (SELECT id FROM guestbook)').run();
    await db.prepare('DELETE FROM log_reacted WHERE entry_id NOT IN (SELECT id FROM guestbook) OR at < ?').bind(Date.now() - 90 * 86400000).run();
  }
  return json({ ok: true, entries: await latest(db) });
});
