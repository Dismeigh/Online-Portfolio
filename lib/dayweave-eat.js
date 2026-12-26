// DayWeaver "What should we eat?": swipe through real places nearby until you both say yes to the same one.
// Nearby voting uses Geoapify when configured, with OpenStreetMap fallback. The search point is either the household's home area
// (a town or ZIP looked up once) or the phone's location for this round only, rounded to about 1 km before it
// leaves the phone and never kept after the round. Each person's swipes are hidden from the other; only a match
// (both "yes") is shown.
// Two kinds of round: "eat" (places only; friends can join with a guest link) and "duel" (now "At home": your own recipes,
// ranked by what's in the pantry, against places nearby). Guests only ever see the place cards of that one round.
import {nearbyGeo} from './dayweave-geoapify.js';
import {finishLoading,setupBallot,publicBallot,vote} from './dayweave-ballot.js';
import { json } from './dayweave.js';
import {readRoom,SUNSET_SPOTS} from './dayweave-room.js';

const KINDS = {
  fast: { label: 'Fast food', amenity: ['fast_food'] },
  sit: { label: 'Sit-down', amenity: ['restaurant'] },
  sweet: { label: 'Coffee & dessert', amenity: ['cafe', 'ice_cream'], shop: ['bakery', 'pastry', 'confectionery'] },
  bar: { label: 'Bars & breweries', amenity: ['bar', 'pub', 'biergarten'], craft: ['brewery'] },
};
// One cheap search: everything with a name and the right tag inside a box around the search point (the box is a fast
// index lookup on OpenStreetMap's side); anything outside the chosen distance is dropped here.
export function placesQuery(kinds, center, radius) {
  const dLat = radius / 69, dLon = radius / (69 * Math.cos(center.lat * Math.PI / 180)), f = n => n.toFixed(4);
  const bbox = [center.lat - dLat, center.lon - dLon, center.lat + dLat, center.lon + dLon].map(f).join(',');
  const pick = k => [...new Set(kinds.flatMap(x => KINDS[x][k] || []))];
  // the plainest wording every Overpass server accepts: default (tab) separator, quoted keys, nodes and ways spelled out
  const parts = [['amenity', pick('amenity')], ['shop', pick('shop')], ['craft', pick('craft')]].filter(([, v]) => v.length).flatMap(([k, v]) => ['node', 'way'].map(t => `${t}["${k}"~"^(${v.join('|')})$"]["name"];`));
  return `[out:csv(::type,::id,::lat,::lon,"name","amenity","shop","craft","cuisine","opening_hours","addr:housenumber","addr:street","addr:city","website","image","wikimedia_commons","takeaway","delivery","outdoor_seating","diet:vegetarian","diet:vegan","drive_through","description","brand:wikidata","contact:menu","website:menu","price_range","brand";false)][timeout:25][bbox:${bbox}];(${parts.join('')});out center;`;
}
// OpenStreetMap's public search servers are run by volunteers and are sometimes slow or full. Ask the main one; if it
// hasn't answered after a few seconds (or says no), also ask the next, and use whichever answers first.
// overpass-api.de plus its two back-end servers directly (each has its own queue), then two public mirrors
export const OVERPASS = ['https://overpass-api.de/api/interpreter', 'https://z.overpass-api.de/api/interpreter', 'https://lz4.overpass-api.de/api/interpreter', 'https://overpass.private.coffee/api/interpreter', 'https://overpass.kumi.systems/api/interpreter'];

// Last resort when every Overpass server is full or broken: OpenStreetMap's place finder (Nominatim), which answers
// this server fine. One search per kind of place inside the box, a second apart (their usage rules), 40 results each.
// What a card shows beyond the name: the street address, facts OpenStreetMap actually has (never made up), the place's
// own description if it has one, its website, and a photo only from Wikimedia Commons or a direct https image link.
const yes = v => /^(yes|only|designated)$/i.test(String(v || ''));
export function cardInfo(t) {
  const addr = clean([[t.hn, t.street].filter(Boolean).join(' '), t.city].filter(Boolean).join(', ')).slice(0, 80);
  const facts = [yes(t.takeaway) && 'Takeout', yes(t.delivery) && 'Delivery', yes(t.drive) && 'Drive-through', yes(t.outdoor) && 'Outdoor seating', yes(t.vegan) ? 'Vegan options' : yes(t.veg) && 'Vegetarian options'].filter(Boolean);
  let web = ''; try { const u = new URL(String(t.website || '').trim()); if (u.protocol === 'https:' || u.protocol === 'http:') web = u.href.slice(0, 200); } catch {}
  let img = ''; const c = String(t.commons || '').match(/^File:(.+\.(?:jpe?g|png|webp))$/i);
  if (c) img = 'https://commons.wikimedia.org/wiki/Special:FilePath/' + encodeURIComponent(c[1].replace(/ /g, '_')) + '?width=640';
  else { try { const u = new URL(String(t.image || '').trim()); if (u.protocol === 'https:' && /\.(jpe?g|png|webp)$/i.test(u.pathname)) img = u.href.slice(0, 300); } catch {} }
  const brand = /^Q\d{1,12}$/.test(String(t.brand || '')) ? t.brand : '';
  return { addr, facts, about: clean(String(t.about || '').replace(/<[^>]*>/g, ' ')).slice(0, 160), web, img, brand };
}
// Chain logos: OpenStreetMap tags chain locations with the brand's Wikidata id; Wikidata's "logo image" (P154) points
// to the file on Wikimedia Commons. Looked up once per brand and remembered for 30 days (a missing logo too).
export async function brandLogos(db, ids) {
  const want = [...new Set(ids.filter(x => /^Q\d{1,12}$/.test(x)))].slice(0, 50); if (!want.length) return {};
  let known = {}; try { const r = await db.prepare("SELECT value FROM site_settings WHERE key = 'dw:logos'").first(); known = r ? JSON.parse(r.value) : {}; } catch {}
  const fresh = q => known[q] && Date.now() - known[q].at < 30 * 864e5, ask = want.filter(q => !fresh(q));
  if (ask.length) {
    try {
      const r = await fetch(`https://www.wikidata.org/w/api.php?action=wbgetentities&format=json&props=claims&ids=${ask.join('|')}`, { headers: UA, signal: AbortSignal.timeout ? AbortSignal.timeout(4000) : undefined });
      const j = r.ok ? await r.json() : {};
      for (const q of ask) { const f = j.entities?.[q]?.claims?.P154?.[0]?.mainsnak?.datavalue?.value; known[q] = { at: Date.now(), f: typeof f === 'string' && /\.(svg|png|jpe?g|webp)$/i.test(f) ? f.slice(0, 150) : '' }; }
      const keep = Object.fromEntries(Object.entries(known).sort((a, b) => b[1].at - a[1].at).slice(0, 400));
      await db.prepare("INSERT INTO site_settings (key, value) VALUES ('dw:logos', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").bind(JSON.stringify(keep)).run();
    } catch {}
  }
  return Object.fromEntries(want.filter(q => known[q]?.f).map(q => [q, 'https://commons.wikimedia.org/wiki/Special:FilePath/' + encodeURIComponent(known[q].f.replace(/ /g, '_')) + '?width=256']));
}
const NOMINATIM_TERMS = { fast: ['fast food'], sit: ['restaurant'], sweet: ['cafe', 'ice cream', 'bakery'], bar: ['bar', 'pub', 'brewery'] };
export async function finderPlaces(kinds, center, radius, { gap = 1000 } = {}) {
  const dLat = radius / 69, dLon = radius / (69 * Math.cos(center.lat * Math.PI / 180));
  const box = [center.lon - dLon, center.lat + dLat, center.lon + dLon, center.lat - dLat].map(n => n.toFixed(4)).join(',');
  const terms = [...new Set(kinds.map(k => NOMINATIM_TERMS[k][0]))], out = [];  // one search per kind keeps it quick
  const until=Date.now()+7000;
  for (let i = 0; i < terms.length && Date.now()<until; i++) {
    if (i) await new Promise(r => setTimeout(r, gap));
    try {
      const r = await fetch(`https://nominatim.openstreetmap.org/search?format=jsonv2&limit=40&bounded=1&extratags=1&addressdetails=1&viewbox=${box}&q=${encodeURIComponent(terms[i])}`, { headers: UA,signal:AbortSignal.timeout(Math.max(1,Math.min(3500,until-Date.now()))) });
      if (!r.ok) continue;
      for (const x of await r.json()) {
        if (!x || !x.name || !/^(node|way|relation)$/.test(x.osm_type)) continue; const e = x.extratags || {};
        out.push({ type: x.osm_type, id: String(x.osm_id), lat: Number(x.lat), lon: Number(x.lon), tags: { name: x.name, amenity: x.category === 'amenity' ? x.type : '', shop: x.category === 'shop' ? x.type : '', craft: x.category === 'craft' ? x.type : '', cuisine: e.cuisine || '', opening_hours: e.opening_hours || '', hn: x.address?.house_number || '', street: x.address?.road || '', city: x.address?.city || x.address?.town || x.address?.village || '', website: e.website || e['contact:website'] || '', image: e.image || '', commons: e.wikimedia_commons || '', takeaway: e.takeaway || '', delivery: e.delivery || '', outdoor: e.outdoor_seating || '', veg: e['diet:vegetarian'] || '', vegan: e['diet:vegan'] || '', drive: e.drive_through || '', about: e.description || '', brand: e['brand:wikidata'] || '' } });
      }
    } catch {}
  }
  return out;
}
export function askOverpass(query, { stagger = 6000, deadline = 25000 } = {}) {
  return new Promise((resolve, reject) => {
    const ctls = [], errs = [], started = new Set(), timers = []; let done = false;
    const finish = (ok, v) => { if (done) return; done = true; timers.forEach(clearTimeout); ctls.forEach(c => c.abort()); ok ? resolve(v) : reject(v); };
    const go = i => {
      if (done || i >= OVERPASS.length || started.has(i)) return; started.add(i);
      const c = new AbortController(), host = new URL(OVERPASS[i]).host, t0 = Date.now(); ctls.push(c);
      fetch(OVERPASS[i], { method: 'POST', signal: c.signal, headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': 'DayWeaver/1.0 (private couples planner; denizen-dismeigh.com)' }, body: 'data=' + encodeURIComponent(query) })
        .then(async r => { if (!r.ok) throw new Error(`${host} ${r.status}`); const type = r.headers.get('Content-Type') || '', text = await r.text(); if (/^\s*</.test(text)) throw new Error(`${host} sent a page, not results`); finish(true, { text, type, host, ms: Date.now() - t0 }); })
        .catch(e => { if (done) return; errs.push(e?.name === 'AbortError' ? `${host} stopped` : String(e?.message || e).slice(0, 80)); go(i + 1); if (errs.length >= OVERPASS.length) finish(false, new Error(errs.join('; '))); });
    };
    go(0);
    for (let i = 1; i < OVERPASS.length; i++) timers.push(setTimeout(() => go(i), stagger * i));
    timers.push(setTimeout(() => finish(false, Object.assign(new Error(`no answer in ${deadline / 1000}s (${errs.join('; ') || 'all quiet'})`), { slow: true })), deadline));
  });
}
const round2 = n => Math.round(Number(n) * 100) / 100;
const okLatLon = (a, o) => Number.isFinite(a) && Number.isFinite(o) && Math.abs(a) <= 90 && Math.abs(o) <= 180;
const miles = (a, b) => { const R = 3958.8, r = x => x * Math.PI / 180, dA = r(b.lat - a.lat), dO = r(b.lon - a.lon); const h = Math.sin(dA / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(dO / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(h)); };
const clean = s => String(s || '').replace(/[\u0000-\u001f<>]/g, ' ').replace(/\s+/g, ' ').trim();
// Town or ZIP -> rounded point. A bare 5-digit ZIP (or ZIP+4) is looked up as a US ZIP only: the same numbers are
// postal codes in other countries too (23453 is also a town in Mexico). The label is "Town, State" so a wrong match shows.
const UA = { 'User-Agent': 'DayWeaver/1.0 (private couples planner; denizen-dismeigh.com)', 'Accept-Language': 'en' };
export function lookupUrl(q) {
  const zip = String(q).trim().match(/^(\d{5})(?:-\d{4})?$/), base = 'https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&addressdetails=1';
  return zip ? `${base}&countrycodes=us&postalcode=${zip[1]}` : `${base}&q=${encodeURIComponent(q)}`;
}
export function placeLabel(hit) {
  const a = hit.address || {}, town = a.city || a.town || a.village || a.hamlet || a.suburb || a.county, region = a.state || a.country;
  return clean(town && region ? `${town}, ${region}` : clean(hit.display_name).split(',').slice(0, 2).join(',')).slice(0, 60);
}
async function lookup(q) {
  const get = async u => { const r = await fetch(u, { headers: UA }); if (!r.ok) throw new Error(String(r.status)); return (await r.json())[0]; };
  let hit = await get(lookupUrl(q));
  const zip = String(q).trim().match(/^(\d{5})(?:-\d{4})?$/);
  if (!hit && zip) hit = await get(`https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&addressdetails=1&countrycodes=us&q=${zip[1]}`);  // not every US ZIP is in the postcode index
  return hit ? { lat: round2(hit.lat), lon: round2(hit.lon), label: placeLabel(hit) } : null;
}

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
  let near;
  try { near = await lookup(q); } catch { return json({ error: 'Couldn’t look that up right now. Try again in a minute.' }, 502); }
  if (!near) return json({ error: 'Couldn’t find that place. Try a town and state, or a ZIP code.' }, 404);
  await db.prepare("INSERT INTO dw_household (k, v) VALUES ('near', ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v").bind(JSON.stringify(near)).run();
  return json({ ok: true, near });
}

// ---------- rounds ----------
const newId = () => [...crypto.getRandomValues(new Uint8Array(12))].map(x => x.toString(16).padStart(2, '0')).join('');
const b64u = bytes => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const sha = async s => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(s))))].map(b => b.toString(16).padStart(2, '0')).join('');
const modeOf = d => ['duel', 'roll', 'do'].includes(d.mode) ? d.mode : 'eat';

