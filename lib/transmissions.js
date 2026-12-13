// Transmissions (/transmissions/): Dismeigh's own posts, written in the dashboard (Content tab).
// The whole section stays hidden (404, no menu links, not in the sitemap) until at least one post is published
// and its "publish on" day has come (transmissionsLive). Drafts never leave the dashboard.
//   transmissions: one post. slug is its address (/transmissions/<slug>/). publish_at is when it goes live; it's set
//     to "now" the first time a post is published without a date, so it doubles as the post's date.
//   The cover picture lives in the R2 bucket (UPLOADS) under public/transmissions/. The dashboard shrinks and re-saves
//     it in the browser first (which drops hidden photo data); the server refuses any picture that still has it.
// The body is plain text with a few marks (## heading, - list, > quote, **bold**, *italic*, [link](https://...)).
// It's stored as typed and only ever turned into page elements by dist/transmissions.js, never as HTML.
import { sniff } from './plutophotos.js';

export const CATEGORIES = { log: 'Captain’s log', stream: 'Stream notes', dev: 'Dev log', garage: 'Garage', voice: 'Voice acting', community: 'Community' };
const MAX_POSTS = 500, MAX_BYTES = 1.5 * 1024 * 1024;
const text = (v, n) => String(v ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
const body = (v, n) => String(v ?? '').replace(/\r\n?/g, '\n').replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, ' ').replace(/\n{3,}/g, '\n\n').trim().slice(0, n);
export const slugify = v => String(v ?? '').toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/['’]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60).replace(/-+$/, '');
const RESERVED = new Set(['post', 'feed', 'index', 'preview']);
const publishAt = v => { const s = String(v ?? '').trim(); if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return 0; const t = Date.parse(`${s}T00:00:00-05:00`); return Number.isFinite(t) ? t : 0; };
const words = s => (String(s).match(/[A-Za-z0-9’']+/g) || []).length;

let ready = false;
export async function transmissionTables(db) {
  if (ready) return;
  await db.prepare(`CREATE TABLE IF NOT EXISTS transmissions (id INTEGER PRIMARY KEY AUTOINCREMENT, slug TEXT NOT NULL UNIQUE, title TEXT NOT NULL, summary TEXT NOT NULL DEFAULT '', body TEXT NOT NULL DEFAULT '',
    category TEXT NOT NULL DEFAULT 'log', cover_rkey TEXT NOT NULL DEFAULT '', cover_type TEXT NOT NULL DEFAULT '', cover_w INTEGER NOT NULL DEFAULT 0, cover_h INTEGER NOT NULL DEFAULT 0, cover_alt TEXT NOT NULL DEFAULT '',
    published INTEGER NOT NULL DEFAULT 0, publish_at INTEGER NOT NULL DEFAULT 0, at INTEGER NOT NULL, updated INTEGER NOT NULL)`).run();
  ready = true;
}

// Remembered for 15 seconds on this server; any change from the dashboard forgets it at once
let liveCache = { at: 0, v: false };
export async function transmissionsLive(db, now = Date.now()) {
  if (now - liveCache.at < 15000) return liveCache.v;
  try { await transmissionTables(db); liveCache = { at: now, v: !!(await db.prepare('SELECT 1 AS ok FROM transmissions WHERE published = 1 AND publish_at > 0 AND publish_at <= ? LIMIT 1').bind(now).first()) }; }
  catch { return false; }
  return liveCache.v;
}

const shape = (r, { admin = false, full = false } = {}) => ({
  ...(admin ? { id: r.id } : {}), slug: r.slug, title: r.title, summary: r.summary, category: r.category, categoryName: CATEGORIES[r.category] || CATEGORIES.log,
  date: r.publish_at || 0, minutes: Math.max(1, Math.ceil(words(r.body) / 200)),
  // The dashboard's copy goes through its own address: the sign-in cookie is only sent to /api/admin/
  cover: r.cover_rkey ? { src: admin ? `/api/admin/transmissions?cover=${encodeURIComponent(r.slug)}&v=${r.updated}` : `/api/transmissionimg?slug=${encodeURIComponent(r.slug)}&v=${r.updated}`, w: r.cover_w, h: r.cover_h, alt: r.cover_alt } : null,
  ...(full ? { body: r.body } : {}),
  ...(admin ? { body: r.body, published: !!r.published, scheduled: !!r.published && r.publish_at > Date.now(), updated: r.updated } : {}),
});
const LIVE = 'published = 1 AND publish_at > 0 AND publish_at <= ?';

// Public: the list (newest first, no bodies) or one post with its body and the posts either side of it
export async function transmissionsPublic(db, { cat = '', now = Date.now() } = {}) {
  const c = Object.hasOwn(CATEGORIES, cat) ? cat : '';
  const rows = (await db.prepare(`SELECT * FROM transmissions WHERE ${LIVE}${c ? ' AND category = ?' : ''} ORDER BY publish_at DESC, id DESC LIMIT 200`).bind(...(c ? [now, c] : [now])).all()).results || [];
  return { posts: rows.map(r => shape(r)), categories: CATEGORIES };
}
export async function transmissionPost(db, slug, now = Date.now()) {
  if (!/^[a-z0-9-]{1,60}$/.test(String(slug))) return null;
  const r = await db.prepare(`SELECT * FROM transmissions WHERE slug = ? AND ${LIVE}`).bind(slug, now).first();
  if (!r) return null;
  const newer = await db.prepare(`SELECT slug, title FROM transmissions WHERE ${LIVE} AND (publish_at > ? OR (publish_at = ? AND id > ?)) ORDER BY publish_at ASC, id ASC LIMIT 1`).bind(now, r.publish_at, r.publish_at, r.id).first();
  const older = await db.prepare(`SELECT slug, title FROM transmissions WHERE ${LIVE} AND (publish_at < ? OR (publish_at = ? AND id < ?)) ORDER BY publish_at DESC, id DESC LIMIT 1`).bind(now, r.publish_at, r.publish_at, r.id).first();
  return { ...shape(r, { full: true }), newer: newer || null, older: older || null };
}
export async function transmissionsAdmin(db, env) {
  const rows = (await db.prepare('SELECT * FROM transmissions ORDER BY CASE WHEN published = 0 THEN 0 ELSE 1 END, publish_at DESC, id DESC').all()).results || [];
  return { posts: rows.map(r => shape(r, { admin: true })), categories: CATEGORIES, live: await transmissionsLive(db), uploads: !!(env?.UPLOADS && typeof env.UPLOADS.put === 'function') };
}

async function freeSlug(db, want, id) {
  let base = slugify(want) || 'transmission'; if (RESERVED.has(base)) base = `${base}-post`;
  for (let n = 1; n < 200; n++) {
    const s = n === 1 ? base : `${base.slice(0, 56)}-${n}`;
    const hit = await db.prepare('SELECT id FROM transmissions WHERE slug = ?').bind(s).first();
    if (!hit || hit.id === id) return s;
  }
  return `${base.slice(0, 48)}-${Date.now().toString(36)}`;
}

export async function changeTransmission(env, b) {
  liveCache.at = 0;
  const db = env.ARCADE, now = Date.now(), id = Math.round(Number(b?.id)) || 0;
  if (b?.action === 'save') {
    const title = text(b.title, 120); if (!title) return { error: 'Give it a title.' };
    const c = {
      title, summary: text(b.summary, 300), body: body(b.body, 20000),
      category: Object.hasOwn(CATEGORIES, b.category) ? b.category : 'log',
      published: b.published === true || b.published === 'true' ? 1 : 0, publish_at: publishAt(b.publishOn),
    };
    if (c.published && !c.body) return { error: 'Write something before publishing it (or save it as a draft).' };
    if (id) {
      const old = await db.prepare('SELECT id, slug, published, publish_at FROM transmissions WHERE id = ?').bind(id).first();
      if (!old) return { error: 'That post is gone.' };
      // The address stays put once a post has been live, so shared links keep working; drafts follow their title
      const wasLive = old.publish_at && old.publish_at <= now;  // it has been out before (even if unpublished since)
      const slug = b.slug && slugify(b.slug) !== old.slug ? await freeSlug(db, b.slug, id) : wasLive ? old.slug : await freeSlug(db, title, id);
      const at = c.publish_at || old.publish_at || (c.published ? now : 0);
      await db.prepare('UPDATE transmissions SET slug = ?, title = ?, summary = ?, body = ?, category = ?, published = ?, publish_at = ?, updated = ? WHERE id = ?')
        .bind(slug, c.title, c.summary, c.body, c.category, c.published, at, now, id).run();
      return { ok: true, id, slug };
    }
    if (((await db.prepare('SELECT COUNT(*) AS n FROM transmissions').first())?.n || 0) >= MAX_POSTS) return { error: `That’s the most posts (${MAX_POSTS}).` };
    const slug = await freeSlug(db, b.slug || title, 0);
    const r = await db.prepare('INSERT INTO transmissions (slug, title, summary, body, category, published, publish_at, at, updated) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
      .bind(slug, c.title, c.summary, c.body, c.category, c.published, c.publish_at || (c.published ? now : 0), now, now).run();
    return { ok: true, id: r.meta?.last_row_id, slug };
  }
  const row = id ? await db.prepare('SELECT * FROM transmissions WHERE id = ?').bind(id).first() : null;
  if (!row) return { error: 'That post is gone.' };
  if (b.action === 'publish') {
    if (!row.body) return { error: 'Write something before publishing it.' };
    await db.prepare('UPDATE transmissions SET published = 1, publish_at = ?, updated = ? WHERE id = ?').bind(row.publish_at || now, now, id).run(); return { ok: true };
  }
  if (b.action === 'unpublish') { await db.prepare('UPDATE transmissions SET published = 0, updated = ? WHERE id = ?').bind(now, id).run(); return { ok: true }; }
  if (b.action === 'delete') {
    await db.prepare('DELETE FROM transmissions WHERE id = ?').bind(id).run();
    if (row.cover_rkey) await env.UPLOADS?.delete(row.cover_rkey).catch(() => {});
    return { ok: true };
  }
  if (b.action === 'coverAlt') { await db.prepare('UPDATE transmissions SET cover_alt = ?, updated = ? WHERE id = ?').bind(text(b.alt, 160), now, id).run(); return { ok: true }; }
  if (b.action === 'coverRemove') {
    if (row.cover_rkey) await env.UPLOADS?.delete(row.cover_rkey).catch(() => {});
    await db.prepare("UPDATE transmissions SET cover_rkey = '', cover_type = '', cover_w = 0, cover_h = 0, cover_alt = '', updated = ? WHERE id = ?").bind(now, id).run(); return { ok: true };
  }
  return { error: 'Unknown action.' };
}

export async function setTransmissionCover(env, id, bytes, { w, h, alt }) {
  const db = env.ARCADE;
  if (!env.UPLOADS || typeof env.UPLOADS.put !== 'function') return { error: 'Picture storage isn’t switched on.' };
  const row = await db.prepare('SELECT id, cover_rkey FROM transmissions WHERE id = ?').bind(Math.round(Number(id)) || 0).first();
  if (!row) return { error: 'Save the post first, then add a cover.' };
  if (!bytes?.length) return { error: 'Pick a picture.' };
  if (bytes.length > MAX_BYTES) return { error: 'That picture is too big. Try a smaller one.' };
  const { type, exif } = sniff(bytes);
  if (!type) return { error: 'Use a JPG, PNG or WEBP picture.' };
  if (exif) return { error: 'That picture still has its hidden photo data. Add it through the dashboard so it gets cleaned first.' };
  w = Math.round(Number(w)); h = Math.round(Number(h));
  if (!(w >= 50 && w <= 4000 && h >= 50 && h <= 4000)) return { error: 'That picture’s size looks wrong. Try again.' };
  const rkey = `public/transmissions/${[...crypto.getRandomValues(new Uint8Array(10))].map(x => x.toString(16).padStart(2, '0')).join('')}`;
  await env.UPLOADS.put(rkey, bytes, { httpMetadata: { contentType: type } });
  await db.prepare('UPDATE transmissions SET cover_rkey = ?, cover_type = ?, cover_w = ?, cover_h = ?, cover_alt = ?, updated = ? WHERE id = ?').bind(rkey, type, w, h, text(alt, 160), Date.now(), row.id).run();
  if (row.cover_rkey) await env.UPLOADS.delete(row.cover_rkey).catch(() => {});
  return { ok: true };
}
// A cover picture: only for a live post (or the signed-in dashboard)
export async function transmissionImage(env, slug, { admin = false } = {}) {
  if (!env.UPLOADS || typeof env.UPLOADS.get !== 'function' || !/^[a-z0-9-]{1,60}$/.test(String(slug))) return null;
  const r = await env.ARCADE.prepare('SELECT cover_rkey, cover_type, published, publish_at FROM transmissions WHERE slug = ?').bind(slug).first();
  if (!r?.cover_rkey || (!admin && !(r.published && r.publish_at && r.publish_at <= Date.now())) || !['image/webp', 'image/jpeg', 'image/png'].includes(r.cover_type)) return null;
  const obj = await env.UPLOADS.get(r.cover_rkey);
  return obj ? { body: obj.body, type: r.cover_type } : null;
}
// For the sitemap and the feed
export async function transmissionsForFeed(db, now = Date.now()) {
  await transmissionTables(db);
  return (await db.prepare(`SELECT slug, title, summary, category, publish_at, updated FROM transmissions WHERE ${LIVE} ORDER BY publish_at DESC LIMIT 50`).bind(now).all()).results || [];
}
