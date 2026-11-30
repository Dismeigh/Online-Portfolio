// Ship's Log "Report" button. Each browser can report an entry once (scrambled visitor key, never the IP). Two
// reports from different browsers hide the entry until Dismeigh looks at it. "Restore" in the dashboard shows it again
// and stops it from being auto-hidden again. Report records are deleted when the entry is reviewed or 60 days later.
export const HIDE_AT = 2;
let ready = false;
export async function reportTables(db) {
  if (ready) return;
  await db.prepare('CREATE TABLE IF NOT EXISTS log_reports (entry_id INTEGER NOT NULL, visitor TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (entry_id, visitor))').run();
  // Only mark ready once the guestbook has the column (the guestbook table may not exist yet on a fresh database)
  try { await db.prepare('ALTER TABLE guestbook ADD COLUMN reviewed INTEGER NOT NULL DEFAULT 0').run(); ready = true; }
  catch (e) { if (/duplicate/i.test(String(e?.message || e))) ready = true; }
}
export async function reportEntry(db, id, who, now = Date.now()) {
  id = Number(id);
  if (!Number.isInteger(id) || id < 1) return { error: 'Bad request.' };
  if (Math.random() < 0.05) await db.prepare('DELETE FROM log_reports WHERE at < ?').bind(now - 60 * 86400000).run();
  const entry = await db.prepare('SELECT id, name, hidden, pinned, reviewed FROM guestbook WHERE id = ?').bind(id).first();
  if (!entry || entry.hidden) return { ok: true, hidden: true };
  const today = (await db.prepare('SELECT COUNT(*) AS n FROM log_reports WHERE visitor = ? AND at > ?').bind(who, now - 86400000).first())?.n || 0;
  if (today >= 10) return { error: 'You’ve sent a lot of reports today. Thanks for looking out, the captain will check.' };
  await db.prepare('INSERT OR IGNORE INTO log_reports (entry_id, visitor, at) VALUES (?, ?, ?)').bind(id, who, now).run();
  const n = (await db.prepare('SELECT COUNT(*) AS n FROM log_reports WHERE entry_id = ?').bind(id).first())?.n || 0;
  // Pinned entries and ones Dismeigh already restored aren't auto-hidden (still counted for the dashboard)
  if (n >= HIDE_AT && !entry.pinned && !entry.reviewed) {
    const r = await db.prepare('UPDATE guestbook SET hidden = 1 WHERE id = ? AND hidden = 0').bind(id).run();
    return { ok: true, hidden: true, newlyHidden: !!r.meta?.changes, name: entry.name };
  }
  return { ok: true, hidden: false };
}
export async function reportCounts(db) {
  await reportTables(db);
  return Object.fromEntries((await db.prepare('SELECT entry_id, COUNT(*) AS n FROM log_reports GROUP BY entry_id').all()).results.map(r => [r.entry_id, r.n]));
}
