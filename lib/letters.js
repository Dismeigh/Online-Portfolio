// Letters to the editor (The Dismeigh Dispatch): viewers send a short letter from /dispatch/, to the editor or to Pluto
// ("Dear Pluto", his advice column; those are always answered by Pluto). Nothing is shown until
// Dismeigh approves it in the dashboard (Content tab), picks the issue it prints in, and optionally adds a reply from
// Dismeigh or Pluto. Links and blocked words are refused. The visitor key (a scrambled ID, only for rate limits) is
// wiped once a letter is approved or declined; letters not approved within 90 days are deleted.
import { cleanName, cleanMessage } from './guestbook.js';
export const LETTER_MAX = 400, NAME_MAX = 20;
const KEEP_DAYS = 90;
const para = (v, max) => String(v ?? '').replace(/\r\n?/g, '\n').replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, ' ').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim().slice(0, max);
const monthOf = t => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(t).slice(0, 7);

let ready = false;
export async function letterTables(db) {
  if (ready) return;
  await db.prepare("CREATE TABLE IF NOT EXISTS letters (id INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER NOT NULL, name TEXT NOT NULL DEFAULT '', body TEXT NOT NULL, visitor TEXT, status TEXT NOT NULL DEFAULT 'new', issue TEXT NOT NULL DEFAULT '', reply TEXT NOT NULL DEFAULT '', reply_by TEXT NOT NULL DEFAULT '', to_pluto INTEGER NOT NULL DEFAULT 0)").run();
  try { await db.prepare('ALTER TABLE letters ADD COLUMN to_pluto INTEGER NOT NULL DEFAULT 0').run(); } catch {}  // older tables (migration 27)
  ready = true;
}

export async function submitLetter(db, b, visitor, now = Date.now()) {
  if (b?.website) return { ok: true };  // bot trap
  if (!(Number(b?.elapsed) >= 4000)) return { error: 'Take a second, then try again.' };
  const m = cleanMessage(b?.body, LETTER_MAX, 'letters');
  if (m.error) return { error: m.error.replace('Messages', 'Letters').replace('Write a message first.', 'Write your letter first.'), field: 'lt-body' };
  if (m.message.length < 10) return { error: 'Write a little more first.', field: 'lt-body' };
  let name = '';
  if (String(b?.name ?? '').trim()) { const n = cleanName(b.name, NAME_MAX); if (n.error) return { error: n.error, field: 'lt-name' }; name = n.name; }
  const recent = await db.prepare('SELECT COUNT(*) AS n, MAX(at) AS last FROM letters WHERE visitor = ? AND at > ?').bind(visitor, now - 86400000).first();
  if (recent?.last && now - recent.last < 120000) return { error: 'Got it! Give it a couple of minutes before sending another.' };
  if ((recent?.n || 0) >= 3) return { error: 'That’s 3 letters today. The editor needs a break!' };
  if (((await db.prepare("SELECT COUNT(*) AS n FROM letters WHERE status = 'new'").first())?.n || 0) >= 200) return { error: 'The mailbag is full right now. Try again in a few days!' };
  const pluto = b?.to === 'pluto' ? 1 : 0;
  const r = await db.prepare('INSERT INTO letters (at, name, body, visitor, to_pluto) VALUES (?, ?, ?, ?, ?)').bind(now, name, m.message, visitor, pluto).run();
  if (Math.random() < 0.1) await db.prepare("DELETE FROM letters WHERE status != 'approved' AND at < ?").bind(now - KEEP_DAYS * 86400000).run();
  return { ok: true, id: r.meta?.last_row_id, name: name || 'Anonymous', body: m.message, pluto: !!pluto };
}

// Printed letters for one issue
export async function lettersFor(db, month) {
  try {
    await letterTables(db);
    return (await db.prepare("SELECT name, body, reply, reply_by, to_pluto FROM letters WHERE status = 'approved' AND issue = ? ORDER BY at LIMIT 12").bind(month).all()).results
      .map(l => ({ name: l.name || 'Anonymous', body: l.body, reply: l.reply, replyBy: l.reply_by, pluto: !!l.to_pluto }));
  } catch { return []; }
}

export async function letterBoard(db) {
  return { letters: (await db.prepare("SELECT id, at, name, body, status, issue, reply, reply_by, to_pluto FROM letters ORDER BY CASE status WHEN 'new' THEN 0 ELSE 1 END, at DESC LIMIT 100").all()).results };
}
export async function changeLetter(db, b, now = Date.now()) {
  const id = Math.round(Number(b?.id)) || 0;
  const row = await db.prepare('SELECT id, to_pluto FROM letters WHERE id = ?').bind(id).first();
  if (!row) return { error: 'That letter isn’t there anymore.' };
  if (b.action === 'approve') {
    const issue = /^\d{4}-\d{2}$/.test(b.issue || '') && b.issue >= '2026-12' && b.issue <= monthOf(now + 40 * 86400000) ? b.issue : monthOf(now);
    const by = row.to_pluto || b.replyBy === 'Pluto' ? 'Pluto' : 'Dismeigh', reply = para(b.reply, 600);
    if (row.to_pluto && !reply) return { error: 'This one is for Dear Pluto. Write Pluto’s answer first.' };
    await db.prepare("UPDATE letters SET status = 'approved', issue = ?, reply = ?, reply_by = ?, visitor = NULL WHERE id = ?").bind(issue, reply, reply ? by : '', id).run();
    return { ok: true };
  }
  if (b.action === 'decline') { await db.prepare("UPDATE letters SET status = 'declined', visitor = NULL WHERE id = ?").bind(id).run(); return { ok: true }; }
  if (b.action === 'unprint') { await db.prepare("UPDATE letters SET status = 'new' WHERE id = ?").bind(id).run(); return { ok: true }; }
  if (b.action === 'delete') { await db.prepare('DELETE FROM letters WHERE id = ?').bind(id).run(); return { ok: true }; }
  return { error: 'Unknown action.' };
}
