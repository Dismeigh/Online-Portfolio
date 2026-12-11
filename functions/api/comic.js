// GET /api/comic?day=YYYY-MM-DD -> Pluto's comic strip for that stream night (default: the latest), plus the list of
// nights with strips. Public facts only. See lib/comic.js.
import { guard, json } from '../../lib/arcade.js';
import { comicFor } from '../../lib/comic.js';
export const onRequestGet = guard(async ({ env, request }) => {
  const day = new URL(request.url).searchParams.get('day');
  const c = await comicFor(env, /^\d{4}-\d{2}-\d{2}$/.test(day || '') ? day : null);
  const r = json(c); r.headers.set('Cache-Control', 'public, max-age=120'); return r;
});