// Real places for a round: { center, places } or { error: Response }
// The search area for a round: a typed town/ZIP (looked up here), the phone's rounded spot, or the home area
export async function areaFor(env, b) {
  const db = env.ARCADE; let center;
  if (b?.where) {  // somewhere else: a town or ZIP typed for this round only (not saved)
    const q = clean(b.where).slice(0, 80); if (q.length < 3) return { error: json({ error: 'Type a town or ZIP code.' }, 400) };
    if (!(await spend(db, 'near', 60))) return { error: json({ error: 'Try again tomorrow.' }, 429) };
    try { center = await lookup(q); } catch { return { error: json({ error: 'Couldn’t look that up right now. Try again in a minute.' }, 502) }; }
    if (!center) return { error: json({ error: 'Couldn’t find that place. Try a town and state, or a ZIP code.' }, 404) };
  } else if (b?.lat != null) { const a = round2(b.lat), o = round2(b.lon); if (!okLatLon(a, o)) return { error: json({ error: 'Bad location.' }, 400) }; center = { lat: a, lon: o, label: 'Where you were' }; }
  else { const r = await db.prepare("SELECT v FROM dw_household WHERE k = 'near'").first(); try { center = r && JSON.parse(r.v); } catch {} if (!center) return { error: json({ error: 'Set your home area first, or use where you are now.', needHome: true }, 400) }; }
  return { center };
}
// Step 1 of a round, for the phone: where to search and the exact search to send. OpenStreetMap's public servers turn
// away requests from Cloudflare's network (where this server runs), so the phone asks them directly and sends the
// results back with eat-start; they're checked and cleaned here like anything else from outside.
export async function eatArea(env, me, b, bump, waitUntil) {
  const kinds = readKinds(b); if (!kinds.length) return json({ error: 'Pick at least one kind of place.' }, 400);
  const a = await areaFor(env, b); if (a.error) return a.error;
  const radius = readRadius(b), db = env.ARCADE, start = bump && b?.ballot && b.mode==='eat';
  const backup = start && b.backup===true;
  let hit = await covering(db,a.center,radius,kinds);
  const key = env.GEOAPIFY_API_KEY?.trim();
  if (start && !backup && key && hit?.from !== 'geoapify') {
    const stats={};
    const first=!!(b.progressive && waitUntil && !b.expand);
    const search=(page,info={})=>nearbyGeo(key,a.center,radius,kinds,()=>spend(db,'geoapify',100),info,page);
    const els=(await search({first},stats)).filter(e=>miles(a.center,e)<=radius);
    if(first && stats.more){
      const more=async onBatch=>{
        const completion={};
        const rest=await search({offset:12,onBatch},completion);
        // An empty final page may mean a provider failure. Never cache a truncated result.
        if(!completion.done)return null;
        const all=els.concat(rest.filter(e=>miles(a.center,e)<=radius));
        await cachePut(db,cacheKey(a.center,radius,kinds),all,'geoapify').catch(()=>{});
        return all;
      };
      const body={...b,center:a.center,cached:true};
      if(els.length){
        const early=await startRound(env,me,body,bump,{els,from:'geoapify',at:Date.now(),waitUntil,more});
        if(early.status!==404)return early;
      }
      const all=await more();
      if(all)return startRound(env,me,body,bump,{els:all,from:'geoapify',at:Date.now(),waitUntil});
      return json({ok:true,unavailable:true});
    }
    const report=step(db,'geoapify',{...stats,found:els.length});
    if(waitUntil)waitUntil(report);else await report;
    if (els.length) {
      hit = {at:Date.now(),from:'geoapify',els};
      const save=cachePut(db,cacheKey(a.center,radius,kinds),els,hit.from);
      if(waitUntil)waitUntil(save);else await save;
    }
  }
  // Older clients, duels and provider misses still use the two-step discovery protocol.
  if (start && hit && (!b.geoFirst || backup || hit.from==='geoapify')) return startRound(env,me,{...b,center:a.center,cached:true},bump,{...hit,waitUntil});
  if(start && !backup && b.geoFirst===true) return json({ok:true,unavailable:true});
  const cached = !!hit;
  const down = Number((await db.prepare("SELECT value FROM site_settings WHERE key = 'dw:osmdown'").first())?.value || 0) > Date.now() - DOWN_MS;
  return json({ ok: true, center: a.center, query: placesQuery(kinds, a.center, radius), servers: OVERPASS, cached, osmDown: down });
}
// The phone couldn't reach any OpenStreetMap server: note why (server names, status codes, the start of any error page)
export async function eatNote(env, me, b) { await step(env.ARCADE, 'phone failed', { why: clean(b?.why).slice(0, 400) }); return json({ ok: true }); }
// Places don't move: what a search found is kept for 24 hours per area, distance and kinds, so the next round there
// starts at once. If OpenStreetMap's search servers failed in the last 15 minutes, the phone skips straight to the backup.
const CACHE_MS = 24 * 3600000, DOWN_MS = 15 * 60000;
const cacheKey = (center, radius, kinds) => `dw:places:${center.lat.toFixed(2)},${center.lon.toFixed(2)}:${radius}:${[...kinds].sort().join('+')}`;
async function cacheGet(db, key) { try { const r = await db.prepare('SELECT value FROM site_settings WHERE key = ?').bind(key).first(); const v = r && JSON.parse(r.value); return v?.format===2 && Date.now() - v.at < CACHE_MS ? v : null; } catch { return null; } }
// Only reuse a covering search for the same rounded point. Recheck distances, kinds and hours.
async function covering(db,center,radius,kinds){
 const key=cacheKey(center,radius,kinds),exact=await cacheGet(db,key);
 if(exact)return exact;
 const prefix=key.split(':').slice(0,3).join(':')+':';
 try{
   const rows=(await db.prepare("SELECT key FROM site_settings WHERE key LIKE ?").bind(prefix+'%').all()).results;
   const possible=rows.map(r=>r.key).filter(k=>{const [, , ,mi,ks]=k.split(':');return +mi>=radius&&kinds.every(x=>ks?.split('+').includes(x))}).sort((a,b)=>+a.split(':')[3]-b.split(':')[3]);
   for(const k of possible.slice(0,4)){
     const hit=await cacheGet(db,k);
     if(hit&&hit.from!=="place finder"&&hit.els.some(e=>okLatLon(e.lat,e.lon)&&miles(center,e)<=radius&&kinds.some(x=>KINDS[x].amenity?.includes(e.tags?.amenity))))return hit;
   }
 }catch{}
 return null;
}
async function cachePut(db, key, els, from) { await db.prepare("INSERT INTO site_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").bind(key, JSON.stringify({ format:2, at: Date.now(), from, els })).run().catch(() => {}); }
// Places the phone got from OpenStreetMap: [type, id, lat, lon, name, amenity, shop, craft, cuisine, opening_hours]
export function phonePlaces(list) {
  const s = v => String(v ?? '').slice(0, 200), out = [];
  for (const r of (Array.isArray(list) ? list : [])) {
    if (!Array.isArray(r) || !/^(node|way|relation)$/.test(r[0]) || !/^\d{1,15}$/.test(String(r[1]))) continue;
    const lat = Number(r[2]), lon = Number(r[3]); if (!okLatLon(lat, lon)) continue;
    out.push({ type: r[0], id: String(r[1]), lat, lon, tags: { name: s(r[4]), amenity: s(r[5]), shop: s(r[6]), craft: s(r[7]), cuisine: s(r[8]), opening_hours: s(r[9]), ...Object.fromEntries(EXTRA.map((k, i) => [k, s(r[10 + i])])) } });
  }
  return out;
}
const compactName=s=>String(s||'').toLowerCase().normalize('NFKD').replace(/&/g,'and').replace(/[^\p{L}\p{N}]/gu,'');
export function sameBranch(a,b){
 if(!compactName(a.name)||compactName(a.name)!==compactName(b.name))return false;
 const aa=compactName(a.addr?.split(',')[0]),bb=compactName(b.addr?.split(',')[0]);
 if(aa&&bb&&aa!==bb&&/^\d/.test(aa)&&/^\d/.test(bb))return false;
 return miles(a,b)*1609.344<=(aa&&aa===bb&&/^\d/.test(aa)?50:10);
}
function uniqueBranches(cards){
 const groups=new Map(),out=[];
 for(const p of cards){
   const k=compactName(p.name),list=groups.get(k)||[],prev=list.find(x=>sameBranch(x,p));
   if(prev){for(const field of ['web','phone','img','hours','menu','cuisine','addr'])if(!prev[field]&&p[field])prev[field]=p[field];continue}
   list.push(p);groups.set(k,list);out.push(p)
 }
 return out
}
function locationKey(p) {
  return [p.name.trim().toLowerCase(),Math.round(p.lat*1e4),Math.round(p.lon*1e4)].join('|');
}
async function findPlaces(env, b, { kinds, radius, wantOpen, max }, prepared) {
  const db = env.ARCADE; let center;
  if (Array.isArray(b?.places) || b?.finder || b?.cached) {  // the phone already has the area from step 1
    const a = round2(b?.center?.lat), o = round2(b?.center?.lon); if (!okLatLon(a, o)) return { error: json({ error: 'Bad location.' }, 400) };
    center = { lat: a, lon: o, label: clean(b.center.label).slice(0, 60) || 'Nearby' };
  } else { const a = await areaFor(env, b); if (a.error) return a; center = a.center; }
  if (!prepared?.append && !(await spend(db, 'eat', 80))) return { error: json({ error: 'That’s a lot of rounds today — try again tomorrow.' }, 429) };
  const query = placesQuery(kinds, center, radius);
  let els; const t0 = Date.now();
  const ck = cacheKey(center, radius, kinds), hit = prepared ?? (b?.cached ? await covering(db,center,radius,kinds) : null);
  if (hit) { els = hit.els; if(!prepared)await step(db, 'remembered', { found: els.length, from: hit.from, ageMin: Math.round((Date.now() - hit.at) / 60000) }); }
  else if (Array.isArray(b?.places)) { els = phonePlaces(b.places); await step(db, 'from phone', { found: els.length, from: clean(b.from).slice(0, 40), ms: Number(b.ms) || null }); if (els.length) await cachePut(db, ck, els, clean(b.from).slice(0, 40)); }
  else if (b?.finder || b?.cached) {
    if (b?.why) await db.prepare("INSERT INTO site_settings (key, value) VALUES ('dw:osmdown', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").bind(String(Date.now())).run().catch(() => {});
    els = await finderPlaces(kinds, center, radius); await step(db, 'place finder', { found: els.length, ms: Date.now() - t0, phoneTried: clean(b.why).slice(0, 300) });
    if (els.length) await cachePut(db, ck, els, 'place finder');
  }
  else try {
    await step(db, 'asking', { radius, kinds });
    const a = await askOverpass(query);
    await step(db, 'answered', { from: a.host, ms: a.ms, bytes: a.text.length, type: a.type });
    els = /json/i.test(a.type) ? (JSON.parse(a.text).elements || []) : csvPlaces(a.text);
  } catch (e) {
    await step(db, 'failed', { ms: Date.now() - t0, why: String(e?.message || e).slice(0, 300) });
    return { error: json({ error: e?.slow ? 'OpenStreetMap’s places search is very busy right now. Try a smaller distance, or try again in a few minutes.' : 'The places search isn’t answering right now. Try again in a minute.' }, 502) };
  }
  const t1 = Date.now();
  const now = await localNow(db), byName = new Map();
  for (const e of els) {
    const t = e.tags || {}, name = clean(t.name).slice(0, 60); if (!name) continue;
    if (!kinds.some(k => (KINDS[k].amenity || []).includes(t.amenity) || (KINDS[k].shop || []).includes(t.shop) || (KINDS[k].craft || []).includes(t.craft))) continue;  // only the kinds asked for
    const lat = e.lat ?? e.center?.lat, lon = e.lon ?? e.center?.lon; if (!okLatLon(lat, lon)) continue;
    const kind = t.amenity === 'fast_food' ? 'fast' : t.amenity === 'restaurant' ? 'sit' : ['bar', 'pub', 'biergarten'].includes(t.amenity) || t.craft === 'brewery' ? 'bar' : 'sweet';
    const distance = miles(center,{lat,lon}), dist = Math.round(distance * 10) / 10, open = openNow(t.opening_hours, now.dow, now.min);
    if (b.ballot ? distance > radius : dist > radius * 1.05) continue;  // stay inside the distance you picked
    if (wantOpen && open === false) continue;
    const key = b.ballot ? [name,lat,lon,t.hn,t.street].join("|") : name.toLowerCase(), prev = byName.get(key);
    if (prev && prev.dist <= dist) continue;  // Drop repeated listings for the same location.
    const estimated=Math.max(2,Math.ceil(dist*3));
    const menu=cardInfo({website:t.menu||t.menuWeb}).web;
    const hours=clean(t.opening_hours).slice(0,120);
    const price=/^[$€$]{1,4}$/.test(t.price)?t.price:'';
    const photos=[t.food,t.inside].map(image=>cardInfo({image}).img).filter(Boolean);
    byName.set(key, { ...cardInfo(t),phone:/^\+?[0-9 ()-]{7,25}$/.test(t.phone||'')?t.phone:'',...(photos.length?{photos}:{}),hours,price,menu,estimated,late:openNow(hours,now.dow,1320)===true,chain:!!(t.brand||t.chain), id: 'p' + (e.type || 'n')[0] + e.id, name, kind, cuisine: clean(t.cuisine).replace(/_/g, ' ').replace(/;/g, ', ').slice(0, 40), dist, open, lat: Math.round(lat * 1e4) / 1e4, lon: Math.round(lon * 1e4) / 1e4 });
  }
  const places = shuffle(b.ballot?uniqueBranches(byName.values()):[...byName.values()]).slice(0, max);
  const logos = b?.ballot ? {} : await brandLogos(db, places.filter(p => !p.img && p.brand).map(p => p.brand)).catch(() => ({}));
  for (const p of places) { if (!p.img && logos[p.brand]) p.logo = logos[p.brand]; delete p.brand; }
  if(!prepared)await step(db, 'sorted', { found: els.length, kept: places.length, ms: Date.now() - t1 });
  return { center, places, waitUntil:prepared?.waitUntil, more:prepared?.more, append:prepared?.append };
}
const EXTRA = ['hn', 'street', 'city', 'website', 'image', 'commons', 'takeaway', 'delivery', 'outdoor', 'veg', 'vegan', 'drive', 'about', 'brand','menu','menuWeb','price','chain'];
export function csvPlaces(text) {
  const out = [];
  for (const row of String(text).split('\n')) {
    const c = row.split('\t'); if (c.length < 10 || !/^(node|way|relation)$/.test(c[0])) continue;
    const lat = Number(c[2]), lon = Number(c[3]); if (!c[2] || !c[3]) continue;
    out.push({ type: c[0], id: c[1], lat, lon, tags: { name: c[4], amenity: c[5], shop: c[6], craft: c[7], cuisine: c[8], opening_hours: c[9], ...Object.fromEntries(EXTRA.map((k, i) => [k, c[10 + i] || ''])) } });
  }
  return out;
}
// Where the last round got to (stage, timings, sizes; nothing personal) so a failure on the live site can be traced
const step = (db, stage, extra = {}) => db.prepare("INSERT INTO site_settings (key, value) VALUES ('dw:eatstep', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").bind(JSON.stringify({ at: new Date().toISOString(), stage, ...extra })).run()
  .then(() => db.prepare("INSERT INTO site_settings (key, value) VALUES ('dw:eatlog', ?) ON CONFLICT(key) DO UPDATE SET value = json_insert(CASE WHEN json_array_length(value) >= 12 THEN json_remove(value, '$[0]') ELSE value END, '$[#]', json(?))").bind(JSON.stringify([{ at: new Date().toISOString(), stage, ...extra }]), JSON.stringify({ at: new Date().toISOString(), stage, ...extra })).run()).catch(() => {});
