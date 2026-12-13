// The Signal: one feed of what's happening across Dismeigh's world, on the homepage (a few latest) and at /signal/.
// It is the same data as the What's New notice board (no second announcement system):
//   - Manual posts are the What's New entries (dashboard: Content > What's new), now with a category, a pin, and
//     draft / scheduled (a future date) states. Drafts and future posts never reach visitors.
//   - Automatic entries come from things the site already knows: new YouTube uploads, finished streams (tracked),
//     published Journey chapters, the current event, and upcoming game nights. Each source can be switched off, and
//     any single automatic entry can be hidden.
// Website improvements are written by hand as friendly notes; nothing is generated from code changes.
// Settings: site_settings 'signal' { sources, home, hidden[], hideCats[] }.
export const CATEGORIES = { website: 'Ship upgrades', streaming: 'Streaming', youtube: 'YouTube', voice: 'Voice acting', automotive: 'Garage', community: 'Community',
  projects: 'Projects', personal: 'Personal', milestones: 'Milestones', partnerships: 'Partnerships', collaborations: 'Collabs' };
export const SOURCES = { youtube: 'New YouTube uploads', streams: 'Finished streams', journey: 'New Journey chapters', transmissions: 'New Transmissions posts', events: 'The current event', nights: 'Upcoming game nights' };
export const DEFAULTS = { sources: Object.fromEntries(Object.keys(SOURCES).map(k => [k, true])), home: 4, hidden: [], hideCats: [] };
const DAY = 86400000;
const getS = async (db, k) => (await db.prepare('SELECT value FROM site_settings WHERE key = ?').bind(k).first())?.value ?? null;
const putS = (db, k, v) => db.prepare('INSERT INTO site_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').bind(k, v).run();
export const todayET = (now = Date.now()) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(now);
const hash = s => { let h = 0; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) | 0; return (h >>> 0).toString(36); };

export async function signalSettings(db) {
  let v = {}; try { v = JSON.parse((await getS(db, 'signal')) || '{}') || {}; } catch {}
  return { ...DEFAULTS, ...v, sources: { ...DEFAULTS.sources, ...(v.sources || {}) }, hidden: Array.isArray(v.hidden) ? v.hidden : [], hideCats: Array.isArray(v.hideCats) ? v.hideCats : [] };
}
export async function changeSignal(db, b) {
  const s = await signalSettings(db);
  if (b?.action === 'hide' || b?.action === 'unhide') {
    const id = String(b.id || '').slice(0, 80); if (!/^[a-z]{2}:[\w.:-]+$/.test(id)) return { error: 'Unknown entry.' };
    s.hidden = b.action === 'hide' ? [...new Set([...s.hidden, id])].slice(-300) : s.hidden.filter(x => x !== id);
  } else if (b?.action === 'settings') {
    for (const k of Object.keys(SOURCES)) if (b.sources && k in b.sources) s.sources[k] = b.sources[k] === true || b.sources[k] === 'true';
    const n = Math.round(Number(b.home)); if (n >= 3 && n <= 5) s.home = n;
    if (Array.isArray(b.hideCats)) s.hideCats = b.hideCats.filter(c => Object.hasOwn(CATEGORIES, c));
  } else return { error: 'Unknown action.' };
  await putS(db, 'signal', JSON.stringify({ sources: s.sources, home: s.home, hidden: s.hidden, hideCats: s.hideCats }));
  return { ok: true };
}
// Is a What's New post public yet? (not a draft, and its date has come)
export const postLive = (u, now = Date.now()) => !u.draft && u.date <= todayET(now);
const manualId = u => `up:${u.date}:${hash(u.title)}`;

