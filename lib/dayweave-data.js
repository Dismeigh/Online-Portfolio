// DayWeave data (Phase 2): work shifts, calendar events, meals, recipes, meal suggestions and grocery items.
// One table, dw_items: each row is a record of one kind with its fields as validated JSON. Every kind has a strict
// field list (anything else is dropped), owner rules, and a version number: a save must name the version it was
// based on, so one person's edit never silently overwrites the other's (409 with the current record instead).
// Deletes are soft (kept 30 days for "Recently deleted"). dw_changes is a running counter the app polls so both
// phones see each other's changes within seconds.
//
// Work shifts have NO recurrence: one row per dated shift, and the validator refuses any repeat fields.
// Private calendar events: the other member only ever gets { date, start, end, busy: true } — never the title,
// notes or location (enforced here, on the server).
import { json } from './dayweave.js';

const ISO = /^\d{4}-\d{2}-\d{2}$/, HM = /^([01]\d|2[0-3]):[0-5]\d$/, ID = /^[A-Za-z0-9_-]{8,40}$/;
const line = (v, max) => String(v ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
const text = (v, max) => String(v ?? '').replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '').trim().slice(0, max);
const okDate = d => ISO.test(d) && !isNaN(Date.parse(d + 'T12:00:00Z'));
const num = (v, min, max) => { if (v === null || v === undefined || v === '') return null; const n = Number(v); return Number.isFinite(n) && n >= min && n <= max ? Math.round(n * 100) / 100 : null; };
const pick = (v, list, dflt) => list.includes(v) ? v : dflt;
const MAX_PER_KIND = 6000;
export const WORK = ['scheduled', 'completed', 'cancelled'], OFF = ['off', 'pto', 'sick', 'vacation'];
const SLOTS = ['breakfast', 'lunch', 'dinner'], MEAL_KINDS = ['homemade', 'quick', 'leftovers', 'takeout', 'out', 'custom'];
export const GROCERY_CATS = ['produce', 'meat', 'dairy', 'frozen', 'bakery', 'pantry', 'beverages', 'household', 'pet', 'personal', 'other'];
const EVENT_CATS = ['personal', 'shared', 'appointment', 'birthday', 'anniversary', 'custom'];

export async function dataTables(db) {
  await db.batch([
    db.prepare("CREATE TABLE IF NOT EXISTS dw_items (id TEXT PRIMARY KEY, kind TEXT NOT NULL, owner TEXT NOT NULL, date TEXT NOT NULL DEFAULT '', data TEXT NOT NULL, version INTEGER NOT NULL DEFAULT 1, created INTEGER NOT NULL, updated INTEGER NOT NULL, updated_by TEXT NOT NULL DEFAULT '', deleted INTEGER NOT NULL DEFAULT 0)"),
    db.prepare('CREATE INDEX IF NOT EXISTS dw_items_kind_date ON dw_items (kind, date)'),
    db.prepare('CREATE TABLE IF NOT EXISTS dw_changes (seq INTEGER PRIMARY KEY AUTOINCREMENT, kind TEXT NOT NULL, at INTEGER NOT NULL)'),
  ]);
}

