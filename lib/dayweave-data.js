// DayWeaver data (Phase 2): work shifts, calendar events, meals, recipes, meal suggestions and grocery items.
// One table, dw_items: each row is a record of one kind with its fields as validated JSON. Every kind has a strict
// field list (anything else is dropped), owner rules, and a version number: a save must name the version it was
// based on, so one person's edit never silently overwrites the other's (409 with the current record instead).
// Deletes are soft (kept 30 days for "Recently deleted"). dw_changes is a running counter the app polls so both
// phones see each other's changes within seconds.
//
// Work shifts have NO recurrence: one row per dated shift, and the validator refuses any repeat fields.
// Private calendar events: the other member only ever gets { date, start, end, busy: true } — never the title,
// notes or location (enforced here, on the server).
import {importsDDL,importPoint} from './dayweave-shared.js';
import { json } from './dayweave.js';
import { sniff } from './plutophotos.js';
import { logAct, activityTables, describe } from './dayweave-activity.js';
import { onSaved } from './dayweave-notify.js';
import { roundForViewer } from './dayweave-eat.js';
import { sitterForViewer } from './dayweave-sitter.js';
import { qaForViewer } from './dayweave-questions.js';
import { FITV, FIT_KINDS, isFitOwner } from './dayweave-fit.js';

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
const EVENT_CATS = ['personal', 'shared', 'appointment', 'birthday', 'anniversary', 'date', 'custom'];

export async function dataTables(db) {
  await db.batch([
    db.prepare("CREATE TABLE IF NOT EXISTS dw_items (id TEXT PRIMARY KEY, kind TEXT NOT NULL, owner TEXT NOT NULL, date TEXT NOT NULL DEFAULT '', data TEXT NOT NULL, version INTEGER NOT NULL DEFAULT 1, created INTEGER NOT NULL, updated INTEGER NOT NULL, updated_by TEXT NOT NULL DEFAULT '', deleted INTEGER NOT NULL DEFAULT 0)"),
    db.prepare('CREATE INDEX IF NOT EXISTS dw_items_kind_date ON dw_items (kind, date)'),
    db.prepare('CREATE TABLE IF NOT EXISTS dw_changes (seq INTEGER PRIMARY KEY AUTOINCREMENT, kind TEXT NOT NULL, at INTEGER NOT NULL)'),
  ]);
}

