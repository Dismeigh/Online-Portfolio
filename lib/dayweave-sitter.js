// DayWeaver pet sitter link: while you're both away, a sitter (no account) opens one link and sees only the pets you
// chose, your care notes, the vet and how to reach you, and those pets' care tasks for today. They can tick tasks off
// and send photos (which arrive in your photos with a notification). Nothing else in DayWeaver is visible to them.
// The link's secret is stored only as a hash; it stops working the day after "until", when turned off, or when
// replaced. Every pet is supported (cats, dogs, birds, fish…), not just one.
import { json } from './dayweave.js';

const clean = s => String(s ?? '').replace(/[\u0000-\u001f\u007f<>]/g, ' ').replace(/\s+/g, ' ').trim();
const para = (s, n) => String(s ?? '').replace(/[\u0000-\u0008\u000b-\u001f\u007f<>]/g, '').trim().slice(0, n);
const okDate = s => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s + 'T00:00:00Z'));
const addDays = (iso, n) => new Date(Date.parse(iso + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10);
const b64u = bytes => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const sha = async s => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(s))))].map(b => b.toString(16).padStart(2, '0')).join('');
const newId = () => [...crypto.getRandomValues(new Uint8Array(12))].map(x => x.toString(16).padStart(2, '0')).join('');
const MAX_PHOTOS = 40;
async function spend(db, max) {
  const k = 'dw:sitter:' + new Date().toISOString().slice(0, 10);
  await db.prepare("INSERT INTO site_settings (key, value) VALUES (?, '1') ON CONFLICT(key) DO UPDATE SET value = CAST(CAST(value AS INTEGER) + 1 AS TEXT)").bind(k).run();
  return Number((await db.prepare('SELECT value FROM site_settings WHERE key = ?').bind(k).first())?.value || 0) <= max;
}
const rows = async (db, kind) => (await db.prepare('SELECT * FROM dw_items WHERE deleted = 0 AND kind = ?').bind(kind).all()).results.map(r => { try { return { row: r, d: JSON.parse(r.data) }; } catch { return null; } }).filter(Boolean);
async function bumpKind(db, k) { const { bumpKind: b } = await import('./dayweave-data.js'); return b(db, k); }

// ---------- members: make, replace or turn off a link ----------
export async function sitterLink(env, me, b) {
  const db = env.ARCADE, { hhToday } = await import('./dayweave-data.js'), today = await hhToday(db);
  if (b?.off) {
    const r = await db.prepare("UPDATE dw_items SET deleted = ?, version = version + 1 WHERE id = ? AND kind = 'sitter' AND deleted = 0").bind(Date.now(), String(b.id || '')).run();
    if (r.meta?.changes) await bumpKind(db, 'sitter'); return json({ ok: true });
  }
  const pets = (await rows(db, 'pet')).map(x => x.row.id), chosen = (Array.isArray(b?.pets) ? b.pets : []).map(String).filter(id => pets.includes(id));
  if (!chosen.length) return json({ error: 'Pick at least one pet.' }, 400);
  const from = String(b?.from || today), to = String(b?.to || '');
  if (!okDate(from) || !okDate(to) || to < from) return json({ error: 'Pick the days you’ll be away.' }, 400);
  if (to < today || to > addDays(today, 60)) return json({ error: 'The trip needs to end within the next 60 days.' }, 400);
  const token = b64u(crypto.getRandomValues(new Uint8Array(24))), t = Date.now();
  const data = { tok: await sha(token), requestPhoto:b.requestPhoto===true, requestNote:b.requestNote===true, from, to, pets: chosen, note: para(b?.note, 2000), vet: para(b?.vet, 300), contact: para(b?.contact, 300), by: me.id, created: t, photos: 0, log: [] };
  let id = String(b?.id || '');
  const old = id && (await db.prepare("SELECT * FROM dw_items WHERE id = ? AND kind = 'sitter' AND deleted = 0").bind(id).first());
  if (old) { const d = JSON.parse(old.data); Object.assign(data, { photos: d.photos || 0, log: d.log || [], by: d.by }); await db.prepare('UPDATE dw_items SET data = ?, date = ?, version = version + 1, updated = ?, updated_by = ? WHERE id = ?').bind(JSON.stringify(data), to, t, me.id, id).run(); }
  else { id = newId(); await db.prepare('INSERT INTO dw_items (id, kind, owner, date, data, version, created, updated, updated_by) VALUES (?, ?, ?, ?, ?, 1, ?, ?, ?)').bind(id, 'sitter', me.id, to, JSON.stringify(data), t, t, me.id).run(); }
  await bumpKind(db, 'sitter');
  return json({ ok: true, id, url: `/dayweave/sitter/#${token}`, to });
}
// What members see of a link: everything but the secret
export function sitterForViewer(rec) { const out = { ...rec }; delete out.tok; return out; }