// ---------- validators: (input, me, partnerId, existing) -> { data, date } or { error } ----------
const V = {
  shift(b) {
    if ('repeat' in b || 'recurrence' in b || 'rrule' in b || 'weekly' in b || 'every' in b) return { error: 'Work shifts never repeat. Add each date on its own (bulk entry can fill a whole week).' };
    const date = String(b.date || ''); if (!okDate(date)) return { error: 'Pick a date.' };
    const status = pick(b.status, [...WORK, ...OFF], 'scheduled');
    let start = '', end = '';
    if (WORK.includes(status)) { start = String(b.start || ''); end = String(b.end || ''); if (!HM.test(start) || !HM.test(end)) return { error: 'Add start and end times.' }; if (start === end) return { error: 'Start and end can’t be the same.' }; }
    return { date, data: { date, start, end, status, overnight: !!(start && end <= start), workplace: line(b.workplace, 40), notes: text(b.notes, 200) } };
  },
  event(b) {
    const date = String(b.date || ''); if (!okDate(date)) return { error: 'Pick a date.' };
    const allDay = !!b.allDay; let start = '', end = '';
    if (!allDay) { start = String(b.start || ''); end = String(b.end || ''); if (!HM.test(start) || !HM.test(end)) return { error: 'Add start and end times, or make it all day.' }; }
    const title = line(b.title, 80); if (!title) return { error: 'Give it a title.' };
    return { date, data: { date, start, end, allDay, title, notes: text(b.notes, 300), location: line(b.location, 80), category: pick(b.category, EVENT_CATS, 'personal'), visibility: b.visibility === 'private' ? 'private' : 'shared', blocks: b.blocks !== false } };
  },
  meal(b, me, partner) {
    const date = String(b.date || ''); if (!okDate(date)) return { error: 'Pick a date.' };
    const name = line(b.name, 60); if (!name) return { error: 'Name the meal.' };
    const people = [me, partner].filter(Boolean), who = Array.isArray(b.who) ? b.who.filter(x => people.includes(x)) : people;
    return { date, data: { date, slot: pick(b.slot, SLOTS, 'dinner'), name, kind: pick(b.kind, MEAL_KINDS, 'homemade'), recipeId: ID.test(String(b.recipeId || '')) ? b.recipeId : '', who: who.length ? [...new Set(who)] : people, cook: people.includes(b.cook) ? b.cook : '', servings: num(b.servings, 1, 50), notes: text(b.notes, 300), done: !!b.done } };
  },
  recipe(b, me, partner, old) {
    const name = line(b.name, 60); if (!name) return { error: 'Name the recipe.' };
    const ingredients = (Array.isArray(b.ingredients) ? b.ingredients : []).slice(0, 60).map(i => ({ qty: num(i?.qty, 0, 10000), unit: line(i?.unit, 14).toLowerCase(), name: line(i?.name, 50) })).filter(i => i.name);
    const steps = (Array.isArray(b.steps) ? b.steps : []).slice(0, 40).map(s => text(s, 400)).filter(Boolean);
    let url = ''; try { const u = new URL(String(b.sourceUrl || '')); if (u.protocol === 'https:') url = u.href.slice(0, 300); } catch {}
    const favs = Array.isArray(old?.favs) ? old.favs : [];  // favorites are personal and only change through "fav"
    return { date: '', data: { name, description: text(b.description, 300), servings: num(b.servings, 1, 50), prep: num(b.prep, 0, 1440), cook: num(b.cook, 0, 1440), cuisine: line(b.cuisine, 30), slots: (Array.isArray(b.slots) ? b.slots : []).filter(s => SLOTS.includes(s)), tags: (Array.isArray(b.tags) ? b.tags : []).slice(0, 10).map(t => line(t, 20).toLowerCase()).filter(Boolean), sourceUrl: url, ingredients, steps, notes: text(b.notes, 500), favs } };
  },
  idea(b, me, partner, old) {
    const name = line(b.name, 60); if (!name) return { error: 'Name the meal.' };
    const week = String(b.week || ''); if (!okDate(week)) return { error: 'Bad week.' };
    return { date: week, data: { name, recipeId: ID.test(String(b.recipeId || '')) ? b.recipeId : '', slot: pick(b.slot, SLOTS, 'dinner'), week, votes: old?.votes || {}, status: old?.status === 'scheduled' ? 'scheduled' : 'open' } };
  },
  gitem(b, me, partner) {
    const name = line(b.name, 50); if (!name) return { error: 'Name the item.' };
    const people = [me, partner].filter(Boolean), done = !!b.done;
    return { date: '', data: { list: line(b.list || 'main', 20) || 'main', name, qty: num(b.qty, 0, 10000), unit: line(b.unit, 14).toLowerCase(), category: pick(b.category, GROCERY_CATS, 'other'), priority: b.priority === 'high' ? 'high' : 'normal', store: line(b.store, 30), notes: text(b.notes, 200), assigned: people.includes(b.assigned) ? b.assigned : '', done, doneBy: done ? (people.includes(b.doneBy) ? b.doneBy : me) : '', source: b.source === 'recipe' ? 'recipe' : 'manual', refs: (Array.isArray(b.refs) ? b.refs : []).filter(r => ID.test(String(r))).slice(0, 20) } };
  },
};

