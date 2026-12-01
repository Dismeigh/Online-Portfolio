// /api/cat: GET -> { today } (today's diary page); GET ?diary=1 -> { today, entries }. The diary is made up from the
// date alone (lib/shipcat.js): no database, nothing about visitors.
import { catDiary, catToday } from '../../lib/shipcat.js';
export function onRequestGet({ request }) {
  const body = new URL(request.url).searchParams.get('diary') ? catDiary() : { today: catToday() };
  return Response.json(body, { headers: { 'Cache-Control': 'public, max-age=300' } });
}
