// GET /api/onthisday -> { date, items: [{ years, text, link }] }: today's date in earlier years, for the home page. See lib/onthisday.js.
import { guard, json } from '../../lib/arcade.js';
import { onThisDay } from '../../lib/onthisday.js';
export const onRequestGet = guard(async ({ env, request }) => {
  const r = json(await onThisDay(env, Date.now(), new URL(request.url).origin));
  r.headers.set('Cache-Control', 'public, max-age=900'); return r;
});
