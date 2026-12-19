// DayWeaver pet hub: "Fed already?" for every pet, shared by both of you and the pet sitter.
// Each pet can have feeding times (up to 4). A feed counts toward the meal it's closest to: from 2 hours before a
// feeding time until the next one. Tapping "Fed" a second time for the same meal shows who fed them and when, and only
// records it if you say so. With no feeding times set, a feed in the last 4 hours counts as "fed recently".
// Records and reminders only: DayWeaver never says how much to feed or gives medical advice.
import { json } from './dayweave.js';

const EARLY = 120, RECENT = 4 * 3600000;
const tmin = s => { const [h, m] = String(s).split(':').map(Number); return h * 60 + m; };
const addDays = (iso, n) => new Date(Date.parse(iso + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10);
async function local(db, nowMs) {
  const { localNow } = await import('./dayweave-notify.js');
  let tz = 'America/New_York'; try { const r = await db.prepare("SELECT v FROM dw_household WHERE k = 'timezone'").first(); if (r?.v) { new Intl.DateTimeFormat('en-US', { timeZone: r.v }); tz = r.v; } } catch {}
  return { ...localNow(tz, nowMs), tz };
}
// which meal "now" belongs to: { key: 'YYYY-MM-DD@HH:MM', time: 'HH:MM' } or null when the pet has no feeding times
export function feedSlot(times, iso, min) {
  const t = (times || []).filter(x => /^\d{2}:\d{2}$/.test(x)).sort(); if (!t.length) return null;
  let i = -1; t.forEach((x, j) => { if (min >= tmin(x) - EARLY) i = j; });
  return i < 0 ? { key: `${addDays(iso, -1)}@${t[t.length - 1]}`, time: t[t.length - 1] } : { key: `${iso}@${t[i]}`, time: t[i] };
}
export function lastFeedFor(pet, slot, nowMs) {
  const fed = pet.fed || [];
  return slot ? fed.filter(f => f.slot === slot.key).at(-1) || null : fed.filter(f => nowMs - f.at < RECENT).at(-1) || null;
}
// today's meals for a pet: [{ time, fed: {at, by, sitter} | null }]
export function todayMeals(pet, iso) {
  const t = (pet.feedTimes || []).slice().sort();
  return t.map(time => ({ time, fed: (pet.fed || []).filter(f => f.slot === `${iso}@${time}`).at(-1) || null }));
}
// who: { by: userId } or { by: ownerId, sitter: 'Name' }
export async function recordFeed(db, petId, who, force, nowMs = Date.now()) {
  const { getRow, bumpKind } = await import('./dayweave-data.js');
  const L = await local(db, nowMs);
  for (let attempt = 0; attempt < 3; attempt++) {  // both of you tapping at once: only one feed lands, the other sees it
    const r = await getRow(db, petId, 'pet'); if (!r) return { error: json({ error: 'That pet is gone.' }, 404) };
    const slot = feedSlot(r.d.feedTimes, L.iso, L.min), last = lastFeedFor(r.d, slot, nowMs);
    if (last && (!force || last.at===nowMs)) return { already: last, slot, pet: r.d };
    const d = r.d; d.fed = [...(d.fed || []).filter(f => nowMs - f.at < 14 * 864e5).slice(-59), { at: nowMs, by: who.by, ...(who.sitter ? { sitter: who.sitter } : {}), slot: slot ? slot.key : '' }].sort((a,b)=>a.at-b.at);
    const u = await db.prepare('UPDATE dw_items SET data = ?, version = version + 1, updated = ?, updated_by = ? WHERE id = ? AND version = ?').bind(JSON.stringify(d), nowMs, who.by, r.row.id, r.row.version).run();
    if (u.meta?.changes) {
      if(slot){
        const {refreshFeeding}=await import('./dayweave-notify.js');
        await refreshFeeding(db,'petfeed:'+slot.key).catch(()=>{});
      }
      await bumpKind(db, 'pet'); return { ok: true, slot, pet: d }; }
  }
  return { error: json({ error: 'Try that again.' }, 409) };
}
// members: POST pet-fed { id, force }
export async function petFed(env, me, b) {
  const db=env.ARCADE,now=Date.now(),at=b?.fedAt??now;
  if(!Number.isSafeInteger(at)||at>now+120000||at<now-7*86400000)return json({error:'Check the feeding time before recording this meal.'},409);
  const res=await recordFeed(db,b?.id,{by:me.id},b?.force===true&&at>=now-120000,Math.min(now,at));
  if (res.error) return res.error;
  if (res.already) return json({ already: res.already, time: res.slot?.time || '' }, 409);
  const { getRow } = await import('./dayweave-data.js'), row = await getRow(db, b.id, 'pet');
  return json({ ok: true, item: { id: row.row.id, kind: 'pet', owner: row.row.owner, version: row.row.version, ...row.d } });
}
// members: POST pet-unfed { id, at } — undo a feed that was tapped by mistake (your own, within an hour)
export async function petUnfed(env, me, b) {
  const db = env.ARCADE, { getRow, putRow, bumpKind } = await import('./dayweave-data.js');
  const r = await getRow(db, b?.id, 'pet'); if (!r) return json({ error: 'That pet is gone.' }, 404);
  const at = Number(b?.at), f = (r.d.fed || []).find(x => x.at === at && x.by === me.id && !x.sitter);
  if (!f || Date.now() - at > 3600000) return json({ error: 'Only a feed you tapped in the last hour can be undone.' }, 400);
  r.d.fed = r.d.fed.filter(x => x !== f); await putRow(db, me.id, r.row, r.d, r.row.date || ''); await bumpKind(db, 'pet');
  return json({ ok: true });
}
// members: POST pet-times { times } — the household's feeding schedule, applied to every pet (and new pets start with it)
export async function petTimes(env, me, b) {
  const db = env.ARCADE, HM = /^([01]\d|2[0-3]):[0-5]\d$/, times = [...new Set((Array.isArray(b?.times) ? b.times : []).map(String).filter(t => HM.test(t)))].sort().slice(0, 4);
  await db.prepare("INSERT INTO dw_household (k, v) VALUES ('feedTimes', ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v").bind(JSON.stringify(times)).run();
  const { bumpKind } = await import('./dayweave-data.js'), rows = (await db.prepare("SELECT id, data FROM dw_items WHERE kind = 'pet' AND deleted = 0").all()).results;
  for (const r of rows) { const d = JSON.parse(r.data); d.feedTimes = times; await db.prepare('UPDATE dw_items SET data = ?, version = version + 1, updated = ?, updated_by = ? WHERE id = ?').bind(JSON.stringify(d), Date.now(), me.id, r.id).run(); }
  if (rows.length) await bumpKind(db, 'pet');
  return json({ ok: true, times, pets: rows.length });
}