// ---------- validators: (input, me, partnerId, existing) -> { data, date } or { error } ----------
const V = {
  cooking(b,me,partner,old){
    if(typeof b.recipe!=="string"||!ID.test(b.recipe)||b.id!=='cook_'+b.recipe||old&&old.recipe!==b.recipe)return {error:'Choose a recipe.'};
    const tasks={};
    for(const [k,v] of Object.entries(b.tasks||{})){
      if(!/^\d{1,3}$/.test(k)||!v)continue;
      tasks[k]={by:[me,partner].includes(v.by)?v.by:'',done:v.done===true};
    }
    const now=Date.now(), timers=(Array.isArray(b.timers)?b.timers:[]).filter(t=>Number.isSafeInteger(t?.end)&&t.end>now-3600000&&t.end<=now+86400000).slice(-6).map(t=>({end:t.end,label:line(t.label,40)}));
    return {date:'',data:{recipe:b.recipe,tasks,timers,finished:b.finished===true}};
  },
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
    return { date, data: { date, start, end, allDay, title, notes: text(b.notes, 300), location: line(b.location, 80), category: pick(b.category, EVENT_CATS, 'personal'), visibility: b.visibility === 'private' ? 'private' : 'shared', blocks: b.blocks !== false, ideaId: ID.test(String(b.ideaId || '')) ? b.ideaId : '' } };
  },
  meal(b, me, partner, old) {
    const date = String(b.date || ''); if (!okDate(date)) return { error: 'Pick a date.' };
    const name = line(b.name, 60); if (!name) return { error: 'Name the meal.' };
    const people = [me, partner].filter(Boolean), who = Array.isArray(b.who) ? b.who.filter(x => people.includes(x)) : people;
    const time=b.time??old?.time??'';
    if(time&&!HM.test(time))return {error:'Pick a valid meal time.'};
    return { date, data: { date, time:String(time), duration:num(b.duration??old?.duration,1,720)||30, slot: pick(b.slot, SLOTS, 'dinner'), name, kind: pick(b.kind, MEAL_KINDS, 'homemade'), recipeId: ID.test(String(b.recipeId || '')) ? b.recipeId : '', who: who.length ? [...new Set(who)] : people, cook: people.includes(b.cook) ? b.cook : '', servings: num(b.servings, 1, 50), notes: text(b.notes, 300), done: !!b.done, skipped: !b.done && !!b.skipped } };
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
    return { date: due, data: { title, notes: text(b.notes, 400), category: pick(b.category, ['home', 'kitchen', 'laundry', 'outdoor', 'errand', 'pet', 'vehicle', 'other'], 'home'), petId: ID.test(String(b.petId || '')) ? b.petId : '', vehicleId: ID.test(String(b.vehicleId || '')) ? b.vehicleId : '', assign, who: who || '', due, duration:num(b.duration??old?.duration,1,720)||30, time: HM.test(String(b.time || '')) ? b.time : '', priority: b.priority === 'high' ? 'high' : 'normal', rule: okRule(b.rule),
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
    const feedTimes = [...new Set((Array.isArray(b.feedTimes) ? b.feedTimes : []).map(String).filter(t => HM.test(t)))].sort().slice(0, 4);
    // feeds are recorded only by "Fed" (pet-fed / the sitter page), never by an ordinary save
    return { date: '', data: { name, species: line(b.species, 30), breed: line(b.breed, 40), birthday: bd, traits:Object.fromEntries(["personality","quirks","toys","sleep","likes","dislikes"].map(k=>[k,line((b.traits??old?.traits)?.[k],150)])), notes: text(b.notes, 600), weights, vet,
      photo: ID.test(String(b.photo || '')) ? b.photo : '', looks: line(b.looks, 80), food: line(b.food, 120), feedTimes, chipped: !!b.chipped, vetName: line(b.vetName, 60), vetPhone: line(b.vetPhone, 30), fed: old?.fed || [] } };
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

// ---------- Phase 4 kinds: relationship and travel ----------
const https = v => { try { const u = new URL(String(v || '')); return u.protocol === 'https:' ? u.href.slice(0, 300) : ''; } catch { return ''; } };
const ids = (v, n) => [...new Set((Array.isArray(v) ? v : []).map(String).filter(x => ID.test(x)))].slice(0, n);
const B64 = /^[A-Za-z0-9+/_=-]*$/;
export const DATE_CATS = ['restaurant', 'outdoor', 'market', 'home', 'entertainment', 'daytrip', 'special', 'custom'];
export const MEMORY_CATS = ['date', 'trip', 'milestone', 'holiday', 'everyday', 'custom'];
export const COUNTDOWN_CATS = ['anniversary', 'birthday', 'vacation', 'date', 'holiday', 'special', 'custom'];
Object.assign(V, {
  dateidea(b, me, partner, old) {
    const title = line(b.title, 80); if (!title) return { error: 'Name the date idea.' };
    return { date: '', data: { title, description: text(b.description, 600), location: line(b.location, 80), website: https(b.website), category: pick(b.category, DATE_CATS, 'custom'), photo: ID.test(String(b.photo || '')) ? b.photo : '', notes: text(b.notes, 400), favs: Array.isArray(old?.favs) ? old.favs : [], done: Math.max(0, Math.min(999, Number(old?.done) || 0) + (b.markDone === true ? 1 : 0)),
      visited: !!b.visited, visitedOn: b.visited ? (okDate(String(b.visitedOn ?? '')) || b.visitedOn === '' ? b.visitedOn : (old?.visitedOn || new Date().toISOString().slice(0, 10))) : '', ratings: old?.ratings && typeof old.ratings === 'object' ? old.ratings : {}, swipes: old?.swipes && typeof old.swipes === 'object' ? old.swipes : {}, spot: b.spot === true, setting: pick(b.setting, ['', 'indoor', 'outdoor'], ''), cost: pick(b.cost, ['', 'free', 'paid'], ''), ...(old?.place && old.title === title && (old.category || 'custom') === pick(b.category, DATE_CATS, 'custom') ? { place: old.place } : !old && b.place ? { place: cleanPlace(b.place) } : {}) } };
  },
  memory(b, me, partner, old) {
    const title = line(b.title, 80); if (!title) return { error: 'Give the memory a title.' };
    const date = String(b.date || ''); if (!okDate(date)) return { error: 'Pick the date it happened.' };
    return { date, data: { title, date, caption:line(b.caption??old?.caption,160), sticker:pick(b.sticker??old?.sticker,['heart','star','sun','flower','moon','none'],'heart'), description: text(b.description, 3000), location: line(b.location, 80), category: pick(b.category, MEMORY_CATS, 'everyday'), photos: ids(b.photos, 40), fav: !!b.fav, tripId: ID.test(String(b.tripId || '')) ? b.tripId : '', eventId: ID.test(String(b.eventId || '')) ? b.eventId : '', bucketId: ID.test(String(b.bucketId || '')) ? b.bucketId : '', milestone: !!b.milestone, voice: ID.test(String(b.voice || '')) ? b.voice : '' } };
  },
  album(b) {
    const name = line(b.name, 60); if (!name) return { error: 'Name the album.' };
    const photos = (Array.isArray(b.photos) ? b.photos : []).slice(0, 500).map(x => ({ id: String(x?.id || ''), caption: line(x?.caption, 140) })).filter(x => ID.test(x.id));
    const seen = new Set(), list = photos.filter(x => !seen.has(x.id) && seen.add(x.id));
    const cover = list.some(x => x.id === b.cover) ? b.cover : (list[0]?.id || '');
    return { date: '', data: { name, description: text(b.description, 400), photos: list, cover } };
  },
  audio() { return { error: 'Voice notes can’t be edited — record a new one.' }; },
  photo(b, me, partner, old) {  // made only by uploading (POST photo); here only the caption changes
    if (!old) return { error: 'Add photos with the photo button.' };
    return { date: old.date || '', data: { rkey: old.rkey, tkey: old.tkey, type: old.type, w: old.w, h: old.h, bytes: old.bytes, by: old.by, date: old.date || '', caption: line(b.caption, 140) } };
  },
  bucket(b, me, partner, old) {
    const title = line(b.title, 80); if (!title) return { error: 'Name it.' };
    const target = String(b.target || ''); if (target && !okDate(target)) return { error: 'Bad date.' };
    const done = !!b.done, doneAt = done ? (okDate(String(b.doneAt || '')) ? b.doneAt : (old?.doneAt || new Date().toISOString().slice(0, 10))) : '';
    return { date: target, data: { title, description: text(b.description, 600), category: pick(b.category, ['travel', 'adventure', 'food', 'learn', 'home', 'event', 'custom'], 'custom'), location: line(b.location, 80), target, priority: pick(b.priority, ['low', 'normal', 'high'], 'normal'), done, doneAt, memoryId: ID.test(String(b.memoryId || '')) ? b.memoryId : '' } };
  },
  wish(b, me, partner) {  // shared wishlist; private gift ideas live in Surprise Mode (encrypted)
    const title = line(b.title, 80); if (!title) return { error: 'Name the item.' };
    if ('price' in b || 'cost' in b || 'budget' in b) return { error: 'DayWeaver keeps money out — no prices or budgets.' };
    const people = [me, partner].filter(Boolean);
    return { date: '', data: { title, link: https(b.link), notes: text(b.notes, 400), category: pick(b.category, ['gift', 'want', 'household', 'future'], 'want'), priority: pick(b.priority, ['low', 'normal', 'high'], 'normal'), forWho: people.includes(b.forWho) ? b.forWho : 'us', photo: ID.test(String(b.photo || '')) ? b.photo : '', acquired: !!b.acquired } };
  },
  countdown(b, me, partner, old) {
    const title = line(b.title, 60); if (!title) return { error: 'Name the countdown.' };
    const date = String(b.date || ''); if (!okDate(date)) return { error: 'Pick a date.' };
    return { date, data: { title, date, time: HM.test(String(b.time || '')) ? b.time : '', category: pick(b.category, COUNTDOWN_CATS, 'custom'), annual: !!b.annual, home: b.home !== false, photo: ID.test(String(b.photo || '')) ? b.photo : '', remind: pick(Number(b.remind), [0, 1, 3, 7, 14, 30], 0), pins: Array.isArray(old?.pins) ? old.pins : [] } };
  },
  travel(b, me, partner) {
    const name = line(b.name, 60); if (!name) return { error: 'Name the trip.' };
    const start = String(b.start || ''), end = String(b.end || ''); if (!okDate(start) || !okDate(end)) return { error: 'Add start and end dates.' }; if (end < start) return { error: 'The trip ends before it starts.' };
    if ('budget' in b || 'expenses' in b || 'passport' in b) return { error: 'DayWeaver doesn’t store budgets, expenses or travel documents.' };
    const people = [me, partner].filter(Boolean), whoOk = w => people.includes(w) ? w : 'both';
    const days = {}; for (const [d, list] of Object.entries(b.days && typeof b.days === 'object' ? b.days : {}).slice(0, 60)) { if (!okDate(d) || d < start || d > end) continue; days[d] = (Array.isArray(list) ? list : []).slice(0, 30).map(x => ({ id: smallId(x?.id), time: HM.test(String(x?.time || '')) ? x.time : '', title: line(x?.title, 80), place: line(x?.place, 80), notes: text(x?.notes, 300) })).filter(x => x.title).sort((a, c) => (a.time || '99').localeCompare(c.time || '99')); }
    return { date: start, data: { name, destination: line(b.destination, 80), start, end, description: text(b.description, 1000), notes: text(b.notes, 2000), who: (Array.isArray(b.who) ? b.who : people).filter(x => people.includes(x)), cover: ID.test(String(b.cover || '')) ? b.cover : '', days,
      places: (Array.isArray(b.places) ? b.places : []).slice(0, 80).map(x => ({ id: smallId(x?.id), name: line(x?.name, 80), kind: pick(x?.kind, ['place', 'restaurant', 'attraction'], 'place'), link: https(x?.link), notes: text(x?.notes, 300) })).filter(x => x.name),
      reservations: (Array.isArray(b.reservations) ? b.reservations : []).slice(0, 40).map(x => ({ id: smallId(x?.id), title: line(x?.title, 80), date: okDate(String(x?.date || '')) ? x.date : '', time: HM.test(String(x?.time || '')) ? x.time : '', ref: line(x?.ref, 40), notes: text(x?.notes, 300) })).filter(x => x.title),
      packing: (Array.isArray(b.packing) ? b.packing : []).slice(0, 200).map(x => ({ id: smallId(x?.id), t: line(x?.t, 60), who: whoOk(x?.who), done: !!x?.done })).filter(x => x.t),
      prep: (Array.isArray(b.prep) ? b.prep : []).slice(0, 60).map(x => ({ id: smallId(x?.id), t: line(x?.t, 80), done: !!x?.done })).filter(x => x.t) } };
  },
  // Surprise Mode: encrypted on the writer's phone. The server only ever holds ciphertext and never sends it to the partner.
  secret(b) {
    const ct = String(b.ct || ''), iv = String(b.iv || '');
    if (!ct || ct.length > 50000 || !B64.test(ct) || !/^[A-Za-z0-9+/_=-]{16,24}$/.test(iv)) return { error: 'That surprise couldn’t be saved (it has to be encrypted on your phone first).' };
    const reveal = String(b.revealOn || ''); if (reveal && !okDate(reveal)) return { error: 'Bad reveal date.' };
    return { date: '', data: { ct, iv, revealOn: reveal, autoReveal: !!b.autoReveal && !!reveal, busy: ID.test(String(b.busy || '')) ? b.busy : '' } };
  },
  vault(b) {  // the writer's Surprise Mode key, wrapped with their Surprise passcode (the server can't unwrap it)
    const ok = (v, a, z) => typeof v === 'string' && v.length >= a && v.length <= z && B64.test(v);
    if (!ok(b.salt, 16, 64) || !ok(b.iv, 16, 24) || !ok(b.wrapped, 40, 200) || !ok(b.check, 20, 200) || !ok(b.checkIv, 16, 24)) return { error: 'Bad key.' };
    return { date: '', data: { salt: b.salt, iv: b.iv, wrapped: b.wrapped, check: b.check, checkIv: b.checkIv, iter: Math.max(200000, Math.min(2000000, Math.round(Number(b.iter) || 600000))) } };
  },
});
Object.assign(V, {
  // Running late: no GPS, just how late and when you'll get there
  late(b) {
    const minutes = Math.round(Number(b.minutes)); if (!(minutes >= 1 && minutes <= 600)) return { error: 'How late?' };
    const arrive = HM.test(String(b.arrive || '')) ? b.arrive : '', now = Date.now();
    const until = Math.min(now + 12 * 3600000, Math.max(now + 600000, Number(b.until) || now + (minutes + 60) * 60000));
    return { date: '', data: { minutes, arrive, message: line(b.message, 140), until, cancelled: !!b.cancelled } };
  },
  // How each of you is right now ("At work", "Driving", "Free") — set by hand, never guessed
  status(b) {
    const state = pick(b.state, ['free', 'busy', 'work', 'driving', 'out', 'sleep', 'home', 'custom'], 'free'), now = Date.now();
    const until = Number(b.until) ? Math.min(now + 24 * 3600000, Math.max(now + 300000, Number(b.until))) : 0;
    return { date: '', data: { state, text: line(b.text, 60), until } };
  },
  // Weekly Weave progress for one week (shared): which steps are done, by whom, and a fingerprint of what was checked
  weekplan(b, me, partner, old) {
    const week = String(b.week || ''); if (!okDate(week)) return { error: 'Bad week.' };
    const steps = {}; for (const [k, v] of Object.entries(b.steps && typeof b.steps === 'object' ? b.steps : {}).slice(0, 20)) if (/^[a-z]{2,20}$/.test(k) && v && typeof v === 'object') steps[k] = { by: [me, partner].includes(v.by) ? v.by : me, at: Number(v.at) || Date.now(), fp: line(v.fp, 80) };
    return { date: week, data: { week, steps } };
  },
});
Object.assign(V, {
  // A note for your partner that stays locked until a set time (usually the end of their shift)
  energy(b) {
    if(!okDate(b.date)||![1,2,3,4,5].includes(b.level))return {error:'Choose an energy level.'};
    return {date:b.date,data:{date:b.date,level:b.level}};
  },
  favor(b,me,partner,old){
    if(!partner)return {error:'Your partner needs to join first.'};
    if(!old){
      const title=line(b.title,160), date=String(b.date||''), time=String(b.time||'');
      if(!title||!okDate(date)||(time&&!HM.test(time)))return {error:'Add a request and a valid date.'};
      return {date,data:{title,date,time,duration:num(b.duration,1,720)||30,to:partner,state:'pending',later:0}};
    }
    const {title,date,time,duration,to,state}=old;
    if(['done','declined','withdrawn'].includes(state))return {error:'This request is closed.'};
    const allowed=me===old.owner?['withdrawn']:me===to?(state==='accepted'?['done','declined']:['accepted','declined','done','later']):[];
    if(!allowed.includes(b.reply))return {error:'That response is unavailable.'};
    return {date,data:{title,date,time,duration,to,state:b.reply,later:b.reply==='later'?Date.now()+3600000:0}};
  },
  love(b) {
    const body=text(b.body,400);
    return body ? {date:'',data:{body}} : {error:'Write something you love first.'};
  },
  handoff(b, me, partner) {
    if (!partner) return { error: 'Your partner hasn’t joined yet.' };
    const image = b.picture || '';
    if (typeof image !== 'string'||image.length>44000||(image&&!/^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]+=*$/.test(image))) return {error:'Choose a smaller JPEG for the note.'};
    let letter;
    if(b.letter){
      const {paper,envelope,wax,lines}=b.letter;
      let points=0;
      if(!['Ivory','Rose','Mist'].includes(paper)||!['Wine','Ocean','Forest'].includes(envelope)||!['Gold','Ruby','Pearl'].includes(wax)||
        !Array.isArray(lines)||lines.length>300||lines.some(s=>!Array.isArray(s)||!s.length||(points+=s.length)>3000||
          s.some(p=>!Array.isArray(p)||p.length!==2||!p.every((n,i)=>Number.isInteger(n)&&n>=0&&n<=(i?500:640)))))
        return {error:'Check the stationery or shorten your handwriting.'};
      letter={paper,envelope,wax,lines};
    }
    const body = text(b.body, 2000); if (!letter?.lines.length && !body.trim() && !image && !ID.test(String(b.voice || ''))) return { error: 'Write the note or record one.' };
    const trigger=['open','rough'].includes(b.trigger)?b.trigger:'';
    if(trigger&&b.voice)return {error:'Choose a fixed delivery time for audio.'};
    const at=Number(b.unlockAt); if (!trigger&&!(at > Date.now() - 60000 && at < Date.now() + 60 * 864e5)) return { error: 'Pick when it unlocks.' };
    return { date: '', data: { to: partner, body, ...(letter?{letter}:{}), ...(image ? {picture:image}:{}), unlockAt: trigger?Number.MAX_SAFE_INTEGER:Math.round(at), ...(trigger?{trigger}:{}), label: line(b.label, 80), tease: !trigger && b.tease !== false, opened: false, voice: ID.test(String(b.voice || '')) ? b.voice : '' } };
  },
});
Object.assign(V, {
  // Surprise planner: one of you plans something; the other sees only the day, a countdown and the hints you let out
  // (each at its own time) until the reveal. The details are never sent to them before then.
  surprise(b, me, partner, old) {
    if (!partner) return { error: 'Your partner hasn’t joined yet.' };
    const title = line(b.title, 80); if (!title) return { error: 'What’s the surprise?' };
    const date = String(b.date || ''), time = String(b.time || ''); if (!okDate(date) || !HM.test(time)) return { error: 'Pick the day and time.' };
    const now = Date.now(), startAt = Math.round(Number(b.startAt)), revealAt = Math.round(Number(b.revealAt));
    if (!(old && old.startAt === startAt) && !(startAt > now - 3600000 && startAt < now + 180 * 864e5)) return { error: 'Pick a time in the next 6 months.' };
    if (!(revealAt <= startAt && revealAt >= startAt - 7 * 864e5)) return { error: 'The reveal has to be before it starts (up to a week before).' };
    const hints = (Array.isArray(b.hints) ? b.hints : []).slice(0, 8).map(h => ({ id: smallId(h?.id), text: line(h?.text, 120), at: Math.round(Number(h?.at)) })).filter(h => h.text && h.at > 0 && h.at <= revealAt).sort((a, c) => a.at - c.at);
    return { date, data: { to: partner, title, date, time, startAt, revealAt, hints, place: line(b.place, 120), details: text(b.details, 1000) } };
  },
  // A date that fell through, saved to come back when you're both free again
  raincheck(b, me, partner, old) {
    const title = line(b.title, 80); if (!title) return { error: 'What was the plan?' };
    const from = String(b.from || ''); if (from && !okDate(from)) return { error: 'Bad date.' };
    return { date: '', data: { title, location: line(b.location, 80), notes: text(b.notes, 400), ideaId: ID.test(String(b.ideaId || '')) ? b.ideaId : '', from, start: HM.test(String(b.start || '')) ? b.start : '', status: b.status === 'done' ? 'done' : 'open', doneOn: b.status === 'done' ? (old?.doneOn || new Date().toISOString().slice(0, 10)) : '' } };
  },
});
Object.assign(V, {
  // Mood weather: how today is going, set by the person themselves. One per person per day.
  mood(b) {
    const date = String(b.date || ''); if (!okDate(date)) return { error: 'Bad date.' };
    return { date, data: { date, weather: pick(b.weather, ['sunny', 'partly', 'rainy', 'stormy'], 'partly'), note: line(b.note, 80) } };
  },
});
Object.assign(V, {
  qa() { return { error: 'Answer from the question card instead.' }; },
  inbound() { return { error: 'Shares are saved one suggestion at a time.' }; },
  // your own questions for the daily question pool (either of you can add or remove; each is used once)
  qpool(b, me, partner, old) { const t = line(b.text, 160); if (t.length < 5) return { error: 'Write the question.' }; return { date: '', data: { text: t, added: old?.added || Date.now(), used: old?.used || '' } }; },
});
Object.assign(V, { eatround() { return { error: 'Start a new round instead.' }; }, sitter() { return { error: 'Use the sitter link screen.' }; } });
Object.assign(V, {
  // Loose plans: something for a day with no set time ("walk the boardwalk, tonight"). Doesn't block "our time".
  plan(b) {
    const date = String(b.date || ''); if (!okDate(date)) return { error: 'Pick a day.' };
    const title = line(b.title, 80); if (!title) return { error: 'What’s the plan?' };
    return { date, data: { date, title, part: pick(b.part, ['morning', 'afternoon', 'evening', 'tonight', 'anytime'], 'anytime'), ideaId: ID.test(String(b.ideaId || '')) ? b.ideaId : '', notes: line(b.notes, 200), status: pick(b.status, ['open', 'done', 'dropped'], 'open'), doneOn: b.status === 'done' ? (okDate(String(b.doneOn || '')) ? b.doneOn : date) : '' } };
  },
});
Object.assign(V, {
  // Leftovers clock: what's in the fridge already made, and when it should be eaten by (the item's date is that day)
  leftover(b) {
    const name = line(b.name, 50); if (!name) return { error: 'What’s left over?' };
    const made = String(b.made || ''); if (!okDate(made)) return { error: 'When was it made?' };
    const days = num(b.days, 1, 14) || 4, expires = new Date(Date.parse(made + 'T12:00:00Z') + days * 864e5).toISOString().slice(0, 10);
    return { date: expires, data: { name, servings: num(b.servings, 0, 50) ?? 2, made, days, expires, recipeId: ID.test(String(b.recipeId || '')) ? b.recipeId : '', status: pick(b.status, ['open', 'eaten', 'tossed'], 'open') } };
  },
});
// place details that came with a new idea from "Find places nearby" (public map data; cleaned like everything else)
const FACTS = ['Takeout', 'Delivery', 'Drive-through', 'Outdoor seating', 'Vegetarian options', 'Vegan options'];
function cleanPlace(p) {
  if (!p || typeof p !== 'object') return undefined;
  let web = ''; try { const u = new URL(String(p.web || '')); if (/^https?:$/.test(u.protocol)) web = u.href.slice(0, 200); } catch {}
  const lat = Number(p.lat), lon = Number(p.lon);
  return { at: Date.now(), addr: line(p.addr, 80), facts: (Array.isArray(p.facts) ? p.facts : []).filter(f => FACTS.includes(f)), web, img: '', logo: '', cuisine: '', ...(Number.isFinite(lat) && Math.abs(lat) <= 90 && Number.isFinite(lon) && Math.abs(lon) <= 180 ? { lat: Math.round(lat * 1e4) / 1e4, lon: Math.round(lon * 1e4) / 1e4 } : {}) };
}
Object.assign(V, FITV);  // Fitness (lib/dayweave-fit.js): one member's private tracker
const FIT = new Set(FIT_KINDS);
const SELF_ONLY = new Set(['secret', 'vault', ...FIT_KINDS]);  // invisible to the other member in every way (no sync signal either)
const OWNER_ONLY = new Set(['energy','love', 'shift', 'event', 'note', 'secret', 'vault', 'late', 'status', 'handoff', 'audio', 'mood', 'surprise', 'qpool', 'inbound', ...FIT_KINDS]);  // only the person they belong to can change them (shared notes: see below)
export const KINDS = Object.keys(V);

const parse = r => { let d = {}; try { d = JSON.parse(r.data); } catch {} return { id: r.id, kind: r.kind, owner: r.owner, version: r.version, updated: r.updated, updatedBy: r.updated_by, ...d }; };
// What the other member may see of a record
function forViewer(rec, me) {
  if (SELF_ONLY.has(rec.kind) && rec.owner !== me) return null;
  if (rec.kind === 'sitter') return sitterForViewer(rec);  // the link's secret never leaves the server
  if (rec.kind === 'photo' || rec.kind === 'fitphoto') { const { rkey, tkey, ...pub } = rec; return pub; }  // storage keys never leave the server
  if (rec.kind === 'audio') { if (rec.owner !== me && rec.sealUntil > Date.now()) return null; const { rkey, ...pub } = rec; return pub; }  // a voice note on a sealed note stays sealed with it
  if (rec.kind === 'eatround') return roundForViewer(rec, me);
  if (rec.kind === 'inbound' && rec.owner !== me) return null;  // what you shared waits for you only
  if (rec.kind === 'qa') return qaForViewer(rec, me);
  // the other person's own pool questions stay a surprise until they come up
  if (rec.kind === 'qpool' && rec.owner !== me && !rec.used) return { id: rec.id, kind: rec.kind, owner: rec.owner, version: rec.version, added: rec.added, used: '', hidden: true };  // the other person's answer stays hidden until you've both answered
  // mood weather: the other person's is only shared for today and yesterday, never as a history
  if (rec.kind === 'mood' && rec.owner !== me && rec.date < new Date(Date.now() - 2 * 864e5).toISOString().slice(0, 10)) return null;
  // Date Night Draft: you only see how the other person swiped on an idea after you've swiped on it too
  if (rec.kind === 'dateidea' && rec.swipes) { const mine = rec.swipes[me]; return { ...rec, swipes: mine ? rec.swipes : (mine === undefined ? {} : { [me]: mine }) }; }
  // shift-end notes: the recipient sees only that one is waiting (or nothing, if it's a total surprise) until it unlocks
  // surprises: before the reveal the other person gets only when, the countdown and the hints already let out
  if (rec.kind === 'surprise' && rec.owner !== me) {
    if (rec.to !== me) return null;
    const now = Date.now(); if (now < rec.revealAt) { const all = rec.hints || [], open = all.filter(h => h.at <= now), next = all.find(h => h.at > now);
      return { id: rec.id, kind: rec.kind, owner: rec.owner, version: rec.version, to: rec.to, date: rec.date, time: rec.time, startAt: rec.startAt, revealAt: rec.revealAt, hints: open, hintsLeft: all.length - open.length, nextHintAt: next ? next.at : 0, locked: true }; }
  }
  if (rec.kind === 'handoff' && rec.owner !== me) { if (rec.to !== me) return null; if (Date.now() < rec.unlockAt) return rec.tease ? { id: rec.id, kind: rec.kind, owner: rec.owner, version: rec.version, to: rec.to, unlockAt: rec.unlockAt, label: rec.label, tease: true, locked: true } : null; }
  if (rec.kind === 'note' && rec.owner !== me && rec.visibility !== 'shared' && !(rec.visibility === 'surprise' && (rec.revealed || (rec.autoReveal && rec.revealOn && rec.revealOn <= new Date().toISOString().slice(0, 10))))) return null;
  if (rec.kind === 'event' && rec.visibility === 'private' && rec.owner !== me) return { id: rec.id, kind: 'event', owner: rec.owner, date: rec.date, start: rec.start, end: rec.end, allDay: rec.allDay, busy: true, visibility: 'private', blocks: rec.blocks, version: rec.version };
  return rec;
}
async function partnerOf(db, me) { return (await db.prepare('SELECT id FROM dw_users WHERE id != ? LIMIT 1').bind(me).first())?.id || ''; }
async function bump(db, kind) { if (SELF_ONLY.has(kind)) return; await db.prepare('INSERT INTO dw_changes (kind, at) VALUES (?, ?)').bind(kind, Date.now()).run(); }

// Only the intended recipient can release a waiting note. Never send letter content in a push.
export async function deliverLetters(env,me,trigger='open'){
  const db=env.ARCADE,now=Date.now();
  const rows=(await db.prepare("SELECT id,version,data FROM dw_items WHERE kind='handoff' AND deleted=0 AND json_extract(data,'$.to')=? AND json_extract(data,'$.trigger')=?").bind(me.id,trigger).all()).results;
  let count=0;
  for(const row of rows){
    const data=JSON.parse(row.data);
    delete data.trigger;
    data.unlockAt=now;
    const changed=await db.prepare("UPDATE dw_items SET data=?,version=version+1,updated=? WHERE id=? AND version=? AND deleted=0").bind(JSON.stringify(data),now,row.id,row.version).run();
    if(changed.meta?.changes)count++;
  }
  if(count)await bump(db,'handoff');
  return json({ok:true,count});
}
export async function readData(env, me, q) {
  const db = env.ARCADE; await dataTables(db);
  const kinds = String(q.get('kinds') || '').split(',').filter(k => KINDS.includes(k));
  const from = okDate(q.get('from') || '') ? q.get('from') : '0000-01-01', to = okDate(q.get('to') || '') ? q.get('to') : '9999-12-31';
  const seq = (await db.prepare('SELECT MAX(seq) AS s FROM dw_changes').first())?.s || 0;
  const out = {};
  const fitOk = kinds.some(k => FIT.has(k)) && await isFitOwner(db, me.id);
  for (const k of kinds) {
    if (FIT.has(k) && !fitOk) { out[k] = []; continue; }  // Fitness belongs to one member; anyone else gets nothing, not even a count
    const dated = ['shift', 'event', 'meal'].includes(k);  // the rest load whole
    const rows = dated
      ? (await db.prepare('SELECT * FROM dw_items WHERE kind = ? AND deleted = 0 AND date >= ? AND date <= ? ORDER BY date LIMIT 3000').bind(k, from, to).all()).results
      : (await db.prepare('SELECT * FROM dw_items WHERE kind = ? AND deleted = 0 ORDER BY updated DESC LIMIT 3000').bind(k).all()).results;
    out[k] = rows.map(row=>{
      const record=forViewer(parse(row),me.id);
      if(record&&['recipe','note','task','gitem'].includes(k))record.created=row.created;
      return record;
    }).filter(Boolean);
  }
  if(String(q.get('kinds')||'').split(',').includes('little')){
    try{out.little=await (await import('./dayweave-little.js')).readLittle(env,me)}
    catch(e){console.warn('A Little Love unavailable',e.name)}
  }
  return json({ ...out, seq });
}
export async function sync(env, q) {
  const db = env.ARCADE; await dataTables(db);
  const since = Math.max(0, Number(q.get('since')) || 0);
  const rows = (await db.prepare('SELECT seq, kind FROM dw_changes WHERE seq > ? ORDER BY seq LIMIT 500').bind(since).all()).results;
  const seq = rows.length ? rows[rows.length - 1].seq : since;
  return json({ seq, kinds: [...new Set(rows.map(r => r.kind))] });
}

// Create or update one record. b = { kind, item: { id?, version?, ...fields } }
// Never accept an admin flag from an item, request body or profile preferences.
function shiftTarget(me,partner,target) {
  if(target===undefined||target===me.id)return me.id;
  return partner&&target===partner&&me.scheduleAdmin===true ? partner : null;
}
export async function saveItem(env, me, b) {
  const db = env.ARCADE; await dataTables(db);
  const kind = String(b?.kind || ''), item = b?.item && typeof b.item === 'object' && !Array.isArray(b.item) ? b.item : null;
  if (!V[kind] || !item) return json({ error: 'Bad request.' }, 400);
  if (FIT.has(kind) && !(await isFitOwner(db, me.id))) return json({ error: 'Not found.' }, 404);
  const partner = await partnerOf(db, me.id), now = Date.now();
  const owner=kind==='shift'?shiftTarget(me,partner,item.scheduleFor):me.id;
  if(!owner)return json({error:'Only a schedule admin can add shifts for another member.'},403);
  let old = null;
  if (item.id !== undefined) {
    if (!ID.test(String(item.id))) return json({ error: 'Bad request.' }, 400);
    const row = await db.prepare('SELECT * FROM dw_items WHERE id = ?').bind(item.id).first();
    if (row) {
      if (SELF_ONLY.has(row.kind) && row.owner !== me.id) return json({ error: 'Not found.' }, 404);
      if (row.kind !== kind) return json({ error: 'Bad request.' }, 400);
      old = parse(row);
      if (kind === 'note' && row.owner !== me.id) { if (!forViewer(old, me.id)) return json({ error: 'Not found.' }, 404); if (old.visibility !== 'shared' || (item.visibility && item.visibility !== 'shared')) return json({ error: 'Only the person who wrote it can change that.' }, 403); }
      else if (OWNER_ONLY.has(kind) && row.owner !== me.id && !(kind==='shift'&&me.scheduleAdmin===true&&row.owner===partner)) return json({ error: 'Only the person it belongs to can change that.' }, 403);
      if(kind==='shift'&&item.scheduleFor!==undefined&&owner!==row.owner)return json({error:'A saved shift cannot change owners.'},409);
      if (row.deleted) return json({ error: 'That was deleted.', gone: true }, 409);
      if (Number(item.version) !== row.version) return json({ error: 'Your partner changed this a moment ago, so here’s the latest version.', conflict: true, current: forViewer(old, me.id) }, 409);
    }
  }
  if(kind==='cooking'&&!await getRow(db,item.recipe,'recipe'))return json({error:'Recipe no longer available.'},404);
  const v = V[kind](item, me.id, partner, old); if (v.error) return json({ error: v.error }, 400);
  if (old) {
    const r = await db.prepare('UPDATE dw_items SET data = ?, date = ?, version = version + 1, updated = ?, updated_by = ? WHERE id = ? AND version = ?').bind(JSON.stringify(v.data), v.date, now, me.id, old.id, old.version).run();
    if (!r.meta?.changes) return json({ error: 'Your partner changed this a moment ago. Try again.', conflict: true }, 409);
    const { id: _i, kind: _k, owner: _o, version: _v, updated: _u, updatedBy: _b, ...before } = old;
    await logAct(db, me.id, kind, old.id, 'update', v.data, { before, bdate: old.date ?? '', ver: old.version + 1, owner: old.owner });
  } else {
    if (kind === 'vault' && await db.prepare("SELECT 1 FROM dw_items WHERE kind = 'vault' AND owner = ? AND deleted = 0").bind(me.id).first()) return json({ error: 'Surprise Mode is already set up.' }, 409);
    if (kind === 'fitplan' || kind === 'fitday') { const dup = await db.prepare('SELECT * FROM dw_items WHERE kind = ? AND owner = ? AND deleted = 0' + (kind === 'fitday' ? ' AND date = ?' : '') + ' LIMIT 1').bind(...(kind === 'fitday' ? [kind, me.id, v.date] : [kind, me.id])).first(); if (dup) return json({ error: 'This changed on another device, so here’s the latest version.', conflict: true, current: parse(dup) }, 409); }
    if ((await db.prepare('SELECT COUNT(*) AS n FROM dw_items WHERE kind = ? AND deleted = 0').bind(kind).first()).n >= MAX_PER_KIND) return json({ error: 'That list is full.' }, 413);
    const id = ID.test(String(item.id || '')) ? item.id : crypto.randomUUID().replace(/-/g, '').slice(0, 24);
    await db.prepare('INSERT INTO dw_items (id, kind, owner, date, data, version, created, updated, updated_by) VALUES (?, ?, ?, ?, ?, 1, ?, ?, ?)').bind(id, kind, owner, v.date, JSON.stringify(v.data), now, now, me.id).run();
    item.id = id;
    await logAct(db, me.id, kind, id, 'create', v.data, { ver: 1 });
  }
  await bump(db, kind);
  if(kind==='mood'&&['rainy','stormy'].includes(v.data.weather)&&v.date===await hhToday(db))
    await deliverLetters(env,me,'rough').catch(()=>{});
  const row = await db.prepare('SELECT * FROM dw_items WHERE id = ?').bind(item.id).first();
  if (!SELF_ONLY.has(kind)) await onSaved(env, me, kind, { id: row.id, version: row.version, ...v.data, ...(kind==='shift'?{scheduleFor:row.owner}:{}) }, !old);
  return json({ ok: true, item: forViewer(parse(row), me.id) });
}

export async function removeItem(env, me, b) {
  const db = env.ARCADE; await dataTables(db);
  const row = await db.prepare('SELECT * FROM dw_items WHERE id = ? AND deleted = 0').bind(String(b?.id || '')).first();
  if (!row) return json({ ok: true });
  if (SELF_ONLY.has(row.kind) && row.owner !== me.id) return json({ ok: true });
  if (row.kind==='favor'&&row.owner!==me.id)return json({error:'Only the sender can remove this request.'},403);
  if (row.kind === 'note' && row.owner !== me.id) { const n = parse(row); if (!forViewer(n, me.id)) return json({ ok: true }); if (n.visibility !== 'shared') return json({ error: 'Only the person who wrote it can delete that.' }, 403); }
  else if (OWNER_ONLY.has(row.kind) && row.owner !== me.id && !(row.kind==='shift'&&me.scheduleAdmin===true&&row.owner===await partnerOf(db,me.id))) return json({ error: 'Only the person it belongs to can delete that.' }, 403);
  if (row.kind === 'qa') return json({ error: 'Daily questions stay — they’re part of your story.' }, 400);
  if(b.expectedVersion!==undefined&&b.expectedVersion!==row.version)return json({error:'This entry changed. Review the latest version before removing it.'},409);
  { let d0 = {}; try { d0 = JSON.parse(row.data); } catch {} await logAct(db, me.id, row.kind, row.id, 'delete', d0, { before: ['photo'].includes(row.kind) ? null : d0, bdate: row.date, ver: row.version + 1, owner: row.owner }); }
  if (row.kind === 'audio') { const p = parse(row); if (p.rkey && env.UPLOADS) await env.UPLOADS.delete(p.rkey).catch(() => {}); }
  if (row.kind === 'photo' || row.kind === 'fitphoto') { const p = parse(row); for (const k of [p.rkey, p.tkey]) if (k && env.UPLOADS) await env.UPLOADS.delete(k).catch(() => {}); }
  // a secret's ciphertext and a deleted photo's details aren't kept after deletion
  const removed=await db.prepare('UPDATE dw_items SET deleted = ?, data = CASE WHEN kind IN (\'secret\', \'vault\', \'photo\', \'audio\', \'fitphoto\') THEN \'{}\' ELSE data END, version = version + 1, updated = ?, updated_by = ? WHERE id = ? AND version=? AND deleted=0').bind(Date.now(), Date.now(), me.id, row.id,row.version).run();
  if(!removed.meta.changes)return json({error:'This entry changed before removal.'},409);
  await bump(db, row.kind);
  return json({ ok: true });
}

// Many dated shifts at once (bulk entry): each becomes its own row. Replaces nothing; skips exact duplicates.
export async function bulkShifts(env, me, b) {
  const db = env.ARCADE; await dataTables(db);
  const owner=shiftTarget(me,b?.scheduleFor&&b.scheduleFor!==me.id?await partnerOf(db,me.id):'',b?.scheduleFor);
  if(!owner)return json({error:'Only a schedule admin can add shifts for another member.'},403);
  const list = Array.isArray(b?.shifts) ? b.shifts : null; if (!list || !list.length || list.length > 62) return json({ error: 'Add between 1 and 62 days at once.' }, 400);
  const checked = []; for (const s of list) { const v = V.shift(s || {}); if (v.error) return json({ error: `${s?.date || 'A day'}: ${v.error}` }, 400); checked.push(v); }
  const existing = (await db.prepare("SELECT data FROM dw_items WHERE kind = 'shift' AND owner = ? AND deleted = 0 AND date IN (" + checked.map(() => '?').join(',') + ')').bind(owner, ...checked.map(c => c.date)).all()).results.map(r => { try { const d = JSON.parse(r.data); return `${d.date}|${d.start}|${d.end}|${d.status}`; } catch { return ''; } });
  const seen = new Set(existing), now = Date.now(), ops = [], weeks=new Map(); let skipped = 0;
  for (const c of checked) {
    const key = `${c.data.date}|${c.data.start}|${c.data.end}|${c.data.status}`;
    if (seen.has(key)) { skipped++; continue; } seen.add(key);
    const id=crypto.randomUUID().replace(/-/g,'').slice(0,24);
    const date=new Date(c.date+'T00:00:00Z');
    date.setUTCDate(date.getUTCDate()-(date.getUTCDay()+6)%7);
    const week=date.toISOString().slice(0,10);
    if(!weeks.has(week))weeks.set(week,[]);
    weeks.get(week).push(id);
    ops.push(db.prepare('INSERT INTO dw_items (id, kind, owner, date, data, version, created, updated, updated_by) VALUES (?, ?, ?, ?, ?, 1, ?, ?, ?)').bind(id, 'shift', owner, c.date, JSON.stringify(c.data), now, now, me.id));
  }
  if (ops.length) {
    await db.prepare(importsDDL).run();
    await db.batch([...ops,...Array.from(weeks,([week,ids])=>importPoint(db,owner,me.id,week,ids,now)),
      db.prepare('DELETE FROM dw_imports WHERE created<?').bind(now-90*86400000)]);
    await bump(db, 'shift'); await logAct(db, me.id, 'shift', '', 'create', null, { summary: `${ops.length} work shift${ops.length === 1 ? '' : 's'} (bulk)` }); await onSaved(env, me, 'shift', { date: checked[0].date, scheduleFor:owner }, true); }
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
  // personal favorites (recipes, date ideas) and personal pins (countdowns)
  const row = await db.prepare("SELECT * FROM dw_items WHERE id = ? AND kind IN ('recipe', 'dateidea', 'countdown') AND deleted = 0").bind(String(b?.id || '')).first();
  if (!row) return json({ error: 'That’s gone.' }, 404);
  const d = JSON.parse(row.data), key = row.kind === 'countdown' ? 'pins' : 'favs'; const set = new Set(d[key] || []); if (b?.on) set.add(me.id); else set.delete(me.id); d[key] = [...set];
  await db.prepare('UPDATE dw_items SET data = ?, version = version + 1, updated = ? WHERE id = ?').bind(JSON.stringify(d), Date.now(), row.id).run();
  await bump(db, row.kind);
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
  if(b.fromNotice&&(d.done||d.due!==today||b.fromNotice.key!=='task:'+t.row.id+':'+today||t.row.updated>b.fromNotice.at||(!['either','both'].includes(d.assign)&&d.who!==me.id)))return json({error:'Review the current task.'},409);
  if (d.done && d.rule.freq === 'none') return json({ ok: true });
  d.history = [...(d.history || []).slice(-49), { by: me.id, at: Date.now(), day: today, due: d.due, who: d.who, subtasks: d.subtasks }];
  if (d.rule.freq === 'none') { d.done = true; d.doneAt = Date.now(); }
  else { d.due = nextDue(d.rule, d.due && d.due > today ? d.due : today); d.subtasks = d.subtasks.map(x => ({ ...x, done: false })); if (d.assign === 'rotate' && partner) d.who = d.who === me.id ? partner : d.who === partner ? me.id : partner; }
  const written=await db.prepare("UPDATE dw_items SET data=?,date=?,version=version+1,updated=?,updated_by=? WHERE id=? AND version=? AND deleted=0").bind(JSON.stringify(d),d.due||'',Date.now(),me.id,t.row.id,t.row.version).run();
  if(!written.meta.changes)return json({error:'Task changed. Refresh to review it.'},409);
  await bump(db,'task');
  await logAct(db, me.id, 'task', t.row.id, 'done', d, { summary: `${d.petId ? 'pet care' : 'chore'} done: ${d.title}` });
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

// ---------- photos (private R2 storage; members only) ----------
export const PHOTO_MAX = 2.5 * 1024 * 1024, THUMB_MAX = 300 * 1024, MAX_PHOTOS = 3000;
const hex = n => [...crypto.getRandomValues(new Uint8Array(n))].map(x => x.toString(16).padStart(2, '0')).join('');
// The phone shrinks each photo and re-saves it (that drops location and camera data) and sends a full and a small copy.
export async function uploadPhoto(env, me, request) {
  const db = env.ARCADE; await dataTables(db);
  if (!env.UPLOADS || typeof env.UPLOADS.put !== 'function') return json({ error: 'Photo storage isn’t switched on.' }, 503);
  if (Number(request.headers.get('Content-Length') || 0) > PHOTO_MAX + THUMB_MAX + 20000) return json({ error: 'That photo is too big.' }, 413);
  const f = await request.formData().catch(() => null); if (!f) return json({ error: 'Bad request.' }, 400);
  return storePhoto(env, me.id, f);
}
// the checks and storage behind every photo (yours, and a pet sitter's through their link): JPG/WEBP only, checked by
// its bytes, no location/camera data, size limits, library cap. opts.caption overrides the form's caption.
export async function storePhoto(env, ownerId, f, opts = {}) {
  const db = env.ARCADE; await dataTables(db);
  if (!env.UPLOADS || typeof env.UPLOADS.put !== 'function') return json({ error: 'Photo storage isn’t switched on.' }, 503);
  const full = f.get('full'), thumb = f.get('thumb');
  if (!full || !thumb || typeof full.arrayBuffer !== 'function' || typeof thumb.arrayBuffer !== 'function') return json({ error: 'Bad request.' }, 400);
  if (full.size > PHOTO_MAX || thumb.size > THUMB_MAX) return json({ error: 'That photo is too big.' }, 413);
  const fb = new Uint8Array(await full.arrayBuffer()), tb = new Uint8Array(await thumb.arrayBuffer());
  const a = sniff(fb), t = sniff(tb);
  if (!['image/webp', 'image/jpeg'].includes(a.type) || !['image/webp', 'image/jpeg'].includes(t.type)) return json({ error: 'Only photos (JPG or WEBP) can be added.' }, 415);
  if (a.exif || t.exif) return json({ error: 'That photo still has location/camera data in it. Add it through DayWeaver’s photo button, which removes it.' }, 400);
  if ((await db.prepare("SELECT COUNT(*) AS n FROM dw_items WHERE kind = 'photo' AND deleted = 0").first()).n >= MAX_PHOTOS) return json({ error: 'The photo library is full. Remove some first.' }, 413);
  const id = hex(12), rkey = `private/dayweave/${hex(16)}`, tkey = rkey + '-t', now = Date.now();
  const date = okDate(String(f.get('date') || '')) ? f.get('date') : new Date().toISOString().slice(0, 10);
  await env.UPLOADS.put(rkey, fb, { httpMetadata: { contentType: a.type } });
  await env.UPLOADS.put(tkey, tb, { httpMetadata: { contentType: t.type } });
  const data = { rkey, tkey, type: a.type, w: num(f.get('w'), 1, 10000) || 0, h: num(f.get('h'), 1, 10000) || 0, bytes: fb.length + tb.length, by: ownerId, date, caption: line(opts.caption ?? f.get('caption'), 140), ...(opts.from ? { from: line(opts.from, 40) } : {}) };
  await db.prepare('INSERT INTO dw_items (id, kind, owner, date, data, version, created, updated, updated_by) VALUES (?, ?, ?, ?, ?, 1, ?, ?, ?)').bind(id, 'photo', ownerId, date, JSON.stringify(data), now, now, ownerId).run();
  await bump(db, 'photo');
  const { rkey: _r, tkey: _t, ...pub } = data;
  return json({ ok: true, item: { id, kind: 'photo', owner: ownerId, version: 1, ...pub } });
}
export async function photoFile(env, q) {
  const db = env.ARCADE; await dataTables(db);
  const r = await getRow(db, q.get('id'), 'photo'); if (!r || !env.UPLOADS) return json({ error: 'Not found.' }, 404);
  const obj = await env.UPLOADS.get(q.get('s') === 't' ? r.d.tkey : r.d.rkey); if (!obj) return json({ error: 'Not found.' }, 404);
  return new Response(obj.body, { headers: { 'Content-Type': r.d.type === 'image/jpeg' ? 'image/jpeg' : 'image/webp', 'Cache-Control': 'private, max-age=604800, immutable', 'Content-Disposition': `inline; filename="dayweave-${r.row.id}.${r.d.type === 'image/jpeg' ? 'jpg' : 'webp'}"` } });
}

// Restaurants and other date ideas: "would you go back?" is personal, so each person only sets their own
export async function ideaRate(env, me, b) {
  const db = env.ARCADE; await dataTables(db);
  const r = await getRow(db, b?.id, 'dateidea'); if (!r) return json({ error: 'That’s gone.' }, 404);
  const v = ['yes', 'maybe', 'no'].includes(b?.value) ? b.value : '';
  r.d.ratings = { ...(r.d.ratings || {}) }; if (v) r.d.ratings[me.id] = v; else delete r.d.ratings[me.id];
  await putRow(db, me.id, r.row, r.d); return json({ ok: true, ratings: r.d.ratings });
}
// Several date ideas at once (a pasted list); names already saved are skipped
export async function bulkIdeas(env, me, b) {
  const db = env.ARCADE; await dataTables(db);
  const list = Array.isArray(b?.items) ? b.items : null; if (!list || !list.length || list.length > 100) return json({ error: 'Add between 1 and 100 at once.' }, 400);
  const have = new Set((await db.prepare("SELECT data FROM dw_items WHERE kind = 'dateidea' AND deleted = 0").all()).results.map(r => { try { return JSON.parse(r.data).title.toLowerCase(); } catch { return ''; } }));
  const ops = [], now = Date.now(); let skipped = 0;
  for (const x of list) {
    const v = V.dateidea({ title: x?.title, category: x?.category, visited: !!x?.visited, location: x?.location }, me.id, '', null); if (v.error) continue;
    const k = v.data.title.toLowerCase(); if (have.has(k)) { skipped++; continue; } have.add(k);
    if (v.data.visited) v.data.visitedOn = '';  // from a list: been there, date unknown
    ops.push(db.prepare('INSERT INTO dw_items (id, kind, owner, date, data, version, created, updated, updated_by) VALUES (?, ?, ?, ?, ?, 1, ?, ?, ?)').bind(crypto.randomUUID().replace(/-/g, '').slice(0, 24), 'dateidea', me.id, '', JSON.stringify(v.data), now, now, me.id));
  }
  if (ops.length) { await db.batch(ops); await bump(db, 'dateidea'); }
  return json({ ok: true, added: ops.length, skipped });
}

// ---------- activity history, undo, recently deleted, search ----------
const canTouch = (row, me) => row.kind!=='favor' && !(OWNER_ONLY.has(row.kind) && row.owner !== me && !(row.kind === 'note' && (() => { try { return JSON.parse(row.data).visibility === 'shared'; } catch { return false; } })()));
export async function activity(env, me) {
  const db = env.ARCADE; await dataTables(db); await activityTables(db);
  const rows = (await db.prepare("SELECT a.id, a.at, a.user_id, a.kind, a.item_id, a.action, a.summary, a.ver, a.undone, CASE WHEN a.kind='shift' THEN a.before END AS oldShift, a.before != '' AS hasBefore, i.version AS cur, i.deleted AS del, i.owner AS iowner, i.kind AS ikind, i.data AS idata FROM dw_activity a LEFT JOIN dw_items i ON i.id = a.item_id WHERE (a.private_to = '' OR a.private_to = ?) AND a.at > ? ORDER BY a.id DESC LIMIT 150").bind(me.id, Date.now() - 90 * 864e5).all()).results;
  return json({ items: rows.map(r => {
    const touch = r.ikind==='shift' && me.scheduleAdmin===true ? true : r.iowner ? canTouch({ kind: r.ikind, owner: r.iowner, data: r.idata }, me.id) : false;
    const can = !r.undone && touch && r.cur === r.ver && ((r.action === 'create' && !r.del) || (r.action === 'update' && r.hasBefore && !r.del) || (r.action === 'delete' && r.del && r.kind !== 'photo'));
    return { previous:r.kind==='shift' && (r.iowner===me.id||me.scheduleAdmin===true) && r.action==='update' && !r.del && r.oldShift ? {...JSON.parse(r.oldShift),id:r.item_id,version:r.cur}:undefined, id: r.id, at: r.at, by: r.user_id, kind: r.kind, itemId: r.item_id, action: r.action, summary: r.summary, undone: !!r.undone, canUndo: can, changedSince: !r.undone && touch && r.cur != null && r.cur !== r.ver && ['create', 'update'].includes(r.action) };
  }) });
}
export async function undo(env, me, b) {
  const db = env.ARCADE; await dataTables(db); await activityTables(db);
  const a = await db.prepare('SELECT * FROM dw_activity WHERE id = ? AND (private_to = \'\' OR private_to = ?)').bind(Number(b?.id) || 0, me.id).first();
  if (!a || a.undone) return json({ error: 'That can’t be undone.' }, 404);
  const row = await db.prepare('SELECT * FROM dw_items WHERE id = ?').bind(a.item_id).first();
  if (!row || !(row.kind==='shift'&&me.scheduleAdmin===true)&&!canTouch(row, me.id) || SELF_ONLY.has(row.kind)) return json({ error: 'That can’t be undone.' }, 404);
  if (row.version !== a.ver) return json({ error: 'It changed after that, so undoing would overwrite the newer version. Open it and change it instead.', changed: true }, 409);
  const now = Date.now(); let r;
  if (a.action === 'create' && !row.deleted) r = await db.prepare('UPDATE dw_items SET deleted = ?, version = version + 1, updated = ?, updated_by = ? WHERE id = ? AND version = ?').bind(now, now, me.id, row.id, a.ver).run();
  else if (a.action === 'update' && !row.deleted && a.before) r = await db.prepare('UPDATE dw_items SET data = ?, date = ?, version = version + 1, updated = ?, updated_by = ? WHERE id = ? AND version = ?').bind(a.before, a.bdate, now, me.id, row.id, a.ver).run();
  else if (a.action === 'delete' && row.deleted && row.kind !== 'photo') r = await db.prepare('UPDATE dw_items SET deleted = 0, version = version + 1, updated = ?, updated_by = ? WHERE id = ? AND version = ?').bind(now, me.id, row.id, a.ver).run();
  else return json({ error: 'That can’t be undone.' }, 400);
  if (!r.meta?.changes) return json({ error: 'It changed a moment ago. Try again.', changed: true }, 409);
  await db.prepare('UPDATE dw_activity SET undone = 1 WHERE id = ?').bind(a.id).run();
  let d = {}; try { d = JSON.parse(a.action === 'update' ? a.before : row.data); } catch {}
  await logAct(db, me.id, row.kind, row.id, 'undo', d, { summary: `undid: ${a.summary}`, owner: row.owner });
  await bump(db, row.kind);
  return json({ ok: true, kind: row.kind });
}
export async function deletedList(env, me) {
  const db = env.ARCADE; await dataTables(db);
  const rows = (await db.prepare("SELECT * FROM dw_items WHERE deleted > ? AND kind NOT IN ('secret', 'vault', 'photo', 'audio', 'late', 'status', 'trip', 'weekplan', 'fitday', 'fitlift', 'fitfood', 'fitroutine', 'fitplan', 'fitphoto') ORDER BY deleted DESC LIMIT 200").bind(Date.now() - 30 * 864e5).all()).results;
  return json({ items: rows.map(r => ({ r, v: forViewer(parse(r), me.id) })).filter(x => x.v && !x.v.busy).map(({ r, v }) => ({ id: r.id, kind: r.kind, deleted: r.deleted, by: r.updated_by, summary: describe(r.kind, v), canRestore: (r.kind==='shift'&&me.scheduleAdmin===true)||canTouch(r, me.id) })) });
}
export async function restoreItem(env, me, b) {
  const db = env.ARCADE; await dataTables(db);
  const row = await db.prepare('SELECT * FROM dw_items WHERE id = ? AND deleted > 0').bind(String(b?.id || '')).first();
  if (!row || SELF_ONLY.has(row.kind) || row.kind === 'photo' || !forViewer(parse(row), me.id) || (!(row.kind==='shift'&&me.scheduleAdmin===true)&&!canTouch(row, me.id))) return json({ error: 'That can’t be restored.' }, 404);
  await db.prepare('UPDATE dw_items SET deleted = 0, version = version + 1, updated = ?, updated_by = ? WHERE id = ?').bind(Date.now(), me.id, row.id).run();
  let d = {}; try { d = JSON.parse(row.data); } catch {}
  await logAct(db, me.id, row.kind, row.id, 'restore', d, { owner: row.owner });
  await bump(db, row.kind);
  return json({ ok: true, kind: row.kind });
}
// Search everything the person is allowed to see. Matching is re-checked on what they'd actually get back, so the
// other person's private details can't be found (or counted) by searching for them.
const SEARCH_SKIP = ['secret', 'vault', 'late', 'status', 'trip', 'weekplan', 'photo', 'audio', 'mood', 'eatround', 'sitter', ...FIT_KINDS];
const visibleText = v => { const { id, kind, owner, version, updated, updatedBy, favs, pins, votes, ratings, swipes, history, progress, refs, ...rest } = v; return JSON.stringify(rest).toLowerCase(); };
export async function search(env, me, q) {
  const db = env.ARCADE; await dataTables(db);
  const term = String(q.get('q') || '').trim().toLowerCase().slice(0, 60); if (term.length < 2) return json({ results: [] });
  const like = '%' + term.replace(/[\\%_]/g, c => '\\' + c) + '%';
  const rows = (await db.prepare(`SELECT * FROM dw_items WHERE deleted = 0 AND kind NOT IN (${SEARCH_SKIP.map(() => '?').join(',')}) AND lower(data) LIKE ? ESCAPE '\\' ORDER BY updated DESC LIMIT 400`).bind(...SEARCH_SKIP, like).all()).results;
  const out = [];
  for (const r of rows) { const v = forViewer(parse(r), me.id); if (!v || v.busy || !visibleText(v).includes(term)) continue; out.push({ id: r.id, kind: r.kind, date: r.date, title: describe(r.kind, v) }); if (out.length >= 80) break; }
  return json({ results: out });
}

// ---------- Phase 6: safe retries, export, usage ----------
// A change made offline is sent again after reconnecting. Each one carries an id, so sending it twice never applies it twice.
export async function opSeen(db, me, op) { await db.prepare('CREATE TABLE IF NOT EXISTS dw_ops (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, at INTEGER NOT NULL)').run(); return !!(await db.prepare('SELECT 1 FROM dw_ops WHERE id = ? AND user_id = ?').bind(op, me).first()); }
export async function opDone(db, me, op) { await db.prepare('INSERT OR IGNORE INTO dw_ops (id, user_id, at) VALUES (?, ?, ?)').bind(op, me, Date.now()).run(); if (Math.random() < 0.02) await db.prepare('DELETE FROM dw_ops WHERE at < ?').bind(Date.now() - 14 * 864e5).run(); }
// Everything this person can see, as one file. The other person's private details and anyone's Surprise Mode are left out.
export async function exportData(env, me) {
  const db = env.ARCADE; await dataTables(db);
  const rows = (await db.prepare("SELECT * FROM dw_items WHERE deleted = 0 AND kind NOT IN ('secret', 'vault', 'late', 'status') ORDER BY kind, date").all()).results;
  const items = {}; for (const r of rows) { const v = forViewer(parse(r), me.id); if (!v) continue; (items[r.kind] = items[r.kind] || []).push(v); }
  const users = (await db.prepare('SELECT id, name FROM dw_users').all()).results, hh = {};
  for (const r of (await db.prepare('SELECT k, v FROM dw_household').all()).results) hh[r.k] = r.v;
  const body = JSON.stringify({ app: 'DayWeaver', exported: new Date().toISOString(), by: me.name, people: users, household: hh, note: 'Surprise Mode isn’t included (it’s encrypted on your phone). Photos are listed; download them from DayWeaver.', items }, null, 1);
  return new Response(body, { headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'private, no-store', 'Content-Disposition': `attachment; filename="dayweave-export-${new Date().toISOString().slice(0, 10)}.json"` } });
}
// For the owner page: how much of Cloudflare's free tier DayWeaver uses
export async function usage(env) {
  const db = env.ARCADE; await dataTables(db);
  const kinds = (await db.prepare("SELECT kind, COUNT(*) AS n, SUM(length(data)) AS bytes FROM dw_items WHERE deleted = 0 GROUP BY kind ORDER BY n DESC").all()).results;
  let photoBytes = 0, photos = 0; for (const r of (await db.prepare("SELECT data FROM dw_items WHERE kind = 'photo' AND deleted = 0").all()).results) { try { photoBytes += JSON.parse(r.data).bytes || 0; photos++; } catch {} }
  const count = async t => { try { return (await db.prepare(`SELECT COUNT(*) AS n FROM ${t}`).first()).n; } catch { return 0; } };
  const r = await db.prepare('SELECT 1').run(); const dbBytes = r?.meta?.size_after ?? null;
  const today = new Date().toISOString().slice(0, 10);
  return { kinds, photos, photoBytes, dbBytes, reads: Number((await db.prepare('SELECT value FROM site_settings WHERE key = ?').bind('dw:reads:' + await hhToday(db)).first())?.value || 0), readsMax: 60, inbox: await count('dw_inbox'), activity: await count('dw_activity'), devices: await count('dw_push'), limits: { d1: 5e9, r2: 10e9 }, today };
}

// ---------- Date Night Draft ----------
export async function ideaSwipe(env, me, b) {
  const db = env.ARCADE; await dataTables(db);
  const r = await getRow(db, b?.id, 'dateidea'); if (!r) return json({ error: 'That’s gone.' }, 404);
  const v = ['yes', 'no'].includes(b?.value) ? b.value : '';
  r.d.swipes = { ...(r.d.swipes || {}) }; if (v) r.d.swipes[me.id] = v; else delete r.d.swipes[me.id];
  await putRow(db, me.id, r.row, r.d);
  const other = await db.prepare('SELECT id FROM dw_users WHERE id != ? LIMIT 1').bind(me.id).first();
  const match = v === 'yes' && other && r.d.swipes[other.id] === 'yes';
  if (match) { const { notify } = await import('./dayweave-notify.js'); for (const u of [me.id, other.id]) await notify(env, u, { cat: 'together', title: `It’s a match: ${r.d.title} 💜`, body: 'You both said yes. Plan it?', act: 'ideaOpen', arg: r.row.id, k: `match:${r.row.id}` }).catch(() => {}); }
  return json({ ok: true, match: !!match });
}
export async function draftReset(env, me) {
  const db = env.ARCADE; await dataTables(db);
  const rows = (await db.prepare("SELECT * FROM dw_items WHERE kind = 'dateidea' AND deleted = 0").all()).results; let n = 0;
  for (const row of rows) { const d = JSON.parse(row.data); if (d.swipes && d.swipes[me.id]) { delete d.swipes[me.id]; await putRow(db, me.id, row, d); n++; } }
  return json({ ok: true, cleared: n });
}

// ---------- voice notes (private R2 storage, members only; sealed with a shift-end note until it unlocks) ----------
export const AUDIO_MAX = 3 * 1024 * 1024;
function audioType(b) {
  if (b.length > 12 && b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3) return 'audio/webm';
  if (b.length > 12 && b[4] === 0x66 && b[5] === 0x74 && b[6] === 0x79 && b[7] === 0x70) return 'audio/mp4';
  if (b.length > 4 && b[0] === 0x4f && b[1] === 0x67 && b[2] === 0x67 && b[3] === 0x53) return 'audio/ogg';
  return '';
}
export async function uploadAudio(env, me, request) {
  const db = env.ARCADE; await dataTables(db);
  if (!env.UPLOADS || typeof env.UPLOADS.put !== 'function') return json({ error: 'Voice notes aren’t switched on.' }, 503);
  if (Number(request.headers.get('Content-Length') || 0) > AUDIO_MAX + 20000) return json({ error: 'That recording is too long.' }, 413);
  const f = await request.formData().catch(() => null), file = f && f.get('audio');
  if (!file || typeof file.arrayBuffer !== 'function' || file.size > AUDIO_MAX || file.size < 100) return json({ error: 'Record something first.' }, 400);
  const bytes = new Uint8Array(await file.arrayBuffer()), type = audioType(bytes); if (!type) return json({ error: 'That isn’t a recording DayWeaver can play.' }, 415);
  if ((await db.prepare("SELECT COUNT(*) AS n FROM dw_items WHERE kind = 'audio' AND deleted = 0").first()).n >= 1000) return json({ error: 'Too many voice notes saved. Delete some first.' }, 413);
  const seal = Number(f.get('sealUntil')) || 0, id = hex(12), rkey = `private/dayweave/${hex(16)}-a`, now = Date.now();
  await env.UPLOADS.put(rkey, bytes, { httpMetadata: { contentType: type } });
  const data = { rkey, type, bytes: bytes.length, secs: num(f.get('secs'), 0, 300) || 0, by: me.id, sealUntil: seal > now && seal < now + 60 * 864e5 ? Math.round(seal) : 0 };
  await db.prepare('INSERT INTO dw_items (id, kind, owner, date, data, version, created, updated, updated_by) VALUES (?, ?, ?, ?, ?, 1, ?, ?, ?)').bind(id, 'audio', me.id, '', JSON.stringify(data), now, now, me.id).run();
  await bump(db, 'audio');
  const { rkey: _r, ...pub } = data;
  return json({ ok: true, item: { id, kind: 'audio', owner: me.id, version: 1, ...pub } });
}
// iPhones play recordings in pieces (byte ranges), so this answers range requests too
export async function audioFile(env, me, request) {
  const db = env.ARCADE; await dataTables(db);
  const q = new URL(request.url).searchParams, r = await getRow(db, q.get('id'), 'audio');
  if (!r || !env.UPLOADS || (r.row.owner !== me.id && r.d.sealUntil > Date.now())) return json({ error: 'Not found.' }, 404);
  const size = r.d.bytes, m = /^bytes=(\d*)-(\d*)$/.exec(request.headers.get('Range') || '');
  const head = { 'Content-Type': r.d.type, 'Cache-Control': 'private, max-age=604800', 'Accept-Ranges': 'bytes' };
  if (m && size) {
    let a = m[1] === '' ? Math.max(0, size - Number(m[2])) : Number(m[1]), z = m[1] !== '' && m[2] !== '' ? Number(m[2]) : size - 1; z = Math.min(z, size - 1);
    if (a > z || a >= size) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${size}` } });
    const obj = await env.UPLOADS.get(r.d.rkey, { range: { offset: a, length: z - a + 1 } }); if (!obj) return json({ error: 'Not found.' }, 404);
    const body = obj.body || (obj.arrayBuffer ? await obj.arrayBuffer() : null);
    return new Response(body, { status: 206, headers: { ...head, 'Content-Range': `bytes ${a}-${z}/${size}`, 'Content-Length': String(z - a + 1) } });
  }
  const obj = await env.UPLOADS.get(r.d.rkey); if (!obj) return json({ error: 'Not found.' }, 404);
  return new Response(obj.body, { headers: head });
}

export { bump as bumpKind, getRow, putRow };