// ---------- Phase 3 kinds ----------
const RECUR = ['none', 'daily', 'weekly', 'monthly'];
const okRule = r => { r = r && typeof r === 'object' ? r : {}; const freq = pick(r.freq, RECUR, 'none'); return { freq, every: Math.max(1, Math.min(52, Math.round(Number(r.every) || 1))), days: freq === 'weekly' ? [...new Set((Array.isArray(r.days) ? r.days : []).map(Number).filter(d => d >= 0 && d <= 6))] : [] }; };
const ASSIGN = ['me', 'partner', 'either', 'both', 'rotate'];
const smallId = v => /^[A-Za-z0-9_-]{4,24}$/.test(String(v || '')) ? String(v) : Math.random().toString(36).slice(2, 10);
Object.assign(V, {
  // chores, pet care and other household tasks (recurrence lives here; work shifts never get it)
  task(b, me, partner, old) {
    const title = line(b.title, 80); if (!title) return { error: 'Name the task.' };
    const due = String(b.due || ''); if (due && !okDate(due)) return { error: 'Bad due date.' };
    const people = [me, partner].filter(Boolean);
    let assign = pick(b.assign, ASSIGN, 'either'); let who = people.includes(b.who) ? b.who : (assign === 'me' ? me : assign === 'partner' ? partner : '');
    if (assign === 'me' || assign === 'partner') assign = 'person';
    if (assign === 'rotate' && !who) who = me;
    return { date: due, data: { title, notes: text(b.notes, 400), category: pick(b.category, ['home', 'kitchen', 'laundry', 'outdoor', 'errand', 'pet', 'vehicle', 'other'], 'home'), petId: ID.test(String(b.petId || '')) ? b.petId : '', vehicleId: ID.test(String(b.vehicleId || '')) ? b.vehicleId : '', assign, who: who || '', due, time: HM.test(String(b.time || '')) ? b.time : '', priority: b.priority === 'high' ? 'high' : 'normal', rule: okRule(b.rule),
      subtasks: (Array.isArray(b.subtasks) ? b.subtasks : []).slice(0, 20).map(x => ({ id: smallId(x?.id), t: line(x?.t, 80), done: !!x?.done })).filter(x => x.t), history: old?.history || [], done: old?.done || false, doneAt: old?.doneAt || 0 } };
  },
  routine(b, me, partner, old) {
    const name = line(b.name, 60); if (!name) return { error: 'Name the routine.' };
    const people = [me, partner].filter(Boolean);
    return { date: '', data: { name, description: text(b.description, 300), steps: (Array.isArray(b.steps) ? b.steps : []).slice(0, 30).map(x => ({ id: smallId(x?.id), t: line(x?.t, 80) })).filter(x => x.t), who: people.includes(b.who) ? b.who : '', rule: okRule(b.rule || { freq: 'daily' }), time: HM.test(String(b.time || '')) ? b.time : '', progress: old?.progress || {} } };
  },
  inv(b, me, partner, old) {
    const name = line(b.name, 50); if (!name) return { error: 'Name the item.' };
    const exp = String(b.expires || ''); if (exp && !okDate(exp)) return { error: 'Bad expiration date.' };
    const qty = num(b.qty, 0, 100000) ?? 0, hist = Array.isArray(old?.history) ? old.history.slice(-19) : [];
    if (!old || old.qty !== qty) hist.push({ by: me, at: Date.now(), from: old ? old.qty : null, to: qty });
    return { date: exp, data: { name, qty, unit: line(b.unit, 14).toLowerCase(), area: b.area === 'home' ? 'home' : 'pantry', location: line(b.location, 30) || 'Pantry', expires: exp, min: num(b.min, 0, 100000), category: line(b.category, 30), notes: text(b.notes, 200), history: hist } };
  },
  note(b, me, partner, old) {
    const title = line(b.title, 80), body = text(b.body, 5000);
    const checklist = (Array.isArray(b.checklist) ? b.checklist : []).slice(0, 60).map(x => ({ id: smallId(x?.id), t: line(x?.t, 120), done: !!x?.done })).filter(x => x.t);
    if (!title && !body && !checklist.length) return { error: 'The note is empty.' };
    const vis = pick(b.visibility, ['shared', 'private', 'surprise'], 'shared'), reveal = String(b.revealOn || '');
    if (reveal && !okDate(reveal)) return { error: 'Bad reveal date.' };
    return { date: '', data: { title, body, checklist, category: line(b.category, 30), color: pick(b.color, ['default', 'blue', 'lavender', 'sage', 'rose', 'sand'], 'default'), visibility: vis, revealOn: vis === 'surprise' ? reveal : '', autoReveal: vis === 'surprise' && !!b.autoReveal && !!reveal, revealed: vis === 'surprise' ? !!old?.revealed && !!b.revealed : false, archived: !!b.archived, pins: old?.pins || [] } };
  },
  pet(b, me, partner, old) {
    const name = line(b.name, 40); if (!name) return { error: 'Add the pet’s name.' };
    const bd = String(b.birthday || ''); if (bd && !okDate(bd)) return { error: 'Bad date.' };
    const weights = (Array.isArray(b.weights) ? b.weights : []).slice(-60).map(w => ({ date: okDate(String(w?.date || '')) ? w.date : '', lbs: num(w?.lbs, 0, 500) })).filter(w => w.date && w.lbs != null);
    const vet = (Array.isArray(b.vet) ? b.vet : []).slice(-40).map(v => ({ id: smallId(v?.id), date: okDate(String(v?.date || '')) ? v.date : '', what: line(v?.what, 80), notes: text(v?.notes, 300) })).filter(v => v.date && v.what);
    return { date: '', data: { name, species: line(b.species, 30), breed: line(b.breed, 40), birthday: bd, notes: text(b.notes, 600), weights, vet } };
  },
  vehicle(b, me, partner) {
    const people = [me, partner].filter(Boolean);
    const nick = line(b.nickname, 40), make = line(b.make, 30), model = line(b.model, 30); if (!nick && !make && !model) return { error: 'Add a nickname or make and model.' };
    const dates = {}; for (const k of ['inspection', 'registration', 'insurance']) { const d = String(b[k] || ''); if (d && !okDate(d)) return { error: 'Bad date.' }; dates[k] = d; }
    const rules = (Array.isArray(b.rules) ? b.rules : []).slice(0, 20).map(r => ({ id: smallId(r?.id), name: line(r?.name, 50), miles: num(r?.miles, 0, 200000), months: num(r?.months, 0, 120), lastMiles: num(r?.lastMiles, 0, 2000000), lastDate: okDate(String(r?.lastDate || '')) ? r.lastDate : '' })).filter(r => r.name && (r.miles || r.months));
    const records = (Array.isArray(b.records) ? b.records : []).slice(-200).map(r => ({ id: smallId(r?.id), date: okDate(String(r?.date || '')) ? r.date : '', miles: num(r?.miles, 0, 2000000), type: pick(r?.type, ['service', 'repair', 'mod', 'inspection'], 'service'), title: line(r?.title, 80), notes: text(r?.notes, 400) })).filter(r => r.date && r.title);
    return { date: '', data: { year: num(b.year, 1900, 2100), make, model, trim: line(b.trim, 30), nickname: nick, owner: people.includes(b.owner) ? b.owner : '', mileage: num(b.mileage, 0, 2000000), mileageAt: okDate(String(b.mileageAt || '')) ? b.mileageAt : '', notes: text(b.notes, 600), ...dates, rules, records } };
  },
  trip(b, me) {  // a finished shopping run
    const items = (Array.isArray(b.items) ? b.items : []).slice(0, 150).map(x => line(x, 50)).filter(Boolean);
    return { date: String(b.date || '').match(ISO) ? b.date : new Date().toISOString().slice(0, 10), data: { date: okDate(String(b.date || '')) ? b.date : new Date().toISOString().slice(0, 10), items, by: me } };
  },
});
const OWNER_ONLY = new Set(['shift', 'event', 'note']);  // only the person they belong to can change them (shared notes: see below)
export const KINDS = Object.keys(V);