function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
const readKinds = b => Object.keys(KINDS).filter(k => Array.isArray(b?.kinds) && b.kinds.includes(k));
const readRadius = b => Math.max(1, Math.min(25, Math.round(Number(b?.radius) || 5)));

// Leave space in the database row for both partners' votes and guest votes.
function tooLarge(data) {
  return new TextEncoder().encode(JSON.stringify(data)).length +
    data.deck.reduce((n,p)=>n+4*(p.id.length+12),0) > 1900000;
}
const largeAreaError=()=>json({error:'Too many results to save together. Try a smaller radius or fewer categories.'},413);
async function saveRound(env, me, data, bump, alert, waitUntil) {
  const db = env.ARCADE;
  if (data.ballot && tooLarge(data)) return largeAreaError();
  // one round of each kind at a time: close the last one
  const old = (await db.prepare("SELECT id, data FROM dw_items WHERE kind = 'eatround' AND deleted = 0").all()).results.filter(r => { try { return modeOf(JSON.parse(r.data)) === data.mode; } catch { return true; } });
  for (const r of old) await db.prepare('UPDATE dw_items SET deleted = ?, version = version + 1 WHERE id = ?').bind(Date.now(), r.id).run();
  const id = newId(), t = Date.now(); Object.assign(data, { swipes: {}, match: '', by: me.id, started: t });
  await db.prepare('INSERT INTO dw_items (id, kind, owner, date, data, version, created, updated, updated_by) VALUES (?, ?, ?, ?, ?, 1, ?, ?, ?)').bind(id, 'eatround', me.id, '', JSON.stringify(data), t, t, me.id).run();
  await bump(db, 'eatround');
  const afterSave=async()=>{
    await step(db, 'saved', { cards: data.deck.length });
    const other = await db.prepare('SELECT id FROM dw_users WHERE id != ? LIMIT 1').bind(me.id).first();
    if (other) { const { notify } = await import('./dayweave-notify.js'); await notify(env, other.id, { cat: 'together', ...alert, arg: data.mode === 'duel' ? 'duel' : '', act: data.mode === 'do' ? 'doOpen' : 'eatOpen', k: `eat:${id}` }).catch(() => {}); }
  };
  if(waitUntil)waitUntil(afterSave().catch(()=>{}));else await afterSave();
  return json({ ok:true,id,...(data.ballot?{round:roundForViewer({id,kind:'eatround',owner:me.id,version:1,updated:t,...data},me.id)}:{}) });
}

