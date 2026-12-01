// Client file drop: clients upload their logo, photos and text from their private status page; Dismeigh downloads them
// from the dashboard. The files themselves live in Cloudflare R2 storage (a bucket bound to the site as UPLOADS; free up
// to 10 GB), and the list of files in the database. Without the UPLOADS binding, uploads simply stay switched off.
// Safety: only pictures, PDFs, documents, text and zip files, checked by their actual contents (not just the name);
// 8 MB a file, 40 MB and 40 files a project, 25 uploads a day per project. Downloads are dashboard-only and always
// save as a file (never open in the browser), so a booby-trapped file can't run on this site.
// Files delete themselves 30 days after the project is marked Done, or when the job is deleted.
import { trashedJobIds } from './trash.js';
const MB = 1024 * 1024, DAY = 86400000;
export const LIMITS = { file: 8 * MB, job: 40 * MB, jobFiles: 40, daily: 25, total: 400 * MB, keepDays: 30 };
const okToken = t => /^[A-Za-z0-9_-]{20,40}$/.test(String(t || ''));
const starts = (b, ...sig) => sig.every((x, i) => x === null || b[i] === x);
const textish = b => { try { new TextDecoder('utf-8', { fatal: true }).decode(b.subarray(0, 65536)); return !b.subarray(0, 4096).includes(0); } catch { return false; } };
// extension: [content type, contents check]
export const TYPES = {
  png: ['image/png', b => starts(b, 0x89, 0x50, 0x4e, 0x47)],
  jpg: ['image/jpeg', b => starts(b, 0xff, 0xd8, 0xff)], jpeg: ['image/jpeg', b => starts(b, 0xff, 0xd8, 0xff)],
  gif: ['image/gif', b => starts(b, 0x47, 0x49, 0x46, 0x38)],
  webp: ['image/webp', b => starts(b, 0x52, 0x49, 0x46, 0x46) && starts(b.subarray(8), 0x57, 0x45, 0x42, 0x50)],
  heic: ['image/heic', b => starts(b.subarray(4), 0x66, 0x74, 0x79, 0x70)],
  svg: ['image/svg+xml', b => textish(b) && /<svg[\s>]/i.test(new TextDecoder().decode(b.subarray(0, 4096)))],
  pdf: ['application/pdf', b => starts(b, 0x25, 0x50, 0x44, 0x46)],
  zip: ['application/zip', b => starts(b, 0x50, 0x4b, 0x03, 0x04)],
  docx: ['application/vnd.openxmlformats-officedocument.wordprocessingml.document', b => starts(b, 0x50, 0x4b, 0x03, 0x04)],
  pptx: ['application/vnd.openxmlformats-officedocument.presentationml.presentation', b => starts(b, 0x50, 0x4b, 0x03, 0x04)],
  xlsx: ['application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', b => starts(b, 0x50, 0x4b, 0x03, 0x04)],
  psd: ['image/vnd.adobe.photoshop', b => starts(b, 0x38, 0x42, 0x50, 0x53)],
  ai: ['application/postscript', b => starts(b, 0x25, 0x50, 0x44, 0x46) || starts(b, 0x25, 0x21)],
  txt: ['text/plain', textish], md: ['text/markdown', textish], csv: ['text/csv', textish],
};
export const cleanName = n => {
  const base = String(n ?? '').normalize('NFKC').replace(/[\u0000-\u001f\u007f<>:"/\\|?*]/g, ' ').replace(/\s+/g, ' ').trim().replace(/^\.+/, '');
  return base.slice(-100) || 'file';
};
const extOf = n => (n.match(/\.([a-z0-9]{1,5})$/i)?.[1] || '').toLowerCase();
export const uploadsOn = env => !!(env?.UPLOADS && typeof env.UPLOADS.put === 'function');
const randKey = () => [...crypto.getRandomValues(new Uint8Array(12))].map(b => b.toString(16).padStart(2, '0')).join('');

let ready = false;
export async function fileTables(db) {
  if (ready) return;
  await db.prepare('CREATE TABLE IF NOT EXISTS job_files (id INTEGER PRIMARY KEY AUTOINCREMENT, job_id INTEGER NOT NULL, name TEXT NOT NULL, type TEXT NOT NULL, size INTEGER NOT NULL, at INTEGER NOT NULL, need TEXT NOT NULL DEFAULT \'\', rkey TEXT NOT NULL)').run();
  ready = true;
}
const show = f => ({ id: f.id, name: f.name, type: f.type, size: f.size, at: new Date(f.at).toISOString(), need: f.need || '' });
export async function filesFor(db, jobId) {
  return ((await db.prepare('SELECT id, name, type, size, at, need FROM job_files WHERE job_id = ? ORDER BY at DESC').bind(jobId).all()).results || []).map(show);
}
export async function allFiles(db) {
  const rows = (await db.prepare('SELECT id, job_id, name, type, size, at, need FROM job_files ORDER BY at DESC LIMIT 500').all()).results || [];
  const out = {}; for (const f of rows) (out[f.job_id] ||= []).push(show(f)); return out;
}
async function removeFile(env, id) {
  const f = await env.ARCADE.prepare('SELECT rkey FROM job_files WHERE id = ?').bind(id).first();
  if (f && uploadsOn(env)) await env.UPLOADS.delete(f.rkey).catch(() => {});
  await env.ARCADE.prepare('DELETE FROM job_files WHERE id = ?').bind(id).run();
}
// Files of projects finished 30+ days ago, or whose job is gone
export async function tidyFiles(env, now = Date.now()) {
  const db = env.ARCADE;
  const parked = await trashedJobIds(db);   // a job in the trash keeps its files until the trash empties
  const old = ((await db.prepare(`SELECT f.id, f.job_id, j.id AS jid FROM job_files f LEFT JOIN jobs j ON j.id = f.job_id
    WHERE j.id IS NULL OR (j.stage = 'done' AND j.updated < ?) LIMIT 50`).bind(now - LIMITS.keepDays * DAY).all()).results || []).filter(f => f.jid != null || !parked.has(f.job_id));
  for (const f of old) await removeFile(env, f.id);
  return old.length;
}
// The client's upload, from their status page
export async function upload(env, token, rawName, bytes, needIndex) {
  const db = env.ARCADE;
  if (!uploadsOn(env)) return { error: 'File uploads aren\u2019t switched on yet. Email the file to Dismeigh for now.', status: 503 };
  if (!okToken(token)) return { error: 'This link isn’t active.', status: 404 };
  const j = await db.prepare('SELECT id, client, stage, needs FROM jobs WHERE token = ?').bind(token).first();
  if (!j) return { error: 'This link isn’t active.', status: 404 };
  if (j.stage === 'done') return { error: 'This project is finished, so uploads are closed. Email Dismeigh if you need to send something.' };
  const name = cleanName(rawName), ext = extOf(name), t = TYPES[ext];
  if (!t) return { error: 'That kind of file can’t be uploaded here. Pictures (PNG, JPG, WEBP, GIF, SVG, HEIC), PDF, Word, PowerPoint, Excel, Photoshop, Illustrator, text and ZIP files work.' };
  if (!bytes.length) return { error: 'That file is empty.' };
  if (bytes.length > LIMITS.file) return { error: 'That file is over 8 MB. Send a smaller version, or share a link to it instead.' };
  if (!t[1](bytes)) return { error: `That file doesn’t look like a real .${ext} file.` };
  const now = Date.now();
  const stats = await db.prepare('SELECT COUNT(*) AS n, COALESCE(SUM(size), 0) AS s, SUM(CASE WHEN at > ? THEN 1 ELSE 0 END) AS today FROM job_files WHERE job_id = ?').bind(now - DAY, j.id).first();
  if ((stats?.n || 0) >= LIMITS.jobFiles) return { error: 'That’s 40 files for this project. Email Dismeigh for anything else.' };
  if ((stats?.s || 0) + bytes.length > LIMITS.job) return { error: 'That would go over the 40 MB limit for this project. Share a link for big files instead.' };
  if ((stats?.today || 0) >= LIMITS.daily) return { error: 'That’s 25 uploads today. Try again tomorrow, or email Dismeigh.' };
  const total = (await db.prepare('SELECT COALESCE(SUM(size), 0) AS s FROM job_files').first())?.s || 0;
  if (total + bytes.length > LIMITS.total) return { error: 'Uploads are full right now. Email the file to Dismeigh instead.' };
  // Which "What I need from you" item it's for (optional): ticked off
  let needs = []; try { needs = JSON.parse(j.needs || '[]'); } catch {}
  const i = needIndex === '' || needIndex == null ? -1 : Math.round(Number(needIndex));
  const need = i >= 0 && i < needs.length ? String(needs[i].t || '').slice(0, 120) : '';
  const rkey = `jobs/${j.id}/${randKey()}`;
  await env.UPLOADS.put(rkey, bytes, { httpMetadata: { contentType: t[0] } });
  await db.prepare('INSERT INTO job_files (job_id, name, type, size, at, need, rkey) VALUES (?, ?, ?, ?, ?, ?, ?)').bind(j.id, name, t[0], bytes.length, now, need, rkey).run();
  let ticked = false;
  if (need && !needs[i].done) { needs[i] = { ...needs[i], done: true, told: true }; ticked = true; await db.prepare('UPDATE jobs SET needs = ?, updated = ? WHERE id = ?').bind(JSON.stringify(needs), now, j.id).run(); }
  return { ok: true, files: await filesFor(db, j.id), needs: needs.map(n => ({ t: n.t, done: !!n.done })), alert: { client: j.client, id: j.id, name, size: bytes.length, need, ticked } };
}
export async function clientFiles(db, token) {
  if (!okToken(token)) return [];
  const j = await db.prepare('SELECT id FROM jobs WHERE token = ?').bind(token).first();
  return j ? filesFor(db, j.id) : [];
}
export async function clientDelete(env, token, id) {
  const db = env.ARCADE;
  if (!okToken(token)) return { error: 'This link isn’t active.' };
  const j = await db.prepare('SELECT id, stage FROM jobs WHERE token = ?').bind(token).first();
  if (!j) return { error: 'This link isn’t active.' };
  const f = await db.prepare('SELECT id FROM job_files WHERE id = ? AND job_id = ?').bind(Math.round(Number(id)) || 0, j.id).first();
  if (!f) return { error: 'That file is already gone.' };
  await removeFile(env, f.id);
  return { ok: true, files: await filesFor(db, j.id) };
}
// Dashboard
export async function readFile(env, id) {
  const f = await env.ARCADE.prepare('SELECT id, name, type, size, rkey FROM job_files WHERE id = ?').bind(Math.round(Number(id)) || 0).first();
  if (!f || !uploadsOn(env)) return null;
  const obj = await env.UPLOADS.get(f.rkey);
  return obj ? { ...f, body: obj.body } : null;
}
export async function adminDelete(env, id) { await removeFile(env, Math.round(Number(id)) || 0); return { ok: true }; }
