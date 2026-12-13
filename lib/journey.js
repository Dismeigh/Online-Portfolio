// The Journey So Far (/journey/): Dismeigh's story as an archive of episodes ("SESSION 001", "SESSION 002"...).
// Every milestone is written by Dismeigh in the dashboard (Content tab). Nothing is made up here: a milestone with no
// exact date shows whatever Dismeigh typed ("Summer 2021", "Around 2019") or no date at all.
//   journey_items: one milestone. Drafts (published = 0) never leave the dashboard. sort = its place in the story.
//   journey_media: up to 6 pictures per milestone, in the R2 bucket (UPLOADS) under public/journey/. The dashboard
//     shrinks and re-saves each picture in the browser first, which drops hidden photo data (location, phone model);
//     the server refuses any picture that still carries it (same rule as Pluto's photo corner).
// Session numbers are worked out from the order of the published milestones, so drafts and deletions never leave gaps.
import { sniff } from './plutophotos.js';

export const CATEGORIES = { streaming: 'Streaming', vtubing: 'VTubing', voice: 'Voice acting', dev: 'Development', automotive: 'Automotive', community: 'Community', personal: 'Personal', business: 'Business' };
// Pages a milestone can point to (internal, fixed list: never a typed address)
export const PAGES = { '/voice/': 'Voice work', '/work/': 'Work & hire', '/garage/': 'The Garage', '/lore/': 'Channel lore', '/crew/': 'The crew',
  '/cat/': 'Pluto', '/debut/': 'The debut', '/guide/': 'New viewer guide', '/patches/': 'Mission patches', '/shelf/': 'Dismeigh’s Shelf', '/map/': 'Ship map', '/press/': 'Press kit' };
const VIDEO_HOSTS = ['youtube.com', 'youtu.be', 'twitch.tv', 'tiktok.com'];
const AUDIO_HOSTS = ['soundcloud.com', 'open.spotify.com', 'youtube.com', 'youtu.be'];
const MAX_ITEMS = 150, MAX_MEDIA = 6, MAX_BYTES = 1.5 * 1024 * 1024;

