// DayWeave schedule-clash fixer. When a shift lands (or a plan, event or surprise moves), this checks the next three
// weeks for anything work now runs into, and works out the best day to move it to:
//   • a loose plan, when either of you works during that part of the day (the plan is for both of you)
//   • a calendar event, when its owner works during it (private events only ever show to their owner)
//   • a surprise, when either of you works during it — shown only to the person planning it, so it stays a surprise
//   • a pet feeding time, when everyone in the house is at work for it (suggests the pet sitter link)
// Fixes are one tap: "Move to Thu" picks the soonest day in the next two weeks when the clash goes away. "Keep it"
// hides that clash until something about it changes.
import { json } from './dayweave.js';

const PART = { morning: [6 * 60, 12 * 60], afternoon: [12 * 60, 17 * 60], evening: [17 * 60, 21 * 60], tonight: [19 * 60, 23 * 60 + 30] };
const WORK = ['scheduled', 'completed'];
const tmin = s => { const [h, m] = String(s).split(':').map(Number); return h * 60 + m; };
const addDays = (iso, n) => new Date(Date.parse(iso + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10);
const dayShort = iso => new Date(iso + 'T12:00:00Z').toLocaleDateString('en-US', { timeZone: 'UTC', weekday: 'short' });
const dayLong = iso => new Date(iso + 'T12:00:00Z').toLocaleDateString('en-US', { timeZone: 'UTC', weekday: 'long', month: 'short', day: 'numeric' });
const t12 = m => { m = ((m % 1440) + 1440) % 1440; const h = Math.floor(m / 60), mm = m % 60; return `${h % 12 || 12}${mm ? ':' + String(mm).padStart(2, '0') : ''} ${h < 12 ? 'AM' : 'PM'}`; };

async function load(db) {
  const rows = (await db.prepare("SELECT id, kind, owner, version, data FROM dw_items WHERE deleted = 0 AND kind IN ('shift', 'event', 'plan', 'surprise', 'pet', 'sitter')").all()).results;
  const D = { shift: [], event: [], plan: [], surprise: [], pet: [], sitter: [] };
  for (const r of rows) { try { D[r.kind].push({ id: r.id, owner: r.owner, version: r.version, ...JSON.parse(r.data) }); } catch {} }
  const users = (await db.prepare('SELECT id, name FROM dw_users').all()).results;
  let keep = []; try { keep = JSON.parse((await db.prepare("SELECT v FROM dw_household WHERE k = 'clashKeep'").first())?.v || '[]'); } catch {}
  return { D, users, keep: new Set(keep) };
}
// minutes of work on a date for a person, as [start, end] ranges (an overnight shift spills into the next day)
function workOn(D, uid, iso) {
  const out = [];
  for (const s of D.shift) {
    if (s.owner !== uid || !WORK.includes(s.status) || !s.start || !s.end) continue;
    const a = tmin(s.start), z = tmin(s.end);
    if (s.date === iso) out.push([a, s.overnight ? 1440 : z]);
    if (s.overnight && s.date === addDays(iso, -1)) out.push([0, z]);
  }
  return out;
}
const hits = (ranges, a, z) => ranges.find(([x, y]) => x < z && y > a);
const busyAt = (D, uid, iso, a, z, skipId) => hits(workOn(D, uid, iso), a, z) || D.event.some(e => e.id !== skipId && e.owner === uid && e.date === iso && e.blocks !== false && !e.allDay && e.start && tmin(e.start) < z && tmin(e.end) > a);
// the soonest days (up to 2) in the next two weeks, from `from`, when none of `who` is busy for [a, z)
function freeDays(D, who, from, today, a, z, skipId) {
  const out = []; for (let i = 1; i <= 14 && out.length < 2; i++) { const d = addDays(from, i); if (d < today) continue; if (!who.some(u => busyAt(D, u, d, a, z, skipId))) out.push(d); }
  if (from > today) for (let i = 1; i <= 7 && out.length < 2; i++) { const d = addDays(from, -i); if (d <= today) break; if (!who.some(u => busyAt(D, u, d, a, z, skipId)) && !out.includes(d)) out.unshift(d); }
  return out.sort().slice(0, 2);
}
const keyOf = (kind, it, extra = '') => `${kind}:${it.id}:${it.version || 0}:${it.date}${extra}`;

// every clash this person may see, for the next `days` days
export function clashesFor(ctx, viewer, today, days = 21) {
  const { D, users, keep } = ctx, ids = users.map(u => u.id), name = id => (users.find(u => u.id === id) || {}).name || 'Someone';
  const end = addDays(today, days), out = [];
  const whoWorks = (uids, iso, a, z) => uids.map(u => { const h = hits(workOn(D, u, iso), a, z); return h ? { u, h } : null; }).filter(Boolean);
  const shiftText = (w, viewerId) => w.map(x => `${x.u === viewerId ? 'you' : name(x.u)} work${x.u === viewerId ? '' : 's'} ${t12(x.h[0])}–${t12(x.h[1])}`).join(' and ');
  for (const p of D.plan) {
    if (p.status !== 'open' || !PART[p.part] || p.date < today || p.date > end) continue;
    const [a, z] = PART[p.part], w = whoWorks(ids, p.date, a, z); if (!w.length) continue;
    const key = keyOf('plan', p); if (keep.has(key)) continue;
    out.push({ key, kind: 'plan', id: p.id, date: p.date, title: p.title, what: `${p.part === 'tonight' ? 'Tonight' : p.part[0].toUpperCase() + p.part.slice(1)} plan`, why: `${shiftText(w, viewer)}`, moves: freeDays(D, ids, p.date, today, a, z) });
  }
  for (const e of D.event) {
    if (e.allDay || !e.start || e.blocks === false || e.date < today || e.date > end) continue;
    if (e.visibility === 'private' && e.owner !== viewer) continue;
    const a = tmin(e.start), z = Math.max(a + 15, tmin(e.end)), w = whoWorks([e.owner], e.date, a, z); if (!w.length) continue;
    const key = keyOf('event', e); if (keep.has(key)) continue;
    out.push({ key, kind: 'event', id: e.id, date: e.date, title: e.title, what: `${t12(a)} event`, why: shiftText(w, viewer), moves: e.owner === viewer ? freeDays(D, [e.owner], e.date, today, a, z, e.id) : [], mine: e.owner === viewer });
  }
  for (const s of D.surprise) {
    if (s.owner !== viewer || s.date < today || s.date > end) continue;  // only the planner ever sees a surprise's clash
    const a = tmin(s.time), z = Math.min(1440, a + 180), w = whoWorks(ids, s.date, a, z); if (!w.length) continue;
    const key = keyOf('surprise', s); if (keep.has(key)) continue;
    out.push({ key, kind: 'surprise', id: s.id, date: s.date, title: s.title, what: `${t12(a)} surprise`, why: shiftText(w, viewer), moves: freeDays(D, ids, s.date, today, a, z) });
  }
  const pets = D.pet.filter(p => (p.feedTimes || []).length);
  if (pets.length) for (let i = 0; i <= days; i++) {
    const iso = addDays(today, i);
    for (const ft of [...new Set(pets.flatMap(p => p.feedTimes))]) {
      const m = tmin(ft); if (!ids.every(u => hits(workOn(D, u, iso), m, m + 1))) continue;
      if (D.sitter.some(x => x.from <= iso && x.to >= iso)) continue;  // a pet sitter link covers that day
      const key = `feed:${iso}@${ft}`; if (keep.has(key)) continue;
      const names = pets.filter(p => p.feedTimes.includes(ft)).map(p => p.name);
      out.push({ key, kind: 'feed', date: iso, title: `${names.length > 2 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : names.join(' and ')}’s ${t12(m)} feeding`, what: 'Feeding', why: ids.length > 1 ? 'you’re both at work' : 'you’re at work', moves: [] });
    }
  }
  return out.sort((x, y) => x.date.localeCompare(y.date));
}
const labelDay = (iso, today) => iso === today ? 'today' : iso === addDays(today, 1) ? 'tomorrow' : dayShort(iso);

// ---------- members ----------
export async function clashList(env, me) {
  const { hhToday } = await import('./dayweave-data.js'), db = env.ARCADE, today = await hhToday(db), list = clashesFor(await load(db), me.id, today);
  return json({ clashes: list.map(c => ({ ...c, when: dayLong(c.date), moves: c.moves.map(d => ({ date: d, label: labelDay(d, today) })) })) });
}
// "Keep it": hide this clash (until the plan, event or surprise changes, or for that feeding)
export async function clashKeep(env, me, b) {
  const db = env.ARCADE, key = String(b?.key || '').slice(0, 120); if (!/^(plan|event|surprise):[A-Za-z0-9]+:\d+:\d{4}-\d{2}-\d{2}$|^feed:\d{4}-\d{2}-\d{2}@\d{2}:\d{2}$/.test(key)) return json({ error: 'Bad request.' }, 400);
  let keep = []; try { keep = JSON.parse((await db.prepare("SELECT v FROM dw_household WHERE k = 'clashKeep'").first())?.v || '[]'); } catch {}
  keep = [...keep.filter(k => k !== key), key].slice(-200);
  await db.prepare("INSERT INTO dw_household (k, v) VALUES ('clashKeep', ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v").bind(JSON.stringify(keep)).run();
  return json({ ok: true });
}
// right after a shift, plan, event or surprise is saved: tell each of you about any new clash (once per clash)
export async function clashNotify(env, nowMs) {
  try {
    const db = env.ARCADE, { hhToday } = await import('./dayweave-data.js'), { notify, ruleOn, prefsOf, localNow } = await import('./dayweave-notify.js');
    let tz = 'America/New_York'; try { const r = await db.prepare("SELECT v FROM dw_household WHERE k = 'timezone'").first(); if (r?.v) tz = r.v; } catch {}
    const today = nowMs ? localNow(tz, nowMs).iso : await hhToday(db), ctx = await load(db), us = (await db.prepare('SELECT id, prefs FROM dw_users').all()).results;
    for (const u of us) {
      if (!ruleOn(prefsOf(u), 'planClash')) continue;
      for (const c of clashesFor(ctx, u.id, today)) {
        const fix = c.moves.length ? ` · ${labelDay(c.moves[0], today)} works` : c.kind === 'feed' ? ' · send a sitter link?' : '';
        await notify(env, u.id, { cat: c.kind === 'feed' ? 'pets' : 'together', title: c.kind === 'feed' ? `🔀 No one’s home for ${c.title}` : `🔀 “${c.title}” clashes with work`, body: `${dayLong(c.date)}: ${c.why}${fix}`, act: 'openClashes', arg: '', k: `clash:${c.key}` }).catch(() => {});
      }
    }
  } catch {}
}
