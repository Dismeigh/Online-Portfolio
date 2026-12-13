// "Dismeigh: More Than Meets the Eye", the intro trailer on the homepage. Built ahead of the real video: the section
// stays hidden until Dismeigh adds a video (an upload, or a YouTube link) AND switches it on in the dashboard.
// Nothing plays on its own: visitors see a poster and a play button, and the video only starts loading when they
// press play. Captions (a WebVTT file's text) and a written transcript are optional and shown when present.
// Stored: site_settings 'trailer' (settings and text) and 'trailer:vtt' (captions); the video and poster live in the
// R2 bucket (UPLOADS) under public/trailer/. Same upload checks as homepage clips: MP4/WEBM up to 95 MB, no saved
// location; posters are cleaned pictures.
import { sniff } from './plutophotos.js';
import { sniffVideo } from './clipslots.js';
const MAX_VIDEO = 95 * 1024 * 1024, MAX_POSTER = 1.5 * 1024 * 1024, MAX_VTT = 60000;
const text = (v, n) => String(v ?? '').replace(/[\u0000-\u001f\u007f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
const para = (v, n) => String(v ?? '').replace(/\r\n?/g, '\n').replace(/[\u0000-\u0009\u000b-\u001f\u007f<>]/g, ' ').split(/\n{2,}/).map(p => p.replace(/\s+/g, ' ').trim()).filter(Boolean).join('\n\n').slice(0, n);
const rid = () => [...crypto.getRandomValues(new Uint8Array(10))].map(x => x.toString(16).padStart(2, '0')).join('');
const getS = async (db, k) => (await db.prepare('SELECT value FROM site_settings WHERE key = ?').bind(k).first())?.value ?? null;
const putS = (db, k, v) => db.prepare('INSERT INTO site_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').bind(k, v).run();
export const DEFAULTS = { on: false, title: 'Dismeigh: More Than Meets the Eye', description: '', placement: 'top', youtube: '', transcript: '', vkey: '', vtype: '', pkey: '', ptype: '', at: 0 };

// A YouTube link -> its 11-character video id (or '')
export function youtubeId(v) {
  try {
    const u = new URL(String(v ?? '').trim()); if (u.protocol !== 'https:') return '';
    let id = '';
    if (/(^|\.)youtu\.be$/.test(u.hostname)) id = u.pathname.slice(1, 12);
    else if (/(^|\.)youtube(-nocookie)?\.com$/.test(u.hostname)) id = u.searchParams.get('v') || (u.pathname.match(/\/(?:embed|shorts|live)\/([\w-]{11})/) || [])[1] || '';
    return /^[\w-]{11}$/.test(id) ? id : '';
  } catch { return ''; }
}
// WebVTT captions: must look like a VTT file; control characters out, size capped. (Browsers show captions as text.)
export function cleanVtt(v) {
  const s = String(v ?? '').replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '').trim();
  if (!s) return '';
  if (!/^WEBVTT/.test(s)) return null;
  return s.slice(0, MAX_VTT);
}
export async function trailerSettings(db) {
  try { return { ...DEFAULTS, ...(JSON.parse((await getS(db, 'trailer')) || '{}') || {}) }; } catch { return { ...DEFAULTS }; }
}
const hasVideo = t => !!(t.vkey || youtubeId(t.youtube));

// What the homepage gets: nothing at all unless it's switched on and has a video
export async function trailerPublic(db) {
  const t = await trailerSettings(db);
  if (!t.on || !hasVideo(t)) return { on: false };
  const v = t.at || 0, vtt = await getS(db, 'trailer:vtt');
  return {
    on: true, title: t.title, description: t.description, placement: t.placement === 'middle' ? 'middle' : 'top',
    video: t.vkey ? { src: `/api/trailerfile?kind=video&v=${v}`, type: t.vtype } : null,
    youtube: t.vkey ? '' : youtubeId(t.youtube),
    poster: t.pkey ? `/api/trailerfile?kind=poster&v=${v}` : '',
    captions: vtt ? `/api/trailerfile?kind=captions&v=${v}` : '', transcript: t.transcript,
  };
}
export async function trailerAdmin(db, env) {
  const t = await trailerSettings(db), vtt = (await getS(db, 'trailer:vtt')) || '';
  return { trailer: { on: t.on, title: t.title, description: t.description, placement: t.placement, youtube: t.youtube, transcript: t.transcript, captions: vtt,
    hasUpload: !!t.vkey, hasPoster: !!t.pkey, ready: hasVideo(t), poster: t.pkey ? `/api/trailerfile?kind=poster&v=${t.at}` : '', video: t.vkey ? `/api/trailerfile?kind=video&v=${t.at}` : '' },
    uploads: !!(env?.UPLOADS && typeof env.UPLOADS.put === 'function') };
}

export async function saveTrailer(env, b) {
  const db = env.ARCADE, t = await trailerSettings(db);
  const youtube = b.youtube ? (youtubeId(b.youtube) ? String(b.youtube).trim().slice(0, 200) : null) : '';
  if (youtube === null) return { error: 'That isn’t a YouTube video link.' };
  const vtt = cleanVtt(b.captions);
  if (vtt === null) return { error: 'Captions have to be a WebVTT file (it starts with WEBVTT). Most editors can export one.' };
  const next = { ...t, title: text(b.title, 80) || DEFAULTS.title, description: para(b.description, 600), placement: b.placement === 'middle' ? 'middle' : 'top',
    youtube, transcript: para(b.transcript, 8000), on: b.on === true || b.on === 'true' };
  if (next.on && !hasVideo(next)) return { error: 'Add the video first (upload it or paste a YouTube link), then switch it on.' };
  next.at = Date.now();
  await putS(db, 'trailer', JSON.stringify(next));
  await putS(db, 'trailer:vtt', vtt);
  return { ok: true };
}
export async function uploadTrailer(env, video, poster) {
  const db = env.ARCADE;
  if (!env.UPLOADS || typeof env.UPLOADS.put !== 'function') return { error: 'Video storage (R2) isn’t switched on.' };
  const t = await trailerSettings(db), next = { ...t };
  if (video) {
    if (video.size > MAX_VIDEO) return { error: 'That video is over 95 MB. Export it a little smaller (see the production guide) and try again.' };
    const v = await sniffVideo(video);
    if (!v.type) return { error: 'Use an MP4 or WEBM video.' };
    if (v.place) return { error: 'That video has a location saved in it (phones add one). Export it again from your editor, then upload that.' };
    const key = `public/trailer/${rid()}`;
    await env.UPLOADS.put(key, video.stream ? video.stream() : video, { httpMetadata: { contentType: v.type } });
    if (t.vkey) await env.UPLOADS.delete(t.vkey).catch(() => {});
    next.vkey = key; next.vtype = v.type;
  }
  if (poster) {
    if (poster.length > MAX_POSTER) return { error: 'The poster picture is too big. Try a smaller one.' };
    const p = sniff(poster); if (!p.type || p.exif) return { error: 'The poster couldn’t be used. Add it through the dashboard so it gets cleaned first.' };
    const key = `public/trailer/${rid()}-poster`;
    await env.UPLOADS.put(key, poster, { httpMetadata: { contentType: p.type } });
    if (t.pkey) await env.UPLOADS.delete(t.pkey).catch(() => {});
    next.pkey = key; next.ptype = p.type;
  }
  if (!video && !poster) return { error: 'Pick a video or a poster picture.' };
  next.at = Date.now();
  await putS(db, 'trailer', JSON.stringify(next));
  return { ok: true };
}
export async function removeTrailerFile(env, what) {
  const db = env.ARCADE, t = await trailerSettings(db), next = { ...t };
  if (what === 'video' && t.vkey) { await env.UPLOADS?.delete(t.vkey).catch(() => {}); next.vkey = ''; next.vtype = ''; }
  else if (what === 'poster' && t.pkey) { await env.UPLOADS?.delete(t.pkey).catch(() => {}); next.pkey = ''; next.ptype = ''; }
  else return { error: 'Nothing to remove.' };
  if (!hasVideo(next)) next.on = false;  // no video left: the section hides again
  next.at = Date.now(); await putS(db, 'trailer', JSON.stringify(next));
  return { ok: true };
}

// Serve the video (with Range, so it can seek), the poster or the captions. Only while the trailer is on, unless the
// signed-in dashboard is previewing it.
export async function trailerFile(env, request, { admin = false } = {}) {
  const db = env.ARCADE, q = new URL(request.url).searchParams, kind = q.get('kind'), t = await trailerSettings(db);
  if (!t.on && !admin) return null;
  const headers = { 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'", 'Cache-Control': admin && !t.on ? 'private, no-store' : 'public, max-age=86400' };
  if (kind === 'captions') {
    const vtt = await getS(db, 'trailer:vtt'); if (!vtt) return null;
    return new Response(vtt, { headers: { ...headers, 'Content-Type': 'text/vtt; charset=utf-8' } });
  }
  if (!env.UPLOADS || typeof env.UPLOADS.get !== 'function') return null;
  if (kind === 'poster') {
    if (!t.pkey || !['image/webp', 'image/jpeg', 'image/png'].includes(t.ptype)) return null;
    const o = await env.UPLOADS.get(t.pkey); return o ? new Response(o.body, { headers: { ...headers, 'Content-Type': t.ptype } }) : null;
  }
  if (kind !== 'video' || !t.vkey || !['video/mp4', 'video/webm'].includes(t.vtype)) return null;
  const range = request.headers.get('Range');
  const o = range ? await env.UPLOADS.get(t.vkey, { range: request.headers }) : await env.UPLOADS.get(t.vkey);
  if (!o) return null;
  const h = { ...headers, 'Content-Type': t.vtype, 'Accept-Ranges': 'bytes' };
  if (range && o.range) {
    const off = o.range.offset ?? 0, len = o.range.length ?? (o.size - off);
    return new Response(o.body, { status: 206, headers: { ...h, 'Content-Range': `bytes ${off}-${off + len - 1}/${o.size}`, 'Content-Length': String(len) } });
  }
  return new Response(o.body, { headers: { ...h, 'Content-Length': String(o.size) } });
}
