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
export async function nearbyGeo(key, center, radius, kinds, reservePage, stats={}) {
  const start=Date.now();
  stats.pages=0;
  try {
    const categories = kinds.flatMap(k => groups[k]);
    const point = [center.lon.toFixed(2), center.lat.toFixed(2)].join(',');
    const params = new URLSearchParams({
      categories: categories.join(','), filter: 'circle:' + point + ',' + Math.ceil(radius * 1609.344),
      bias: 'proximity:' + point, limit: '500', apiKey: key
    });
    const rows = [], seen = new Set();
    for (let offset=0; ; offset+=500) {
      if (!await reservePage()) {stats.error='quota';return [];}
      stats.pages++;
      params.set('offset',String(offset));
      const features=await geoPage(params,stats);
      if (!Array.isArray(features)) return [];
      const before = seen.size;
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
          website:trim(p.website || raw.website || raw['contact:website']), menu:trim(raw['website:menu'] || raw.menu),
          brand:trim(raw['brand:wikidata']), chain:trim(raw.brand || p.brand), price:trim(raw.price),
          drive:trim(raw.drive_through), outdoor:trim(raw.outdoor_seating), takeaway:trim(raw.takeaway),
          delivery:trim(raw.delivery), veg:trim(raw['diet:vegetarian']), vegan:trim(raw['diet:vegan']),
          image:trim(raw.image), commons:trim(raw.wikimedia_commons)
        }});
      }
      if (features.length < 500) break;
      if (seen.size === before) return []; // Provider ignored offset. Don't cache a partial list.
    }
    return rows;
  } catch (e) {
    stats.error=['TimeoutError','AbortError','SyntaxError','TypeError'].includes(e?.name)?e.name:'unknown';
    // Fetch errors can include the URL with its key. Never persist or forward them.
    return [];
  } finally { stats.ms=Date.now()-start; }
}