export async function startRound(env, me, b, bump, prepared) {
  try { return await startRoundInner(env, me, b, bump, prepared); }
  catch (e) {
    await env.ARCADE.prepare("INSERT INTO site_settings (key, value) VALUES ('dw:eaterr', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").bind(`${new Date().toISOString()} ${String(e?.stack || e?.message || e).slice(0, 600)}`).run().catch(() => {});
    return json({ error: 'Couldn’t finish finding places. Try a smaller distance or fewer kinds.' }, 500);
  }
}
async function startRoundInner(env, me, b, bump, prepared) {
  const db = env.ARCADE;
  if (b?.mode === 'duel') return startDuel(env, me, b, bump);
  if (b?.mode === 'do') return startDo(env, me, b, bump);
  if (b?.mode === 'roll') return startRoll(env, me, b, bump);
  const kinds = readKinds(b); if (!kinds.length) return json({ error: 'Pick at least one kind of place.' }, 400);
  const radius = readRadius(b), wantOpen = b?.openNow !== false;
  const f = await findPlaces(env, b, { kinds, radius, wantOpen, max: b.ballot?undefined:40 }, prepared); if (f.error) return f.error;
  if(b.ballot)return startBallot(env,me,b,bump,f,kinds,radius,wantOpen);
  const deck = f.places;
  // your own list, marked 💜: unvisited saved restaurants and open rain checks
  const mine = (await db.prepare("SELECT id, kind, data FROM dw_items WHERE deleted = 0 AND kind IN ('dateidea', 'raincheck')").all()).results.map(r => { try { return { id: r.id, kind: r.kind, ...JSON.parse(r.data) }; } catch { return null; } })
    .filter(x => x && ((x.kind === 'dateidea' && x.category === 'restaurant' && !x.visited) || (x.kind === 'raincheck' && x.status === 'open')));
  for (const x of mine.sort(() => Math.random() - 0.5).slice(0, 6)) { const nm = clean(x.title).slice(0, 60); if (deck.some(d => d.name.toLowerCase() === nm.toLowerCase())) { deck.find(d => d.name.toLowerCase() === nm.toLowerCase()).mine = true; continue; } deck.splice(Math.floor(Math.random() * (deck.length + 1)), 0, { id: 'm' + x.id, name: nm, kind: 'mine', cuisine: x.kind === 'raincheck' ? 'Rain check' : 'On your list', dist: null, open: null, mine: true }); }
  if (!deck.length) return json({ error: `Nothing found within ${radius} miles${wantOpen ? ' that’s open now' : ''}. Try a bigger distance${wantOpen ? ' or turn off “open now”' : ''}.` }, 404);
  return saveRound(env, me, { mode: 'eat', kinds, radius, openNow: wantOpen, center: { label: f.center.label }, deck }, bump, { title: `🍔 ${me.name} wants to pick a place to eat`, body: `${deck.length} places to swipe through. First one you both like wins.` });
}

// Keep provider IDs out of votes. Card numbers stay fixed as the radius grows.
function numberCards(deck, offset=0) {
  deck.forEach((p,i)=>{p.id='card'+(offset+i)});
}
async function roundLimit(db){
 const {roundCap}=await import('./dayweave.js');
 try{return roundCap(JSON.parse((await db.prepare("SELECT v FROM dw_household WHERE k='roundCap'").first())?.v||'null')).n}catch{return roundCap(null).n}
}
export function capDeck(deck,cap,isMine){
 if(deck.length<=cap)return deck;
 const dist=p=>Number.isFinite(p.dist)?p.dist:99,chosen=new Set();
 for(const p of deck.filter(isMine).sort((a,b)=>dist(a)-dist(b)).slice(0,Math.ceil(cap/3)))chosen.add(p);
 const groups=new Map();
 for(const p of [...deck].sort((a,b)=>dist(a)-dist(b))){
   if(chosen.has(p))continue;
   const c=String(p.cuisine||p.kind||'other').split(/[;,]/)[0].trim().toLowerCase()||'other';
   if(!groups.has(c))groups.set(c,[]);groups.get(c).push(p);
 }
 const lists=[...groups.values()];
 while(chosen.size<cap&&lists.some(l=>l.length))for(const l of lists){if(chosen.size>=cap)break;const p=l.shift();if(p)chosen.add(p)}
 return deck.filter(p=>chosen.has(p));
}
async function startBallot(env,me,b,bump,f,kinds,radius,openNow){
 const db=env.ARCADE,q=b.ballot;
 if(q.mode==='quick'&&q.rule==='ranked')return json({error:'Choose Best Match for ranked voting.'},400);
 const profile=me.prefs||{},history=profile.dining||[];
 const saved=(await db.prepare("SELECT data FROM dw_items WHERE kind='dateidea' AND deleted=0").all()).results.map(x=>JSON.parse(x.data)).filter(x=>x.category==='restaurant');
 const key=x=>clean(x).toLowerCase();
 const matches=p=>saved.find(x=>key(x.title)===key(p.name));
 const visit=p=>history.find(x=>x.lat==null?key(x.name)===key(p.name):sameBranch(x,p));
 const lists=new Map((profile.restaurantLists||[]).map(p=>[locationKey(p),p.list]));
 const fav=p=>lists.get(locationKey(p))==='favorite'||matches(p)?.favs?.length||visit(p)?.again==='yes';
 const budget=p=>p.price?p.price.length===1:p.kind==='fast';
 let deck=f.places.filter(p=>{
   if(lists.get(locationKey(p))==='avoid')return false;
   const v=visit(p),old=matches(p);
   if(q.hideChains&&p.chain||q.drive&&p.estimated>Number(q.drive)||q.recent&&v&&Date.now()-v.at<30*864e5)return false;
   switch(q.filter){
     case 'new':return !v&&!old?.visited;
     case 'favorites':return fav(p);
     case 'budget':return budget(p);
     case 'date':return p.kind==='sit'||p.kind==='bar';
     case 'late':return p.late;
     case 'fast':case 'sit':return p.kind===q.filter;
     default:return true;
   }
 });
 // Your shared limit: keep the round to a size you can both actually finish. Saved restaurants and favorites go in
 // first (up to a third), then the nearest places, taking turns across cuisines so it isn't all one kind.
 const cap=f.append?.cap??(b.allPlaces===true?Infinity:await roundLimit(db)),limit=list=>capDeck(list,cap,p=>!!(matches(p)&&!matches(p).visited)||!!fav(p));
 if(f.append)return limit(deck.filter(p=>!f.append.known.has(locationKey(p))));
 if(b.expand){
   const row=await db.prepare("SELECT * FROM dw_items WHERE id=? AND kind='eatround' AND deleted=0").bind(String(b.expand)).first();
   if(!row)return json({error:'That round ended.'},409);
   const d=JSON.parse(row.data);
   if(d.loadingUntil>Date.now()||!d.ballot||d.by!==me.id||d.match||d.ballot.finals.length||publicBallot(d,me.id).expired||radius<=d.radius||d.center.label!==f.center.label||d.origin!==await sha(f.center.lat.toFixed(2)+','+f.center.lon.toFixed(2)))return json({error:'Choose the same area and a larger radius before the final.'},409);
   const locations=new Set(d.deck.map(locationKey));
   deck=limit(deck.filter(p=>!locations.has(locationKey(p))&&!d.deck.some(old=>sameBranch(p,old))));  // Expand search adds up to another full round's worth
   numberCards(deck,d.deck.length);
   if(!deck.length)return json({error:'No more matching places found. Your votes are saved.'},404);
   d.deck.push(...deck);if(tooLarge(d))return largeAreaError();d.radius=radius;d.ballot.revision++;
   if(!await writeRound(db,row,d,me.id,bump))return json({error:'A new vote came in. Try expanding again.'},409);
   return json({ok:true,id:row.id});
 }
 if(!deck.length)return json({error:'No places matched. Try fewer filters or increase the distance.'},404);
 const room=b.room===false?null:await readRoom(db).catch(()=>null),notes=[];
 if(room?.low){deck=[...deck].sort((x,y)=>(Number.isFinite(x.dist)?x.dist:99)-(Number.isFinite(y.dist)?y.dist:99));notes.push('Low energy today, so closer places come first.')}
 deck=limit(deck);
 numberCards(deck);
 const ballot=setupBallot(q,await members(db));
 const filters={mode:ballot.mode,rule:ballot.rule,filter:['new','favorites','budget','date','late','fast','sit'].includes(q.filter)?q.filter:'any',drive:Number(q.drive)||0,hideChains:!!q.hideChains,recent:!!q.recent};
 const origin=await sha(f.center.lat.toFixed(2)+','+f.center.lon.toFixed(2));
 const pending=!!(f.more&&deck.length<cap);
 const response=await saveRound(env,me,{...(pending?{loadingUntil:Date.now()+30000}:{}),mode:'eat',kinds,radius,openNow,center:{label:f.center.label},origin,deck,ballot,filters,room:{on:!!room,notes}},bump,{title:'Pick a place with '+me.name,body:deck.length+' places · '+(ballot.mode==='quick'?'Quick Match':'Vote, then choose a finalist')},f.waitUntil);
 if(pending&&response.ok){
   const {id}=await response.clone().json();
   const append={known:new Set(deck.map(locationKey)),cap:cap-deck.length};
   f.waitUntil(completeSearch(env,me,b,bump,id,kinds,radius,openNow,f.more,append));
 }
 return response;
}