const parse = r => { let d = {}; try { d = JSON.parse(r.data); } catch {} return { id: r.id, kind: r.kind, owner: r.owner, version: r.version, updated: r.updated, updatedBy: r.updated_by, ...d }; };
// What the other member may see of a record
function forViewer(rec, me) {
  if (rec.kind === 'note' && rec.owner !== me && rec.visibility !== 'shared' && !(rec.visibility === 'surprise' && (rec.revealed || (rec.autoReveal && rec.revealOn && rec.revealOn <= new Date().toISOString().slice(0, 10))))) return null;
  if (rec.kind === 'event' && rec.visibility === 'private' && rec.owner !== me) return { id: rec.id, kind: 'event', owner: rec.owner, date: rec.date, start: rec.start, end: rec.end, allDay: rec.allDay, busy: true, visibility: 'private', blocks: rec.blocks, version: rec.version };
  return rec;
}
async function partnerOf(db, me) { return (await db.prepare('SELECT id FROM dw_users WHERE id != ? LIMIT 1').bind(me).first())?.id || ''; }
async function bump(db, kind) { await db.prepare('INSERT INTO dw_changes (kind, at) VALUES (?, ?)').bind(kind, Date.now()).run(); }

export async function readData(env, me, q) {
  const db = env.ARCADE; await dataTables(db);
  const kinds = String(q.get('kinds') || '').split(',').filter(k => KINDS.includes(k));
  const from = okDate(q.get('from') || '') ? q.get('from') : '0000-01-01', to = okDate(q.get('to') || '') ? q.get('to') : '9999-12-31';
  const out = {};
  for (const k of kinds) {
    const dated = ['shift', 'event', 'meal'].includes(k);  // the rest load whole
    const rows = dated
      ? (await db.prepare('SELECT * FROM dw_items WHERE kind = ? AND deleted = 0 AND date >= ? AND date <= ? ORDER BY date LIMIT 3000').bind(k, from, to).all()).results
      : (await db.prepare('SELECT * FROM dw_items WHERE kind = ? AND deleted = 0 ORDER BY updated DESC LIMIT 3000').bind(k).all()).results;
    out[k] = rows.map(parse).map(r => forViewer(r, me.id)).filter(Boolean);
  }
  const seq = (await db.prepare('SELECT MAX(seq) AS s FROM dw_changes').first())?.s || 0;
  return json({ ...out, seq });
}
export async function sync(env, q) {
  const db = env.ARCADE; await dataTables(db);
  const since = Math.max(0, Number(q.get('since')) || 0);
  const rows = (await db.prepare('SELECT seq, kind FROM dw_changes WHERE seq > ? ORDER BY seq LIMIT 500').bind(since).all()).results;
  const seq = rows.length ? rows[rows.length - 1].seq : Math.max(since, (await db.prepare('SELECT MAX(seq) AS s FROM dw_changes').first())?.s || 0);
  return json({ seq, kinds: [...new Set(rows.map(r => r.kind))] });
}

