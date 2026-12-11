// The Dispatch front-page photo: one picture per issue (a stream screenshot, say), shown under the headline, in the
// shared picture of the front page, and as the link preview image. Dismeigh adds it in the dashboard (Content tab,
// The Dismeigh Dispatch). Like Pluto's photos, the dashboard shrinks and re-saves the picture first (which drops hidden
// photo data such as location), and the server double-checks: WEBP, JPG or PNG only, no EXIF block, up to 1.5 MB.
// Pictures live in the R2 bucket (UPLOADS); which issue has which picture is kept in dispatch:photos.
import { sniff } from './plutophotos.js';
import { months } from './dispatch.js';
const KEY = 'dispatch:photos', MAX_BYTES = 1.5 * 1024 * 1024, TYPES = ['image/webp', 'image/jpeg', 'image/png'];
const text = (v, n) => String(v ?? '').replace(/[\u0000-\u001f\u007f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
const put = (db, v) => db.prepare('INSERT INTO site_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').bind(KEY, JSON.stringify(v)).run();
const storage = env => !!(env.UPLOADS && typeof env.UPLOADS.put === 'function');

export async function dispatchPhotos(db) {
  try { const v = JSON.parse((await db.prepare('SELECT value FROM site_settings WHERE key = ?').bind(KEY).first())?.value || '{}'); return v && typeof v === 'object' ? v : {}; } catch { return {}; }
}
// What the page needs for one issue (never the storage key)
export async function photoFor(db, month) {
  const p = (await dispatchPhotos(db))[month];
  return p ? { src: `/api/dispatchphoto?m=${month}&v=${p.at}`, w: p.w, h: p.h, caption: p.caption } : null;
}
export async function adminPhotos(env) {
  const all = await dispatchPhotos(env.ARCADE);
  return { uploads: storage(env), photos: Object.fromEntries(Object.entries(all).map(([m, p]) => [m, { src: `/api/dispatchphoto?m=${m}&v=${p.at}`, w: p.w, h: p.h, caption: p.caption }])) };
}

export async function setPhoto(env, month, bytes, { w, h, caption }, now = Date.now()) {
  if (!storage(env)) return { error: 'Photo storage isn’t switched on.' };
  if (!months(now).includes(month)) return { error: 'Pick one of the issues.' };
  if (!bytes?.length) return { error: 'Pick a picture.' };
  if (bytes.length > MAX_BYTES) return { error: 'That picture is too big. Try a smaller one.' };
  const { type, exif } = sniff(bytes);
  if (!type) return { error: 'Use a JPG, PNG or WEBP picture.' };
  if (exif) return { error: 'That picture still has its hidden photo data. Add it through the dashboard so it gets cleaned first.' };
  w = Math.round(Number(w)); h = Math.round(Number(h));
  if (!(w >= 100 && w <= 4000 && h >= 100 && h <= 4000)) return { error: 'That picture’s size looks wrong. Try again.' };
  const all = await dispatchPhotos(env.ARCADE), old = all[month];
  const rkey = `public/dispatch/${month}-${[...crypto.getRandomValues(new Uint8Array(8))].map(x => x.toString(16).padStart(2, '0')).join('')}`;
  await env.UPLOADS.put(rkey, bytes, { httpMetadata: { contentType: type } });
  all[month] = { rkey, type, w, h, caption: text(caption, 120), at: now };
  await put(env.ARCADE, all);
  if (old?.rkey) { try { await env.UPLOADS.delete(old.rkey); } catch {} }
  return { ok: true };
}
export async function changePhoto(env, b) {
  const all = await dispatchPhotos(env.ARCADE), month = String(b?.month || ''), p = all[month];
  if (!p) return { error: 'That issue has no photo.' };
  if (b.action === 'caption') { p.caption = text(b.caption, 120); await put(env.ARCADE, all); return { ok: true }; }
  if (b.action === 'remove') { delete all[month]; await put(env.ARCADE, all); try { await env.UPLOADS?.delete?.(p.rkey); } catch {} return { ok: true }; }
  return { error: 'Unknown action.' };
}
export async function photoFile(env, month) {
  if (!env.UPLOADS || typeof env.UPLOADS.get !== 'function' || !/^\d{4}-\d{2}$/.test(String(month || ''))) return null;
  const p = (await dispatchPhotos(env.ARCADE))[month];
  if (!p || !TYPES.includes(p.type) || !String(p.rkey).startsWith('public/dispatch/')) return null;
  const obj = await env.UPLOADS.get(p.rkey);
  return obj ? { body: obj.body, type: p.type } : null;
}
