// Case studies: one click turns a finished job into a card for the Work page (dashboard: Clients tab, on the job).
// A picture can come from the files the client uploaded (pictures only, copied to a public spot in R2 storage); the
// client's review can be added if they approved it for the site. Nothing shows until you publish it. Get the
// client's OK before publishing their name and project.
import { readFile, uploadsOn } from './jobfiles.js';
import { trashCase } from './trash.js';
const text = (v, max) => String(v ?? '').replace(/[\u0000-\u001f\u007f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
const IMG = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'];
function httpsUrl(v) { try { const u = new URL(String(v ?? '').trim()); return u.protocol === 'https:' && !u.username && !u.password && u.href.length <= 300 ? u.href : ''; } catch { return ''; } }
let ready = false;
export async function caseTables(db) {
  if (ready) return;
  await db.prepare(`CREATE TABLE IF NOT EXISTS case_studies (id INTEGER PRIMARY KEY AUTOINCREMENT, job_id INTEGER, title TEXT NOT NULL, tag TEXT NOT NULL DEFAULT '',
    summary TEXT NOT NULL DEFAULT '', points TEXT NOT NULL DEFAULT '', link TEXT NOT NULL DEFAULT '', image_key TEXT, image_type TEXT, review TEXT,
    published INTEGER NOT NULL DEFAULT 0, sort INTEGER NOT NULL DEFAULT 0, at INTEGER NOT NULL)`).run();
  for (const col of ['results TEXT', 'uptime TEXT']) { try { await db.prepare(`ALTER TABLE case_studies ADD COLUMN ${col}`).run(); } catch {} }
  ready = true;
}
const shape = c => ({ id: c.id, jobId: c.job_id, title: c.title, tag: c.tag, summary: c.summary, points: c.points ? c.points.split('\n') : [], link: c.link,
  image: c.image_key ? `/api/caseimg?id=${c.id}` : null, review: c.review ? JSON.parse(c.review) : null, published: !!c.published,
  results: readResults(c.results), uptime: uptimeSummary(c.uptime) });

// ---------- Measured results: Google PageSpeed scores (phone test) and daily "is it up?" checks of the client's site ----------
const dayOf = (t = Date.now()) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(t);
const parse = v => { try { return JSON.parse(v); } catch { return null; } };
const score = v => (typeof v === 'number' && v >= 0 && v <= 1 ? Math.round(v * 100) : null);
const shortVal = v => text(v, 16).replace(/\u00a0/g, ' ');
function readResults(v) { const r = parse(v); return r && /^\d{4}-\d{2}-\d{2}$/.test(r.measured || '') ? r : null; }
// From a PageSpeed result (as trimmed by lib/checkups.js trimResult) to the few numbers a case study shows
export function cleanResults(lh, now = Date.now()) {
  const c = lh?.categories || {}, a = lh?.audits || {};
  const r = { measured: dayOf(now), performance: score(c.performance?.score), accessibility: score(c.accessibility?.score), bestPractices: score(c['best-practices']?.score), seo: score(c.seo?.score),
    load: shortVal(a['largest-contentful-paint']?.displayValue), firstPaint: shortVal(a['first-contentful-paint']?.displayValue) };
  return [r.performance, r.accessibility, r.seo].some(x => x != null) ? r : null;
}
export async function saveResults(db, id, lh, now = Date.now()) {
  const r = cleanResults(lh, now); if (!r) return { error: 'That test didn\u2019t come back with scores. Try again in a minute.' };
  const done = await db.prepare('UPDATE case_studies SET results = ? WHERE id = ?').bind(JSON.stringify(r), Math.round(Number(id)) || 0).run();
  return done.meta?.changes ? { ok: true, results: r } : { error: 'That case study is gone.' };
}
// Daily checks: { 'YYYY-MM-DD': 1 (up) or 0 (down) }, the last 90 days
function uptimeSummary(v) {
  const d = parse(v); if (!d || typeof d !== 'object') return null;
  const days = Object.keys(d).sort(); if (!days.length) return null;
  const up = days.filter(k => d[k] === 1).length;
  return { checks: days.length, up, since: days[0], percent: Math.floor((up / days.length) * 1000) / 10 };
}
// Once a day: check each published case study's site (and, with a PageSpeed key, re-measure one that's over 30 days old)
export async function caseChecks(env, now = Date.now()) {
  const db = env.ARCADE; await caseTables(db);
  const { checkTarget, serverCheck } = await import('./checkups.js');
  const rows = (await db.prepare("SELECT id, link, uptime, results FROM case_studies WHERE published = 1 AND link != ''").all()).results || [];
  const today = dayOf(now), downs = [];
  for (const c of rows.slice(0, 12)) {
    const url = checkTarget(c.link); if (!url) continue;
    const d = parse(c.uptime) || {}; if (d[today] !== undefined) continue;
    let up = 0;
    for (let i = 0; i < 2 && !up; i++) {  // a second try before calling it down
      try { const r = await fetch(url, { redirect: 'follow', signal: AbortSignal.timeout(10000), headers: { 'User-Agent': 'denizen-dismeigh.com case study check (once a day)' } }); up = r.status < 500 ? 1 : 0; r.body?.cancel?.(); } catch { up = 0; }
    }
    d[today] = up; if (!up) downs.push(c.id);
    const keep = Object.fromEntries(Object.entries(d).sort().slice(-90));
    await db.prepare('UPDATE case_studies SET uptime = ? WHERE id = ?').bind(JSON.stringify(keep), c.id).run();
  }
  if (env.PAGESPEED_KEY) {
    const old = rows.find(c => { const r = readResults(c.results); return !r || Date.parse(`${r.measured}T12:00:00Z`) < now - 30 * 86400000; });
    if (old) { const res = await serverCheck(env, old.link, 'case-remeasure').catch(() => null); if (res?.status === 200) await saveResults(db, old.id, res.body.lighthouseResult, now); }
  }
  return { checked: rows.length, downs };
}
export async function publicCases(db) {
  return { cases: ((await db.prepare('SELECT * FROM case_studies WHERE published = 1 ORDER BY sort DESC, at DESC LIMIT 12').all()).results || []).map(c => { const { jobId, published, ...rest } = shape(c); return rest; }) };
}
export async function caseBoard(db) {
  return { cases: ((await db.prepare('SELECT * FROM case_studies ORDER BY at DESC LIMIT 50').all()).results || []).map(shape) };
}
export async function changeCase(env, b) {
  const db = env.ARCADE, id = Math.round(Number(b?.id)) || 0;
  if (b?.action === 'save') {
    const title = text(b.title, 60); if (title.length < 2) return { error: 'Add a title (like the client or project name).' };
    const points = String(b.points ?? '').split('\n').map(l => text(l, 140)).filter(Boolean).slice(0, 6).join('\n');
    const row = { title, tag: text(b.tag, 60), summary: text(b.summary, 300), points, link: httpsUrl(b.link) };
    if (String(b.link ?? '').trim() && !row.link) return { error: 'The link should start with https://' };
    const jobId = Math.round(Number(b.jobId)) || null;
    // Review: only one the client approved for the site
    let review = null;
    if (b.useReview && jobId) {
      const r = await db.prepare("SELECT rating, text, name FROM reviews WHERE job_id = ? AND status = 'approved'").bind(jobId).first().catch(() => null);
      if (r) review = JSON.stringify({ rating: r.rating, text: String(r.text).slice(0, 400), name: String(r.name).slice(0, 40) });
    }
    // Picture: copied from the job's uploaded files (pictures only) to a public key
    let image = null;
    if (b.fileId && uploadsOn(env)) {
      const f = await readFile(env, b.fileId);
      const owns = f ? await db.prepare('SELECT job_id FROM job_files WHERE id = ?').bind(f.id).first() : null;
      if (!f || !owns || (jobId && owns.job_id !== jobId)) return { error: 'That picture is gone.' };
      if (!IMG.includes(f.type)) return { error: 'Pick a PNG, JPG, WEBP or GIF picture for the case study.' };
      const key = `public/cases/${[...crypto.getRandomValues(new Uint8Array(10))].map(x => x.toString(16).padStart(2, '0')).join('')}`;
      await env.UPLOADS.put(key, await new Response(f.body).arrayBuffer(), { httpMetadata: { contentType: f.type } });
      image = { key, type: f.type };
    }
    if (id) {
      const old = await db.prepare('SELECT image_key FROM case_studies WHERE id = ?').bind(id).first(); if (!old) return { error: 'That case study is gone.' };
      if (image && old.image_key) await env.UPLOADS?.delete(old.image_key).catch(() => {});
      await db.prepare(`UPDATE case_studies SET title = ?, tag = ?, summary = ?, points = ?, link = ?${image ? ', image_key = ?, image_type = ?' : ''}${b.useReview !== undefined ? ', review = ?' : ''} WHERE id = ?`)
        .bind(row.title, row.tag, row.summary, row.points, row.link, ...(image ? [image.key, image.type] : []), ...(b.useReview !== undefined ? [review] : []), id).run();
    } else {
      if (((await db.prepare('SELECT COUNT(*) AS c FROM case_studies').first())?.c || 0) >= 50) return { error: 'That’s 50 case studies. Remove some old ones first.' };
      await db.prepare('INSERT INTO case_studies (job_id, title, tag, summary, points, link, image_key, image_type, review, published, sort, at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, ?)')
        .bind(jobId, row.title, row.tag, row.summary, row.points, row.link, image?.key || null, image?.type || null, review, Date.now()).run();
    }
    return { ok: true };
  }
  if (b?.action === 'publish') { await db.prepare('UPDATE case_studies SET published = ?, sort = ? WHERE id = ?').bind(b.on ? 1 : 0, b.on ? Date.now() : 0, id).run(); return { ok: true }; }
  if (b?.action === 'delete') {
    await trashCase(db, id); return { ok: true };   // to the trash for 30 days; its picture goes when the trash empties
  }
  return { error: 'Unknown action.' };
}
export async function caseImage(env, id) {
  const c = await env.ARCADE.prepare('SELECT image_key, image_type FROM case_studies WHERE id = ? AND published = 1').bind(Math.round(Number(id)) || 0).first();
  if (!c?.image_key || !uploadsOn(env) || !IMG.includes(c.image_type)) return null;
  const obj = await env.UPLOADS.get(c.image_key);
  return obj ? { body: obj.body, type: c.image_type } : null;
}
