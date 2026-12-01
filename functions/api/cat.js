// /api/cat: GET -> { today } (today's diary page); GET ?diary=1 -> { today, entries }. The diary is made up from the
// date plus real stream days (lib/shipcat.js). Nothing about visitors.
import { catDiary, catToday, streamDays } from '../../lib/shipcat.js';
export async function onRequestGet({ request, env }) {
  const streams = await streamDays(env.ARCADE).catch(() => ({}));
  const body = new URL(request.url).searchParams.get('diary') ? catDiary(Date.now(), 60, streams) : { today: catToday(Date.now(), streams) };
  return Response.json(body, { headers: { 'Cache-Control': 'public, max-age=300' } });
}
