// "Ask the captain": viewers send a question, it waits privately in the dashboard (Ship's Log tab),
// and only shows on Crew mail (/mail/) after you answer it. Unanswered questions are deleted after 90 days.
// The visitor key (a scrambled ID, used only for rate limits) is wiped once a question is answered.
// "Me too": you can put a waiting question up for votes; it then shows on Crew mail (question and name only) and
// viewers tap "Me too" once each. Vote records (scrambled visitor keys) are deleted when it's answered or taken down.
import { cleanName, cleanMessage } from './guestbook.js';

export const Q_MAX = 280, A_MAX = 1200, NAME_MAX = 20;
const KEEP_DAYS = 90;
const para = (v, max) => String(v ?? '').replace(/\r\n?/g, '\n').replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, ' ').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim().slice(0, max);

let ready = false;
export async function askTables(db) {
  if (ready) return;
  await db.prepare(`CREATE TABLE IF NOT EXISTS questions (id INTEGER PRIMARY KEY AUTOINCREMENT, q TEXT NOT NULL, name TEXT NOT NULL DEFAULT '',
    at INTEGER NOT NULL, answer TEXT NOT NULL DEFAULT '', answered_at INTEGER, hidden INTEGER NOT NULL DEFAULT 0, visitor TEXT NOT NULL DEFAULT '')`).run();
  for (const c of ['votes INTEGER NOT NULL DEFAULT 0', 'voting INTEGER NOT NULL DEFAULT 0']) { try { await db.prepare(`ALTER TABLE questions ADD COLUMN ${c}`).run(); } catch {} }
  await db.prepare('CREATE TABLE IF NOT EXISTS ask_votes (q INTEGER NOT NULL, visitor TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (q, visitor))').run();
  ready = true;
}

export async function publicAnswers(db) {
  return (await db.prepare('SELECT id, q, name, answer, answered_at, votes FROM questions WHERE answered_at IS NOT NULL AND hidden = 0 ORDER BY answered_at DESC LIMIT 100').all()).results
    .map(r => ({ id: r.id, q: r.q, name: r.name || 'Anonymous', answer: r.answer, at: new Date(r.answered_at).toISOString(), votes: r.votes || 0 }));
}

// Questions up for votes (waiting, put up by Dismeigh), most wanted first, plus which ones this browser voted on
export async function upForVotes(db, who) {
  const rows = (await db.prepare('SELECT id, q, name, votes FROM questions WHERE voting = 1 AND answered_at IS NULL AND hidden = 0 ORDER BY votes DESC, at LIMIT 30').all()).results;
  const mine = who ? new Set((await db.prepare('SELECT q FROM ask_votes WHERE visitor = ?').bind(who).all()).results.map(r => r.q)) : new Set();
  return rows.map(r => ({ id: r.id, q: r.q, name: r.name || 'Anonymous', votes: r.votes, mine: mine.has(r.id) }));
}
export async function voteQuestion(db, id, who, now = Date.now()) {
  id = Math.round(Number(id));
  const q = await db.prepare('SELECT id FROM questions WHERE id = ? AND voting = 1 AND answered_at IS NULL AND hidden = 0').bind(id).first();
  if (!q) return { error: 'That question isn\u2019t up for votes anymore.' };
  const recent = (await db.prepare('SELECT COUNT(*) AS n FROM ask_votes WHERE visitor = ? AND at > ?').bind(who, now - 3600000).first())?.n || 0;
  const had = await db.prepare('SELECT 1 FROM ask_votes WHERE q = ? AND visitor = ?').bind(id, who).first();
  if (had) await db.prepare('DELETE FROM ask_votes WHERE q = ? AND visitor = ?').bind(id, who).run();
  else { if (recent >= 40) return { error: 'Slow down a little, then try again.' }; await db.prepare('INSERT OR IGNORE INTO ask_votes (q, visitor, at) VALUES (?, ?, ?)').bind(id, who, now).run(); }
  await db.prepare('UPDATE questions SET votes = (SELECT COUNT(*) FROM ask_votes WHERE q = ?) WHERE id = ?').bind(id, id).run();
  return { ok: true };
}

