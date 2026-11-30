// Dashboard: Ship's Log moderation. GET recent entries (including hidden ones); POST { id, action: pin|unpin|hide|unhide|restore|delete }.
import { adminOnly, noStore } from '../../../lib/admin.js';
import { reportTables, reportCounts } from '../../../lib/logreport.js';
import { ensureTable } from '../log/index.js';
import { shieldTables, shieldUntil, setShield } from '../../../lib/logshield.js';
export const onRequestGet = adminOnly(async ({ env }) => {
  await ensureTable(env.ARCADE).catch(() => {}); await reportTables(env.ARCADE).catch(() => {}); await shieldTables(env.ARCADE).catch(() => {});
  const counts = await reportCounts(env.ARCADE).catch(() => ({}));
  const rows = await env.ARCADE.prepare('SELECT id, name, message, created_at, hidden, pinned, reviewed, held FROM guestbook ORDER BY pinned DESC, created_at DESC LIMIT 150').all().catch(() => ({ results: [] }));
  return noStore({ entries: rows.results.map(r => ({ id: r.id, name: r.name, message: r.message, at: new Date(r.created_at).toISOString(), hidden: !!r.hidden, pinned: !!r.pinned, reviewed: !!r.reviewed, held: !!r.held, reports: counts[r.id] || 0 })), shield: await shieldUntil(env.ARCADE).catch(() => 0) });
});
const ACTIONS = {
  pin: 'UPDATE guestbook SET pinned = 1 WHERE id = ?', unpin: 'UPDATE guestbook SET pinned = 0 WHERE id = ?',
  hide: 'UPDATE guestbook SET hidden = 1 WHERE id = ?', unhide: 'UPDATE guestbook SET hidden = 0 WHERE id = ?',
  delete: 'DELETE FROM guestbook WHERE id = ?',
  restore: 'UPDATE guestbook SET hidden = 0, reviewed = 1 WHERE id = ?',
  approve: 'UPDATE guestbook SET hidden = 0, held = 0 WHERE id = ?',  // an entry held by the troll-wave shield  // reviewed: reports can't auto-hide it again
};
export const onRequestPost = adminOnly(async ({ env, request }) => {
  const b = await request.json().catch(() => ({}));
  if (b.action === 'shieldOff' || b.action === 'shieldOn') { await shieldTables(env.ARCADE); await setShield(env.ARCADE, b.action === 'shieldOn'); return noStore({ ok: true }); }
  if (b.action === 'approveAll') { await shieldTables(env.ARCADE); await env.ARCADE.prepare('UPDATE guestbook SET hidden = 0, held = 0 WHERE held = 1').run(); return noStore({ ok: true }); }
  if (b.action === 'deleteHeld') { await shieldTables(env.ARCADE); await env.ARCADE.prepare('DELETE FROM guestbook WHERE held = 1').run(); return noStore({ ok: true }); }
  const id = Number(b.id);
  if (!Number.isInteger(id) || id < 1 || !Object.hasOwn(ACTIONS, String(b.action))) return noStore({ error: 'Unknown action.' }, 400);
  await ensureTable(env.ARCADE).catch(() => {}); await reportTables(env.ARCADE).catch(() => {});
  await shieldTables(env.ARCADE).catch(() => {});
  await env.ARCADE.prepare(ACTIONS[b.action]).bind(id).run();
  if (['restore', 'delete', 'hide'].includes(b.action)) await env.ARCADE.prepare('DELETE FROM log_reports WHERE entry_id = ?').bind(id).run();
  return noStore({ ok: true });
});