// Create or update one record. b = { kind, item: { id?, version?, ...fields } }
export async function saveItem(env, me, b) {
  const db = env.ARCADE; await dataTables(db);
  const kind = String(b?.kind || ''), item = b?.item && typeof b.item === 'object' && !Array.isArray(b.item) ? b.item : null;
  if (!V[kind] || !item) return json({ error: 'Bad request.' }, 400);
  const partner = await partnerOf(db, me.id), now = Date.now();
  let old = null;
  if (item.id !== undefined) {
    if (!ID.test(String(item.id))) return json({ error: 'Bad request.' }, 400);
    const row = await db.prepare('SELECT * FROM dw_items WHERE id = ?').bind(item.id).first();
    if (row) {
      if (row.kind !== kind) return json({ error: 'Bad request.' }, 400);
      old = parse(row);
      if (kind === 'note' && row.owner !== me.id) { if (!forViewer(old, me.id)) return json({ error: 'Not found.' }, 404); if (old.visibility !== 'shared' || (item.visibility && item.visibility !== 'shared')) return json({ error: 'Only the person who wrote it can change that.' }, 403); }
      else if (OWNER_ONLY.has(kind) && row.owner !== me.id) return json({ error: 'Only the person it belongs to can change that.' }, 403);
      if (row.deleted) return json({ error: 'That was deleted.', gone: true }, 409);
      if (Number(item.version) !== row.version) return json({ error: 'Your partner changed this a moment ago, so here’s the latest version.', conflict: true, current: forViewer(old, me.id) }, 409);
    }
  }
  const v = V[kind](item, me.id, partner, old); if (v.error) return json({ error: v.error }, 400);
  if (old) {
    const r = await db.prepare('UPDATE dw_items SET data = ?, date = ?, version = version + 1, updated = ?, updated_by = ? WHERE id = ? AND version = ?').bind(JSON.stringify(v.data), v.date, now, me.id, old.id, old.version).run();
    if (!r.meta?.changes) return json({ error: 'Your partner changed this a moment ago. Try again.', conflict: true }, 409);
  } else {
    if ((await db.prepare('SELECT COUNT(*) AS n FROM dw_items WHERE kind = ? AND deleted = 0').bind(kind).first()).n >= MAX_PER_KIND) return json({ error: 'That list is full.' }, 413);
    const id = ID.test(String(item.id || '')) ? item.id : crypto.randomUUID().replace(/-/g, '').slice(0, 24);
    await db.prepare('INSERT INTO dw_items (id, kind, owner, date, data, version, created, updated, updated_by) VALUES (?, ?, ?, ?, ?, 1, ?, ?, ?)').bind(id, kind, me.id, v.date, JSON.stringify(v.data), now, now, me.id).run();
    item.id = id;
  }
  await bump(db, kind);
  const row = await db.prepare('SELECT * FROM dw_items WHERE id = ?').bind(item.id).first();
  return json({ ok: true, item: forViewer(parse(row), me.id) });
}