// Merge against the latest row, preserving votes, guests and undo operations during discovery.
async function completeSearch(env,me,b,bump,id,kinds,radius,wantOpen,more,append){
 const db=env.ARCADE;
 let extra=null;
 try{
   const els=await more(b.allPlaces===true?async batch=>{
     const f=await findPlaces(env,b,{kinds,radius,wantOpen},{els:batch,append});
     if(f.error)return;
     const page=await startBallot(env,me,b,bump,f,kinds,radius,wantOpen);
     if(page.length)await mergeSearch(db,id,me,bump,page,false);
   }:null);
   if(els){
     const f=await findPlaces(env,b,{kinds,radius,wantOpen},{els,append});
     if(!f.error)extra=await startBallot(env,me,b,bump,f,kinds,radius,wantOpen);
   }
 }catch{}
 await mergeSearch(db,id,me,bump,extra,true);
}
async function mergeSearch(db,id,me,bump,page,final){
 for(let attempt=0;attempt<6;attempt++){
   const row=await db.prepare("SELECT * FROM dw_items WHERE id=? AND kind='eatround' AND deleted=0").bind(id).first();
   if(!row)return;
   const d=JSON.parse(row.data);
   if(!d.loadingUntil||d.match||d.ballot.finals.length)return;
   if(page && Date.now()<d.loadingUntil){
     const index=new Map();
     for(const p of d.deck){
       const key=compactName(p.name);
       if(!index.has(key))index.set(key,[]);
       index.get(key).push(p);
     }
     const extra=page.filter(p=>!index.get(compactName(p.name))?.some(x=>sameBranch(x,p)));
     numberCards(extra,d.deck.length);
     d.deck.push(...extra);
     if(tooLarge(d)){d.deck.length-=extra.length;d.incomplete=true}
   }else d.incomplete=true;
   if(final||d.incomplete)finishLoading(d);
   if(await writeRound(db,row,d,me.id,bump))return;
 }
}

async function writeRound(db,row,d,actor,bump){
 const r=await db.prepare('UPDATE dw_items SET data=?,version=version+1,updated=?,updated_by=? WHERE id=? AND version=? AND deleted=0').bind(JSON.stringify(d),Date.now(),actor,row.id,row.version).run();
 if(!r.meta?.changes)return false;
 await bump(db,'eatround');return true;
}
// When a date night vote ends in a match, each person's own votes are kept in their own profile (never shown to the
// other person), so What Weaver has learned remembers them after the round is closed. Last 40 votes.
async function rememberDoVotes(db,roundId,d){
 const key=c=>c.ideaId?'idea:'+c.ideaId:c.spot?'spot:'+c.spot:'',label=c=>(c.ideaId?c.name:c.label||'').slice(0,60);
 const won=d.deck.find(x=>x.id===d.match);
 for(const u of d.ballot.people){
   const row=await db.prepare('SELECT prefs FROM dw_users WHERE id=?').bind(u).first();if(!row)continue;
   let prefs={};try{prefs=JSON.parse(row.prefs||'{}')}catch{}
   const mine=(d.swipes||{})[u]||{};
   const votes=d.deck.filter(c=>key(c)&&['love','yes','no'].includes(mine[c.id])&&c.id!==d.match).map(c=>[key(c),label(c),mine[c.id]]).slice(0,60);
   const entry={round:String(roundId),at:Date.now(),match:won&&key(won)?[key(won),label(won)]:null,votes};
   prefs.doHistory=[entry,...(prefs.doHistory||[]).filter(x=>x.round!==entry.round)].slice(0,40);
   await db.prepare('UPDATE dw_users SET prefs=? WHERE id=?').bind(JSON.stringify(prefs),u).run();
 }
}
async function ballotVote(env,row,d,who,b,bump){
 const before=d.ballot.finals.length,err=vote(d,who,b);
 if(err)return json({error:err},409);
 if(!await writeRound(env.ARCADE,row,d,d.ballot.people.includes(who)?who:d.by,bump))return null;
 if(d.match||(!before&&d.ballot.finals.length)){
   const winner=d.deck.find(x=>x.id===d.match);
   if(winner&&d.mode==='do')await rememberDoVotes(env.ARCADE,row.id,d).catch(()=>{});
   try{
     const {notify}=await import('./dayweave-notify.js');
     for(const u of d.ballot.people)if(u!==who)await notify(env,u,{cat:'together',title:winner?(d.mode==='do'?'Date night vote complete':'Dinner vote complete'):'Finalists are ready',body:winner?winner.name:'Cast your private final vote.',act:d.mode==='do'?'doOpen':'eatOpen',k:'ballot:'+row.id+':'+(winner?'won':'final')});
   }catch{}
 }
 return json({ok:true,match:d.deck.find(x=>x.id===d.match)||null,...(d.ballot.people.includes(who)?{round:roundForViewer({id:row.id,owner:row.owner,kind:'eatround',version:row.version+1,updated:Date.now(),...d},who)}:{})});
}

// ---------- What should we do? Stay in (your saved at-home date ideas) or go out (real places nearby) ----------
// The same private voting as restaurants (Best Match or Quick Match), under mode 'do'. The phone that starts it may
// send `lean`: kinds of places (going out) or idea ids (staying in) that its What Weaver has learned ranks highest.
// That only changes which places fill a capped round and their order; no reasons or tastes are sent or kept.
async function startDo(env,me,b,bump){
 const db=env.ARCADE,q=b.ballot&&typeof b.ballot==='object'?b.ballot:{};
 if(q.mode==='quick'&&q.rule==='ranked')return json({error:'Choose Best Match for ranked voting.'},400);
 const where=b.go==='in'?'in':b.go==='fav'?'fav':'out',lean=(Array.isArray(b.lean)?b.lean:[]).map(String).slice(0,40);
 const rank=x=>{const i=lean.indexOf(x);return i<0?lean.length:i};
 // Read the room (on unless turned off for this vote): today's energy check-ins, rain in the next few hours, sunset
 const room=b.room===false?null:await readRoom(db).catch(()=>null),notes=[];
 const ideaRows=async()=>(await db.prepare("SELECT id,data FROM dw_items WHERE kind='dateidea' AND deleted=0").all()).results.map(r=>{try{return {id:r.id,...JSON.parse(r.data)}}catch{return null}}).filter(Boolean);
 const ideaCard=i=>({ideaId:i.id,name:clean(i.title).slice(0,60),kind:'activity',activity:true,icon:IDEA_ICON[i.category]||'✨',label:'At home',about:clean(i.description).slice(0,200),cost:['free','paid'].includes(i.cost)?i.cost:'',dist:null});
 let deck,center={label:'Home'},kinds=[],radius=0;
 if(where==='in'){
   const ideas=(await ideaRows()).filter(x=>x.category==='home');
   if(!ideas.length)return json({error:'Save a few date ideas for staying in first (Dates at home), then you can vote on them together.',needIdeas:true},400);
   deck=shuffle(ideas).sort((x,y)=>rank(x.id)-rank(y.id)).map(ideaCard);
   if(room?.low)notes.push('Low energy today, so a night in sounds right.');
   else if(room?.rainy)notes.push(`Rain is likely tonight (${room.rain}%). Good night to stay in.`);
 }else if(where==='fav'){
   // Old favorites: date ideas one of you hearted or said you'd go back to (and nobody said no to), ideas that won a
   // past date night vote, and, only if the person starting chose it, restaurants they rated "would go back".
   const ideas=await ideaRows(),won=new Map();
   for(const r of (await db.prepare('SELECT prefs FROM dw_users').all()).results){
     let p={};try{p=JSON.parse(r.prefs||'{}')}catch{}
     for(const h of p.doHistory||[]){const k=h?.match?.[0];if(typeof k==='string'&&k.startsWith('idea:')){const id=k.slice(5);(won.get(id)||won.set(id,new Set()).get(id)).add(h.round)}}
   }
   const picks=ideas.filter(i=>{const r=Object.values(i.ratings||{});return !r.includes('no')&&((i.favs||[]).length||r.includes('yes')||won.has(i.id))});
   deck=shuffle(picks).sort((x,y)=>rank(x.id)-rank(y.id)).map(i=>({...ideaCard(i),label:IDEA_LABEL[i.category]||'Date idea',cat:i.category,fav:{won:won.get(i.id)?.size||0}}));
   if(b.visits!==false){
     const have=new Set(deck.map(c=>c.name.toLowerCase()));
     for(const v of (me.prefs?.dining||[]).filter(v=>v.again==='yes')){const name=clean(v.name).slice(0,60);if(!name||have.has(name.toLowerCase()))continue;have.add(name.toLowerCase());deck.push({name,kind:'activity',activity:true,icon:'🍽️',label:'Restaurant',about:clean(v.cuisine).slice(0,40),cat:'restaurant',fav:{visit:true},dist:null})}
   }
   if(deck.length<2)return json({error:'Not enough favorites yet. Heart a few date ideas, mark the ones you’d go back to, or rate a restaurant visit, then try again.',needFavs:true},400);
   if(room?.rainy){const dry=deck.filter(c=>c.cat!=='outdoor');if(dry.length>=2&&dry.length<deck.length){deck=dry;notes.push(`Rain is likely tonight (${room.rain}%), so outdoor favorites were left out.`)}}
   if(room?.low){deck.sort((x,y)=>(x.cat==='home'?0:1)-(y.cat==='home'?0:1));notes.push('Low energy today, so favorites at home come first.')}
 }else{
   const {spotsFor,SPOT_KINDS}=await import('./dayweave-spots.js');
   const {go,room:_r,...search}=b;const found=await spotsFor(env,search);if(found.error)return found.error;
   ({center,kinds,radius}=found);
   deck=found.places.map(p=>({name:p.name,kind:'activity',spot:p.kind,activity:true,icon:p.icon,label:p.label,dist:p.dist,estimated:Math.max(2,Math.ceil(p.dist*3)),addr:p.addr,web:p.web,about:p.about,cost:p.cost,sure:p.sure,lat:p.lat,lon:p.lon}));
   if(!deck.length)return json({error:`Nothing found within ${radius} miles. Try more kinds of places or a bigger distance.`},404);
   if(room?.rainy){
     const dry=deck.filter(p=>SPOT_KINDS[p.spot]?.setting!=='outdoor');
     if(!dry.length)notes.push(`Rain is likely tonight (${room.rain}%) and everything found is outdoors. Maybe bring an umbrella.`);
     else if(dry.length<deck.length){deck=dry;notes.push(`Rain is likely tonight (${room.rain}%), so outdoor places were left out.`)}
   }
   if(room?.sunset&&deck.some(p=>SUNSET_SPOTS.includes(p.spot))){deck.forEach(p=>{if(SUNSET_SPOTS.includes(p.spot))p.room='sunset'});notes.push(`Sunset is at ${clock(room.sunset)}, so beaches and viewpoints come first.`)}
   if(room?.low){deck.forEach(p=>{if(!p.room&&p.dist<=3)p.room='close'});notes.push('Low energy today, so closer places come first.')}
   const sun=p=>p.room==='sunset'?0:1;
   deck.sort((x,y)=>sun(x)-sun(y)||(room?.low?x.dist-y.dist:rank(x.spot)-rank(y.spot)||x.dist-y.dist));
 }
 deck=capDeck(deck.map(p=>({...p,cuisine:p.spot||p.label})),await roundLimit(db),p=>p.room==='sunset'||lean.includes(p.spot||p.ideaId)).map(({cuisine,...p})=>p);
 numberCards(deck);
 const ballot=setupBallot(q,await members(db));
 const what=where==='in'?'ideas for staying in':where==='fav'?'of your favorites':'places nearby';
 return saveRound(env,me,{mode:'do',where,kinds,radius,openNow:false,center:{label:center.label},deck,ballot,filters:{mode:ballot.mode,rule:ballot.rule},room:{on:!!room,notes,sunset:room?.sunset||''}},bump,{title:where==='fav'?`💛 ${me.name} wants to pick one of your favorites`:`🎟️ ${me.name} wants to pick what to do`,body:`${deck.length} ${what} · ${ballot.mode==='quick'?'Quick Match':'Best Match'}. Your vote is private.`});
}
const IDEA_ICON={restaurant:'🍽️',outdoor:'🌳',market:'🛍️',home:'🏠',entertainment:'🎟️',daytrip:'🚗',special:'✨',custom:'💡'};
const IDEA_LABEL={restaurant:'Restaurant',outdoor:'Outdoors',market:'Market',home:'At home',entertainment:'Entertainment',daytrip:'Day trip',special:'Special occasion',custom:'Date idea'};
const clock=s=>{const h=Number(s.slice(0,2)),m=s.slice(3);return `${h%12||12}:${m} ${h<12?'AM':'PM'}`};

