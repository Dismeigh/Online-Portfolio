// GET /api/twitch/events?after=ID -> the stream overlay's alerts from the last 10 minutes (display names and amounts; the
// public info shown on stream anyway). See lib/twitchevents.js.
import { overlayEvents } from '../../../lib/twitchevents.js';
export async function onRequestGet({ request, env }) {
  if (!env.ARCADE) return Response.json({ events: [], last: 0 });
  const after = new URL(request.url).searchParams.get('after');
  return Response.json(await overlayEvents(env.ARCADE, after), { headers: { 'Cache-Control': 'no-store' } });
}
