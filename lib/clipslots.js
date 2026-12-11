// Home page clips (the 8-clip carousel): Dismeigh can swap any slot for a new clip from the dashboard (Site tab, Clip
// manager). Uploaded clips and their poster pictures live in the R2 bucket (UPLOADS); a slot with no upload shows the
// clip that ships with the site (dist/assets/clips/clip-0N.mp4). Replacing a clip clears that slot's reactions, so the
// new clip starts fresh. Videos are MP4 or WEBM up to 95 MB; the server refuses phone videos that carry a location.
// putSlot takes the video as a Blob/File (streamed to R2) and the poster as bytes.
import { sniff } from './plutophotos.js';
export const SLOTS = 8;
const MAX_VIDEO = 95 * 1024 * 1024, MAX_POSTER = 1.5 * 1024 * 1024;
const rid = () => [...crypto.getRandomValues(new Uint8Array(10))].map(x => x.toString(16).padStart(2, '0')).join('');

let ready = false;
export async function clipTables(db) {
  if (ready) return;
  await db.prepare('CREATE TABLE IF NOT EXISTS clip_slots (slot INTEGER PRIMARY KEY, vkey TEXT NOT NULL, vtype TEXT NOT NULL, pkey TEXT, ptype TEXT, label TEXT NOT NULL DEFAULT \'\', at INTEGER NOT NULL)').run();
  ready = true;
}
const slotOk = n => Number.isInteger(n) && n >= 1 && n <= SLOTS;
const text = (v, n) => String(v ?? '').replace(/[\u0000-\u001f\u007f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);

// What kind of video a file really is, and whether an MP4/MOV carries a location (phones write a ©xyz atom).
// Reads only the box headers and the moov (info) box, so a big video never has to sit in memory.
export async function sniffVideo(blob) {
  const read = async (from, n) => new Uint8Array(await blob.slice(from, Math.min(blob.size, from + n)).arrayBuffer());
  const head = await read(0, 16);
  const ascii = (b, i, s) => [...s].every((c, k) => b[i + k] === c.charCodeAt(0));
  let type = '';
  if (head.length >= 12 && ascii(head, 4, 'ftyp')) type = 'video/mp4';
  else if (head.length >= 4 && head[0] === 0x1a && head[1] === 0x45 && head[2] === 0xdf && head[3] === 0xa3) type = 'video/webm';
  let place = false;
  if (type === 'video/mp4') {
    for (let i = 0, guard = 0; i + 8 <= blob.size && guard < 64; guard++) {
      const h = await read(i, 16);
      let n = h[0] * 16777216 + (h[1] << 16) + (h[2] << 8) + h[3];
      if (n === 1 && h.length >= 16) n = Number(new DataView(h.buffer).getBigUint64(8));
      if (n === 0) n = blob.size - i;
      if (n < 8) break;
      if (ascii(h, 4, 'moov')) {
        if (n > 16 * 1024 * 1024) { place = true; break; }  // a giant info box is not something an editor exports; refuse to be safe
        const m = await read(i, n);
        for (let k = 8; k + 4 <= m.length; k++) if (m[k] === 0xa9 && m[k + 1] === 0x78 && m[k + 2] === 0x79 && m[k + 3] === 0x7a) { place = true; break; }  // ©xyz
        if (!place) for (let k = 8; k + 28 <= m.length; k++) if (m[k] === 0x63 && ascii(m, k, 'com.apple.quicktime.location')) { place = true; break; }
        break;
      }
      i += n;
    }
  }
  return { type, place };
}

export async function slotList(db) {
  const rows = (await db.prepare('SELECT slot, pkey, label, at FROM clip_slots ORDER BY slot').all()).results || [];
  return rows.filter(r => slotOk(r.slot)).map(r => ({ slot: r.slot, src: `/api/clipfile?slot=${r.slot}&v=${r.at}`, poster: r.pkey ? `/api/clipfile?slot=${r.slot}&poster=1&v=${r.at}` : '', label: r.label, at: r.at }));
}

export async function putSlot(env, slot, video, poster, label) {
  const db = env.ARCADE;
  if (!env.UPLOADS || typeof env.UPLOADS.put !== 'function') return { error: 'Clip storage (R2) isn’t switched on.' };
  if (!slotOk(slot)) return { error: 'Pick a clip spot from 1 to 8.' };
  if (!video?.size) return { error: 'Pick a video.' };
  if (video.size > MAX_VIDEO) return { error: 'That video is over 95 MB. Export it a little smaller and try again.' };
  const v = await sniffVideo(video);
  if (!v.type) return { error: 'Use an MP4 or WEBM video.' };
  if (v.place) return { error: 'That video has a location saved in it (phones add one). Export it again from your editor, then upload that.' };
  let p = null;
  if (poster?.length) {
    if (poster.length > MAX_POSTER) return { error: 'The poster picture is too big.' };
    p = sniff(poster); if (!p.type || p.exif) return { error: 'The poster picture couldn’t be used. Try again.' };
  }
  const old = await db.prepare('SELECT vkey, pkey FROM clip_slots WHERE slot = ?').bind(slot).first();
  const vkey = `public/clips/${slot}-${rid()}`, pkey = p ? `${vkey}-poster` : null;
  await env.UPLOADS.put(vkey, video.stream ? video.stream() : video, { httpMetadata: { contentType: v.type } });
  if (p) await env.UPLOADS.put(pkey, poster, { httpMetadata: { contentType: p.type } });
  await db.batch([
    db.prepare('INSERT INTO clip_slots (slot, vkey, vtype, pkey, ptype, label, at) VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT(slot) DO UPDATE SET vkey = excluded.vkey, vtype = excluded.vtype, pkey = excluded.pkey, ptype = excluded.ptype, label = excluded.label, at = excluded.at')
      .bind(slot, vkey, v.type, pkey, p?.type || null, text(label, 80), Date.now()),
    db.prepare('DELETE FROM clip_reacts WHERE clip = ?').bind(slot),  // a new clip starts with fresh reactions
  ]);
  if (old) { await env.UPLOADS.delete(old.vkey).catch(() => {}); if (old.pkey) await env.UPLOADS.delete(old.pkey).catch(() => {}); }
  await clearClipGame(db, slot);  // a new clip: pick its game again
  return { ok: true };
}

export async function resetSlot(env, slot) {
  const db = env.ARCADE;
  if (!slotOk(slot)) return { error: 'Pick a clip spot from 1 to 8.' };
  const old = await db.prepare('SELECT vkey, pkey FROM clip_slots WHERE slot = ?').bind(slot).first();
  await clearClipGame(db, slot);
  if (!old) return { ok: true };
  await db.batch([db.prepare('DELETE FROM clip_slots WHERE slot = ?').bind(slot), db.prepare('DELETE FROM clip_reacts WHERE clip = ?').bind(slot)]);
  await env.UPLOADS?.delete(old.vkey).catch(() => {}); if (old.pkey) await env.UPLOADS?.delete(old.pkey).catch(() => {});
  return { ok: true };
}

// Which game each clip spot shows (site_settings 'clips:games' = { slot: game name }), for Game library pages. Works for
// the built-in clips too; replacing or resetting a clip clears its game. Backed up.
const GAMES_KEY = 'clips:games';
export async function clipGames(db) { try { const v = JSON.parse((await db.prepare('SELECT value FROM site_settings WHERE key = ?').bind(GAMES_KEY).first())?.value || '{}'); return v && typeof v === 'object' ? v : {}; } catch { return {}; } }
export const cleanClipGames = v => Object.fromEntries(Object.entries(v && typeof v === 'object' ? v : {}).filter(([k, g]) => slotOk(Number(k)) && text(g, 60)).map(([k, g]) => [String(Number(k)), text(g, 60)]));
const saveClipGames = (db, v) => db.prepare('INSERT INTO site_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').bind(GAMES_KEY, JSON.stringify(cleanClipGames(v))).run();
export async function setClipGame(env, slot, game) {
  if (!slotOk(slot)) return { error: 'Pick a clip spot from 1 to 8.' };
  const all = await clipGames(env.ARCADE), g = text(game, 60);
  if (g) all[String(slot)] = g; else delete all[String(slot)];
  await saveClipGames(env.ARCADE, all); return { ok: true };
}
const clearClipGame = async (db, slot) => { const all = await clipGames(db); if (all[String(slot)]) { delete all[String(slot)]; await saveClipGames(db, all); } };
// Every clip spot, uploaded or built-in, with its video and poster addresses
export async function allClips(db) {
  const up = new Map((await slotList(db).catch(() => [])).map(s => [s.slot, s]));
  return Array.from({ length: SLOTS }, (_, i) => { const n = i + 1, u = up.get(n), nn = String(n).padStart(2, '0');
    return u ? { slot: n, src: u.src, poster: u.poster, label: u.label } : { slot: n, src: `/assets/clips/clip-${nn}.mp4?v=2`, poster: `/assets/clips/clip-${nn}-poster.webp?v=2`, label: '' }; });
}

export async function relabel(env, slot, label) {
  if (!slotOk(slot)) return { error: 'Pick a clip spot from 1 to 8.' };
  await env.ARCADE.prepare('UPDATE clip_slots SET label = ? WHERE slot = ?').bind(text(label, 80), slot).run();
  return { ok: true };
}

// Stream a slot's video (with Range support, so the player can seek) or its poster
export async function slotFile(env, request) {
  const q = new URL(request.url).searchParams, slot = Math.round(Number(q.get('slot')));
  if (!slotOk(slot) || !env.UPLOADS || typeof env.UPLOADS.get !== 'function') return null;
  const row = await env.ARCADE.prepare('SELECT vkey, vtype, pkey, ptype FROM clip_slots WHERE slot = ?').bind(slot).first();
  if (!row) return null;
  const headers = { 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'", 'Cache-Control': 'public, max-age=86400', 'Accept-Ranges': 'bytes' };
  if (q.get('poster')) {
    if (!row.pkey) return null;
    const o = await env.UPLOADS.get(row.pkey);
    return o ? new Response(o.body, { headers: { ...headers, 'Content-Type': row.ptype } }) : null;
  }
  if (!['video/mp4', 'video/webm'].includes(row.vtype)) return null;
  const range = request.headers.get('Range');
  const o = range ? await env.UPLOADS.get(row.vkey, { range: request.headers }) : await env.UPLOADS.get(row.vkey);
  if (!o) return null;
  headers['Content-Type'] = row.vtype;
  if (range && o.range) {
    const off = o.range.offset ?? 0, len = o.range.length ?? (o.size - off);
    return new Response(o.body, { status: 206, headers: { ...headers, 'Content-Range': `bytes ${off}-${off + len - 1}/${o.size}`, 'Content-Length': String(len) } });
  }
  return new Response(o.body, { headers: { ...headers, 'Content-Length': String(o.size) } });
}
