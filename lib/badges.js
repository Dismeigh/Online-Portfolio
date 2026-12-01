// "Built by Denizen Technologies" badge: a small link a client puts on their site (or in their Discord server's about
// channel). It goes through /built/<referral code>, which adds 1 to that job's count for the day and sends the visitor
// on to the Work page with the referral filled in. Only a count per job per day is kept, nothing about the visitor.
const DAY = 86400000;
const dayKey = t => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(new Date(t));
let ready = false;
export async function badgeTables(db) {
  if (ready) return;
  await db.prepare('CREATE TABLE IF NOT EXISTS badge_taps (day TEXT NOT NULL, job_id INTEGER NOT NULL, n INTEGER NOT NULL, PRIMARY KEY (day, job_id))').run();
  ready = true;
}
// Returns where to send the visitor
export async function followBadge(db, raw, now = Date.now()) {
  const code = String(raw ?? '').toUpperCase();
  if (!/^[A-Z2-9]{6}$/.test(code)) return '/work/';
  const job = await db.prepare('SELECT id FROM jobs WHERE ref_code = ?').bind(code).first().catch(() => null);
  if (!job) return '/work/';
  await badgeTables(db);
  await db.prepare('INSERT INTO badge_taps (day, job_id, n) VALUES (?, ?, 1) ON CONFLICT(day, job_id) DO UPDATE SET n = n + 1').bind(dayKey(now), job.id).run();
  if (Math.random() < 0.01) await db.prepare('DELETE FROM badge_taps WHERE day < ?').bind(dayKey(now - 400 * DAY)).run();
  return `/work/?ref=${code}&src=badge`;
}
// Per job: badge visits in the last 90 days and all time (kept 400 days), and quote requests it referred
export async function badgeStats(db, now = Date.now()) {
  await badgeTables(db);
  const from = dayKey(now - 89 * DAY), out = {};
  for (const r of (await db.prepare('SELECT job_id, SUM(CASE WHEN day >= ? THEN n ELSE 0 END) AS recent, SUM(n) AS total FROM badge_taps GROUP BY job_id').bind(from).all()).results || [])
    out[r.job_id] = { recent: r.recent || 0, total: r.total || 0, referred: 0 };
  try {
    for (const r of (await db.prepare('SELECT ref_job, COUNT(*) AS n FROM quote_requests WHERE ref_job IS NOT NULL GROUP BY ref_job').all()).results || [])
      (out[r.ref_job] ||= { recent: 0, total: 0, referred: 0 }).referred = r.n;
  } catch {}
  return out;
}
