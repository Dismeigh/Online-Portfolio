// Free check-ups (/checkup/): a Discord server check and a website check that visitors run themselves.
// The checks run in the visitor's browser (Discord's public invite info, Google's free PageSpeed test). The site keeps
// only a count per thing per day (a check run, a quote request started from one). Nothing about what was checked is kept.
export const CHECKUP_EVENTS = { discord: 'Discord check-ups run', web: 'Website check-ups run', discord_quote: 'Quote requests from a Discord check-up', web_quote: 'Quote requests from a website check-up', discord_share: 'Discord scores shared', web_share: 'Website scores shared' };
const DAY = 86400000;
const dayKey = t => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(new Date(t));
let ready = false;
export async function checkupTables(db) {
  if (ready) return;
  await db.prepare('CREATE TABLE IF NOT EXISTS checkup_events (day TEXT NOT NULL, event TEXT NOT NULL, n INTEGER NOT NULL, PRIMARY KEY (day, event))').run();
  ready = true;
}
export async function countCheckup(db, raw) {
  const e = String(raw ?? '');
  if (!Object.hasOwn(CHECKUP_EVENTS, e)) return false;
  await db.prepare('INSERT INTO checkup_events (day, event, n) VALUES (?, ?, 1) ON CONFLICT(day, event) DO UPDATE SET n = n + 1').bind(dayKey(Date.now()), e).run();
  if (Math.random() < 0.01) await db.prepare('DELETE FROM checkup_events WHERE day < ?').bind(dayKey(Date.now() - 400 * DAY)).run();
  return true;
}
export async function checkupBoard(db, days = 90) {
  const from = dayKey(Date.now() - (days - 1) * DAY);
  const rows = (await db.prepare('SELECT event, SUM(n) AS n FROM checkup_events WHERE day >= ? GROUP BY event').bind(from).all()).results || [];
  const got = Object.fromEntries(rows.map(r => [r.event, r.n]));
  return { days, counts: Object.entries(CHECKUP_EVENTS).map(([key, name]) => ({ key, name, n: got[key] || 0 })) };
}

// ---------- Website check: server fallback ----------
// Google's free test is normally called straight from the visitor's browser. If Google says "too busy" there and a free
// PageSpeed API key is set (Cloudflare secret PAGESPEED_KEY), the site asks Google itself, a few times an hour per visitor,
// and keeps each answer for an hour. Only the handful of numbers the page shows are passed back.
export const AUDITS = ['first-contentful-paint', 'largest-contentful-paint', 'total-blocking-time', 'cumulative-layout-shift', 'speed-index',
  'viewport', 'document-title', 'meta-description', 'image-alt', 'color-contrast', 'link-text', 'is-crawlable', 'http-status-code', 'uses-responsive-images',
  'render-blocking-resources', 'modern-image-formats', 'unused-javascript', 'font-display', 'errors-in-console', 'button-name', 'label', 'html-has-lang', 'crawlable-anchors', 'redirects', 'server-response-time'];
export function checkTarget(raw) {
  let s = String(raw ?? '').trim().slice(0, 300);
  if (!s) return null;
  if (!/^https?:\/\//i.test(s)) s = 'https://' + s;
  let u; try { u = new URL(s); } catch { return null; }
  const h = u.hostname.toLowerCase();
  if (!/^https?:$/.test(u.protocol) || u.username || u.password || u.port && !['80', '443'].includes(u.port)) return null;
  if (!/\.[a-z]{2,}$/.test(h) || /^(localhost|.*\.local|.*\.internal|.*\.localhost)$/.test(h) || /^[\d.]+$/.test(h) || h.includes(':')) return null;
  u.hash = '';
  return u.toString();
}
export function trimResult(lh) {
  const cats = {}; for (const k of ['performance', 'accessibility', 'best-practices', 'seo']) { const sc = lh?.categories?.[k]?.score; if (typeof sc === 'number') cats[k] = { score: sc }; }
  const audits = {};
  for (const k of AUDITS) { const a = lh?.audits?.[k]; if (a) audits[k] = { score: typeof a.score === 'number' ? a.score : null, displayValue: String(a.displayValue ?? '').slice(0, 80) }; }
  return { lighthouseResult: { finalUrl: String(lh?.finalDisplayedUrl || lh?.finalUrl || '').slice(0, 300), categories: cats, audits } };
}
const recent = new Map();  // visitor -> times, per server (best effort)
export async function serverCheck(env, url, who) {
  if (!env.PAGESPEED_KEY) return { status: 503, body: { error: 'Google’s free test is busy right now. Try again in a minute.', busy: true } };
  const target = checkTarget(url); if (!target) return { status: 400, body: { error: 'That doesn’t look like a website address.' } };
  const store = typeof caches !== 'undefined' ? caches.default : null, key = new Request(`https://checkup.cache/${encodeURIComponent(target)}`);
  const hit = store ? await store.match(key).catch(() => null) : null;
  if (hit) return { status: 200, body: await hit.json() };
  const now = Date.now(), mine = (recent.get(who) || []).filter(t => now - t < 3600000);
  if (mine.length >= 6) return { status: 429, body: { error: 'That’s a lot of check-ups. Try again in a bit.' } };
  recent.set(who, [...mine, now]); if (recent.size > 5000) recent.clear();
  const api = new URL('https://www.googleapis.com/pagespeedonline/v5/runPagespeed');
  api.searchParams.set('url', target); api.searchParams.set('strategy', 'mobile'); api.searchParams.set('key', env.PAGESPEED_KEY);
  for (const c of ['PERFORMANCE', 'ACCESSIBILITY', 'BEST_PRACTICES', 'SEO']) api.searchParams.append('category', c);
  let r; try { r = await fetch(api, { signal: AbortSignal.timeout(60000) }); } catch { return { status: 504, body: { error: 'The test took too long. Try again.' } }; }
  if (!r.ok) return { status: r.status === 400 ? 400 : 502, body: { error: r.status === 400 ? 'Google couldn’t open that site. Check the address.' : 'Google’s free test is busy right now. Try again in a minute.' } };
  const body = trimResult((await r.json().catch(() => ({})))?.lighthouseResult);
  if (store) await store.put(key, new Response(JSON.stringify(body), { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=3600' } })).catch(() => {});
  return { status: 200, body };
}
