// GET /api/catchup -> tonight so far, for the home page's "Just got here?" panel while live. See lib/catchup.js.
import { guard, json } from '../../lib/arcade.js';
import { catchup } from '../../lib/catchup.js';
export const onRequestGet = guard(async ({ env }) => {
  const r = json(await catchup(env));
  r.headers.set('Cache-Control', 'public, max-age=60');
  return r;
});