// ---------- Eat at home: swipe your recipes and leftovers ("What should we eat?" → At home) ----------
// Rounds keep the internal mode 'duel' so older rounds and links still open. Eating out uses restaurant voting.
const STAPLES = /^(salt|pepper|black pepper|water|ice|salt and pepper|kosher salt)$/;
const norm = s => String(s || '').toLowerCase().replace(/[^a-z ]/g, ' ').replace(/\s+/g, ' ').trim().split(' ').map(w => w.length > 3 ? w.replace(/(es|s)$/, '') : w).join(' ');
export function pantryMatch(ingredients, pantry) {
  const have = pantry.map(norm).filter(Boolean), missing = [];
  for (const i of ingredients) {
    const n = norm(i.name); if (!n || STAPLES.test(n)) continue;
    if (!have.some(h => h === n || ` ${h} `.includes(` ${n} `) || ` ${n} `.includes(` ${h} `))) missing.push(i.name);
  }
  const need = ingredients.filter(i => norm(i.name) && !STAPLES.test(norm(i.name))).length;
  return { need, have: need - missing.length, missing };
}
async function startDuel(env, me, b, bump) {
  const db = env.ARCADE;
  const rows = async k => (await db.prepare('SELECT id, data FROM dw_items WHERE deleted = 0 AND kind = ?').bind(k).all()).results.map(r => { try { return { id: r.id, ...JSON.parse(r.data) }; } catch { return null; } }).filter(Boolean);
  const recipes = await rows('recipe'), anyLeft = (await rows('leftover')).some(x => x.status === 'open'); if (!recipes.length && !anyLeft) return json({ error: 'Add a few recipes first, then you can swipe through them together.', needRecipes: true }, 400);
  const pantry = (await rows('inv')).filter(i => !(i.qty === 0)).map(i => i.name);
  const cook = recipes.map(r => { const m = pantryMatch(r.ingredients || [], pantry); return { id: 'r' + r.id, recipeId: r.id, kind: 'cook', name: clean(r.name).slice(0, 60), cuisine: clean(r.cuisine).slice(0, 30), mins: (r.prep || 0) + (r.cook || 0) || null, have: m.have, need: m.need, missing: m.missing.slice(0, 8).map(x => clean(x).slice(0, 40)), dist: null, open: null }; })
    .sort((a, c) => (a.need - a.have) - (c.need - c.have) || Math.random() - 0.5).slice(0, b?.home ? 30 : 10);
  // leftovers already in the fridge go first ("already made"), soonest to go bad on top
  const { hhToday } = await import('./dayweave-data.js'), today = await hhToday(db);
  const left = (await rows('leftover')).filter(x => x.status === 'open' && (x.servings ?? 1) > 0 && x.expires >= today).sort((a, c) => a.expires.localeCompare(c.expires)).slice(0, 4)
    .map(x => ({ id: 'l' + x.id, leftoverId: x.id, kind: 'leftover', name: clean(x.name).slice(0, 60), servings: x.servings, expires: x.expires, daysLeft: Math.round((Date.parse(x.expires) - Date.parse(today)) / 864e5), dist: null, open: null }));
  if (b?.home) {  // At home: recipes (most of the ingredients on hand first) and leftovers, no places
    const deck = [...left, ...shuffle(cook)];
    return saveRound(env, me, { mode: 'duel', home: true, kinds: [], radius: 0, openNow: false, center: { label: 'Home' }, deck }, bump, { title: `🍳 ${me.name} wants to pick what to make`, body: `${deck.length} option${deck.length === 1 ? '' : 's'} from your recipes${left.length ? ' and leftovers' : ''}. First one you both like wins.` });
  }
  const kinds = readKinds(b).length ? readKinds(b) : ['fast', 'sit'], radius = readRadius(b), wantOpen = b?.openNow !== false;
  const f = await findPlaces(env, b, { kinds, radius, wantOpen, max: 10 }); if (f.error) return f.error;
  const deck = [...left, ...shuffle([...cook, ...f.places])];
  return saveRound(env, me, { mode: 'duel', kinds, radius, openNow: wantOpen, center: { label: f.center.label }, deck }, bump, { title: `🥘 ${me.name} started a Dinner duel`, body: `Cook at home or go out? ${left.length ? `${left.length} leftover${left.length === 1 ? '' : 's'}, ` : ''}${cook.length} recipes vs ${f.places.length} places.` });
}

// ---------- matching: everyone in the round has to say yes ----------
// people: both of you, plus any friends who joined with the guest link (restaurant rounds only)
async function members(db) { return (await db.prepare('SELECT id FROM dw_users').all()).results.map(r => r.id); }
const guestSees = p => !p.mine && !p.slot && !['mine', 'cook', 'leftover', 'activity'].includes(p.kind);
function voters(d, mem) {
  const g = Object.keys(d.guests || {});
  return [...mem.map(u => ({ id: u, sw: d.swipes[u] || {}, guest: false })), ...g.map(h => ({ id: h, sw: (d.gsw || {})[h] || {}, guest: true }))];
}
function checkMatch(d, mem, place) {
  if (d.match) return false;
  const vs = voters(d, mem); if (vs.some(v => v.guest) && !guestSees(place)) return false;
  if (vs.length && vs.every(v => v.sw[place.id] === 'yes')) { d.match = place.id; d.matchedAt = Date.now(); return true; }
  return false;
}
// Nobody matched and everyone's finished: the place with the most yeses (at least 2)
export function bestOf(d, mem) {
  if (d.match) return null; const vs = voters(d, mem); if (vs.length < 3) return null;
  const done = vs.every(v => d.deck.filter(p => !v.guest || guestSees(p)).every(p => v.sw[p.id])); if (!done) return null;
  let best = null, n = 1; for (const p of d.deck) { const y = vs.filter(v => v.sw[p.id] === 'yes').length; if (y > n) { n = y; best = p; } }
  return best ? { id: best.id, yes: n, of: vs.length } : null;
}
async function recordSwipe(env, row, d, who, guest, place, v, bump, by) {
  const db = env.ARCADE, mem = await members(db);
  if (guest) d.gsw = { ...(d.gsw || {}), [who]: { ...((d.gsw || {})[who] || {}), [place.id]: v } };
  else d.swipes[who] = { ...(d.swipes[who] || {}), [place.id]: v };
  if (modeOf(d) === 'roll') return rollSwipe(env, row, d, mem, place, v, bump, by);
  const matched = v === 'yes' && checkMatch(d, mem, place);
  d.best = bestOf(d, mem);
  const r = await db.prepare('UPDATE dw_items SET data = ?, version = version + 1, updated = ?, updated_by = ? WHERE id = ? AND version = ?').bind(JSON.stringify(d), Date.now(), by, row.id, row.version).run();
  if (!r.meta?.changes) return null;  // someone swiped at the same moment: caller tries again with the fresh copy
  await bump(db, 'eatround');
  if (matched) {
    const { notify } = await import('./dayweave-notify.js'), all = Object.keys(d.guests || {}).length ? 'You all' : 'You both';
    for (const u of mem) await notify(env, u, { cat: 'together', title: place.kind === 'leftover' ? `🔥 ${all} picked the leftover ${place.name}` : place.kind === 'cook' ? `🍳 ${all} picked cooking ${place.name}!` : `🎉 ${all} picked ${place.name}!`, body: place.kind === 'leftover' ? 'Already made — just heat it up.' : place.kind === 'cook' ? (place.missing?.length ? `Missing ${place.missing.length}: ${place.missing.slice(0, 3).join(', ')}` : 'You have everything') : place.dist != null ? `${place.dist} mi away` : 'From your list', act: 'eatOpen', arg: modeOf(d) === 'duel' ? 'duel' : '', k: `eatmatch:${row.id}` }).catch(() => {});
  }
  return { match: d.match ? d.deck.find(x => x.id === d.match) : null };
}
export async function swipeRound(env, me, b, bump) {
  const db = env.ARCADE;
  for (let i = 0; i < 4; i++) {
    const row = await db.prepare("SELECT * FROM dw_items WHERE id = ? AND kind = 'eatround' AND deleted = 0").bind(String(b?.id || '')).first(); if (!row) return json({ error: 'That round is over.' }, 404);
    const d = JSON.parse(row.data);
    if(d.ballot){const response=await ballotVote(env,row,d,me.id,b,bump);if(response)return response;continue}
    const place = d.deck.find(x => x.id === b?.place); if (!place) return json({ error: 'Bad request.' }, 400);
    const out = await recordSwipe(env, row, d, me.id, false, place, b?.value === 'yes' ? 'yes' : 'no', bump, me.id);
    if (out) return json({ ok: true, ...out });
  }
  return json({ error: 'Busy — try again.' }, 409);
}
// What each person may see: their own swipes, only a count of everyone else's, guests' first names, and the match.
// The guest link's secret and the guests' keys never leave the server.
export function roundForViewer(rec, me) {
  const sw = rec.swipes || {}, gsw = rec.gsw || {};
  const out = { ...rec, swipes: { [me]: sw[me] || {} }, others: Object.fromEntries(Object.entries(sw).filter(([u]) => u !== me).map(([u, s]) => [u, Object.keys(s).length])),
    guests: Object.entries(rec.guests || {}).map(([h, g]) => ({ name: g.name, n: Object.keys(gsw[h] || {}).length })), guestLink: !!(rec.guestTok && rec.guestExp > Date.now()), guestExp: rec.guestTok ? rec.guestExp : 0 };
  delete out.origin;
  if(rec.ballot){
    out.ballot=publicBallot(rec,me);
    if(rec.ballot.anonymous){out.others={};out.guests=out.guests.map(()=>({name:'Guest'}))}
  }
  delete out.gsw; delete out.guestTok;
  return out;
}

