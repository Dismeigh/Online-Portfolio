// GET /api/previously -> the last stream's recap for the "Previously on" starting-soon slideshow. See lib/previously.js.
import { guard, json } from '../../lib/arcade.js';
import { previously } from '../../lib/previously.js';
export const onRequestGet = guard(async ({ env }) => {
  const r = json(await previously(env));
  r.headers.set('Cache-Control', 'public, max-age=60');
  return r;
});