export async function submitQuestion(db, b, visitor) {
  if (b?.website) return { ok: true };                               // bot trap
  if (!(Number(b?.elapsed) >= 3000)) return { error: 'Take a second, then try again.' };
  const m = cleanMessage(b?.q, Q_MAX, 'questions'); if (m.error) return { error: m.error.replace('Messages', 'Questions').replace('Write a message first.', 'Type your question first.'), field: 'ask-q' };
  if (m.message.length < 5) return { error: 'Type your question first.', field: 'ask-q' };
  let name = '';
  if (String(b?.name ?? '').trim()) { const n = cleanName(b.name, NAME_MAX); if (n.error) return { error: n.error, field: 'ask-name' }; name = n.name; }
  const now = Date.now();
  const recent = await db.prepare('SELECT COUNT(*) AS n, MAX(at) AS last FROM questions WHERE visitor = ? AND at > ?').bind(visitor, now - 86400000).first();
  if (recent?.last && now - recent.last < 120000) return { error: 'Got it! Give it a couple of minutes before asking another.' };
  if ((recent?.n || 0) >= 5) return { error: 'That’s 5 questions today. Come back tomorrow!' };
  const waiting = (await db.prepare('SELECT COUNT(*) AS n FROM questions WHERE answered_at IS NULL').first())?.n || 0;
  if (waiting >= 300) return { error: 'The inbox is full right now. Try again in a few days!' };
  const r = await db.prepare('INSERT INTO questions (q, name, at, visitor) VALUES (?, ?, ?, ?)').bind(m.message, name, now, visitor).run();
  if (Math.random() < 0.1) await db.prepare('DELETE FROM questions WHERE answered_at IS NULL AND at < ?').bind(now - KEEP_DAYS * 86400000).run();
  return { ok: true, id: r.meta?.last_row_id, q: m.message, name: name || 'Anonymous' };
}

export async function askBoard(db) {
  const old = Date.now() - KEEP_DAYS * 86400000;
  await db.prepare('DELETE FROM ask_votes WHERE q IN (SELECT id FROM questions WHERE answered_at IS NULL AND at < ?)').bind(old).run();
  await db.prepare('DELETE FROM questions WHERE answered_at IS NULL AND at < ?').bind(old).run();
  const rows = (await db.prepare('SELECT id, q, name, at, answer, answered_at, hidden, votes, voting FROM questions ORDER BY CASE WHEN answered_at IS NULL THEN 0 ELSE 1 END, CASE WHEN answered_at IS NULL THEN votes ELSE 0 END DESC, COALESCE(answered_at, at) DESC LIMIT 300').all()).results;
  return { questions: rows.map(r => ({ ...r, name: r.name || 'Anonymous', hidden: !!r.hidden, voting: !!r.voting, at: new Date(r.at).toISOString(), answered_at: r.answered_at ? new Date(r.answered_at).toISOString() : null })) };
}

export async function changeAsk(db, b) {
  const id = Math.round(Number(b?.id)) || 0;
  if (b?.action === 'answer') {
    const a = para(b.answer, A_MAX); if (a.length < 1) return { error: 'Type an answer first.' };
    const r = await db.prepare('SELECT answered_at FROM questions WHERE id = ?').bind(id).first(); if (!r) return { error: 'That question is gone.' };
    await db.prepare("UPDATE questions SET answer = ?, answered_at = ?, visitor = '', voting = 0 WHERE id = ?").bind(a, r.answered_at || Date.now(), id).run();
    await db.prepare('DELETE FROM ask_votes WHERE q = ?').bind(id).run();  // the count stays, the vote records go
    return { ok: true };
  }
  if (b?.action === 'hide' || b?.action === 'unhide') { await db.prepare('UPDATE questions SET hidden = ? WHERE id = ?').bind(b.action === 'hide' ? 1 : 0, id).run(); return { ok: true }; }
  if (b?.action === 'vote' || b?.action === 'unvote') {
    await db.prepare('UPDATE questions SET voting = ? WHERE id = ? AND answered_at IS NULL').bind(b.action === 'vote' ? 1 : 0, id).run();
    if (b.action === 'unvote') { await db.prepare('DELETE FROM ask_votes WHERE q = ?').bind(id).run(); await db.prepare('UPDATE questions SET votes = 0 WHERE id = ?').bind(id).run(); }
    return { ok: true };
  }
  if (b?.action === 'delete') { await db.prepare('DELETE FROM ask_votes WHERE q = ?').bind(id).run(); await db.prepare('DELETE FROM questions WHERE id = ?').bind(id).run(); return { ok: true }; }
  return { error: 'Unknown action.' };
}