export async function removeItem(env, me, b) {
  const db = env.ARCADE; await dataTables(db);
  const row = await db.prepare('SELECT * FROM dw_items WHERE id = ? AND deleted = 0').bind(String(b?.id || '')).first();
  if (!row) return json({ ok: true });
  if (row.kind === 'note' && row.owner !== me.id) { const n = parse(row); if (!forViewer(n, me.id)) return json({ ok: true }); if (n.visibility !== 'shared') return json({ error: 'Only the person who wrote it can delete that.' }, 403); }
  else if (OWNER_ONLY.has(row.kind) && row.owner !== me.id) return json({ error: 'Only the person it belongs to can delete that.' }, 403);
  await db.prepare('UPDATE dw_items SET deleted = ?, version = version + 1, updated = ?, updated_by = ? WHERE id = ?').bind(Date.now(), Date.now(), me.id, row.id).run();
  await bump(db, row.kind);
  return json({ ok: true });
}

// Many dated shifts at once (bulk entry): each becomes its own row. Replaces nothing; skips exact duplicates.
export async function bulkShifts(env, me, b) {
  const db = env.ARCADE; await dataTables(db);
  const list = Array.isArray(b?.shifts) ? b.shifts : null; if (!list || !list.length || list.length > 62) return json({ error: 'Add between 1 and 62 days at once.' }, 400);
  const checked = []; for (const s of list) { const v = V.shift(s || {}); if (v.error) return json({ error: `${s?.date || 'A day'}: ${v.error}` }, 400); checked.push(v); }
  const existing = (await db.prepare("SELECT data FROM dw_items WHERE kind = 'shift' AND owner = ? AND deleted = 0 AND date IN (" + checked.map(() => '?').join(',') + ')').bind(me.id, ...checked.map(c => c.date)).all()).results.map(r => { try { const d = JSON.parse(r.data); return `${d.date}|${d.start}|${d.end}|${d.status}`; } catch { return ''; } });
  const seen = new Set(existing), now = Date.now(), ops = []; let skipped = 0;
  for (const c of checked) {
    const key = `${c.data.date}|${c.data.start}|${c.data.end}|${c.data.status}`;
    if (seen.has(key)) { skipped++; continue; } seen.add(key);
    ops.push(db.prepare('INSERT INTO dw_items (id, kind, owner, date, data, version, created, updated, updated_by) VALUES (?, ?, ?, ?, ?, 1, ?, ?, ?)').bind(crypto.randomUUID().replace(/-/g, '').slice(0, 24), 'shift', me.id, c.date, JSON.stringify(c.data), now, now, me.id));
  }
  if (ops.length) { await db.batch(ops); await bump(db, 'shift'); }
  return json({ ok: true, added: ops.length, skipped });
}

