// "Something's happening" alerts: notices when visits suddenly jump (about 5x the usual rate in 15 minutes) and sends one
// phone alert with where the visitors are coming from and which page they land on, so a viral moment (a Reddit post, a
// bigger streamer showing the site) can be answered while it's hot. Also starts "Traffic spike" automations.
// Kept: visit counts per 5 minutes for the last hour (with source names and page paths, like the daily stats), in
// site_settings 'spike:win', and the last spike in 'spike:last'. Nothing about any visitor.
const SLOT = 300000, KEEP = 12, COOL = 3 * 3600000;
const getS = async (db, k) => (await db.prepare('SELECT value FROM site_settings WHERE key = ?').bind(k).first())?.value ?? null;
const putS = (db, k, v) => db.prepare('INSERT INTO site_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').bind(k, v).run();
const json = (v, d) => { try { return (v ? JSON.parse(v) : d) ?? d; } catch { return d; } };
const dayKey = t => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(t);
const top = obj => Object.entries(obj || {}).sort((a, b) => b[1] - a[1])[0]?.[0] || '';
// Normal visits per 15 minutes: the last 14 days' daily average / 96 (so quiet sites aren't paged by 3 visitors)
async function baseline(db, now) {
  const days = [...Array(14)].map((_, i) => dayKey(now - (i + 1) * 86400000));
  const r = await db.prepare(`SELECT SUM(n) AS n FROM page_views WHERE day IN (${days.map(() => '?').join(',')})`).bind(...days).first().catch(() => null);
  return (r?.n || 0) / 14 / 96;
}
export const threshold = base => Math.max(20, Math.ceil(base * 5));
// Called for every counted visit
export async function noteHit(env, path, source, now = Date.now()) {
  try {
    const db = env.ARCADE, slot = Math.floor(now / SLOT);
    const w = json(await getS(db, 'spike:win'), {});
    const b = w[slot] || (w[slot] = { n: 0, s: {}, p: {} });
    b.n++; if (path) b.p[path] = (b.p[path] || 0) + 1; if (source && source !== 'Direct / app') b.s[source] = (b.s[source] || 0) + 1;
    for (const k of Object.keys(w)) if (Number(k) <= slot - KEEP) delete w[k];
    for (const x of Object.values(w)) { for (const m of [x.s, x.p]) { const ks = Object.keys(m); if (ks.length > 12) ks.sort((a, c) => m[a] - m[c]).slice(0, ks.length - 12).forEach(k => delete m[k]); } }
    await putS(db, 'spike:win', JSON.stringify(w));
    const recent = [slot, slot - 1, slot - 2].map(k => w[k]).filter(Boolean), n = recent.reduce((a, x) => a + x.n, 0);
    if (n < 20) return null;  // cheap exit: nothing close to a spike
    const base = await baseline(db, now); if (n < threshold(base)) return null;
    const last = json(await getS(db, 'spike:last'), null); if (last && now - last.at < COOL) return null;
    const sum = k => { const o = {}; for (const x of recent) for (const [a, c] of Object.entries(x[k])) o[a] = (o[a] || 0) + c; return o; };
    const spike = { at: now, n, usual: Math.round(base * 10) / 10, source: top(sum('s')), page: top(sum('p')) };
    await putS(db, 'spike:last', JSON.stringify(spike));
    const { alert } = await import('./push.js');
    if (!(await getS(db, 'spike:kindadded'))) {  // first spike ever: switch this alert on for every device that gets alerts
      await putS(db, 'spike:kindadded', '1');
      const subs = (await db.prepare('SELECT endpoint, kinds FROM push_subs').all().catch(() => ({ results: [] }))).results || [];
      for (const s of subs) { const k = json(s.kinds, []); if (!k.includes('spike')) await db.prepare('UPDATE push_subs SET kinds = ? WHERE endpoint = ?').bind(JSON.stringify([...k, 'spike']), s.endpoint).run(); }
    }
    await alert(env, 'spike', { title: 'Something’s happening on your site', body: `${n} visits in 15 minutes (usually about ${Math.max(1, Math.round(base))}).${spike.source ? ` Mostly from ${spike.source}` : ''}${spike.page ? `${spike.source ? ',' : ' Mostly'} landing on ${spike.page}` : ''}.`, tab: 'overview' });
    await (await import('./automations.js')).runAutomations(env, 'spike', { count: n, source: spike.source || 'direct visits', page: spike.page || '/' }, now);
    return spike;
  } catch { return null; }
}
// Dashboard: the last hour in 5-minute steps, and the last spike
export async function trafficNow(db, now = Date.now()) {
  const w = json(await getS(db, 'spike:win'), {}), slot = Math.floor(now / SLOT);
  const steps = [...Array(KEEP)].map((_, i) => { const k = slot - (KEEP - 1 - i); return { at: new Date(k * SLOT).toISOString(), n: w[k]?.n || 0 }; });
  const base = await baseline(db, now), last = json(await getS(db, 'spike:last'), null);
  return { steps, usual15: Math.round(base * 10) / 10, alertAt: threshold(base), last15: steps.slice(-3).reduce((a, s) => a + s.n, 0), lastSpike: last && { ...last, at: new Date(last.at).toISOString() } };
}