// ---------- the sitter's side (no account) ----------
const bad = () => json({ error: 'This link has ended or was turned off. Ask for a new one.' }, 404);
async function findLink(db, t) {
  if (!/^[A-Za-z0-9_-]{30,40}$/.test(String(t || ''))) return null;
  const h = await sha(t), { hhToday } = await import('./dayweave-data.js'), today = await hhToday(db);
  for (const x of await rows(db, 'sitter')) if (x.d.tok === h && today <= addDays(x.d.to, 1)) return { ...x, today };
  return null;
}
function taskView(t, today) {
  const last = (t.d.history || []).at(-1), doneToday = !!(last && last.day === today) || (t.d.done && t.d.rule?.freq === 'none');
  return { id: t.row.id, title: t.d.title, petId: t.d.petId, notes: t.d.notes || '', time: t.d.time || '', due: t.d.due || '', done: doneToday, doneBy: doneToday && last ? (last.sitter || 'you') : '', doneAt: doneToday && last ? last.at : 0 };
}
async function view(db, x) {
  const { todayMeals, lastFeedFor } = await import('./dayweave-pets.js'), users = (await db.prepare('SELECT id, name FROM dw_users').all()).results;
  const who = f => f ? { at: f.at, who: f.sitter || (users.find(u => u.id === f.by) || {}).name || '' } : null;
  const photoOk = async id => !!(id && await db.prepare("SELECT 1 FROM dw_items WHERE id = ? AND kind = 'photo' AND deleted = 0").bind(id).first());
  const pets = [];
  for (const p of (await rows(db, 'pet')).filter(p => x.d.pets.includes(p.row.id))) pets.push({ id: p.row.id, name: p.d.name, species: p.d.species || '', breed: p.d.breed || '', notes: p.d.notes || '',
    looks: p.d.looks || '', food: p.d.food || '', vetName: p.d.vetName || '', vetPhone: p.d.vetPhone || '', photo: await photoOk(p.d.photo),
    meals: todayMeals(p.d, x.today).map(m => ({ time: m.time, fed: who(m.fed) })), recent: (p.d.feedTimes || []).length ? null : who(lastFeedFor(p.d, null, Date.now())) });
  const tasks = (await rows(db, 'task')).filter(t => t.d.petId && x.d.pets.includes(t.d.petId) && ((t.d.due && t.d.due <= x.today && !(t.d.done && t.d.rule?.freq === 'none')) || ((t.d.history || []).at(-1)?.day === x.today))).map(t => taskView(t, x.today));
  const owners = users.map(u => u.name).join(' & '), checkin = (x.d.checkins || []).find(c => c.day === x.today) || null;
  const {localNow}=await import('./dayweave-notify.js');
  const zone=(await db.prepare("SELECT v FROM dw_household WHERE k='timezone'").first())?.v||'America/New_York';
  return json({ ok: true, minute:localNow(zone).min, requestPhoto:!!x.d.requestPhoto, requestNote:!!x.d.requestNote, photoToday:(x.d.log||[]).some(r=>r.photo&&localNow(zone,r.at).iso===x.today), owners, from: x.d.from, to: x.d.to, note: x.d.note, vet: x.d.vet, contact: x.d.contact, pets, tasks, photos: x.d.photos || 0, maxPhotos: MAX_PHOTOS, today: x.today, checkin: checkin && { name: checkin.name, note: checkin.note, at: checkin.at } });
}
export async function sitterView(env, b) { const db = env.ARCADE, x = await findLink(db, b?.t); return x ? view(db, x) : bad(); }
async function note(env, x, title, body, k, act = 'openSitter', arg = '') {
  const { notify } = await import('./dayweave-notify.js');
  for (const u of (await env.ARCADE.prepare('SELECT id FROM dw_users').all()).results) await notify(env, u.id, { cat: 'pets', title, body, act, arg, k }).catch(() => {});
}
async function logIt(db, x, what) { const d = JSON.parse((await db.prepare('SELECT data FROM dw_items WHERE id = ?').bind(x.row.id).first()).data); d.log = [...(d.log || []).slice(-49), { at: Date.now(), ...what }]; await db.prepare('UPDATE dw_items SET data = ?, version = version + 1, updated = ? WHERE id = ?').bind(JSON.stringify(d), Date.now(), x.row.id).run(); await bumpKind(db, 'sitter'); return d; }
const sitterName = n => clean(n).replace(/[^\p{L}\p{N} .'-]/gu, '').slice(0, 20).trim();
export async function sitterDone(env, b) {
  const db = env.ARCADE; if (!(await spend(db, 2000))) return json({ error: 'Try again later.' }, 429);
  const x = await findLink(db, b?.t); if (!x) return bad();
  const name = sitterName(b?.name); if (!name) return json({ error: 'Type your first name.' }, 400);
  const { getRow, putRow } = await import('./dayweave-data.js');
  const t = await getRow(db, b?.task, 'task'); if (!t || !t.d.petId || !x.d.pets.includes(t.d.petId)) return json({ error: 'That task isn’t part of this link.' }, 404);
  if (taskView(t, x.today).done) return view(db, x);
  const d = t.d; d.history = [...(d.history || []).slice(-49), { by: x.d.by, sitter: name, at: Date.now(), day: x.today, due: d.due, who: d.who }];
  if (!d.rule || d.rule.freq === 'none') { d.done = true; d.doneAt = Date.now(); }
  else { const { nextDue } = await import('./dayweave-data.js'); d.due = nextDue(d.rule, d.due && d.due > x.today ? d.due : x.today); d.subtasks = (d.subtasks || []).map(s => ({ ...s, done: false })); }
  await putRow(db, x.d.by, t.row, d, d.due);
  const pet = (await getRow(db, d.petId, 'pet'))?.d?.name || 'your pet';
  await logIt(db, x, { who: name, what: `${d.title} (${pet})` });
  await note(env, x, `🐾 ${name}: ${d.title}`, `${pet} · done ${new Date().toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: 'America/New_York' })}`, `sitterdone:${t.row.id}:${x.today}`);
  return view(db, await findLink(db, b.t));
}
// multipart: t, name, pet, full, thumb (made and cleaned on the sitter's phone, like your own photos)
export async function sitterPhoto(env, request) {
  const db = env.ARCADE; if (!(await spend(db, 2000))) return json({ error: 'Try again later.' }, 429);
  const { PHOTO_MAX, THUMB_MAX, storePhoto, getRow } = await import('./dayweave-data.js');
  if (Number(request.headers.get('Content-Length') || 0) > PHOTO_MAX + THUMB_MAX + 20000) return json({ error: 'That photo is too big.' }, 413);
  const f = await request.formData().catch(() => null); if (!f) return json({ error: 'Bad request.' }, 400);
  const x = await findLink(db, f.get('t')); if (!x) return bad();
  const name = sitterName(f.get('name')); if (!name) return json({ error: 'Type your first name.' }, 400);
  if ((x.d.photos || 0) >= MAX_PHOTOS) return json({ error: 'That’s the most photos for this link — thank you!' }, 400);
  const petId = String(f.get('pet') || ''), pet = x.d.pets.includes(petId) ? (await getRow(db, petId, 'pet'))?.d?.name : '';
  const res = await storePhoto(env, x.d.by, f, { caption: `${pet ? pet + ' · ' : ''}from ${name} (sitter)`, from: name });
  if (res.status !== 200) return res;
  const item = (await res.clone().json()).item;
  const d = await logIt(db, x, { who: name, what: `sent a photo${pet ? ' of ' + pet : ''}`, photo: item.id });
  d.photos = (d.photos || 0) + 1; await db.prepare('UPDATE dw_items SET data = ? WHERE id = ?').bind(JSON.stringify(d), x.row.id).run();
  await note(env, x, `📸 ${name} sent a photo${pet ? ' of ' + pet : ''}`, 'Tap to see it.', `sitterphoto:${item.id}`, 'photoOpen', item.id);
  return json({ ok: true, photos: d.photos });
}

// "Fed": the sitter can't feed twice by accident either; you both get told when they do
export async function sitterFed(env, b) {
  const db = env.ARCADE; if (!(await spend(db, 2000))) return json({ error: 'Try again later.' }, 429);
  const x = await findLink(db, b?.t); if (!x) return bad();
  const name = sitterName(b?.name); if (!name) return json({ error: 'Type your first name.' }, 400);
  if (!x.d.pets.includes(String(b?.pet || ''))) return json({ error: 'That pet isn’t part of this link.' }, 404);
  const { recordFeed } = await import('./dayweave-pets.js'), res = await recordFeed(env, b.pet, { by: x.d.by, sitter: name }, b?.force === true);
  if (res.error) return res.error;
  if (res.already) { const u = res.already.sitter || ((await db.prepare('SELECT name FROM dw_users WHERE id = ?').bind(res.already.by).first()) || {}).name || ''; return json({ already: { at: res.already.at, who: u }, time: res.slot?.time || '' }, 409); }
  await logIt(db, x, { who: name, what: `fed ${res.pet.name}` });
  await note(env, x, `🍽️ ${name} fed ${res.pet.name}`, new Date().toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: 'America/New_York' }), `sitterfed:${b.pet}:${res.slot?.key || Date.now()}`, 'petOpen', b.pet);
  return view(db, await findLink(db, b.t));
}
// "All good today": one check-in a day (sending again updates it), with a short note
export async function sitterCheckin(env, b) {
  const db = env.ARCADE; if (!(await spend(db, 2000))) return json({ error: 'Try again later.' }, 429);
  const x = await findLink(db, b?.t); if (!x) return bad();
  const name = sitterName(b?.name); if (!name) return json({ error: 'Type your first name.' }, 400);
  const msg = para(b?.note, 300), d = JSON.parse((await db.prepare('SELECT data FROM dw_items WHERE id = ?').bind(x.row.id).first()).data);
  const again = (d.checkins || []).some(c => c.day === x.today);
  d.checkins = [...(d.checkins || []).filter(c => c.day !== x.today).slice(-60), { day: x.today, name, note: msg, at: Date.now() }];
  d.log = [...(d.log || []).slice(-49), { at: Date.now(), who: name, what: `checked in: all good${msg ? ' — ' + msg : ''}` }];
  await db.prepare('UPDATE dw_items SET data = ?, version = version + 1, updated = ? WHERE id = ?').bind(JSON.stringify(d), Date.now(), x.row.id).run(); await bumpKind(db, 'sitter');
  await note(env, x, `✅ ${name}: all good today${again ? ' (update)' : ''}`, msg || 'Everyone’s doing fine.', `sittercheck:${x.row.id}:${x.today}:${Date.now()}`);
  return view(db, await findLink(db, b.t));
}
// a pet's profile photo, only for pets on the link (fetched by the sitter page and shown from memory)
export async function sitterPetPhoto(env, b) {
  const db = env.ARCADE; if (!(await spend(db, 2000))) return json({ error: 'Try again later.' }, 429);
  const x = await findLink(db, b?.t); if (!x) return bad();
  if (!x.d.pets.includes(String(b?.pet || ''))) return json({ error: 'Not found.' }, 404);
  const { getRow } = await import('./dayweave-data.js'), p = await getRow(db, b.pet, 'pet'), ph = p?.d?.photo && await getRow(db, p.d.photo, 'photo');
  const obj = ph && env.UPLOADS ? await env.UPLOADS.get(ph.d.tkey) : null; if (!obj) return json({ error: 'Not found.' }, 404);
  return new Response(obj.body, { headers: { 'Content-Type': ph.d.type === 'image/jpeg' ? 'image/jpeg' : 'image/webp', 'Cache-Control': 'no-store' } });
}