// Votes and favorites are personal: each person can only set their own.
export async function vote(env, me, b) {
  const db = env.ARCADE; await dataTables(db);
  const row = await db.prepare("SELECT * FROM dw_items WHERE id = ? AND kind = 'idea' AND deleted = 0").bind(String(b?.id || '')).first();
  if (!row) return json({ error: 'That suggestion is gone.' }, 404);
  const d = JSON.parse(row.data); d.votes = { ...(d.votes || {}) };
  const v = Number(b?.vote); if (v === 1 || v === -1) d.votes[me.id] = v; else delete d.votes[me.id];
  if (b?.scheduled === true) d.status = 'scheduled';
  await db.prepare('UPDATE dw_items SET data = ?, version = version + 1, updated = ?, updated_by = ? WHERE id = ?').bind(JSON.stringify(d), Date.now(), me.id, row.id).run();
  await bump(db, 'idea');
  return json({ ok: true });
}
export async function favorite(env, me, b) {
  const db = env.ARCADE; await dataTables(db);
  const row = await db.prepare("SELECT * FROM dw_items WHERE id = ? AND kind = 'recipe' AND deleted = 0").bind(String(b?.id || '')).first();
  if (!row) return json({ error: 'That recipe is gone.' }, 404);
  const d = JSON.parse(row.data); const set = new Set(d.favs || []); if (b?.on) set.add(me.id); else set.delete(me.id); d.favs = [...set];
  await db.prepare('UPDATE dw_items SET data = ?, version = version + 1, updated = ? WHERE id = ?').bind(JSON.stringify(d), Date.now(), row.id).run();
  await bump(db, 'recipe');
  return json({ ok: true });
}
// Checking items off while shopping: only the done flag, so it never fights with someone editing the item
export async function checkItem(env, me, b) {
  const db = env.ARCADE; await dataTables(db);
  const row = await db.prepare("SELECT * FROM dw_items WHERE id = ? AND kind = 'gitem' AND deleted = 0").bind(String(b?.id || '')).first();
  if (!row) return json({ error: 'That item is gone.' }, 404);
  const d = JSON.parse(row.data); d.done = !!b?.done; d.doneBy = d.done ? me.id : ''; d.doneAt = d.done ? Date.now() : 0;
  await db.prepare('UPDATE dw_items SET data = ?, version = version + 1, updated = ?, updated_by = ? WHERE id = ?').bind(JSON.stringify(d), Date.now(), me.id, row.id).run();
  await bump(db, 'gitem');
  return json({ ok: true });
}
// Several grocery items at once (from the meal plan). Each is validated like a single save.
export async function bulkGroceries(env, me, b) {
  const db = env.ARCADE; await dataTables(db);
  const list = Array.isArray(b?.items) ? b.items : null; if (!list || !list.length || list.length > 100) return json({ error: 'Add between 1 and 100 items at once.' }, 400);
  const partner = await partnerOf(db, me.id), now = Date.now(), ops = [];
  for (const it of list) { const v = V.gitem(it || {}, me.id, partner); if (v.error) return json({ error: v.error }, 400); ops.push(db.prepare('INSERT INTO dw_items (id, kind, owner, date, data, version, created, updated, updated_by) VALUES (?, ?, ?, ?, ?, 1, ?, ?, ?)').bind(crypto.randomUUID().replace(/-/g, '').slice(0, 24), 'gitem', me.id, '', JSON.stringify(v.data), now, now, me.id)); }
  await db.batch(ops); await bump(db, 'gitem');
  return json({ ok: true, added: ops.length });
}

