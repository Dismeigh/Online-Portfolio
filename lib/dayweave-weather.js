// DayWeaver weather for loose plans: Open-Meteo (free, no key). Only the household's rounded home area (2 decimals,
// about half a mile) is sent, only when an outdoor plan needs it, and the answer is kept for 2 hours.
import { json } from './dayweave.js';

const KEEP_MS = 2 * 3600000;
// rough hours for each part of the day (24 h clock)
export const PART_HOURS = { morning: [8, 11], afternoon: [12, 16], evening: [17, 20], tonight: [19, 22], anytime: [10, 20] };
const OUTDOOR_WORDS = /walk|stroll|boardwalk|beach|park|hike|trail|picnic|bike|garden|festival|fair|outdoor|zoo|farm|pumpkin|lake|river|kayak|fishing|sunset|sunrise|stars/i;
// is a plan outdoors? the idea's own setting wins; otherwise its category, then the words in its name
export function isOutdoor(plan, idea) {
  if (idea?.setting === 'outdoor') return true; if (idea?.setting === 'indoor') return false;
  if (idea && ['outdoor', 'daytrip'].includes(idea.category)) return true;
  if (idea && ['restaurant', 'market', 'home', 'entertainment'].includes(idea.category)) return false;
  return OUTDOOR_WORDS.test(plan?.title || idea?.title || '');
}
export const isIndoor = i => i.setting === 'indoor' || (!i.setting && ['market', 'home', 'entertainment', 'restaurant'].includes(i.category));

async function home(db) { try { const v = JSON.parse((await db.prepare("SELECT v FROM dw_household WHERE k = 'near'").first())?.v || 'null'); return v && Number.isFinite(v.lat) ? v : null; } catch { return null; } }
async function tzOf(db) { try { const r = await db.prepare("SELECT v FROM dw_household WHERE k = 'timezone'").first(); if (r?.v) { new Intl.DateTimeFormat('en-US', { timeZone: r.v }); return r.v; } } catch {} return 'America/New_York'; }
// { days: { 'YYYY-MM-DD': { sunrise: 'HH:MM', sunset: 'HH:MM', hours: { 17: { rain: 40, temp: 58, code: 3 }, ... } } } } or null
export async function forecast(db, { force = false } = {}) {
  const h = await home(db); if (!h) return null;
  const lat = Math.round(h.lat * 100) / 100, lon = Math.round(h.lon * 100) / 100;
  try { const r = await db.prepare("SELECT value FROM site_settings WHERE key = 'dw:wx'").first(); const c = r && JSON.parse(r.value); if (!force && c && c.lat === lat && c.lon === lon && Date.now() - c.at < KEEP_MS) return c.data; } catch {}
  const tz = await tzOf(db);
  let j;
  try {
    const res = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&hourly=precipitation_probability,temperature_2m,weather_code&daily=sunrise,sunset&temperature_unit=fahrenheit&timezone=${encodeURIComponent(tz)}&forecast_days=3`, { headers: { 'User-Agent': 'DayWeaver/1.0 (private couples planner; denizen-dismeigh.com)' } });
    if (!res.ok) return null; j = await res.json();
  } catch { return null; }
  const days = {};
  (j.daily?.time || []).forEach((d, i) => { days[d] = { sunrise: String(j.daily.sunrise?.[i] || "").slice(11, 16), sunset: String(j.daily.sunset?.[i] || '').slice(11, 16), hours: {} }; });
  (j.hourly?.time || []).forEach((t, i) => { const d = t.slice(0, 10), hr = Number(t.slice(11, 13)); if (!days[d]) return; days[d].hours[hr] = { rain: Number(j.hourly.precipitation_probability?.[i] ?? 0), temp: Math.round(Number(j.hourly.temperature_2m?.[i] ?? 0)), code: Number(j.hourly.weather_code?.[i] ?? 0) }; });
  const data = { days };
  await db.prepare("INSERT INTO site_settings (key, value) VALUES ('dw:wx', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").bind(JSON.stringify({ at: Date.now(), lat, lon, data })).run().catch(() => {});
  return data;
}
// what a part of a day looks like: the rainiest hour in it, a typical temperature, and sunset
export function outlook(fc, date, part) {
  const day = fc?.days?.[date]; if (!day) return null;
  const [a, z] = PART_HOURS[part] || PART_HOURS.anytime, hrs = [];
  for (let h = a; h <= z; h++) if (day.hours[h]) hrs.push([h, day.hours[h]]);
  if (!hrs.length) return { sunset: day.sunset };
  const wet = hrs.reduce((m, x) => x[1].rain > m[1].rain ? x : m, hrs[0]), mid = hrs[Math.floor(hrs.length / 2)][1];
  return { rain: wet[1].rain, rainAt: wet[0], temp: mid.temp, code: mid.code, sunset: day.sunset };
}
// GET /api/dw/weather -> the next 3 days for the home area (or { none: true } with no home area / no answer)
export async function weatherView(env) { const fc = await forecast(env.ARCADE); return json(fc ? { ok: true, ...fc } : { ok: true, none: true }); }
