// Places requests stay on the server. Only keep fields used by the dining cards.
const groups = {
  sit: ['catering.restaurant'],
  fast: ['catering.fast_food'],
  sweet: ['catering.cafe', 'catering.ice_cream', 'commercial.food_and_drink.bakery'],
  bar: ['catering.bar', 'catering.pub', 'catering.biergarten']
};
const trim = v => typeof v === 'string' ? v.trim().slice(0, 240) : '';
async function geoPage(params,stats){
  const controller=new AbortController();
  const timer=setTimeout(()=>controller.abort(),12000);
  try {
    const res=await fetch('https://api.geoapify.com/v2/places?'+params,{
      signal:controller.signal,redirect:'manual'
    });
    stats.status=res.status;
    if(!res.ok)return null;
    return (await res.json()).features;
  } finally {clearTimeout(timer)}
}
export async function nearbyGeo(key, center, radius, kinds, reservePage, stats={}, page={}) {
  const start=Date.now();
  stats.pages=0;
  try {
    const categories = kinds.flatMap(k => groups[k]);
    const point = [center.lon.toFixed(2), center.lat.toFixed(2)].join(',');
    const params = new URLSearchParams({
      categories: categories.join(','), filter: 'circle:' + point + ',' + Math.ceil(radius * 1609.344),
      bias: 'proximity:' + point, limit: page.first?'12':'500', apiKey: key
    });
    const rows = [], seen = new Set();
    for (let offset=page.offset||0; ; offset+=500) {
      if (!await reservePage()) {stats.error='quota';return [];}
      stats.pages++;
      params.set('offset',String(offset));
      const features=await geoPage(params,stats);
      if (!Array.isArray(features)) return [];
      const before = seen.size, startRow=rows.length;
      for (const feature of features) {
        const p = feature?.properties;
        if (!trim(p?.name) || !Array.isArray(p.categories) || !trim(p.place_id)) continue;
        if (seen.has(p.place_id)) continue;
        seen.add(p.place_id);
        const lat = p.lat ?? feature.geometry?.coordinates?.[1], lon = p.lon ?? feature.geometry?.coordinates?.[0];
        if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat)>90 || Math.abs(lon)>180) continue;
        const category = categories.find(c => p.categories.includes(c));
        if (!category) continue;
        const raw = p.datasource?.raw || {}, cuisine = p.catering?.cuisine ?? raw.cuisine;
        const type = category.split('.').pop();
        rows.push({type:'geo', id:rows.length+1, lat, lon, tags:{
          name:trim(p.name), ...(type==='bakery'?{shop:type}:{amenity:type}),
          hn:trim(p.housenumber), street:trim(p.street), city:trim(p.city),
          cuisine:trim(Array.isArray(cuisine)?cuisine.join(';'):cuisine),
          opening_hours:trim(p.opening_hours || raw.opening_hours),
          phone:trim(p.contact?.phone || raw.phone || raw['contact:phone']), website:trim(p.website || raw.website || raw['contact:website']), menu:trim(raw['website:menu'] || raw.menu),
          brand:trim(raw['brand:wikidata']), chain:trim(raw.brand || p.brand), price:trim(raw.price),
          drive:trim(raw.drive_through), outdoor:trim(raw.outdoor_seating), takeaway:trim(raw.takeaway),
          delivery:trim(raw.delivery), veg:trim(raw['diet:vegetarian']), vegan:trim(raw['diet:vegan']),
          image:trim(raw.image || p.image), commons:trim(raw.wikimedia_commons || raw['wikimedia:commons']),
          food:trim(raw['image:food'] || raw['image:menu_item']), inside:trim(raw['image:interior'])
        }});
      }
      if(page.first){stats.more=features.length===12;break}
      if (features.length < 500) break;
      if(page.onBatch&&rows.length>startRow)await page.onBatch(rows.slice(startRow));
      if (seen.size === before) return []; // Provider ignored offset. Don't cache a partial list.
    }
    stats.done=true;
    return rows;
  } catch (e) {
    stats.error=['TimeoutError','AbortError','SyntaxError','TypeError'].includes(e?.name)?e.name:'unknown';
    // Fetch errors can include the URL with its key. Never persist or forward them.
    return [];
  } finally { stats.ms=Date.now()-start; }
}

// Activities ("Find places nearby"): one page of up to 500 places for the chosen categories. Returns the raw place
// properties, or null when Geoapify couldn't answer (so the caller can fall back to OpenStreetMap). Like the
// restaurant search, only the rounded search area and the categories are sent, and errors are never kept or passed on
// because they can contain the request address with its key.
export async function spotsGeo(key, center, radius, categories, stats = {}) {
  const start = Date.now();
  try {
    const point = [center.lon.toFixed(2), center.lat.toFixed(2)].join(',');
    const params = new URLSearchParams({
      categories: categories.join(','), filter: 'circle:' + point + ',' + Math.ceil(radius * 1609.344),
      bias: 'proximity:' + point, limit: '500', apiKey: key
    });
    const features = await geoPage(params, stats);
    if (!Array.isArray(features)) return null;
    const out = [];
    for (const feature of features) {
      const p = feature?.properties;
      if (!trim(p?.name) || !Array.isArray(p.categories) || !trim(p.place_id)) continue;
      const lat = p.lat ?? feature.geometry?.coordinates?.[1], lon = p.lon ?? feature.geometry?.coordinates?.[0];
      if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) continue;
      const raw = p.datasource?.raw || {};
      out.push({ id: trim(p.place_id).slice(0, 80), lat, lon, categories: p.categories.map(String).slice(0, 30), name: trim(p.name),
        hn: trim(p.housenumber), street: trim(p.street), city: trim(p.city), website: trim(p.website || raw.website || raw['contact:website']),
        fee: trim(raw.fee), description: trim(raw.description) });
    }
    return out;
  } catch (e) {
    stats.error = ['TimeoutError', 'AbortError', 'SyntaxError', 'TypeError'].includes(e?.name) ? e.name : 'unknown';
    return null;
  } finally { stats.ms = Date.now() - start; }
}
