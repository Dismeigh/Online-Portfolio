// Recommend a game or anime (Shelf page): viewers suggest a game for Dismeigh to play or an anime to watch, with an optional reason and name. Nothing
// shows until Dismeigh answers it in the dashboard (Content tab): "Added to the backlog" (also puts a game in the Game
// backlog, or an anime in Currently watching as Up next), "Played it" / "Watched it" or "Not for me", with an optional reply. Declined ones stay private. If a game is already on
// the list, a new recommendation just counts as one more person asking. Links and blocked words are refused. The
// scrambled visitor code (rate limits only) is wiped once a recommendation is answered or declined; unanswered and
// declined ones are deleted after 90 days.
import { cleanMessage } from './guestbook.js';
import { cleanName } from './arcade.js';
import { readContent, saveContent } from './content.js';
export const GAME_MAX = 60, WHY_MAX = 200, NAME_MAX = 20, REPLY_MAX = 200;
export const ANSWERS = { added: 'Added to the backlog', played: 'Played it', nope: 'Not for me' };
export const ANIME_ANSWERS = { added: 'Added to my watch list', played: 'Watched it', nope: 'Not for me' };
const kindOf = k => (k === 'anime' ? 'anime' : 'game');
const KEEP_DAYS = 90;
const para = (v, max) => String(v ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
const key = g => g.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');

let ready = false;
export async function recTables(db) {
  if (ready) return;
  await db.prepare("CREATE TABLE IF NOT EXISTS game_recs (id INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER NOT NULL, game TEXT NOT NULL, gkey TEXT NOT NULL, why TEXT NOT NULL DEFAULT '', name TEXT NOT NULL DEFAULT '', visitor TEXT, status TEXT NOT NULL DEFAULT 'new', reply TEXT NOT NULL DEFAULT '', answered INTEGER, also INTEGER NOT NULL DEFAULT 0, kind TEXT NOT NULL DEFAULT 'game')").run();
  try { await db.prepare("ALTER TABLE game_recs ADD COLUMN kind TEXT NOT NULL DEFAULT 'game'").run(); } catch {}  // older tables (migration 29)
  ready = true;
}

export async function submitRec(db, b, visitor, now = Date.now()) {
  if (b?.website) return { ok: true };  // bot trap
  if (!(Number(b?.elapsed) >= 3000)) return { error: 'Take a second, then try again.' };
  const kind = kindOf(b?.kind), what = kind === 'anime' ? 'Which show?' : 'Which game?';
  const g = cleanMessage(b?.game, GAME_MAX, 'names');
  if (g.error) return { error: g.error.replace('Write a message first.', `${what} Type its name first.`).replace('Messages', 'Names'), field: 'rec-game' };
  const k = key(g.message); if (k.length < 2) return { error: `${what} Type its name first.`, field: 'rec-game' };
  let why = '';
  if (String(b?.why ?? '').trim()) { const w = cleanMessage(b.why, WHY_MAX, 'recommendations'); if (w.error) return { error: w.error, field: 'rec-why' }; why = w.message; }
  let name = '';
  if (String(b?.name ?? '').trim()) { const n = cleanName(b.name, NAME_MAX); if (n.error) return { error: n.error, field: 'rec-name' }; name = n.name; }
  const recent = await db.prepare('SELECT COUNT(*) AS n, MAX(at) AS last FROM game_recs WHERE visitor = ? AND at > ?').bind(visitor, now - 86400000).first();
  if (recent?.last && now - recent.last < 60000) return { error: 'Got it! Give it a minute before recommending another.' };
  if ((recent?.n || 0) >= 4) return { error: 'That’s 4 recommendations today. The backlog thanks you!' };
  const same = await db.prepare("SELECT id, status FROM game_recs WHERE gkey = ? AND kind = ? AND status != 'declined' ORDER BY id LIMIT 1").bind(k, kind).first();
  if (same) {
    await db.prepare('UPDATE game_recs SET also = also + 1 WHERE id = ?').bind(same.id).run();
    return { ok: true, dup: true, answered: same.status !== 'new' };
  }
  if (((await db.prepare("SELECT COUNT(*) AS n FROM game_recs WHERE status = 'new'").first())?.n || 0) >= 200) return { error: 'The recommendation pile is full right now. Try again in a few days!' };
  const r = await db.prepare('INSERT INTO game_recs (at, game, gkey, why, name, visitor, kind) VALUES (?, ?, ?, ?, ?, ?, ?)').bind(now, g.message, k, why, name, visitor, kind).run();
  if (Math.random() < 0.1) await db.prepare("DELETE FROM game_recs WHERE status IN ('new', 'declined') AND at < ?").bind(now - KEEP_DAYS * 86400000).run();
  return { ok: true, id: r.meta?.last_row_id, game: g.message, name: name || 'Someone', kind };
}

// Answered ones, newest answers first (never the visitor code or declined ones)
export async function publicRecs(db) {
  try {
    await recTables(db);
    return (await db.prepare("SELECT game, why, name, status, reply, also, kind FROM game_recs WHERE status IN ('added', 'played', 'nope') ORDER BY answered DESC LIMIT 40").all()).results
      .map(r => ({ kind: kindOf(r.kind), game: r.game, why: r.why, name: r.name || 'Anonymous', status: r.status, label: (r.kind === 'anime' ? ANIME_ANSWERS : ANSWERS)[r.status], reply: r.reply, also: r.also }));
  } catch { return []; }
}
export async function recBoard(db) {
  return { recs: (await db.prepare("SELECT id, at, game, why, name, status, reply, also, kind FROM game_recs WHERE status != 'declined' ORDER BY CASE status WHEN 'new' THEN 0 ELSE 1 END, also DESC, at DESC LIMIT 150").all()).results };
}
export async function changeRec(env, b, now = Date.now()) {
  const db = env.ARCADE, id = Math.round(Number(b?.id)) || 0;
  const row = await db.prepare('SELECT id, game, name, kind FROM game_recs WHERE id = ?').bind(id).first();
  if (!row) return { error: 'That recommendation isn’t there anymore.' };
  if (b.action === 'answer') {
    if (!Object.hasOwn(ANSWERS, b.status)) return { error: 'Pick an answer.' };
    await db.prepare('UPDATE game_recs SET status = ?, reply = ?, answered = ?, visitor = NULL WHERE id = ?').bind(b.status, para(b.reply, REPLY_MAX), now, id).run();
    let backlog = false;
    if (b.status === 'added' && row.kind === 'anime') {  // an anime goes into Currently watching as "Up next", unless it's there
      const list = (await readContent(env, 'watching'))?.watching || [];
      if (list.length < 12 && !list.some(x => key(x.title || '') === key(row.game))) { await saveContent(env, 'watching', [...list, { status: 'next', title: row.game, note: `Recommended by ${row.name || 'chat'}` }]); backlog = true; }
    } else if (b.status === 'added') {  // also put it in the Game backlog ("Up next"), unless it's already there
      const list = (await readContent(env, 'backlog'))?.backlog || [];
      if (!list.some(x => key(x.game || '') === key(row.game))) { await saveContent(env, 'backlog', [...list, { status: 'next', game: row.game, note: `Recommended by ${row.name || 'chat'}` }]); backlog = true; }
    }
    return { ok: true, backlog };
  }
  if (b.action === 'decline') { await db.prepare("UPDATE game_recs SET status = 'declined', visitor = NULL WHERE id = ?").bind(id).run(); return { ok: true }; }
  if (b.action === 'reopen') { await db.prepare("UPDATE game_recs SET status = 'new', answered = NULL WHERE id = ?").bind(id).run(); return { ok: true }; }
  if (b.action === 'delete') { await db.prepare('DELETE FROM game_recs WHERE id = ?').bind(id).run(); return { ok: true }; }
  return { error: 'Unknown action.' };
}
