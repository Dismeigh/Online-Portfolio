// DayWeave "What should we eat?": swipe through real places nearby until you both say yes to the same one.
// Places come from OpenStreetMap (Overpass API; free, no key). The search point is either the household's home area
// (a town or ZIP looked up once) or the phone's location for this round only, rounded to about 1 km before it
// leaves the phone and never kept after the round. Each person's swipes are hidden from the other; only a match
// (both "yes") is shown.
import { json } from './dayweave.js';

const KINDS = {
  fast: { label: 'Fast food', q: ['nwr["amenity"="fast_food"]["name"]'] },
  sit: { label: 'Sit-down', q: ['nwr["amenity"="restaurant"]["name"]'] },
  sweet: { label: 'Coffee & dessert', q: ['nwr["amenity"="cafe"]["name"]', 'nwr["amenity"="ice_cream"]["name"]', 'nwr["shop"~"^(bakery|pastry|confectionery)$"]["name"]'] },
  bar: { label: 'Bars & breweries', q: ['nwr["amenity"~"^(bar|pub|biergarten)$"]["name"]', 'nwr["craft"="brewery"]["name"]'] },
};
const round2 = n => Math.round(Number(n) * 100) / 100;
const okLatLon = (a, o) => Number.isFinite(a) && Number.isFinite(o) && Math.abs(a) <= 90 && Math.abs(o) <= 180;
const miles = (a, b) => { const R = 3958.8, r = x => x * Math.PI / 180, dA = r(b.lat - a.lat), dO = r(b.lon - a.lon); const h = Math.sin(dA / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(dO / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(h)); };
const clean = s => String(s || '').replace(/[\u0000-\u001f<>]/g, ' ').replace(/\s+/g, ' ').trim();

// ---------- "open now" from OpenStreetMap opening_hours (the common forms; anything else counts as unknown) ----------
const DAY = { Mo: 1, Tu: 2, We: 3, Th: 4, Fr: 5, Sa: 6, Su: 0 };
export function openNow(spec, dow, min) {
  const s = String(spec || '').trim(); if (!s) return null;
  if (s === '24/7') return true;
  let any = false, open = false;
  for (const part of s.split(';').map(x => x.trim()).filter(Boolean)) {
    const m = part.match(/^((?:(?:Mo|Tu|We|Th|Fr|Sa|Su)(?:-(?:Mo|Tu|We|Th|Fr|Sa|Su))?)(?:,(?:Mo|Tu|We|Th|Fr|Sa|Su)(?:-(?:Mo|Tu|We|Th|Fr|Sa|Su))?)*)?\s*(off|closed|(?:\d{1,2}:\d{2}-\d{1,2}:\d{2}\+?)(?:,\s*\d{1,2}:\d{2}-\d{1,2}:\d{2}\+?)*)$/);
    if (!m) return null;  // a form we don't understand: say "hours unknown" rather than guess
    const days = new Set(); if (!m[1]) [0, 1, 2, 3, 4, 5, 6].forEach(d => days.add(d));
    else for (const g of m[1].split(',')) { const [a, z] = g.split('-'); if (!z) days.add(DAY[a]); else for (let d = DAY[a]; ; d = (d + 1) % 7) { days.add(d); if (d === DAY[z]) break; } }
    const prevDay = (dow + 6) % 7;
    if (/^(off|closed)$/.test(m[2])) { if (days.has(dow)) { any = true; open = false; } continue; }
    for (const r of m[2].split(',').map(x => x.trim())) {
      const [a, z] = r.replace('+', '').split('-'), am = Number(a.split(':')[0]) * 60 + Number(a.split(':')[1]); let zm = Number(z.split(':')[0]) * 60 + Number(z.split(':')[1]);
      if (zm <= am) zm += 1440;  // runs past midnight
      if (days.has(dow)) { any = true; if (min >= am && min < zm) open = true; }
      if (days.has(prevDay) && zm > 1440 && min < zm - 1440) { any = true; open = true; }
    }
  }
  return any ? open : false;
}

async function localNow(db) {
  let tz = 'America/New_York'; try { const r = await db.prepare("SELECT v FROM dw_household WHERE k = 'timezone'").first(); if (r?.v) { new Intl.DateTimeFormat('en-US', { timeZone: r.v }); tz = r.v; } } catch {}
  const p = new Intl.DateTimeFormat('en-US', { timeZone: tz, weekday: 'short', hour: '2-digit', minute: '2-digit', hour12: false }).formatToParts(new Date());
  const g = t => p.find(x => x.type === t)?.value; return { dow: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(g('weekday')), min: (Number(g('hour')) % 24) * 60 + Number(g('minute')) };
}
async function spend(db, what, max) {
  const k = `dw:${what}:` + new Date().toISOString().slice(0, 10);
  await db.prepare("INSERT INTO site_settings (key, value) VALUES (?, '1') ON CONFLICT(key) DO UPDATE SET value = CAST(CAST(value AS INTEGER) + 1 AS TEXT)").bind(k).run();
  return Number((await db.prepare('SELECT value FROM site_settings WHERE key = ?').bind(k).first())?.value || 0) <= max;
}

// ---------- the household's home area (a town or ZIP, looked up once) ----------
export async function setHome(env, me, b) {
  const db = env.ARCADE;
  if (b?.clear) { await db.prepare("DELETE FROM dw_household WHERE k = 'near'").run(); return json({ ok: true, near: null }); }
  const q = clean(b?.q).slice(0, 80); if (q.length < 3) return json({ error: 'Type your town or ZIP code.' }, 400);
  if (!(await spend(db, 'near', 30))) return json({ error: 'Try again tomorrow.' }, 429);
  let hit;
  try {
    const r = await fetch(`https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&q=${encodeURIComponent(q)}`, { headers: { 'User-Agent': 'DayWeave/1.0 (private couples planner; denizen-dismeigh.com)', 'Accept-Language': 'en' } });
    if (!r.ok) throw new Error(); hit = (await r.json())[0];
  } catch { return json({ error: 'Couldn’t look that up right now. Try again in a minute.' }, 502); }
  if (!hit) return json({ error: 'Couldn’t find that place. Try a town and state, or a ZIP code.' }, 404);
  const near = { lat: round2(hit.lat), lon: round2(hit.lon), label: clean(hit.display_name).split(',').slice(0, 2).join(',').slice(0, 60) };
  await db.prepare("INSERT INTO dw_household (k, v) VALUES ('near', ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v").bind(JSON.stringify(near)).run();
  return json({ ok: true, near });
}

// ---------- rounds ----------
const newId = () => [...crypto.getRandomValues(new Uint8Array(12))].map(x => x.toString(16).padStart(2, '0')).join('');
export async function startRound(env, me, b, bump) {
  const db = env.ARCADE;
  const kinds = (Array.isArray(b?.kinds) ? b.kinds : []).filter(k => KINDS[k]); if (!kinds.length) return json({ error: 'Pick at least one kind of place.' }, 400);
  const radius = Math.max(1, Math.min(25, Math.round(Number(b?.radius) || 5))), wantOpen = b?.openNow !== false;
  let center;
  if (b?.where) {  // somewhere else: a town or ZIP typed for this round only (not saved)
    const q = clean(b.where).slice(0, 80); if (q.length < 3) return json({ error: 'Type a town or ZIP code.' }, 400);
    if (!(await spend(db, 'near', 60))) return json({ error: 'Try again tomorrow.' }, 429);
    try { const r = await fetch(`https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&q=${encodeURIComponent(q)}`, { headers: { 'User-Agent': 'DayWeave/1.0 (private couples planner; denizen-dismeigh.com)', 'Accept-Language': 'en' } }); const hit = r.ok ? (await r.json())[0] : null; if (!hit) return json({ error: 'Couldn’t find that place. Try a town and state, or a ZIP code.' }, 404); center = { lat: round2(hit.lat), lon: round2(hit.lon), label: clean(hit.display_name).split(',').slice(0, 2).join(',').slice(0, 60) }; }
    catch { return json({ error: 'Couldn’t look that up right now. Try again in a minute.' }, 502); }
  } else if (b?.lat != null) { const a = round2(b.lat), o = round2(b.lon); if (!okLatLon(a, o)) return json({ error: 'Bad location.' }, 400); center = { lat: a, lon: o, label: 'Where you were' }; }
  else { const r = await db.prepare("SELECT v FROM dw_household WHERE k = 'near'").first(); try { center = r && JSON.parse(r.v); } catch {} if (!center) return json({ error: 'Set your home area first, or use where you are now.', needHome: true }, 400); }
  if (!(await spend(db, 'eat', 80))) return json({ error: 'That’s a lot of rounds today — try again tomorrow.' }, 429);
  const meters = Math.round(radius * 1609.34), around = `(around:${meters},${center.lat},${center.lon})`;
  const query = `[out:json][timeout:${radius > 10 ? 40 : 25}];(${kinds.flatMap(k => KINDS[k].q).map(x => `${x}${around};`).join('')});out center tags 400;`;
  let els;
  try {
    const r = await fetch('https://overpass-api.de/api/interpreter', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': 'DayWeave/1.0 (private couples planner; denizen-dismeigh.com)' }, body: 'data=' + encodeURIComponent(query) });
    if (!r.ok) throw new Error(String(r.status)); els = (await r.json()).elements || [];
  } catch { return json({ error: 'The places search isn’t answering right now. Try again in a minute.' }, 502); }
  const now = await localNow(db), byName = new Map();
  for (const e of els) {
    const t = e.tags || {}, name = clean(t.name).slice(0, 60); if (!name) continue;
    const lat = e.lat ?? e.center?.lat, lon = e.lon ?? e.center?.lon; if (!okLatLon(lat, lon)) continue;
    const kind = t.amenity === 'fast_food' ? 'fast' : t.amenity === 'restaurant' ? 'sit' : ['bar', 'pub', 'biergarten'].includes(t.amenity) || t.craft === 'brewery' ? 'bar' : 'sweet';
    const dist = Math.round(miles(center, { lat, lon }) * 10) / 10, open = openNow(t.opening_hours, now.dow, now.min);
    if (dist > radius * 1.05) continue;  // stay inside the distance you picked
    if (wantOpen && open === false) continue;
    const key = name.toLowerCase(), prev = byName.get(key);
    if (prev && prev.dist <= dist) continue;  // chains: keep the closest one
    byName.set(key, { id: 'p' + (e.type || 'n')[0] + e.id, name, kind, cuisine: clean(t.cuisine).replace(/_/g, ' ').replace(/;/g, ', ').slice(0, 40), dist, open, lat: Math.round(lat * 1e4) / 1e4, lon: Math.round(lon * 1e4) / 1e4 });
  }
  let deck = [...byName.values()];
  for (let i = deck.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [deck[i], deck[j]] = [deck[j], deck[i]]; }
  deck = deck.slice(0, 40);
  // your own list, marked 💜: unvisited saved restaurants and open rain checks
  const mine = (await db.prepare("SELECT id, kind, data FROM dw_items WHERE deleted = 0 AND kind IN ('dateidea', 'raincheck')").all()).results.map(r => { try { return { id: r.id, kind: r.kind, ...JSON.parse(r.data) }; } catch { return null; } })
    .filter(x => x && ((x.kind === 'dateidea' && x.category === 'restaurant' && !x.visited) || (x.kind === 'raincheck' && x.status === 'open')));
  for (const x of mine.sort(() => Math.random() - 0.5).slice(0, 6)) { const nm = clean(x.title).slice(0, 60); if (deck.some(d => d.name.toLowerCase() === nm.toLowerCase())) { deck.find(d => d.name.toLowerCase() === nm.toLowerCase()).mine = true; continue; } deck.splice(Math.floor(Math.random() * (deck.length + 1)), 0, { id: 'm' + x.id, name: nm, kind: 'mine', cuisine: x.kind === 'raincheck' ? 'Rain check' : 'On your list', dist: null, open: null, mine: true }); }
  if (!deck.length) return json({ error: `Nothing found within ${radius} miles${wantOpen ? ' that’s open now' : ''}. Try a bigger distance${wantOpen ? ' or turn off “open now”' : ''}.` }, 404);
  // one round at a time: close the last one
  await db.prepare("UPDATE dw_items SET deleted = ?, version = version + 1 WHERE kind = 'eatround' AND deleted = 0").bind(Date.now()).run();
  const id = newId(), t = Date.now(), data = { kinds, radius, openNow: wantOpen, center: { label: center.label }, deck, swipes: {}, match: '', by: me.id, started: t };
  await db.prepare('INSERT INTO dw_items (id, kind, owner, date, data, version, created, updated, updated_by) VALUES (?, ?, ?, ?, ?, 1, ?, ?, ?)').bind(id, 'eatround', me.id, '', JSON.stringify(data), t, t, me.id).run();
  await bump(db, 'eatround');
  const other = await db.prepare('SELECT id FROM dw_users WHERE id != ? LIMIT 1').bind(me.id).first();
  if (other) { const { notify } = await import('./dayweave-notify.js'); await notify(env, other.id, { cat: 'together', title: `🍔 ${me.name} wants to pick a place to eat`, body: `${deck.length} places to swipe through. First one you both like wins.`, act: 'eatOpen', k: `eat:${id}` }).catch(() => {}); }
  return json({ ok: true, id });
}
export async function swipeRound(env, me, b, bump) {
  const db = env.ARCADE;
  const row = await db.prepare("SELECT * FROM dw_items WHERE id = ? AND kind = 'eatround' AND deleted = 0").bind(String(b?.id || '')).first(); if (!row) return json({ error: 'That round is over.' }, 404);
  const d = JSON.parse(row.data), place = d.deck.find(x => x.id === b?.place); if (!place) return json({ error: 'Bad request.' }, 400);
  const v = b?.value === 'yes' ? 'yes' : 'no';
  d.swipes[me.id] = { ...(d.swipes[me.id] || {}), [place.id]: v };
  const other = await db.prepare('SELECT id FROM dw_users WHERE id != ? LIMIT 1').bind(me.id).first();
  let matched = false;
  if (!d.match && v === 'yes' && other && d.swipes[other.id]?.[place.id] === 'yes') { d.match = place.id; d.matchedAt = Date.now(); matched = true; }
  const r = await db.prepare('UPDATE dw_items SET data = ?, version = version + 1, updated = ?, updated_by = ? WHERE id = ? AND version = ?').bind(JSON.stringify(d), Date.now(), me.id, row.id, row.version).run();
  if (!r.meta?.changes) return swipeRound(env, me, b, bump);  // both swiped at the same moment: try again with the fresh copy
  await bump(db, 'eatround');
  if (matched) { const { notify } = await import('./dayweave-notify.js'); for (const u of [me.id, other.id]) await notify(env, u, { cat: 'together', title: `🎉 You both picked ${place.name}!`, body: place.dist != null ? `${place.dist} mi away` : 'From your list', act: 'eatOpen', k: `eatmatch:${row.id}` }).catch(() => {}); }
  return json({ ok: true, match: d.match ? d.deck.find(x => x.id === d.match) : null });
}
// What each person may see: their own swipes, only a count of the other person's, and the match.
export function roundForViewer(rec, me) {
  const sw = rec.swipes || {}, out = { ...rec, swipes: { [me]: sw[me] || {} }, others: Object.fromEntries(Object.entries(sw).filter(([u]) => u !== me).map(([u, s]) => [u, Object.keys(s).length])) };
  return out;
}
