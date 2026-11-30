// Troll wave protection for the Ship's Log. If lots of different people post within a few minutes (far above normal),
// the shield goes up for an hour: new entries are saved but wait for Dismeigh's OK instead of showing right away.
// One alert when it goes up (not one per post). Dismeigh can approve entries, approve all, or drop the shield early.
export const WAVE = { minutes: 10, posters: 6, holdMinutes: 60 };
const getS = async (db, k) => (await db.prepare('SELECT value FROM site_settings WHERE key = ?').bind(k).first())?.value ?? null;
const putS = (db, k, v) => db.prepare('INSERT INTO site_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').bind(k, v).run();
let ready = false;
export async function shieldTables(db) {
  if (ready) return;
  await db.prepare('CREATE TABLE IF NOT EXISTS site_settings (key TEXT PRIMARY KEY, value TEXT NOT NULL)').run();
  try { await db.prepare('ALTER TABLE guestbook ADD COLUMN held INTEGER NOT NULL DEFAULT 0').run(); ready = true; }
  catch (e) { if (/duplicate/i.test(String(e?.message || e))) ready = true; }
}
export async function shieldUntil(db, now = Date.now()) { const t = Number(await getS(db, 'log:shield')) || 0; return t > now ? t : 0; }
// Call before saving a new entry. Returns { held, raised } — raised = the shield just went up with this post.
export async function checkWave(db, visitor, now = Date.now()) {
  await shieldTables(db);
  if (await shieldUntil(db, now)) return { held: true, raised: false };
  const others = (await db.prepare('SELECT COUNT(DISTINCT ip) AS n FROM guestbook WHERE created_at > ? AND ip != ?').bind(now - WAVE.minutes * 60000, visitor).first())?.n || 0;
  if (others + 1 < WAVE.posters) return { held: false, raised: false };
  await putS(db, 'log:shield', String(now + WAVE.holdMinutes * 60000));
  return { held: true, raised: true };
}
export async function setShield(db, on, now = Date.now()) { await shieldTables(db); await putS(db, 'log:shield', on ? String(now + WAVE.holdMinutes * 60000) : '0'); }