async function automatic(env, s, now) {
  const db = env.ARCADE, out = [];
  const tasks = [];
  if (s.sources.youtube) tasks.push((async () => {
    const { fetchFeed } = await import('../functions/api/youtube.js');
    for (const v of await fetchFeed(8)) out.push({ id: `yt:${v.id}`, cat: 'youtube', title: v.title, text: v.short ? 'New short on YouTube' : 'New video on YouTube', date: v.published, link: v.url, label: 'Watch' });
  })());
  if (s.sources.streams) tasks.push((async () => {
    const rows = (await db.prepare('SELECT id, day, title, minutes FROM stream_stats ORDER BY day DESC, id DESC LIMIT 8').all()).results || [];
    for (const r of rows) {
      const h = r.minutes ? (r.minutes >= 90 ? `${Math.round(r.minutes / 6) / 10} hours` : `${r.minutes} minutes`) : '';
      out.push({ id: `st:${r.id}`, cat: 'streaming', title: r.title ? `Stream: ${r.title}` : 'Stream finished', text: h ? `Live for ${h}.` : '', date: `${r.day}T23:00:00-05:00`, link: '/#schedule', label: 'Next stream' });
    }
  })());
  if (s.sources.transmissions) tasks.push((async () => {
    const { transmissionsForFeed, CATEGORIES } = await import('./transmissions.js');
    const CAT = { log: 'personal', stream: 'streaming', dev: 'website', garage: 'automotive', voice: 'voice', community: 'community' };
    for (const t of (await transmissionsForFeed(db, now)).slice(0, 8)) out.push({ id: `tx:${t.slug}`, cat: CAT[t.category] || 'personal', title: `New post: ${t.title}`, text: t.summary || CATEGORIES[t.category] || '', date: new Date(t.publish_at).toISOString(), link: `/transmissions/${t.slug}/`, label: 'Read it' });
  })());
  if (s.sources.journey) tasks.push((async () => {
    const { journeyTables, journeyPublic } = await import('./journey.js'); await journeyTables(db);
    const rows = (await db.prepare('SELECT id, at FROM journey_items WHERE published = 1').all()).results || [];
    const at = Object.fromEntries(rows.map(r => [r.id, r.at]));
    for (const j of (await journeyPublic(db, now)).sessions.slice(-6)) out.push({ id: `jr:${j.id}`, cat: 'milestones', title: `New chapter: ${j.title}`, text: j.summary, date: new Date(j.publishAt || at[j.id] || now).toISOString(), link: `/journey/#session-${j.session}`, label: 'Read it' });
  })());
  if (s.sources.events) tasks.push((async () => {
    const { readContent } = await import('./content.js');
    const e = (await readContent(env, 'events')).event;
    if (e && Date.parse(e.end) > now - 2 * DAY) out.push({ id: `ev:${hash(e.title + e.start)}`, cat: 'community', title: e.title, text: e.description, date: e.start, link: e.link || '/', label: 'Details' });
  })());
  if (s.sources.nights) tasks.push((async () => {
    const { nightTables } = await import('./gamenights.js'); await nightTables(db);
    const rows = (await db.prepare('SELECT id, game, title, at FROM game_nights WHERE at > ? AND open = 1 ORDER BY at LIMIT 3').bind(now).all()).results || [];
    for (const n of rows) out.push({ id: `gn:${n.id}`, cat: 'community', title: `Game night: ${n.game}`, text: n.title || '', date: new Date(n.at - 3 * DAY).toISOString(), link: '/#gnights', label: 'Grab a spot' });
  })());
  await Promise.all(tasks.map(t => t.catch(() => {})));  // one source being down never breaks the feed
  return out;
}

// The feed. admin: include drafts, scheduled and hidden entries (marked), for the dashboard preview.
export async function signalFeed(env, { admin = false, limit = 40, cat = '', mix = false } = {}, now = Date.now()) {
  const db = env.ARCADE, s = await signalSettings(db);
  const { readContent } = await import('./content.js');
  const posts = (await readContent(env, 'updates')).updates || [];
  const items = [];
  for (const u of posts) {
    const live = postLive(u, now);
    if (!live && !admin) continue;
    items.push({ id: manualId(u), cat: u.cat || 'website', title: u.title, text: u.text, date: `${u.date}T12:00:00-05:00`, link: u.link || '', label: u.label || '', pinned: !!u.pinned, source: 'manual',
      ...(admin ? { state: u.draft ? 'draft' : live ? 'published' : 'scheduled' } : {}) });
  }
  for (const a of await automatic(env, s, now)) items.push({ ...a, pinned: false, source: 'auto', ...(admin ? { state: 'published' } : {}) });
  const seen = new Set(), out = [];
  for (const it of items) {
    const key = `${it.id}|${it.title.toLowerCase()}`;
    if (seen.has(it.id) || seen.has(key)) continue; seen.add(it.id); seen.add(key);
    const hidden = s.hidden.includes(it.id) || s.hideCats.includes(it.cat);
    if (hidden && !admin) continue;
    if (cat && it.cat !== cat) continue;
    out.push({ ...it, catName: CATEGORIES[it.cat] || 'News', ...(admin ? { hidden } : {}) });
  }
  out.sort((a, b) => (b.pinned - a.pinned) || (Date.parse(b.date) - Date.parse(a.date)));
  // The homepage's few: a mix, so one busy source (a week of YouTube uploads) can't fill it alone.
  // Pinned posts always show; then at most 2 from any one category, topped up in date order if there's room.
  let pickd = out;
  if (mix) {
    const per = {}, first = [], rest = [];
    for (const it of out) (it.pinned || (per[it.cat] = (per[it.cat] || 0) + 1) <= 2 ? first : rest).push(it);
    pickd = [...first.slice(0, limit), ...rest].slice(0, limit).sort((a, b) => (b.pinned - a.pinned) || (Date.parse(b.date) - Date.parse(a.date)));
  }
  return { items: pickd.slice(0, limit), categories: CATEGORIES, home: s.home, ...(admin ? { settings: s, sources: SOURCES } : {}) };
}