// Either of you can end a round early (its guest link stops working with it)
export async function endRound(env, me, b, bump) {
  const db = env.ARCADE, r = await db.prepare("UPDATE dw_items SET deleted = ?, version = version + 1 WHERE id = ? AND kind = 'eatround' AND deleted = 0").bind(Date.now(), String(b?.id || '')).run();
  if (!r.meta?.changes) return json({ ok: true, gone: true });
  await bump(db, 'eatround'); return json({ ok: true });
}

// ---------- Date ideas: look restaurants and real places ("this is a real place") up once: address, facts, website, logo ----------
// Runs in the background when the Draft opens: up to 4 ideas a call, a second apart (the place finder's rules). Only
// the restaurant's name and a box around the home area are sent. A miss is remembered for 30 days so it isn't retried.
export async function enrichIdeas(env, me, b) {
  const db = env.ARCADE, { getRow, putRow } = await import('./dayweave-data.js');
  let home; try { home = JSON.parse((await db.prepare("SELECT v FROM dw_household WHERE k = 'near'").first())?.v || 'null'); } catch {}
  if (!home) return json({ ok: true, done: 0, needHome: true });
  const ids = (Array.isArray(b?.ids) ? b.ids : []).map(String).slice(0, 4); let done = 0, first = true;
  const dLat = 25 / 69, dLon = 25 / (69 * Math.cos(home.lat * Math.PI / 180)), box = [home.lon - dLon, home.lat + dLat, home.lon + dLon, home.lat - dLat].map(n => n.toFixed(4)).join(',');
  for (const id of ids) {
    const r = await getRow(db, id, 'dateidea'); if (!r || !(r.d.category === 'restaurant' || r.d.spot) || (r.d.place && Date.now() - (r.d.place.at || 0) < 30 * 864e5)) continue;
    if (!first) await new Promise(x => setTimeout(x, 1000)); first = false;
    let place = { at: Date.now(), none: true };
    try {
      const res = await fetch(`https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&bounded=1&extratags=1&addressdetails=1&viewbox=${box}&q=${encodeURIComponent(r.d.title)}`, { headers: UA });
      const x = res.ok ? (await res.json())[0] : null;
      if (x) {
        const e = x.extratags || {}, info = cardInfo({ hn: x.address?.house_number, street: x.address?.road, city: x.address?.city || x.address?.town || x.address?.village, website: e.website || e['contact:website'], image: e.image, commons: e.wikimedia_commons, takeaway: e.takeaway, delivery: e.delivery, outdoor: e.outdoor_seating, veg: e['diet:vegetarian'], vegan: e['diet:vegan'], drive: e.drive_through, about: e.description, brand: e['brand:wikidata'] });
        const logos = info.brand && !info.img ? await brandLogos(db, [info.brand]).catch(() => ({})) : {};
        place = { at: Date.now(), addr: info.addr, facts: info.facts, web: info.web, img: info.img, logo: logos[info.brand] || '', cuisine: clean(e.cuisine).replace(/_/g, ' ').replace(/;/g, ', ').slice(0, 40), lat: Math.round(Number(x.lat) * 1e4) / 1e4, lon: Math.round(Number(x.lon) * 1e4) / 1e4 };
      }
    } catch { continue; }  // network trouble: try again another time
    const fresh = await getRow(db, id, 'dateidea'); if (!fresh || fresh.d.title !== r.d.title) continue;
    fresh.d.place = place; await putRow(db, me.id, fresh.row, fresh.d); done++;
  }
  return json({ ok: true, done });
}

// ---------- Tonight (in Date Night Draft): deal one evening — something to do, somewhere to eat, something sweet ----------
// Cards come from your own activities and restaurants, places you've swiped near home in the last 12 hours, and
// leftovers; outdoor ideas are left out when rain is likely this evening. The first card you both keep in each slot
// becomes one of tonight's loose plans.
const SLOT_NAMES = { do: 'Something to do', eat: 'Somewhere to eat', sweet: 'Something sweet' };
export async function startRoll(env, me, b, bump) {
  const db = env.ARCADE, { hhToday } = await import('./dayweave-data.js'), today = await hhToday(db);
  const { forecast, outlook, isOutdoor } = await import('./dayweave-weather.js');
  const rows = async k => (await db.prepare('SELECT id, data FROM dw_items WHERE deleted = 0 AND kind = ?').bind(k).all()).results.map(r => { try { return { id: r.id, ...JSON.parse(r.data) }; } catch { return null; } }).filter(Boolean);
  const ideas = await rows('dateidea'), left = (await rows('leftover')).filter(x => x.status === 'open' && (x.servings ?? 1) > 0 && x.expires >= today);
  const fc = await forecast(db).catch(() => null), o = outlook(fc, today, 'tonight'), wet = !!(o && o.rain >= 50);
  const pick = (a, n) => shuffle([...a]).slice(0, n), info = i => i.place && !i.place.none ? { addr: i.place.addr, logo: i.place.logo, img: i.place.img, cuisine: i.place.cuisine } : {};
  const free = b?.freeOnly === true;
  const doCards = pick(ideas.filter(i => i.category !== 'restaurant' && !(wet && isOutdoor({ title: i.title }, i)) && (!free || i.cost === 'free')), 4).map(i => ({ id: 'a' + i.id, slot: 'do', kind: 'activity', ideaId: i.id, name: clean(i.title).slice(0, 60), category: i.category, setting: i.setting || '', cost: i.cost || '', ...info(i), dist: null, open: null }));
  // places you've searched near home recently (food swiper / Dinner duel), open now
  let home = null; try { home = JSON.parse((await db.prepare("SELECT v FROM dw_household WHERE k = 'near'").first())?.v || 'null'); } catch {}
  const near = [];
  if (home) {
    const now = await localNow(db), seen = new Set();
    for (const r of (await db.prepare("SELECT key, value FROM site_settings WHERE key LIKE 'dw:places:%'").all()).results) {
      let c; try { c = JSON.parse(r.value); } catch { continue; } if (!c || Date.now() - c.at > CACHE_MS) continue;
      const [lat, lon] = r.key.split(':')[2].split(',').map(Number); if (Math.abs(lat - home.lat) > 0.1 || Math.abs(lon - home.lon) > 0.1) continue;
      for (const e of c.els || []) { const t = e.tags || {}, name = clean(t.name).slice(0, 60); if (!name || seen.has(name.toLowerCase()) || openNow(t.opening_hours, now.dow, now.min) === false) continue; seen.add(name.toLowerCase());
        const kind = t.amenity === 'fast_food' ? 'fast' : t.amenity === 'restaurant' ? 'sit' : ['cafe', 'ice_cream'].includes(t.amenity) || ['bakery', 'pastry', 'confectionery'].includes(t.shop) ? 'sweet' : '';
        if (kind) near.push({ id: 'p' + (e.type || 'n')[0] + e.id, kind, name, ...cardInfo(t), cuisine: clean(t.cuisine).replace(/_/g, ' ').replace(/;/g, ', ').slice(0, 40), dist: Math.round(miles(home, { lat: e.lat, lon: e.lon }) * 10) / 10, open: openNow(t.opening_hours, now.dow, now.min), lat: e.lat, lon: e.lon }); }
    }
  }
  const eatCards = [...pick(free ? [] : ideas.filter(i => i.category === 'restaurant' && !i.visited), 3).map(i => ({ id: 'r' + i.id, slot: 'eat', kind: 'sit', ideaId: i.id, name: clean(i.title).slice(0, 60), mine: true, ...info(i), dist: null, open: null })),
    ...pick(free ? [] : near.filter(x => x.kind !== 'sweet'), 3).map(x => ({ ...x, slot: 'eat' })),
    ...left.slice(0, 2).map(x => ({ id: 'l' + x.id, slot: 'eat', kind: 'leftover', leftoverId: x.id, name: clean(x.name).slice(0, 60), servings: x.servings, expires: x.expires, dist: null, open: null }))];
  const sweetCards = free ? [] : pick(near.filter(x => x.kind === 'sweet'), 3).map(x => ({ ...x, slot: 'sweet' }));
  if (!doCards.length && !eatCards.length) return json({ error: free ? (wet && ideas.some(i => i.cost === 'free' && i.category !== 'restaurant') ? 'Rain’s likely tonight and your free activities are all outdoors. Mark an indoor one as Free, or deal a regular night.' : 'No free activities yet — mark some activities as Free first.') : 'Add a few activities or restaurants first — Tonight deals from your own ideas.', needIdeas: true }, 400);
  for (const x of [...doCards, ...eatCards, ...sweetCards]) delete x.brand;
  const deck = [...doCards, ...eatCards, ...sweetCards], slots = ['do', 'eat', 'sweet'].filter(k => deck.some(c => c.slot === k));
  return saveRound(env, me, { mode: 'roll', date: today, slots, picks: {}, wet, freeOnly: free, outlook: o ? { rain: o.rain, temp: o.temp, code: o.code, sunset: o.sunset } : null, center: { label: 'Tonight' }, radius: 0, deck }, bump, { title: `🎲 ${me.name} dealt tonight`, body: `Swipe to pick ${slots.map(k => SLOT_NAMES[k].toLowerCase()).join(', ')}.` });
}
async function rollSwipe(env, row, d, mem, place, v, bump, by) {
  const db = env.ARCADE; let picked = null;
  d.picks = d.picks || {};
  if (v === 'yes' && !d.picks[place.slot] && mem.every(u => (d.swipes[u] || {})[place.id] === 'yes')) { d.picks[place.slot] = place.id; picked = place; }
  const done = d.slots.every(k => d.picks[k] || d.deck.filter(c => c.slot === k).every(c => mem.every(u => (d.swipes[u] || {})[c.id])));
  if (done && !d.match) { d.match = 'done'; d.matchedAt = Date.now(); }
  const r = await db.prepare('UPDATE dw_items SET data = ?, version = version + 1, updated = ?, updated_by = ? WHERE id = ? AND version = ?').bind(JSON.stringify(d), Date.now(), by, row.id, row.version).run();
  if (!r.meta?.changes) return null;
  if (picked) {  // it becomes one of tonight's loose plans
    const t = Date.now(), id = newId(), title = picked.kind === 'leftover' ? `Leftover ${picked.name}` : picked.name;
    const plan = { date: d.date, title: title.slice(0, 80), part: picked.slot === 'eat' ? 'evening' : 'tonight', ideaId: picked.ideaId || '', notes: [SLOT_NAMES[picked.slot], picked.addr ? '📍 ' + picked.addr : ''].filter(Boolean).join(' · ').slice(0, 200), status: 'open', doneOn: '' };
    await db.prepare('INSERT INTO dw_items (id, kind, owner, date, data, version, created, updated, updated_by) VALUES (?, ?, ?, ?, ?, 1, ?, ?, ?)').bind(id, 'plan', d.by, d.date, JSON.stringify(plan), t, t, by).run();
    await bump(db, 'plan');
    const { notify } = await import('./dayweave-notify.js');
    for (const u of mem) await notify(env, u, { cat: 'together', title: `🎲 Tonight: ${title}`, body: `You both picked it — ${SLOT_NAMES[picked.slot].toLowerCase()}.`, act: 'openTonight', k: `rollpick:${row.id}:${picked.slot}` }).catch(() => {});
  }
  await bump(db, 'eatround');
  return { match: null, picked: picked ? { slot: picked.slot, name: picked.name } : null, done: !!d.match };
}

