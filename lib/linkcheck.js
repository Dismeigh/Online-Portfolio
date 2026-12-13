// Outside link checker (dashboard, Site tab): finds links to other websites and checks that they still work. The
// dashboard page collects the links it can see on the site's pages; this file adds the ones saved in dashboard content
// (lore clips, crew, Shelf verdicts and so on), checks them from Cloudflare, and keeps the last result
// (linkcheck:last). Only public web addresses are fetched: no IP addresses, local names or unusual ports.
import { CONTENT, readContent, siteSettings, bannerPresets } from './content.js';
const OWN = /(^|\.)denizen-dismeigh\.com$/i;
const LABELS = { pinned: 'Pinned clip', quotes: 'Quote Board', lore: 'Channel lore', verdicts: 'Shelf verdicts', events: 'Special event', captions: 'Captions', garage: 'Garage', builder: 'Garage build', faq: 'FAQ', pricing: 'Work pricing', casting: 'Casting sheet', sponsors: 'Sponsors', dyno: 'Dyno sheet', spotlight: 'Track spotlight', meets: 'Car meets', updates: 'What’s new', approved: 'Approved clips', newyear: 'New Year’s countdown', advent: 'December countdown', collabs: 'Crew collabs', backlog: 'Backlog', gear: 'Captain’s Quarters', crew: 'The Crew' };
const UA = 'Mozilla/5.0 (compatible; DismeighLinkCheck/1.0; +https://www.denizen-dismeigh.com)';
export const BATCH = 15;
const line = (v, max) => String(v ?? '').replace(/[\u0000-\u001f\u007f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);

// A public web address on someone else's site (never the site itself, an IP address or a local name)
export function outside(u) {
  try {
    const x = new URL(String(u));
    if (!/^https?:$/.test(x.protocol) || x.username || x.password || (x.port && !['80', '443'].includes(x.port))) return false;
    const h = x.hostname.toLowerCase();
    if (OWN.test(h) || !h.includes('.') || /^[\d.]+$/.test(h) || h.includes(':') || /(^|\.)(localhost|local|internal|lan|home|test|invalid)$/.test(h)) return false;
    return String(u).length <= 500;
  } catch { return false; }
}

// Links saved in dashboard content (or the starter .json files)
export async function contentLinks(env, origin) {
  const found = new Map();
  const walk = (v, where) => {
    if (typeof v === 'string') { if (/^https?:\/\//i.test(v) && outside(v)) { const w = found.get(v) || new Set(); w.add(where); found.set(v, w); } }
    else if (Array.isArray(v)) v.forEach(x => walk(x, where));
    else if (v && typeof v === 'object') Object.values(v).forEach(x => walk(x, where));
  };
  for (const name of Object.keys(CONTENT)) { try { const d = await readContent(env, name, origin); walk(d?.[CONTENT[name][0]], LABELS[name] || name); } catch {} }
  try { for (const c of (await readContent(env, 'crew', origin))?.crew || []) if (/^[a-z0-9_]{3,25}$/i.test(c?.twitch || '')) walk(`https://www.twitch.tv/${c.twitch}`, 'The Crew'); } catch {}
  try { const st = await siteSettings(env.ARCADE); if (st.banner?.link) walk(st.banner.link, 'Site banner'); } catch {}
  try { for (const b of await bannerPresets(env.ARCADE)) if (b?.link) walk(b.link, 'One-tap banners'); } catch {}
  return [...found].map(([url, w]) => ({ url, where: [...w].slice(0, 3) }));
}

// One link: ok, broken (gone, or the site doesn't exist) or unsure (the site blocks checkers, is busy, or was slow)
export async function checkOne(url, f = fetch) {
  if (!outside(url)) return { url, result: 'skipped', status: 0 };
  const go = method => f(url, { method, redirect: 'follow', headers: { 'User-Agent': UA, Accept: 'text/html,*/*' }, signal: AbortSignal.timeout(8000) });
  try {
    let r = await go('HEAD');
    if ([400, 403, 405, 406, 501].includes(r.status) || r.status >= 500) { try { r.body?.cancel?.(); } catch {} r = await go('GET'); }
    try { r.body?.cancel?.(); } catch {}
    const s = r.status;
    return { url, status: s, result: s < 400 ? 'ok' : (s === 404 || s === 410) ? 'broken' : 'unsure' };
  } catch (e) {
    return { url, status: 0, result: e?.name === 'TimeoutError' || e?.name === 'AbortError' ? 'unsure' : 'broken', note: e?.name === 'TimeoutError' ? 'Too slow to answer' : 'Couldn’t connect' };
  }
}
export async function checkBatch(urls, f = fetch) {
  const list = [...new Set((Array.isArray(urls) ? urls : []).map(u => String(u ?? '')))].filter(outside).slice(0, BATCH);
  return Promise.all(list.map(u => checkOne(u, f)));
}

export async function lastCheck(db) { try { return JSON.parse((await db.prepare("SELECT value FROM site_settings WHERE key = 'linkcheck:last'").first())?.value || 'null'); } catch { return null; } }
export async function saveCheck(db, b, now = Date.now()) {
  const row = x => (outside(x?.url) ? { url: String(x.url), status: Math.max(0, Math.min(999, Math.round(Number(x.status)) || 0)), where: (Array.isArray(x.where) ? x.where : []).slice(0, 3).map(w => line(w, 60)).filter(Boolean), note: line(x.note, 40) } : null);
  const v = { at: now, checked: Math.max(0, Math.min(5000, Math.round(Number(b?.checked)) || 0)), broken: (b?.broken || []).slice(0, 100).map(row).filter(Boolean), unsure: (b?.unsure || []).slice(0, 100).map(row).filter(Boolean) };
  await db.prepare("INSERT INTO site_settings (key, value) VALUES ('linkcheck:last', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").bind(JSON.stringify(v)).run();
  return v;
}
