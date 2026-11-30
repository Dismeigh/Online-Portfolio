// Viewer game nights: you post a game night with a set number of spots; viewers claim one with their Discord or Twitch
// name. The public only sees how many spots are left. Names are shown only in the dashboard. Each browser can hold one
// spot per night (scrambled visitor key, used for that and rate limits only). Old nights are deleted 60 days later.
const line = (v, max) => String(v ?? '').replace(/[\u0000-\u001f\u007f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
const LINKY = /(https?:|www\.|discord\.gg|\.(com|net|org|gg|tv|io)\b)/i;
let ready = false;
export async function nightTables(db) {
  if (ready) return;
  await db.prepare(`CREATE TABLE IF NOT EXISTS game_nights (id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT NOT NULL, game TEXT NOT NULL,
    at INTEGER NOT NULL, minutes INTEGER NOT NULL DEFAULT 120, slots INTEGER NOT NULL, note TEXT NOT NULL DEFAULT '', open INTEGER NOT NULL DEFAULT 1, created INTEGER NOT NULL)`).run();
  await db.prepare(`CREATE TABLE IF NOT EXISTS game_signups (id INTEGER PRIMARY KEY AUTOINCREMENT, night INTEGER NOT NULL, name TEXT NOT NULL,
    visitor TEXT NOT NULL, at INTEGER NOT NULL, UNIQUE (night, visitor))`).run();
  // Waitlist: wait = 1 while the night is full; the oldest waiter moves up when a spot opens
  try { await db.prepare('ALTER TABLE game_signups ADD COLUMN wait INTEGER NOT NULL DEFAULT 0').run(); } catch {}
  await db.prepare(`CREATE TABLE IF NOT EXISTS game_champs (id INTEGER PRIMARY KEY AUTOINCREMENT, night INTEGER, game TEXT NOT NULL, at INTEGER NOT NULL,
    winner TEXT NOT NULL DEFAULT '', moment TEXT NOT NULL DEFAULT '', created INTEGER NOT NULL)`).run();
  ready = true;
}
const taken = async (db, id) => (await db.prepare('SELECT COUNT(*) AS n FROM game_signups WHERE night = ? AND wait = 0').bind(id).first())?.n || 0;
const waiting = async (db, id) => (await db.prepare('SELECT COUNT(*) AS n FROM game_signups WHERE night = ? AND wait = 1').bind(id).first())?.n || 0;
export const WAIT_MAX = 10;
// Fill open spots from the waitlist, oldest first
export async function promote(db, id) {
  const night = await db.prepare('SELECT slots FROM game_nights WHERE id = ?').bind(id).first(); if (!night) return 0;
  let free = night.slots - await taken(db, id), moved = 0;
  while (free-- > 0) {
    const w = await db.prepare('SELECT id FROM game_signups WHERE night = ? AND wait = 1 ORDER BY at, id LIMIT 1').bind(id).first(); if (!w) break;
    await db.prepare('UPDATE game_signups SET wait = 0 WHERE id = ?').bind(w.id).run(); moved++;
  }
  return moved;
}

// Public: upcoming nights (started less than 2 hours ago or later), spots left, and whether this browser has a spot
export async function publicNights(db, who, now = Date.now()) {
  const rows = (await db.prepare('SELECT id, title, game, at, minutes, slots, note, open FROM game_nights WHERE at > ? ORDER BY at LIMIT 6').bind(now - 2 * 3600000).all()).results;
  const out = [];
  for (const r of rows) {
    const n = await taken(db, r.id);
    const me = who ? await db.prepare('SELECT wait, at, id FROM game_signups WHERE night = ? AND visitor = ?').bind(r.id, who).first() : null;
    const w = await waiting(db, r.id);
    const place = me?.wait ? 1 + ((await db.prepare('SELECT COUNT(*) AS n FROM game_signups WHERE night = ? AND wait = 1 AND (at < ? OR (at = ? AND id < ?))').bind(r.id, me.at, me.at, me.id).first())?.n || 0) : 0;
    out.push({ id: r.id, title: r.title, game: r.game, at: r.at, minutes: r.minutes, note: r.note, slots: r.slots, left: Math.max(0, r.slots - n), waiting: w,
      waitOpen: w < WAIT_MAX, open: !!r.open && r.at > now, mine: !!me && !me.wait, waitPlace: place });
  }
  return out;
}
export async function claimSpot(db, b, who, now = Date.now()) {
  if (b?.website || Number(b?.elapsed) < 1500) return { ok: true };  // bots: pretend it worked
  const id = Math.round(Number(b?.id)), name = line(b?.name, 32);
  if (name.length < 2) return { error: 'Type your Discord or Twitch name.', field: 'gn-name' };
  if (LINKY.test(name)) return { error: 'Just your name, no links.', field: 'gn-name' };
  const night = await db.prepare('SELECT id, slots, at, open FROM game_nights WHERE id = ?').bind(id).first();
  if (!night || !night.open || night.at <= now) return { error: 'Sign-ups for that night are closed.' };
  const recent = (await db.prepare('SELECT COUNT(*) AS n FROM game_signups WHERE visitor = ? AND at > ?').bind(who, now - 86400000).first())?.n || 0;
  if (recent >= 5) return { error: 'That’s a lot of sign-ups for one day. Try again tomorrow.' };
  const full = await taken(db, id) >= night.slots;
  if (full && await waiting(db, id) >= WAIT_MAX) return { error: 'The night and its waitlist are full. Watch for the next one!' };
  const r = await db.prepare('INSERT OR IGNORE INTO game_signups (night, name, visitor, at, wait) VALUES (?, ?, ?, ?, ?)').bind(id, name, who, now, full ? 1 : 0).run();
  if (!r.meta?.changes) return { error: 'You\u2019re already on this one.' };
  // Two people grabbing the last spot at once: the later one goes to the waitlist instead
  if (!full && await taken(db, id) > night.slots) { await db.prepare('UPDATE game_signups SET wait = 1 WHERE night = ? AND visitor = ?').bind(id, who).run(); return { ok: true, name, waitlist: true }; }
  return { ok: true, name, waitlist: full };
}
export async function dropSpot(db, id, who) {
  id = Math.round(Number(id));
  await db.prepare('DELETE FROM game_signups WHERE night = ? AND visitor = ?').bind(id, who).run();
  return { ok: true, moved: await promote(db, id) };
}

// Dashboard
export async function nightBoard(db, now = Date.now()) {
  if (Math.random() < 0.1) {
    const old = now - 60 * 86400000;
    await db.prepare('DELETE FROM game_signups WHERE night IN (SELECT id FROM game_nights WHERE at < ?)').bind(old).run();
    await db.prepare('UPDATE game_champs SET night = NULL WHERE night IN (SELECT id FROM game_nights WHERE at < ?)').bind(old).run();
    await db.prepare('DELETE FROM game_nights WHERE at < ?').bind(old).run();
  }
  const nights = (await db.prepare('SELECT id, title, game, at, minutes, slots, note, open FROM game_nights ORDER BY at DESC LIMIT 20').all()).results;
  const ups = (await db.prepare('SELECT id, night, name, at, wait FROM game_signups ORDER BY at, id').all()).results;
  const champs = (await db.prepare('SELECT night, winner, moment FROM game_champs WHERE night IS NOT NULL').all()).results;
  return nights.map(n => ({ ...n, open: !!n.open, signups: ups.filter(u => u.night === n.id && !u.wait).map(u => ({ id: u.id, name: u.name, at: u.at })),
    waitlist: ups.filter(u => u.night === n.id && u.wait).map(u => ({ id: u.id, name: u.name, at: u.at })), champ: champs.find(c => c.night === n.id) || null }));
}
export async function changeNights(db, b, now = Date.now()) {
  const id = Math.round(Number(b?.id));
  switch (b?.action) {
    case 'save': {
      const title = line(b.title, 60) || 'Crew game night', game = line(b.game, 40);
      const at = Number(b.at), slots = Math.round(Number(b.slots)), minutes = Math.round(Number(b.minutes) || 120);
      if (!game) return { error: 'Which game?' };
      if (!(at > now - 3600000 && at < now + 180 * 86400000)) return { error: 'Pick a date in the next 6 months.' };
      if (!(slots >= 1 && slots <= 50)) return { error: 'Spots: 1 to 50.' };
      const vals = [title, game, at, Math.min(600, Math.max(15, minutes)), slots, line(b.note, 160)];
      if (id) { await db.prepare('UPDATE game_nights SET title = ?, game = ?, at = ?, minutes = ?, slots = ?, note = ? WHERE id = ?').bind(...vals, id).run(); await promote(db, id); }
      else await db.prepare('INSERT INTO game_nights (title, game, at, minutes, slots, note, created) VALUES (?, ?, ?, ?, ?, ?, ?)').bind(...vals, now).run();
      break;
    }
    case 'toggle': await db.prepare('UPDATE game_nights SET open = 1 - open WHERE id = ?').bind(id).run(); break;
    case 'delete':
      await db.prepare('UPDATE game_champs SET night = NULL WHERE night = ?').bind(id).run();  // the Hall of Fame entry stays
      await db.prepare('DELETE FROM game_signups WHERE night = ?').bind(id).run();
      await db.prepare('DELETE FROM game_nights WHERE id = ?').bind(id).run(); break;
    case 'kick': {
      const row = await db.prepare('SELECT night FROM game_signups WHERE id = ?').bind(Math.round(Number(b.signup))).first();
      await db.prepare('DELETE FROM game_signups WHERE id = ?').bind(Math.round(Number(b.signup))).run();
      if (row) await promote(db, row.night);
      break;
    }
    case 'champ': {
      // Hall of Fame: winner and/or best moment for a night (or a night that wasn't posted on the site)
      const winner = line(b.winner, 32), moment = line(b.moment, 140);
      if (!winner && !moment) { await db.prepare('DELETE FROM game_champs WHERE night = ?').bind(id).run(); break; }
      if (LINKY.test(winner + ' ' + moment)) return { error: 'No links in the Hall of Fame.' };
      const night = id ? await db.prepare('SELECT id, game, at FROM game_nights WHERE id = ?').bind(id).first() : null;
      if (!night) return { error: 'Pick a game night.' };
      await db.prepare('DELETE FROM game_champs WHERE night = ?').bind(id).run();
      await db.prepare('INSERT INTO game_champs (night, game, at, winner, moment, created) VALUES (?, ?, ?, ?, ?, ?)').bind(id, night.game, night.at, winner, moment, now).run();
      break;
    }
    case 'champHide': await db.prepare('DELETE FROM game_champs WHERE id = ?').bind(Math.round(Number(b.champ))).run(); break;
    default: return { error: 'Unknown action.' };
  }
  return { ok: true };
}

// Public Hall of Fame: newest first. Only what Dismeigh typed (winner name and moment), never sign-up data.
export async function hallOfFame(db) {
  return (await db.prepare('SELECT id, game, at, winner, moment FROM game_champs ORDER BY at DESC LIMIT 12').all()).results;
}
export async function champBoard(db) {
  return (await db.prepare('SELECT id, night, game, at, winner, moment FROM game_champs ORDER BY at DESC LIMIT 30').all()).results;
}
