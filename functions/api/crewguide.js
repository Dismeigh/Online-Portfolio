// GET /api/crewguide -> the next 7 days of Dismeigh's and the Crew's streams (for /crew/). See lib/crewguide.js.
import { guard, json } from '../../lib/arcade.js';
import { crewGuide } from '../../lib/crewguide.js';
export const onRequestGet = guard(async ({ request, env }) => {
  const g = await crewGuide(env, Date.now(), new URL(request.url).origin);
  const r = json({ items: g.items });
  r.headers.set('Cache-Control', 'public, max-age=300');
  return r;
});
