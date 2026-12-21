// DayWeaver: "Read the room" for votes. Before a vote is built, the server looks at what it already knows about
// tonight: today's energy check-ins (both people can already see each other's on the Daily energy card), the
// forecast for the next few hours at your home area, and sunset. Nothing new is collected or sent anywhere: the
// forecast comes from the same cached Open-Meteo answer the weather card uses (rounded home area only).
import { forecast } from './dayweave-weather.js';

async function zone(db) {
  try { const r = await db.prepare("SELECT v FROM dw_household WHERE k = 'timezone'").first(); if (r?.v) { new Intl.DateTimeFormat('en-US', { timeZone: r.v }); return r.v; } } catch {}
  return 'America/New_York';
}
function local(tz, now) {
  const p = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false }).formatToParts(now);
  const g = t => p.find(x => x.type === t)?.value;
  return { date: `${g('year')}-${g('month')}-${g('day')}`, min: (Number(g('hour')) % 24) * 60 + Number(g('minute')) };
}
const toMin = s => /^\d\d:\d\d$/.test(String(s || '')) ? Number(s.slice(0, 2)) * 60 + Number(s.slice(3)) : NaN;

// -> { low, rain, rainy, sunset } where low = someone checked in Exhausted or Low energy today, rain = the highest
// chance of rain in the next 4 hours (or null), and sunset = "HH:MM" only when it's within the next 3 hours and dry.
export async function readRoom(db, { now = new Date(), fc } = {}) {
  const tz = await zone(db), t = local(tz, now), out = { low: false, rain: null, rainy: false, sunset: '' };
  try {
    const rows = (await db.prepare("SELECT owner, data, updated FROM dw_items WHERE kind = 'energy' AND deleted = 0 AND date = ?").bind(t.date).all()).results;
    const latest = new Map();
    for (const r of rows) { const old = latest.get(r.owner); if (!old || r.updated > old.updated) latest.set(r.owner, r); }
    out.low = [...latest.values()].some(r => { try { return [1, 2].includes(JSON.parse(r.data).level); } catch { return false; } });
  } catch {}
  const day = (fc === undefined ? await forecast(db).catch(() => null) : fc)?.days?.[t.date];
  if (day) {
    const h = Math.floor(t.min / 60), hrs = [h, h + 1, h + 2, h + 3, h + 4].map(x => day.hours?.[x]).filter(Boolean);
    if (hrs.length) { out.rain = Math.max(...hrs.map(x => Number(x.rain) || 0)); out.rainy = out.rain >= 60; }
    const s = toMin(day.sunset);
    if (Number.isFinite(s) && s > t.min && s - t.min <= 180 && !(out.rain >= 50)) out.sunset = day.sunset;
  }
  return out;
}
export const SUNSET_SPOTS = ['beaches', 'views'];
