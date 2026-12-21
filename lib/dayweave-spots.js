// DayWeaver "Find places nearby" for Activities: parks, beaches, museums, markets, bowling, arcades, mini golf, movies,
// theme and water parks, escape rooms, climbing and trampolines, theaters, viewpoints.
// Geoapify first (spotsArea asks it from the server with only the rounded area and the categories, and remembers
// the answer, so the phone just reads the list). If Geoapify can't answer, the backup below runs as before:
// the server works out the area and the exact search, the phone asks OpenStreetMap's
// Overpass servers (they refuse Cloudflare's network), and the server checks and cleans what comes back. If no
// Overpass server answers, the server uses OpenStreetMap's place finder instead. Results are remembered 12 hours per
// area, distance and kinds. Nothing is saved as an activity until someone taps Add.
// Free or paid: OpenStreetMap's own fee tag when a place has one ("free" / "paid", sure); otherwise a guess from the kind
// of place ("free?" / "paid?"), or nothing. Never prices.
import { json } from './dayweave.js';
import { OVERPASS, cardInfo, areaFor } from './dayweave-eat.js';
import { spotsGeo } from './dayweave-geoapify.js';

export const SPOT_KINDS = {
  parks: { label: 'Parks & trails', icon: '🌳', cat: 'outdoor', setting: 'outdoor', guess: 'free', tags: [['leisure', ['park', 'nature_reserve', 'garden', 'dog_park']]], term: 'park' },
  beaches: { label: 'Beaches', icon: '🏖️', cat: 'outdoor', setting: 'outdoor', guess: 'free', tags: [['natural', ['beach']]], term: 'beach' },
  museums: { label: 'Museums & zoos', icon: '🖼️', cat: 'daytrip', setting: 'indoor', guess: '', tags: [['tourism', ['museum', 'gallery', 'aquarium', 'zoo']]], term: 'museum' },
  markets: { label: 'Markets & antiques', icon: '🛍️', cat: 'market', setting: 'indoor', guess: 'free', tags: [['amenity', ['marketplace']], ['shop', ['antiques', 'second_hand', 'craft', 'gift']]], term: 'antiques' },
  bowling: { label: 'Bowling', icon: '🎳', cat: 'entertainment', setting: 'indoor', guess: 'paid', tags: [['leisure', ['bowling_alley']]], term: 'bowling' },
  arcades: { label: 'Arcades', icon: '🕹️', cat: 'entertainment', setting: 'indoor', guess: 'paid', tags: [['leisure', ['amusement_arcade']]], term: 'arcade' },
  minigolf: { label: 'Mini golf', icon: '⛳', cat: 'entertainment', setting: 'outdoor', guess: 'paid', tags: [['leisure', ['miniature_golf']]], term: 'miniature golf' },
  movies: { label: 'Movies', icon: '🎬', cat: 'entertainment', setting: 'indoor', guess: 'paid', tags: [['amenity', ['cinema']]], term: 'cinema' },
  themeparks: { label: 'Theme & water parks', icon: '🎢', cat: 'daytrip', setting: 'outdoor', guess: 'paid', tags: [['tourism', ['theme_park']], ['leisure', ['water_park']]], term: 'theme park' },
  escape: { label: 'Escape rooms', icon: '🔐', cat: 'entertainment', setting: 'indoor', guess: 'paid', tags: [['leisure', ['escape_game']]], term: 'escape room' },
  climbing: { label: 'Climbing & trampolines', icon: '🧗', cat: 'entertainment', setting: 'indoor', guess: 'paid', tags: [['leisure', ['trampoline_park']]], term: 'trampoline park' },
  theater: { label: 'Theaters & shows', icon: '🎭', cat: 'entertainment', setting: 'indoor', guess: '', tags: [['amenity', ['theatre', 'arts_centre']]], term: 'theatre' },
  views: { label: 'Viewpoints & lighthouses', icon: '🌅', cat: 'outdoor', setting: 'outdoor', guess: 'free', tags: [['tourism', ['viewpoint']]], term: 'viewpoint' },
};
// The same kinds in Geoapify's categories (a place matches a category or anything under it).
export const SPOT_GEO = {
  parks: ['leisure.park'], beaches: ['beach'],
  museums: ['entertainment.museum', 'entertainment.aquarium', 'entertainment.zoo', 'entertainment.culture.gallery', 'entertainment.planetarium'],
  markets: ['commercial.marketplace', 'commercial.antiques', 'commercial.second_hand', 'commercial.gift_and_souvenir'],
  bowling: ['entertainment.bowling_alley'], arcades: ['entertainment.amusement_arcade'], minigolf: ['entertainment.miniature_golf'], movies: ['entertainment.cinema'],
  themeparks: ['entertainment.theme_park', 'entertainment.water_park'], escape: ['entertainment.escape_game'], climbing: ['entertainment.activity_park'],
  theater: ['entertainment.culture.theatre', 'entertainment.culture.arts_centre'], views: ['tourism.attraction.viewpoint', 'tourism.sights.lighthouse'],
};
const geoKind = (cats, kinds) => kinds.find(k => SPOT_GEO[k].some(c => cats.some(x => x === c || x.startsWith(c + '.')))) || '';
const shortId = s => { let h = 5381; for (const c of String(s)) h = ((h * 33) ^ c.charCodeAt(0)) >>> 0; return h.toString(36); };
// A Geoapify place in the same shape as an OpenStreetMap one, so caching, kinds and Free/Paid work the same way.
function geoToEl(p, kinds) {
  const kind = geoKind(p.categories, kinds); if (!kind) return null;
  const [key, vals] = SPOT_KINDS[kind].tags[0];
  return { type: 'geo', id: shortId(p.id), lat: p.lat, lon: p.lon, tags: { name: p.name, [key]: vals[0], fee: p.fee, 'addr:housenumber': p.hn, 'addr:street': p.street, 'addr:city': p.city, website: p.website, description: p.description } };
}
const KEYS = ['leisure', 'natural', 'tourism', 'amenity', 'shop'];
const FIELDS = ['name', ...KEYS, 'fee', 'addr:housenumber', 'addr:street', 'addr:city', 'website', 'description'];
const clean = s => String(s || '').replace(/[\u0000-\u001f<>]/g, ' ').replace(/\s+/g, ' ').trim();
const round2 = n => Math.round(Number(n) * 100) / 100;
const okLatLon = (a, o) => Number.isFinite(a) && Number.isFinite(o) && Math.abs(a) <= 90 && Math.abs(o) <= 180;
const miles = (a, b) => { const R = 3958.8, r = x => x * Math.PI / 180, dA = r(b.lat - a.lat), dO = r(b.lon - a.lon); const h = Math.sin(dA / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(dO / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(h)); };
const readKinds = b => [...new Set((Array.isArray(b?.kinds) ? b.kinds : []).filter(k => SPOT_KINDS[k]))];
const readRadius = b => Math.max(1, Math.min(25, Math.round(Number(b?.radius) || 10)));
const UA = { 'User-Agent': 'DayWeaver/1.0 (private couples planner; denizen-dismeigh.com)', 'Accept-Language': 'en' };

export function spotsQuery(kinds, center, radius) {
  const dLat = radius / 69, dLon = radius / (69 * Math.cos(center.lat * Math.PI / 180));
  const bbox = [center.lat - dLat, center.lon - dLon, center.lat + dLat, center.lon + dLon].map(n => n.toFixed(4)).join(',');
  const byKey = {}; for (const k of kinds) for (const [key, vals] of SPOT_KINDS[k].tags) byKey[key] = [...new Set([...(byKey[key] || []), ...vals])];
  const parts = Object.entries(byKey).flatMap(([key, vals]) => ['node', 'way'].map(t => `${t}["${key}"~"^(${vals.join('|')})$"]["name"];`));
  return `[out:csv(::type,::id,::lat,::lon,${FIELDS.map(f => `"${f}"`).join(',')};false)][timeout:25][bbox:${bbox}];(${parts.join('')});out center 300;`;
}
// which of the chosen kinds a place is
export function kindOf(t, kinds) { return kinds.find(k => SPOT_KINDS[k].tags.some(([key, vals]) => vals.includes(t[key]))) || ''; }
export function costOf(t, kind) {
  const fee = String(t.fee || '').toLowerCase();
  if (/^(no|free)$/.test(fee)) return { cost: 'free', sure: true };
  if (/^(yes|donation|\d)/.test(fee)) return { cost: 'paid', sure: true };
  const g = SPOT_KINDS[kind]?.guess || ''; return { cost: g, sure: false };
}
// tab-separated rows (from the phone) -> elements; the phone sends [type, id, lat, lon, ...FIELDS]
function rowsToEls(rows) {
  const out = [];
  for (const r of (Array.isArray(rows) ? rows : []).slice(0, 300)) {
    if (!Array.isArray(r) || !/^(node|way|relation)$/.test(r[0]) || !/^\d{1,15}$/.test(String(r[1]))) continue;
    const lat = Number(r[2]), lon = Number(r[3]); if (!okLatLon(lat, lon)) continue;
    out.push({ type: r[0], id: String(r[1]), lat, lon, tags: Object.fromEntries(FIELDS.map((f, i) => [f, String(r[4 + i] ?? '').slice(0, 200)])) });
  }
  return out;
}
async function finder(kinds, center, radius) {
  const dLat = radius / 69, dLon = radius / (69 * Math.cos(center.lat * Math.PI / 180)), box = [center.lon - dLon, center.lat + dLat, center.lon + dLon, center.lat - dLat].map(n => n.toFixed(4)).join(','), out = [];
  for (let i = 0; i < kinds.length; i++) {
    if (i) await new Promise(r => setTimeout(r, 1000));
    try {
      const r = await fetch(`https://nominatim.openstreetmap.org/search?format=jsonv2&limit=40&bounded=1&extratags=1&addressdetails=1&viewbox=${box}&q=${encodeURIComponent(SPOT_KINDS[kinds[i]].term)}`, { headers: UA }); if (!r.ok) continue;
      for (const x of await r.json()) { if (!x?.name || !/^(node|way|relation)$/.test(x.osm_type)) continue; const e = x.extratags || {};
        out.push({ type: x.osm_type, id: String(x.osm_id), lat: Number(x.lat), lon: Number(x.lon), tags: { name: x.name, [x.category]: x.type, fee: e.fee || '', 'addr:housenumber': x.address?.house_number || '', 'addr:street': x.address?.road || '', 'addr:city': x.address?.city || x.address?.town || x.address?.village || '', website: e.website || '', description: e.description || '' } }); }
    } catch {}
  }
  return out;
}
// Remembered per kind of place, so turning a chip on or off, or a smaller distance, needs no new search:
// dw:spots:<lat,lon>:<radius>:<kind>. A search at 15 miles also serves 5 and 10.
const DOWN_MS = 15 * 60000, FRESH = 12 * 3600000;
const ll = c => `${c.lat.toFixed(2)},${c.lon.toFixed(2)}`;
async function cachedKinds(db, c, radius, kinds) {
  const out = {};
  try {
    const { results } = await db.prepare("SELECT key, value FROM site_settings WHERE key LIKE ?").bind(`dw:spots:${ll(c)}:%`).all();
    for (const r of results || []) {
      const [, , , rad, kind] = r.key.split(':'); if (!kinds.includes(kind) || Number(rad) < radius || out[kind]) continue;
      let v = null; try { v = JSON.parse(r.value); } catch {} if (v && Date.now() - v.at < FRESH && Array.isArray(v.els)) out[kind] = v.els;
    }
  } catch {}
  return out;
}
async function remember(db, c, radius, kinds, els) {
  for (const k of kinds) await db.prepare("INSERT INTO site_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value")
    .bind(`dw:spots:${ll(c)}:${radius}:${k}`, JSON.stringify({ at: Date.now(), els: els.filter(e => kindOf(e.tags || {}, [k]) === k) })).run().catch(() => {});
}
async function osmDown(db) { return Number((await db.prepare("SELECT value FROM site_settings WHERE key = 'dw:osmdown'").first())?.value || 0) > Date.now() - DOWN_MS; }
// last 12 searches: how they went, so a slow one can be looked into
async function logStep(db, step) {
  try {
    const old = JSON.parse((await db.prepare("SELECT value FROM site_settings WHERE key = 'dw:spotlog'").first())?.value || '[]');
    await db.prepare("INSERT INTO site_settings (key, value) VALUES ('dw:spotlog', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").bind(JSON.stringify([{ at: new Date().toISOString(), ...step }, ...old].slice(0, 12))).run();
  } catch {}
}
async function spendGeo(db, max) {  // Geoapify requests for activities, separate from restaurant searches
  const k = 'dw:geoapify-spots:' + new Date().toISOString().slice(0, 10);
  await db.prepare("INSERT INTO site_settings (key, value) VALUES (?, '1') ON CONFLICT(key) DO UPDATE SET value = CAST(CAST(value AS INTEGER) + 1 AS TEXT)").bind(k).run();
  return Number((await db.prepare('SELECT value FROM site_settings WHERE key = ?').bind(k).first())?.value || 0) <= max;
}
async function spend(db, max) {
  const k = 'dw:spotsearch:' + new Date().toISOString().slice(0, 10);
  await db.prepare("INSERT INTO site_settings (key, value) VALUES (?, '1') ON CONFLICT(key) DO UPDATE SET value = CAST(CAST(value AS INTEGER) + 1 AS TEXT)").bind(k).run();
  return Number((await db.prepare('SELECT value FROM site_settings WHERE key = ?').bind(k).first())?.value || 0) <= max;
}

// POST spots-area {kinds, radius, where?|lat/lon?} -> { center, query, servers, cached }
export async function spotsArea(env, me, b) {
  const db = env.ARCADE, kinds = readKinds(b); if (!kinds.length) return json({ error: 'Pick at least one kind of place.' }, 400);
  const a = await areaFor(env, b); if (a.error) return a.error;
  const radius = readRadius(b), have = await cachedKinds(db, a.center, radius, kinds);
  let need = kinds.filter(k => !have[k]);
  const key = env.GEOAPIFY_API_KEY?.trim();
  if (need.length && key && (await spendGeo(db, 60))) {
    const t0 = Date.now(), stats = {}, found = await spotsGeo(key, a.center, radius, need.flatMap(k => SPOT_GEO[k]), stats);
    if (found) {  // an answer, even an empty one, is remembered for every kind asked, so OpenStreetMap isn't asked too
      const els = found.map(p => geoToEl(p, need)).filter(Boolean);
      await remember(db, a.center, radius, need, els);
      need = [];
    }
    await logStep(db, { kinds: kinds.join('+'), radius, how: found ? 'geoapify' : 'geoapify failed', serverMs: Date.now() - t0, status: stats.status || 0, error: stats.error || '', found: found ? found.length : 0 });
  }
  return json({ ok: true, center: a.center, need, query: need.length ? spotsQuery(need, a.center, radius) : '', servers: OVERPASS, cached: !need.length, osmDown: await osmDown(db) });
}
// POST spots-list {kinds, radius, center, rows | finder | cached} -> { places: [...] } (nothing saved but the 12-hour list)
export async function spotsList(env, me, b) {
  const db = env.ARCADE, kinds = readKinds(b); if (!kinds.length) return json({ error: 'Pick at least one kind of place.' }, 400);
  const radius = readRadius(b), lat = round2(b?.center?.lat), lon = round2(b?.center?.lon); if (!okLatLon(lat, lon)) return json({ error: 'Bad location.' }, 400);
  const center = { lat, lon, label: clean(b.center.label).slice(0, 60) }, t0 = Date.now();
  if (!(await spend(db, 200))) return json({ error: 'That’s a lot of searching for one day — try again tomorrow.' }, 429);
  const have = await cachedKinds(db, center, radius, kinds), need = kinds.filter(k => !have[k]);
  let fresh = [], how = 'remembered';
  if (need.length) {
    if (Array.isArray(b?.rows)) { fresh = rowsToEls(b.rows); how = 'phone'; }
    else { fresh = await finder(need, center, radius); how = 'finder'; }
    if (b?.why) await db.prepare("INSERT INTO site_settings (key, value) VALUES ('dw:osmdown', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").bind(String(Date.now())).run().catch(() => {});
    if (fresh.length) await remember(db, center, radius, need, fresh);
  }
  const els = [...Object.values(have).flat(), ...fresh];
  await logStep(db, { kinds: kinds.join('+'), radius, how, phoneMs: Math.max(0, Math.min(120000, Number(b?.took) || 0)), serverMs: Date.now() - t0, found: els.length, why: clean(b?.why).slice(0, 300) });
  return json({ ok: true, places: toPlaces(els, center, kinds, radius).slice(0, 60) });
}
// Places, nearest first, one per name (the nearest branch), with kind, distance, address, website and Free/Paid.
function toPlaces(els, center, kinds, radius) {
  const seen = new Map();
  for (const e of els) {
    const t = e.tags || {}, name = clean(t.name).slice(0, 60); if (!name) continue;
    const kind = kindOf(t, kinds); if (!kind) continue;
    const dist = Math.round(miles(center, e) * 10) / 10; if (dist > radius * 1.05) continue;
    const k = name.toLowerCase(), prev = seen.get(k); if (prev && prev.dist <= dist) continue;
    const info = cardInfo({ hn: t['addr:housenumber'], street: t['addr:street'], city: t['addr:city'], website: t.website, about: t.description });
    seen.set(k, { id: 's' + e.type[0] + e.id, name, kind, label: SPOT_KINDS[kind].label, icon: SPOT_KINDS[kind].icon, dist, addr: info.addr, web: info.web, about: info.about, ...costOf(t, kind), lat: Math.round(e.lat * 1e4) / 1e4, lon: Math.round(e.lon * 1e4) / 1e4, cat: SPOT_KINDS[kind].cat, setting: SPOT_KINDS[kind].setting });
  }
  return [...seen.values()].sort((a, c) => a.dist - c.dist);
}
// For "What should we do?" → Go out: the whole search on the server (Geoapify, remembered 12 hours; if it can't
// answer, OpenStreetMap's place finder). Returns { center, kinds, radius, places } or { error: Response }.
export async function spotsFor(env, b) {
  const db = env.ARCADE, kinds = readKinds(b); if (!kinds.length) return { error: json({ error: 'Pick at least one kind of place.' }, 400) };
  const radius = readRadius(b);
  if (!(await spend(db, 200))) return { error: json({ error: 'That’s a lot of searching for one day — try again tomorrow.' }, 429) };
  const res = await spotsArea(env, null, { ...b, kinds, radius });  // finds the area, then asks Geoapify (or remembers)
  if (!res.ok) return { error: res };
  const { center } = await res.json();
  const have = await cachedKinds(db, center, radius, kinds), need = kinds.filter(k => !have[k]);
  let fresh = [];
  if (need.length) { fresh = await finder(need, center, radius); if (fresh.length) await remember(db, center, radius, need, fresh); await logStep(db, { kinds: kinds.join('+'), radius, how: 'finder (vote)', found: fresh.length }); }
  return { center, kinds, radius, places: toPlaces([...Object.values(have).flat(), ...fresh], center, kinds, radius) };
}
