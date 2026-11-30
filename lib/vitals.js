// Real-world speed: how fast pages load on visitors' own phones and computers (Core Web Vitals). Each page view sends
// four numbers when the visitor leaves the page: LCP (how long until the main content shows), CLS (how much things
// jump around), INP (how quickly taps get a response) and TTFB (how fast the server answered), plus the page and
// "phone" or "computer". Stored only as daily counts in buckets (no single visit is kept), so p75 = "3 out of 4
// visits were at least this fast". Nothing about the visitor is sent or stored. Kept 120 days.
export const METRICS = {
  lcp: { label: 'Main content shows', unit: 'ms', buckets: [500, 1000, 1500, 2000, 2500, 3000, 4000, 5000, 7000, 10000, 20000], good: 2500, poor: 4000, max: 60000 },
  cls: { label: 'Layout jumps', unit: '', buckets: [0.01, 0.05, 0.1, 0.15, 0.25, 0.4, 0.7, 1], good: 0.1, poor: 0.25, max: 10 },
  inp: { label: 'Tap response', unit: 'ms', buckets: [50, 100, 150, 200, 300, 500, 800, 1500], good: 200, poor: 500, max: 30000 },
  ttfb: { label: 'Server answer', unit: 'ms', buckets: [200, 400, 600, 800, 1200, 1800, 3000], good: 800, poor: 1800, max: 60000 },
};
const pageOf = p => { p = String(p ?? '').replace(/index\.html$/, ''); if (!p.endsWith('/')) p += '/'; return /^\/([a-z0-9-]{1,30}\/)?$/.test(p) ? p : ''; };
const day = () => new Date().toISOString().slice(0, 10);
export async function vitalsTables(db) {
  await db.prepare('CREATE TABLE IF NOT EXISTS vitals (day TEXT NOT NULL, page TEXT NOT NULL, dev TEXT NOT NULL, metric TEXT NOT NULL, bucket INTEGER NOT NULL, n INTEGER NOT NULL, PRIMARY KEY (day, page, dev, metric, bucket))').run();
}
export async function recordVitals(db, b) {
  const page = pageOf(b?.p), dev = b?.d === 'phone' ? 'phone' : 'computer';
  if (!page || page.startsWith('/dashboard') || page.startsWith('/overlay')) return;
  const d = day();
  const known = await db.prepare('SELECT 1 FROM vitals WHERE day = ? AND page = ? LIMIT 1').bind(d, page).first();
  if (!known && ((await db.prepare('SELECT COUNT(DISTINCT page) AS n FROM vitals WHERE day = ?').bind(d).first())?.n || 0) >= 60) return;
  for (const [k, M] of Object.entries(METRICS)) {
    const v = Number(b?.[k]); if (!Number.isFinite(v) || v < 0 || v > M.max) continue;
    let i = M.buckets.findIndex(x => v <= x); if (i < 0) i = M.buckets.length;
    await db.prepare('INSERT INTO vitals (day, page, dev, metric, bucket, n) VALUES (?, ?, ?, ?, ?, 1) ON CONFLICT(day, page, dev, metric, bucket) DO UPDATE SET n = n + 1').bind(d, page, dev, k, i).run();
  }
  if (Math.random() < 0.01) await db.prepare('DELETE FROM vitals WHERE day < ?').bind(new Date(Date.now() - 120 * 86400000).toISOString().slice(0, 10)).run();
}
// 75th percentile from bucket counts: the top of the bucket that holds the 75% mark (a fair, slightly cautious estimate)
const p75 = (M, counts) => {
  const total = counts.reduce((a, b) => a + b, 0); if (!total) return null;
  let run = 0; for (let i = 0; i < counts.length; i++) { run += counts[i]; if (run >= total * 0.75) return i < M.buckets.length ? M.buckets[i] : M.max; }
  return M.max;
};
const grade = (M, v) => (v == null ? null : v <= M.good ? 'good' : v <= M.poor ? 'ok' : 'poor');
export async function vitalsBoard(db, days, dev) {
  const from = new Date(Date.now() - (days - 1) * 86400000).toISOString().slice(0, 10);
  const rows = (await db.prepare(`SELECT page, metric, bucket, SUM(n) AS n FROM vitals WHERE day >= ?${dev ? ' AND dev = ?' : ''} GROUP BY page, metric, bucket`).bind(...(dev ? [from, dev] : [from])).all()).results;
  const pages = {};
  for (const r of rows) { const P = (pages[r.page] ||= {}); const c = (P[r.metric] ||= Array(METRICS[r.metric].buckets.length + 1).fill(0)); c[r.bucket] = r.n; }
  const out = Object.entries(pages).map(([page, P]) => {
    const o = { page, visits: (P.lcp || P.ttfb || []).reduce((a, b) => a + b, 0) };
    for (const [k, M] of Object.entries(METRICS)) { const v = P[k] ? p75(M, P[k]) : null; o[k] = { p75: v, grade: grade(M, v), n: (P[k] || []).reduce((a, b) => a + b, 0) }; }
    return o;
  }).sort((a, b) => b.visits - a.visits);
  const all = {};
  for (const [k, M] of Object.entries(METRICS)) { const sum = Array(M.buckets.length + 1).fill(0); for (const r of rows.filter(r => r.metric === k)) sum[r.bucket] += r.n; const v = p75(M, sum); all[k] = { p75: v, grade: grade(M, v) }; }
  return { pages: out.slice(0, 30), all, metrics: Object.fromEntries(Object.entries(METRICS).map(([k, M]) => [k, { label: M.label, unit: M.unit, good: M.good, poor: M.poor }])) };
}
