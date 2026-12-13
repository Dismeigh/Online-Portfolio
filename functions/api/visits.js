import { guard, json, sameOrigin, visitorKey } from '../../lib/arcade.js';
import { alert } from '../../lib/push.js';

// Visitor milestones: your phone gets an alert (the count itself stays private: dashboard only)
export const MILESTONES = [100, 250, 500, 1000, 2500, 5000, 10000, 25000, 50000, 100000, 250000, 500000, 1000000];

// Visitor counting (private). POST /api/visits -> { ok }: counts this visitor once (by scrambled visitor ID, same as
// the arcade). The total is shown only in the dashboard; the public footer shows a creator statistic instead
// (lib/creatorstat.js). GET /api/visits -> {} for older cached pages.
let ready = false;
async function ensureTable(db) {
  if (ready) return;
  await db.prepare('CREATE TABLE IF NOT EXISTS site_settings (key TEXT PRIMARY KEY, value TEXT NOT NULL)').run();
  await db.prepare('CREATE TABLE IF NOT EXISTS visitors (key TEXT PRIMARY KEY, n INTEGER NOT NULL, created_at INTEGER NOT NULL)').run();
  ready = true;
}

export const onRequestPost = guard(async ({ request, env, waitUntil }) => {
  if (!sameOrigin(request)) return json({ error: 'Not allowed.' }, 403);
  const db = env.ARCADE; await ensureTable(db);
  const key = await visitorKey(request, env);
  const ins = await db.prepare('INSERT OR IGNORE INTO visitors (key, n, created_at) SELECT ?, COALESCE(MAX(n), 0) + 1, ? FROM visitors')
    .bind(key, Date.now()).run();
  const row = await db.prepare('SELECT n FROM visitors WHERE key = ?').bind(key).first();
  if (ins.meta?.changes && MILESTONES.includes(row?.n)) {
    waitUntil?.(alert(env, 'milestone', { title: `${row.n.toLocaleString('en-US')} visitors!`, body: 'The site just hit a new visitor milestone (private: only you see visitor numbers).', tab: 'overview' }));
  }
  return json({ ok: true });  // the count stays private (dashboard only); the footer shows a creator statistic instead
});
export const onRequestGet = guard(async ({ env }) => {
  const db = env.ARCADE; await ensureTable(db);
  return Response.json({}, { headers: { 'Cache-Control': 'public, max-age=300' } });  // totals are private now
});
