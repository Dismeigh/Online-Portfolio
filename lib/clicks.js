// Link tap counts: which outside links people tap (Twitch, Discord, Ko-fi...). Only a count per link type per day.
// Nothing about the visitor is sent or stored. Shown in the dashboard (Overview).
// For Twitch, Discord and Ko-fi taps, the site page the tap happened on is counted too (just the page, like /garage/),
// so the dashboard can show which pages turn visitors into followers.
export const LINKS = { 'twitch.tv': 'Twitch', 'discord.gg': 'Discord', 'discord.com': 'Discord', 'ko-fi.com': 'Ko-fi', 'youtube.com': 'YouTube', 'youtu.be': 'YouTube',
  'tiktok.com': 'TikTok', 'instagram.com': 'Instagram', 'x.com': 'X', 'twitter.com': 'X', 'dubby.gg': 'Dubby', 'spotify.com': 'Spotify (Xssy)', 'soundcloud.com': 'SoundCloud',
  'calendar.google.com': 'Google Calendar', email: 'Email', calendar: 'Calendar subscribe', other: 'Other sites' };
export const keyOf = raw => {
  const k = String(raw ?? '').toLowerCase();
  if (k === 'email' || k === 'calendar') return k;
  const host = k.replace(/^(www|m|clips|open|music)\./, '');
  return Object.hasOwn(LINKS, host) ? host : 'other';
};
let ready = false;
export async function clickTables(db) {
  if (ready) return;
  await db.prepare('CREATE TABLE IF NOT EXISTS link_clicks (day TEXT NOT NULL, link TEXT NOT NULL, n INTEGER NOT NULL, PRIMARY KEY (day, link))').run();
  await db.prepare('CREATE TABLE IF NOT EXISTS link_pages (day TEXT NOT NULL, page TEXT NOT NULL, link TEXT NOT NULL, n INTEGER NOT NULL, PRIMARY KEY (day, page, link))').run();
  ready = true;
}
const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(Date.now());
export const FOLLOW = { 'twitch.tv': 'Twitch', 'discord.gg': 'Discord', 'discord.com': 'Discord', 'ko-fi.com': 'Ko-fi' };
// Only plain page paths ("/", "/garage/"): anything else is dropped
const pageOf = p => { p = String(p ?? '').replace(/index\.html$/, ''); if (!p.endsWith('/')) p += '/'; return /^\/([a-z0-9-]{1,30}\/)?$/.test(p) ? p : ''; };
export async function countClick(db, raw, page) {
  const key = keyOf(raw), day = today();
  await db.prepare('INSERT INTO link_clicks (day, link, n) VALUES (?, ?, 1) ON CONFLICT(day, link) DO UPDATE SET n = n + 1').bind(day, key).run();
  const pg = pageOf(page);
  if (pg && FOLLOW[key]) {
    // At most 60 different pages a day, so junk paths can't flood the table
    const known = await db.prepare('SELECT 1 FROM link_pages WHERE day = ? AND page = ? LIMIT 1').bind(day, pg).first();
    if (known || ((await db.prepare('SELECT COUNT(DISTINCT page) AS n FROM link_pages WHERE day = ?').bind(day).first())?.n || 0) < 60)
      await db.prepare('INSERT INTO link_pages (day, page, link, n) VALUES (?, ?, ?, 1) ON CONFLICT(day, page, link) DO UPDATE SET n = n + 1').bind(day, pg, FOLLOW[key]).run();
  }
  if (Math.random() < 0.01) await db.prepare('DELETE FROM link_pages WHERE day < ?').bind(new Date(Date.now() - 400 * 86400000).toISOString().slice(0, 10)).run();
  if (Math.random() < 0.01) await db.prepare('DELETE FROM link_clicks WHERE day < ?').bind(new Date(Date.now() - 400 * 86400000).toISOString().slice(0, 10)).run();
}
export async function clickBoard(db, days) {
  const from = new Date(Date.now() - (days - 1) * 86400000).toISOString().slice(0, 10);
  const rows = (await db.prepare('SELECT link, SUM(n) AS n FROM link_clicks WHERE day >= ? GROUP BY link').bind(from).all()).results;
  const merged = {};
  for (const r of rows) { const name = LINKS[r.link] || 'Other sites'; merged[name] = (merged[name] || 0) + r.n; }
  return { days, links: Object.entries(merged).map(([name, n]) => ({ name, n })).sort((a, b) => b.n - a.n) };
}

// Which pages send people to Twitch / Discord / Ko-fi, with the page's views for a rate
export async function pageBoard(db, days) {
  const from = new Date(Date.now() - (days - 1) * 86400000).toISOString().slice(0, 10);
  const rows = (await db.prepare('SELECT page, link, SUM(n) AS n FROM link_pages WHERE day >= ? GROUP BY page, link').bind(from).all()).results;
  let views = [];
  try { views = (await db.prepare('SELECT path, SUM(n) AS n FROM page_views WHERE day >= ? GROUP BY path').bind(from).all()).results; } catch {}
  const pages = {};
  for (const r of rows) { (pages[r.page] ||= { page: r.page, Twitch: 0, Discord: 0, 'Ko-fi': 0, views: 0 })[r.link] += r.n; }
  for (const v of views) if (pages[v.path]) pages[v.path].views = v.n;
  return Object.values(pages).map(p => ({ ...p, total: p.Twitch + p.Discord + p['Ko-fi'], rate: p.views >= 10 ? Math.min(100, Math.round(p.Twitch / p.views * 1000) / 10) : null }))
    .sort((a, b) => b.Twitch - a.Twitch || b.total - a.total).slice(0, 25);
}