const text = (v, n) => String(v ?? '').replace(/[\u0000-\u001f\u007f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
// Stories keep paragraph breaks (two newlines); everything else is plain text, shown with textContent
const story = (v, n) => String(v ?? '').replace(/\r\n?/g, '\n').replace(/[\u0000-\u0009\u000b-\u001f\u007f<>]/g, ' ').split(/\n{2,}/).map(p => p.replace(/\s+/g, ' ').trim()).filter(Boolean).join('\n\n').slice(0, n);
export function httpsUrl(v, hosts) {
  try {
    const u = new URL(String(v ?? '').trim());
    if (u.protocol !== 'https:' || u.username || u.password || u.href.length > 300) return '';
    if (hosts && !hosts.some(h => u.hostname === h || u.hostname.endsWith(`.${h}`))) return '';
    return u.href;
  } catch { return ''; }
}
// "Publish on" a day (Eastern, from midnight): 0 means as soon as it's published
const publishAt = v => { const s = String(v ?? '').trim(); if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return 0; const t = Date.parse(`${s}T00:00:00-05:00`); return Number.isFinite(t) ? t : 0; };
// "2021", "2021-06" or "2021-06-10": for putting things in order. Optional.
const sortDate = v => { const s = String(v ?? '').trim(); return /^\d{4}(-(0[1-9]|1[0-2])(-(0[1-9]|[12]\d|3[01]))?)?$/.test(s) ? s : ''; };

let ready = false;
export async function journeyTables(db) {
  if (ready) return;
  await db.prepare(`CREATE TABLE IF NOT EXISTS journey_items (id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT NOT NULL, when_text TEXT NOT NULL DEFAULT '', sort_date TEXT NOT NULL DEFAULT '',
    category TEXT NOT NULL DEFAULT 'personal', summary TEXT NOT NULL DEFAULT '', story TEXT NOT NULL DEFAULT '', pages TEXT NOT NULL DEFAULT '[]', links TEXT NOT NULL DEFAULT '[]',
    video TEXT NOT NULL DEFAULT '', audio TEXT NOT NULL DEFAULT '', featured INTEGER NOT NULL DEFAULT 0, published INTEGER NOT NULL DEFAULT 0, sort INTEGER NOT NULL DEFAULT 0,
    at INTEGER NOT NULL, updated INTEGER NOT NULL, subtitle TEXT NOT NULL DEFAULT '', publish_at INTEGER NOT NULL DEFAULT 0)`).run();
  for (const col of ["subtitle TEXT NOT NULL DEFAULT ''", 'publish_at INTEGER NOT NULL DEFAULT 0']) {  // older tables (before migration 38)
    try { await db.prepare(`ALTER TABLE journey_items ADD COLUMN ${col}`).run(); } catch (e) { if (!/duplicate column/i.test(String(e?.message || e))) throw e; }
  }
  await db.prepare(`CREATE TABLE IF NOT EXISTS journey_media (id INTEGER PRIMARY KEY AUTOINCREMENT, item_id INTEGER NOT NULL, rkey TEXT NOT NULL, type TEXT NOT NULL,
    w INTEGER NOT NULL, h INTEGER NOT NULL, alt TEXT NOT NULL DEFAULT '', sort INTEGER NOT NULL DEFAULT 0, at INTEGER NOT NULL)`).run();
  ready = true;
}
const parse = (v, d) => { try { const x = JSON.parse(v); return x ?? d; } catch { return d; } };

// What goes in from the dashboard: cleaned field by field
export function cleanItem(b) {
  const title = text(b?.title, 90);
  if (!title) return { error: 'Give it a title.' };
  const category = Object.hasOwn(CATEGORIES, b?.category) ? b.category : 'personal';
  const pages = (Array.isArray(b?.pages) ? b.pages : []).filter(p => Object.hasOwn(PAGES, p)).slice(0, 4);
  const links = (Array.isArray(b?.links) ? b.links : []).slice(0, 4).map(l => { const url = httpsUrl(l?.url); return url ? { label: text(l?.label, 40) || 'Link', url } : null; }).filter(Boolean);
  const video = b?.video ? httpsUrl(b.video, VIDEO_HOSTS) : '';
  if (b?.video && !video) return { error: 'The video link has to be a YouTube, Twitch or TikTok link.' };
  const audio = b?.audio ? httpsUrl(b.audio, AUDIO_HOSTS) : '';
  if (b?.audio && !audio) return { error: 'The audio link has to be SoundCloud, Spotify or YouTube.' };
  return {
    title, category, pages, links, video, audio, subtitle: text(b?.subtitle, 120), publish_at: publishAt(b?.publishOn),
    when_text: text(b?.when, 40), sort_date: sortDate(b?.sortDate),
    summary: text(b?.summary, 300), story: story(b?.story, 6000),
    featured: b?.featured === true || b?.featured === 'true' ? 1 : 0,
    published: b?.published === true || b?.published === 'true' ? 1 : 0,
  };
}
const shape = (r, media, admin) => ({
  id: r.id, title: r.title, subtitle: r.subtitle || '', when: r.when_text, ...(r.publish_at ? { publishAt: r.publish_at } : {}), ...(admin ? { sortDate: r.sort_date } : {}), category: r.category, categoryName: CATEGORIES[r.category] || 'Personal',
  summary: r.summary, story: r.story, pages: parse(r.pages, []).filter(p => PAGES[p]).map(p => ({ href: p, label: PAGES[p] })), links: parse(r.links, []),
  video: r.video, audio: r.audio, featured: !!r.featured, ...(admin ? { published: !!r.published } : {}),
  media: (media[r.id] || []).map(m => ({ id: m.id, src: admin ? `/api/admin/journey?img=${m.id}` : `/api/journeyimg?id=${m.id}`, w: m.w, h: m.h, alt: m.alt })),  // dashboard: its own address (the sign-in cookie only reaches /api/admin/)
});
async function mediaFor(db, ids) {
  if (!ids.length) return {};
  const rows = (await db.prepare(`SELECT id, item_id, w, h, alt FROM journey_media WHERE item_id IN (${ids.map(() => '?').join(',')}) ORDER BY sort, id`).bind(...ids).all()).results || [];
  return rows.reduce((o, m) => ((o[m.item_id] ||= []).push(m), o), {});
}
// Public: published milestones in story order, numbered
export async function journeyPublic(db, now = Date.now()) {
  const rows = (await db.prepare('SELECT * FROM journey_items WHERE published = 1 AND publish_at <= ? ORDER BY sort, id').bind(now).all()).results || [];
  const media = await mediaFor(db, rows.map(r => r.id));
  const next = parse((await db.prepare("SELECT value FROM site_settings WHERE key = 'journey:next'").first())?.value, null);
  return { sessions: rows.map((r, i) => ({ session: i + 1, ...shape(r, media, false) })), next: next?.on ? { title: next.title, text: next.text } : null, categories: CATEGORIES };
}
export async function journeyAdmin(db, env) {
  const rows = (await db.prepare('SELECT * FROM journey_items ORDER BY sort, id').all()).results || [];
  const media = await mediaFor(db, rows.map(r => r.id));
  let n = 0; const now = Date.now();
  const items = rows.map(r => ({ ...(r.published && r.publish_at <= now ? { session: ++n } : {}), ...(r.published && r.publish_at > now ? { scheduled: true } : {}), ...shape(r, media, true) }));
  const next = parse((await db.prepare("SELECT value FROM site_settings WHERE key = 'journey:next'").first())?.value, { on: true, title: 'To Be Continued…', text: '' });
  return { items, next, categories: CATEGORIES, pages: PAGES, uploads: !!(env?.UPLOADS && typeof env.UPLOADS.put === 'function') };
}
// Homepage preview: up to 3 featured milestones, newest in the story first
export async function journeyFeatured(db) {
  const all = (await journeyPublic(db)).sessions;
  return all.filter(s => s.featured).slice(-3).reverse().map(s => ({ session: s.session, title: s.title, when: s.when, categoryName: s.categoryName, summary: s.summary, image: s.media[0] || null }));
}

export async function changeJourney(env, b) {
  const db = env.ARCADE, now = Date.now(), id = Math.round(Number(b?.id)) || 0;
  if (b?.action === 'next') {
    const v = { on: b.on !== false && b.on !== 'false', title: text(b.title, 60) || 'To Be Continued…', text: text(b.text, 300) };
    await db.prepare("INSERT INTO site_settings (key, value) VALUES ('journey:next', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").bind(JSON.stringify(v)).run();
    return { ok: true };
  }
  if (b?.action === 'save') {
    const c = cleanItem(b); if (c.error) return c;
    if (id) {
      const r = await db.prepare(`UPDATE journey_items SET title = ?, when_text = ?, sort_date = ?, category = ?, summary = ?, story = ?, pages = ?, links = ?, video = ?, audio = ?, featured = ?, published = ?, updated = ?, subtitle = ?, publish_at = ? WHERE id = ?`)
        .bind(c.title, c.when_text, c.sort_date, c.category, c.summary, c.story, JSON.stringify(c.pages), JSON.stringify(c.links), c.video, c.audio, c.featured, c.published, now, c.subtitle, c.publish_at, id).run();
      if (!r.meta?.changes) return { error: 'That milestone is gone.' };
      return { ok: true, id };
    }
    if (((await db.prepare('SELECT COUNT(*) AS n FROM journey_items').first())?.n || 0) >= MAX_ITEMS) return { error: `That’s the most milestones (${MAX_ITEMS}).` };
    const top = (await db.prepare('SELECT MAX(sort) AS s FROM journey_items').first())?.s || 0;
    const r = await db.prepare(`INSERT INTO journey_items (title, when_text, sort_date, category, summary, story, pages, links, video, audio, featured, published, sort, at, updated, subtitle, publish_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
      .bind(c.title, c.when_text, c.sort_date, c.category, c.summary, c.story, JSON.stringify(c.pages), JSON.stringify(c.links), c.video, c.audio, c.featured, c.published, top + 1, now, now, c.subtitle, c.publish_at).run();
    return { ok: true, id: r.meta?.last_row_id };
  }
  const row = id ? await db.prepare('SELECT id, sort FROM journey_items WHERE id = ?').bind(id).first() : null;
  if (b?.action === 'sortByDate') {  // dated milestones in date order; undated ones keep their place relative to each other at the end
    const rows = (await db.prepare('SELECT id, sort_date FROM journey_items ORDER BY sort, id').all()).results || [];
    const dated = rows.filter(r => r.sort_date).sort((a, c) => a.sort_date.localeCompare(c.sort_date)), undated = rows.filter(r => !r.sort_date);
    const order = [...dated, ...undated];
    if (order.length) await db.batch(order.map((r, i) => db.prepare('UPDATE journey_items SET sort = ? WHERE id = ?').bind(i + 1, r.id)));
    return { ok: true };
  }
  if (!row) return { error: 'That milestone is gone.' };
  if (b.action === 'up' || b.action === 'down') {  // up = earlier in the story
    const other = await db.prepare(`SELECT id, sort FROM journey_items WHERE sort ${b.action === 'up' ? '<' : '>'} ? ORDER BY sort ${b.action === 'up' ? 'DESC' : 'ASC'} LIMIT 1`).bind(row.sort).first();
    if (other) await db.batch([db.prepare('UPDATE journey_items SET sort = ? WHERE id = ?').bind(other.sort, row.id), db.prepare('UPDATE journey_items SET sort = ? WHERE id = ?').bind(row.sort, other.id)]);
    return { ok: true };
  }
  if (b.action === 'publish' || b.action === 'unpublish') { await db.prepare('UPDATE journey_items SET published = ?, updated = ? WHERE id = ?').bind(b.action === 'publish' ? 1 : 0, now, row.id).run(); return { ok: true }; }
  if (b.action === 'feature' || b.action === 'unfeature') { await db.prepare('UPDATE journey_items SET featured = ? WHERE id = ?').bind(b.action === 'feature' ? 1 : 0, row.id).run(); return { ok: true }; }
  if (b.action === 'delete') {
    const media = (await db.prepare('SELECT rkey FROM journey_media WHERE item_id = ?').bind(row.id).all()).results || [];
    await db.batch([db.prepare('DELETE FROM journey_media WHERE item_id = ?').bind(row.id), db.prepare('DELETE FROM journey_items WHERE id = ?').bind(row.id)]);
    for (const m of media) await env.UPLOADS?.delete(m.rkey).catch(() => {});
    return { ok: true };
  }
  if (b.action === 'mediaAlt' || b.action === 'mediaRemove' || b.action === 'mediaUp') {
    const m = await db.prepare('SELECT id, rkey, sort FROM journey_media WHERE id = ? AND item_id = ?').bind(Math.round(Number(b.media)) || 0, row.id).first();
    if (!m) return { error: 'That picture is gone.' };
    if (b.action === 'mediaAlt') await db.prepare('UPDATE journey_media SET alt = ? WHERE id = ?').bind(text(b.alt, 140), m.id).run();
    else if (b.action === 'mediaRemove') { await db.prepare('DELETE FROM journey_media WHERE id = ?').bind(m.id).run(); await env.UPLOADS?.delete(m.rkey).catch(() => {}); }
    else {
      const other = await db.prepare('SELECT id, sort FROM journey_media WHERE item_id = ? AND (sort < ? OR (sort = ? AND id < ?)) ORDER BY sort DESC, id DESC LIMIT 1').bind(row.id, m.sort, m.sort, m.id).first();
      if (other) await db.batch([db.prepare('UPDATE journey_media SET sort = ? WHERE id = ?').bind(other.sort, m.id), db.prepare('UPDATE journey_media SET sort = ? WHERE id = ?').bind(m.sort === other.sort ? m.sort + 1 : m.sort, other.id)]);
    }
    return { ok: true };
  }
  return { error: 'Unknown action.' };
}

export async function addJourneyMedia(env, itemId, bytes, { w, h, alt }) {
  const db = env.ARCADE;
  if (!env.UPLOADS || typeof env.UPLOADS.put !== 'function') return { error: 'Picture storage isn’t switched on.' };
  const item = await db.prepare('SELECT id FROM journey_items WHERE id = ?').bind(Math.round(Number(itemId)) || 0).first();
  if (!item) return { error: 'Save the milestone first, then add pictures.' };
  if (!bytes?.length) return { error: 'Pick a picture.' };
  if (bytes.length > MAX_BYTES) return { error: 'That picture is too big. Try a smaller one.' };
  const { type, exif } = sniff(bytes);
  if (!type) return { error: 'Use a JPG, PNG or WEBP picture.' };
  if (exif) return { error: 'That picture still has its hidden photo data. Add it through the dashboard so it gets cleaned first.' };
  w = Math.round(Number(w)); h = Math.round(Number(h));
  if (!(w >= 50 && w <= 4000 && h >= 50 && h <= 4000)) return { error: 'That picture’s size looks wrong. Try again.' };
  const n = (await db.prepare('SELECT COUNT(*) AS n FROM journey_media WHERE item_id = ?').bind(item.id).first())?.n || 0;
  if (n >= MAX_MEDIA) return { error: `That’s the most pictures for one milestone (${MAX_MEDIA}).` };
  const rkey = `public/journey/${[...crypto.getRandomValues(new Uint8Array(10))].map(x => x.toString(16).padStart(2, '0')).join('')}`;
  await env.UPLOADS.put(rkey, bytes, { httpMetadata: { contentType: type } });
  await db.prepare('INSERT INTO journey_media (item_id, rkey, type, w, h, alt, sort, at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').bind(item.id, rkey, type, w, h, text(alt, 140), n + 1, Date.now()).run();
  return { ok: true };
}
// A picture, only when its milestone is published (or for the signed-in dashboard)
export async function journeyImage(env, id, { admin = false } = {}) {
  if (!env.UPLOADS || typeof env.UPLOADS.get !== 'function') return null;
  const row = await env.ARCADE.prepare('SELECT m.rkey, m.type, i.published, i.publish_at FROM journey_media m JOIN journey_items i ON i.id = m.item_id WHERE m.id = ?').bind(Math.round(Number(id)) || 0).first();
  if (!row || ((!row.published || row.publish_at > Date.now()) && !admin) || !['image/webp', 'image/jpeg', 'image/png'].includes(row.type)) return null;
  const obj = await env.UPLOADS.get(row.rkey);
  return obj ? { body: obj.body, type: row.type } : null;
}