// ---------- Bring friends: a guest link for one restaurant round ----------
const GUEST_MAX = 8, LINK_HOURS = 12;
export async function guestLink(env, me, b, bump) {
  const db = env.ARCADE;
  const row = await db.prepare("SELECT * FROM dw_items WHERE id = ? AND kind = 'eatround' AND deleted = 0").bind(String(b?.id || '')).first(); if (!row) return json({ error: 'That round is over.' }, 404);
  const d = JSON.parse(row.data); if (modeOf(d) !== 'eat') return json({ error: 'Friends can only join restaurant rounds.' }, 400);
  let token = '';
  if (b?.off) { delete d.guestTok; delete d.guestExp; }
  else { if (d.match||d.ballot?.finals.length) return json({ error: 'This round already has a winner. Start a new one to invite friends.' }, 400); token = b64u(crypto.getRandomValues(new Uint8Array(24))); d.guestTok = await sha(token); d.guestExp = Date.now() + LINK_HOURS * 3600000; }
  const r = await db.prepare('UPDATE dw_items SET data = ?, version = version + 1, updated = ?, updated_by = ? WHERE id = ? AND version = ?').bind(JSON.stringify(d), Date.now(), me.id, row.id, row.version).run();
  if (!r.meta?.changes) return json({ error: 'Busy — try again.' }, 409);
  await bump(db, 'eatround');
  return json({ ok: true, url: token ? `/dayweave/guest/#${token}` : '', expires: d.guestExp || 0 });
}
// Guests (no account): find the round from the link's secret, or from the round id plus their own key once they've joined.
const okKey = k => /^[A-Za-z0-9_-]{32,64}$/.test(String(k || ''));
async function guestRound(db, b) {
  const rows = (await db.prepare("SELECT * FROM dw_items WHERE kind = 'eatround' AND deleted = 0").all()).results;
  const th = /^[A-Za-z0-9_-]{30,40}$/.test(String(b?.t || '')) ? await sha(b.t) : '', kh = okKey(b?.k) ? await sha('guest:' + b.k) : '';
  for (const row of rows) {
    let d; try { d = JSON.parse(row.data); } catch { continue; } if (modeOf(d) !== 'eat') continue;
    const linkOk = th && d.guestTok === th && d.guestExp > Date.now(), joined = kh && (d.guests || {})[kh];
    if (linkOk || (joined && row.id === String(b?.r || '') && d.started > Date.now() - 24 * 3600000)) return { row, d, kh, joined: !!joined, linkOk };
  }
  return null;
}
async function guestView(db, row, d, kh) {
  const mem = await members(db), inviter = await db.prepare('SELECT name FROM dw_users WHERE id = ?').bind(d.by).first();
  const deck = d.deck.filter(guestSees).map(p => ({ id: p.id, name: p.name, kind: p.kind, cuisine: p.cuisine, dist: p.dist, open: p.open, lat: p.lat, lon: p.lon, addr: p.addr || '', facts: p.facts || [], about: p.about || '', web: p.web || '', img: p.img || '', photos:p.photos, logo: p.logo || '',hours:p.hours,price:p.price,estimated:p.estimated,menu:p.menu }));
  const m = d.match ? d.deck.find(p => guestSees(p)&&p.id === d.match) : null, best = d.match||d.ballot ? null : bestOf(d, mem), bp = best && d.deck.find(p => guestSees(p)&&p.id === best.id);
  const strip = p => p && { name: p.name, cuisine: p.cuisine, dist: p.dist, lat: p.lat, lon: p.lon, addr: p.addr || '' };
  return json({ ok: true, r: row.id, ballot:d.ballot&&publicBallot(d,kh), by: d.ballot?.anonymous?'Your host':inviter?.name || 'Your friend', radius: d.radius, people: mem.length + Object.keys(d.guests || {}).length, joined: !!(kh && (d.guests || {})[kh]), name: kh && d.guests?.[kh] ? d.guests[kh].name : '', swipes: kh ? ((d.gsw || {})[kh] || {}) : {}, deck, match: strip(m), best: bp ? { ...strip(bp), yes: best.yes, of: best.of } : null });
}
const guestBad = () => json({ error: 'This link has expired or the round is over. Ask for a new link.' }, 404);
export async function guestOpen(env, b) {  // read-only, so it isn't counted (a friend's page checks back while waiting)
  const db = env.ARCADE;
  const g = await guestRound(db, b); if (!g) return guestBad();
  return guestView(db, g.row, g.d, g.kh);
}
export async function guestJoin(env, b, bump) {
  const db = env.ARCADE; if (!(await spend(db, 'guest', 3000))) return json({ error: 'Try again later.' }, 429);
  if (!okKey(b?.k)) return json({ error: 'Bad request.' }, 400);
  const name = clean(b?.name).replace(/[^\p{L}\p{N} .'-]/gu, '').slice(0, 20).trim(); if (!name) return json({ error: 'Type your first name.' }, 400);
  for (let i = 0; i < 4; i++) {
    const g = await guestRound(db, b); if (!g || (!g.linkOk && !g.joined)) return guestBad();
    if (g.joined) return guestView(db, g.row, g.d, g.kh);
    if(g.d.ballot&&(g.d.ballot.finals.length||publicBallot(g.d,g.kh).expired))return json({error:'Voting is closed.'},409);
    if (g.d.match) return json({ error: 'This round already has a winner.' }, 400);
    if (Object.keys(g.d.guests || {}).length >= GUEST_MAX) return json({ error: 'This round is full.' }, 400);
    if(g.d.ballot)g.d.ballot.revision++;
    g.d.guests = { ...(g.d.guests || {}), [g.kh]: { name:g.d.ballot?.anonymous?'Guest':name, at: Date.now() } };
    const r = await db.prepare('UPDATE dw_items SET data = ?, version = version + 1, updated = ? WHERE id = ? AND version = ?').bind(JSON.stringify(g.d), Date.now(), g.row.id, g.row.version).run();
    if (!r.meta?.changes) continue;
    await bump(db, 'eatround');
    const { notify } = await import('./dayweave-notify.js');
    for (const u of await members(db)) await notify(env, u, { cat: 'together', title: g.d.ballot?.anonymous?'A guest joined your food round':`🍔 ${name} joined your food round`, body: 'Open the round to see progress.', act: 'eatOpen', k: `eatguest:${g.row.id}:${g.kh.slice(0, 12)}` }).catch(() => {});
    return guestView(db, g.row, g.d, g.kh);
  }
  return json({ error: 'Busy — try again.' }, 409);
}
export async function guestSwipe(env, b, bump) {
  const db = env.ARCADE; if (!(await spend(db, 'guest', 3000))) return json({ error: 'Try again later.' }, 429);
  for (let i = 0; i < 4; i++) {
    const g = await guestRound(db, b); if (!g || !g.joined) return guestBad();
    if(g.d.ballot){
      const r=await ballotVote(env,g.row,g.d,g.kh,b,bump);if(!r)continue;
      if(!r.ok)return r;
      return guestView(db,g.row,g.d,g.kh);
    }
    const place = g.d.deck.find(x => x.id === b?.place); if (!place || !guestSees(place)) return json({ error: 'Bad request.' }, 400);
    const out = await recordSwipe(env, g.row, g.d, g.kh, true, place, b?.value === 'yes' ? 'yes' : 'no', bump, g.d.by);
    if (out) { const fresh = await db.prepare('SELECT * FROM dw_items WHERE id = ?').bind(g.row.id).first(); return guestView(db, fresh, JSON.parse(fresh.data), g.kh); }
  }
  return json({ error: 'Busy — try again.' }, 409);
}
