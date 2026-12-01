// /api/cat: GET -> { today } (today's diary page); GET ?diary=1 -> { today, entries, photos }. The diary is made up from
// the date plus real stream days (lib/shipcat.js); photos are Pluto's photo corner (lib/plutophotos.js). Nothing about visitors.
import { catDiary, catToday, streamDays } from '../../lib/shipcat.js';
import { plutoTables, photoList, STARTERS } from '../../lib/plutophotos.js';
export async function onRequestGet({ request, env }) {
  const streams = await streamDays(env.ARCADE).catch(() => ({}));
  if (!new URL(request.url).searchParams.get('diary')) return Response.json({ today: catToday(Date.now(), streams) }, { headers: { 'Cache-Control': 'public, max-age=300' } });
  let photos = STARTERS;
  try { if (env.ARCADE) { await plutoTables(env.ARCADE); photos = await photoList(env.ARCADE); } } catch {}
  return Response.json({ ...catDiary(Date.now(), 60, streams), photos }, { headers: { 'Cache-Control': 'public, max-age=300' } });
}