// ---------- Phase 3 actions ----------
const ymd = d => d.toISOString().slice(0, 10);
// "Today" where the two of you live (household time zone, else US Eastern) — the server's own clock is UTC, which is tomorrow after 7 PM
export async function hhToday(db, now = new Date()) {
  let tz = 'America/New_York';
  try { const r = await db.prepare("SELECT v FROM dw_household WHERE k = 'timezone'").first(); if (r && r.v) { new Intl.DateTimeFormat('en-CA', { timeZone: r.v }); tz = r.v; } } catch { /* bad or missing zone: keep the default */ }
  return new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
}
export function nextDue(rule, from) {
  const d = new Date((from || ymd(new Date())) + 'T12:00:00Z'), n = rule.every || 1;
  if (rule.freq === 'daily') d.setUTCDate(d.getUTCDate() + n);
  else if (rule.freq === 'monthly') { const day = d.getUTCDate(); d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() + n); d.setUTCDate(Math.min(day, new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate())); }
  else if (rule.freq === 'weekly') {
    if (rule.days && rule.days.length) { for (let i = 1; i <= 7 * n + 7; i++) { d.setUTCDate(d.getUTCDate() + 1); if (rule.days.includes(d.getUTCDay())) { if (n === 1 || i > 7 * (n - 1)) break; } } }
    else d.setUTCDate(d.getUTCDate() + 7 * n);
  } else return '';
  return ymd(d);
}
async function getRow(db, id, kind) { const r = await db.prepare('SELECT * FROM dw_items WHERE id = ? AND kind = ? AND deleted = 0').bind(String(id || ''), kind).first(); return r ? { row: r, d: JSON.parse(r.data) } : null; }
async function putRow(db, me, row, d, date) { await db.prepare('UPDATE dw_items SET data = ?, date = ?, version = version + 1, updated = ?, updated_by = ? WHERE id = ?').bind(JSON.stringify(d), date ?? row.date, Date.now(), me, row.id).run(); await bump(db, row.kind); }
// Done: records who and when, moves a repeating task to its next date and hands a rotating one to the other person
export async function taskDone(env, me, b) {
  const db = env.ARCADE; await dataTables(db);
  const t = await getRow(db, b?.id, 'task'); if (!t) return json({ error: 'That task is gone.' }, 404);
  const d = t.d, partner = await partnerOf(db, me.id), today = await hhToday(db);
  if (d.done && d.rule.freq === 'none') return json({ ok: true });
  d.history = [...(d.history || []).slice(-49), { by: me.id, at: Date.now(), due: d.due, who: d.who, subtasks: d.subtasks }];
  if (d.rule.freq === 'none') { d.done = true; d.doneAt = Date.now(); }
  else { d.due = nextDue(d.rule, d.due && d.due > today ? d.due : today); d.subtasks = d.subtasks.map(x => ({ ...x, done: false })); if (d.assign === 'rotate' && partner) d.who = d.who === me.id ? partner : d.who === partner ? me.id : partner; }
  await putRow(db, me.id, t.row, d, d.due);
  return json({ ok: true, due: d.due, who: d.who });
}
export async function taskUndo(env, me, b) {
  const db = env.ARCADE; await dataTables(db);
  const t = await getRow(db, b?.id, 'task'); if (!t) return json({ error: 'That task is gone.' }, 404);
  const d = t.d, last = (d.history || []).pop(); if (!last) return json({ error: 'Nothing to undo.' }, 400);
  d.due = last.due; d.who = last.who; d.subtasks = last.subtasks || d.subtasks; d.done = false; d.doneAt = 0;
  await putRow(db, me.id, t.row, d, d.due);
  return json({ ok: true });
}
export async function subtaskTick(env, me, b) {
  const db = env.ARCADE; await dataTables(db);
  const t = await getRow(db, b?.id, 'task'); if (!t) return json({ error: 'That task is gone.' }, 404);
  t.d.subtasks = t.d.subtasks.map(x => x.id === b?.sub ? { ...x, done: !!b?.done } : x);
  await putRow(db, me.id, t.row, t.d); return json({ ok: true });
}
export async function routineStep(env, me, b) {
  const db = env.ARCADE; await dataTables(db);
  const r = await getRow(db, b?.id, 'routine'); if (!r) return json({ error: 'That routine is gone.' }, 404);
  const day = okDate(String(b?.date || '')) ? b.date : await hhToday(db), p = { ...(r.d.progress || {}) };
  const set = new Set(p[day] || []); if (b?.done) set.add(String(b.step)); else set.delete(String(b.step));
  p[day] = [...set].filter(x => r.d.steps.some(s => s.id === x));
  r.d.progress = Object.fromEntries(Object.entries(p).sort().slice(-60));
  await putRow(db, me.id, r.row, r.d); return json({ ok: true });
}
// Inventory adjustment by a delta (used for "put away" and "we cooked it"): never below zero, logged
export async function invAdjust(env, me, b) {
  const db = env.ARCADE; await dataTables(db);
  const list = Array.isArray(b?.changes) ? b.changes.slice(0, 100) : []; if (!list.length) return json({ error: 'Nothing to change.' }, 400);
  let changed = 0;
  for (const c of list) {
    const r = await getRow(db, c?.id, 'inv'); const delta = num(c?.delta, -100000, 100000); if (!r || delta == null) continue;
    const from = r.d.qty || 0; r.d.qty = Math.max(0, Math.round((from + delta) * 100) / 100);
    r.d.history = [...(r.d.history || []).slice(-19), { by: me.id, at: Date.now(), from, to: r.d.qty, why: line(c?.why, 40) }];
    await putRow(db, me.id, r.row, r.d); changed++;
  }
  return json({ ok: true, changed });
}
export async function notePin(env, me, b) {
  const db = env.ARCADE; await dataTables(db);
  const r = await getRow(db, b?.id, 'note'); if (!r || !forViewer({ ...r.d, kind: 'note', owner: r.row.owner }, me.id)) return json({ error: 'Not found.' }, 404);
  const set = new Set(r.d.pins || []); if (b?.on) set.add(me.id); else set.delete(me.id); r.d.pins = [...set];
  await putRow(db, me.id, r.row, r.d); return json({ ok: true });
}
export async function noteReveal(env, me, b) {
  const db = env.ARCADE; await dataTables(db);
  const r = await getRow(db, b?.id, 'note'); if (!r || r.row.owner !== me.id || r.d.visibility !== 'surprise') return json({ error: 'Not found.' }, 404);
  r.d.revealed = true; await putRow(db, me.id, r.row, r.d); return json({ ok: true });
}
