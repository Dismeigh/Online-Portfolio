// Pluto's photo corner (/cat/): real photos of Pluto next to his pixel self. Dismeigh adds and removes them in the
// dashboard (Site tab). The dashboard shrinks each photo and re-saves it in the browser before upload, which drops the
// hidden photo data (location, phone model, time). The server double-checks: it only takes WEBP, JPG or PNG files
// that carry no EXIF/location block, up to 1.5 MB, and at most 12 photos. Pictures live in the R2 bucket (UPLOADS).
// Two starter photos ship with the site (dist/cat/photos/); Dismeigh can hide those too.
const MAX_PHOTOS = 12, MAX_BYTES = 1.5 * 1024 * 1024, HIDE_KEY = 'pluto:hide';
const text = (v, n) => String(v ?? '').replace(/[\u0000-\u001f\u007f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
export const STARTERS = [
  { id: 's3', src: '/cat/photos/pluto-kitten.webp', w: 620, h: 760, caption: 'Pluto has always been quite opinionated' },
  { id: 's4', src: '/cat/photos/pluto-camper.webp', w: 839, h: 1000, caption: 'Camper of the Week. Every week. Undefeated.' },
  { id: 's5', src: '/cat/photos/pluto-beach.webp', w: 1000, h: 748, caption: 'Night watch at the oceanfront. No seagull gets past him.' },
  { id: 's1', src: '/cat/photos/pluto-stare.webp', w: 1000, h: 940, caption: 'Pluto, mid-stare' },
  { id: 's2', src: '/cat/photos/pluto-yawn.webp', w: 646, h: 1000, caption: 'Pluto, mid-yawn' },
];

let ready = false;
export async function plutoTables(db) {
  if (ready) return;
  await db.prepare('CREATE TABLE IF NOT EXISTS pluto_photos (id INTEGER PRIMARY KEY AUTOINCREMENT, rkey TEXT NOT NULL, type TEXT NOT NULL, w INTEGER NOT NULL, h INTEGER NOT NULL, caption TEXT NOT NULL DEFAULT \'\', sort INTEGER NOT NULL DEFAULT 0, at INTEGER NOT NULL)').run();
  ready = true;
}
const hidden = async db => { try { const v = JSON.parse((await db.prepare('SELECT value FROM site_settings WHERE key = ?').bind(HIDE_KEY).first())?.value || '[]'); return Array.isArray(v) ? v : []; } catch { return []; } };

// Public list, newest uploads first (then the starters that aren't hidden)
export async function photoList(db, { admin = false } = {}) {
  const rows = (await db.prepare('SELECT id, w, h, caption FROM pluto_photos ORDER BY sort DESC, id DESC LIMIT ?').bind(MAX_PHOTOS).all()).results || [];
  const hide = await hidden(db);
  const up = rows.map(r => ({ id: String(r.id), src: `/api/plutophoto?id=${r.id}`, w: r.w, h: r.h, caption: r.caption }));
  const starters = STARTERS.map(s => ({ ...s, starter: true, ...(hide.includes(s.id) ? { hidden: true } : {}) }));
  return admin ? [...up, ...starters] : [...up, ...starters.filter(s => !s.hidden)];
}

// What kind of picture the bytes really are, and whether it carries an EXIF (photo data) block
export function sniff(bytes) {
  const b = bytes, ascii = (i, s) => [...s].every((c, k) => b[i + k] === c.charCodeAt(0));
  let type = '';
  if (b.length > 12 && ascii(0, 'RIFF') && ascii(8, 'WEBP')) type = 'image/webp';
  else if (b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) type = 'image/jpeg';
  else if (b.length > 8 && b[0] === 0x89 && ascii(1, 'PNG')) type = 'image/png';
  // Walk the file's own blocks (not a text search, which could trip on picture data by chance)
  const u32le = i => b[i] | (b[i + 1] << 8) | (b[i + 2] << 16) | (b[i + 3] * 16777216);
  const u32be = i => b[i] * 16777216 + (b[i + 1] << 16) + (b[i + 2] << 8) + b[i + 3];
  let exif = false, ok = true;
  if (type === 'image/webp') {
    for (let i = 12; i + 8 <= b.length;) { if (ascii(i, 'EXIF') || ascii(i, 'XMP ')) { exif = true; break; } const n = u32le(i + 4); i += 8 + n + (n & 1); }
  } else if (type === 'image/jpeg') {
    for (let i = 2; i + 4 <= b.length;) {
      if (b[i] !== 0xff) { ok = false; break; }
      const m = b[i + 1]; if (m === 0xda || m === 0xd9) break;  // picture data starts: no more info blocks
      const n = (b[i + 2] << 8) | b[i + 3];
      if ((m === 0xe1 && (ascii(i + 4, 'Exif') || ascii(i + 4, 'http'))) || m === 0xed) { exif = true; break; }
      i += 2 + n;
    }
  } else if (type === 'image/png') {
    for (let i = 8; i + 8 <= b.length;) { if (ascii(i + 4, 'eXIf') || ascii(i + 4, 'iTXt') || ascii(i + 4, 'zTXt') || ascii(i + 4, 'tEXt')) { exif = true; break; } if (ascii(i + 4, 'IEND')) break; i += 12 + u32be(i); }
  }
  return { type: ok ? type : '', exif };
}

export async function addPhoto(env, bytes, { w, h, caption }) {
  const db = env.ARCADE;
  if (!env.UPLOADS || typeof env.UPLOADS.put !== 'function') return { error: 'Photo storage isn’t switched on.' };
  if (!bytes?.length) return { error: 'Pick a photo.' };
  if (bytes.length > MAX_BYTES) return { error: 'That photo is too big. Try a smaller one.' };
  const { type, exif } = sniff(bytes);
  if (!type) return { error: 'Use a JPG, PNG or WEBP photo.' };
  if (exif) return { error: 'That photo still has its hidden photo data. Add it through the dashboard so it gets cleaned first.' };
  w = Math.round(Number(w)); h = Math.round(Number(h));
  if (!(w >= 50 && w <= 4000 && h >= 50 && h <= 4000)) return { error: 'That photo’s size looks wrong. Try again.' };
  const n = (await db.prepare('SELECT COUNT(*) AS n FROM pluto_photos').first())?.n || 0;
  if (n >= MAX_PHOTOS) return { error: `That’s the most photos (${MAX_PHOTOS}). Remove one first.` };
  const rkey = `public/pluto/${[...crypto.getRandomValues(new Uint8Array(10))].map(x => x.toString(16).padStart(2, '0')).join('')}`;
  await env.UPLOADS.put(rkey, bytes, { httpMetadata: { contentType: type } });
  const top = (await db.prepare('SELECT MAX(sort) AS s FROM pluto_photos').first())?.s || 0;
  await db.prepare('INSERT INTO pluto_photos (rkey, type, w, h, caption, sort, at) VALUES (?, ?, ?, ?, ?, ?, ?)').bind(rkey, type, w, h, text(caption, 80), top + 1, Date.now()).run();
  return { ok: true };
}

export async function changePhoto(env, b) {
  const db = env.ARCADE, id = String(b?.id ?? '');
  const starter = STARTERS.find(s => s.id === id);
  if (starter) {
    if (!['hide', 'show'].includes(b.action)) return { error: 'Starter photos can only be hidden or shown.' };
    const set = new Set(await hidden(db)); b.action === 'hide' ? set.add(id) : set.delete(id);
    await db.prepare('INSERT INTO site_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').bind(HIDE_KEY, JSON.stringify([...set])).run();
    return { ok: true };
  }
  const row = await db.prepare('SELECT id, rkey, sort FROM pluto_photos WHERE id = ?').bind(Math.round(Number(id)) || 0).first();
  if (!row) return { error: 'That photo is gone.' };
  if (b.action === 'caption') { await db.prepare('UPDATE pluto_photos SET caption = ? WHERE id = ?').bind(text(b.caption, 80), row.id).run(); return { ok: true }; }
  if (b.action === 'remove') {
    await db.prepare('DELETE FROM pluto_photos WHERE id = ?').bind(row.id).run();
    await env.UPLOADS?.delete(row.rkey).catch(() => {});
    return { ok: true };
  }
  if (b.action === 'up' || b.action === 'down') {  // up = earlier on the page (higher sort)
    const other = await db.prepare(`SELECT id, sort FROM pluto_photos WHERE sort ${b.action === 'up' ? '>' : '<'} ? ORDER BY sort ${b.action === 'up' ? 'ASC' : 'DESC'} LIMIT 1`).bind(row.sort).first();
    if (other) await db.batch([db.prepare('UPDATE pluto_photos SET sort = ? WHERE id = ?').bind(other.sort, row.id), db.prepare('UPDATE pluto_photos SET sort = ? WHERE id = ?').bind(row.sort, other.id)]);
    return { ok: true };
  }
  return { error: 'Unknown action.' };
}

export async function photoFile(env, id) {
  if (!env.UPLOADS || typeof env.UPLOADS.get !== 'function') return null;
  const row = await env.ARCADE.prepare('SELECT rkey, type FROM pluto_photos WHERE id = ?').bind(Math.round(Number(id)) || 0).first();
  if (!row || !['image/webp', 'image/jpeg', 'image/png'].includes(row.type)) return null;
  const obj = await env.UPLOADS.get(row.rkey);
  return obj ? { body: obj.body, type: row.type } : null;
}
