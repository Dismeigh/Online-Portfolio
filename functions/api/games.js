// GET /api/games -> { min, games }: the Game library (games with 6+ hours). ?slug=fallout-4 -> one game's page;
// ?links=1 -> { links } for linking game names around the site. Public data only. See lib/games.js.
import { guard, json } from '../../lib/arcade.js';
import { gameLibrary, gamePage, gameLinks } from '../../lib/games.js';
export const onRequestGet = guard(async ({ env, request }) => {
  const u = new URL(request.url), slug = u.searchParams.get('slug');
  let r;
  if (slug != null) { if (!/^[a-z0-9-]{1,64}$/.test(slug)) return json({ error: 'No such game.' }, 404); const g = await gamePage(env, slug, u.origin); r = g ? json(g) : json({ error: 'No such game.' }, 404); }
  else r = json(u.searchParams.get('links') ? await gameLinks(env, u.origin) : await gameLibrary(env, u.origin));
  r.headers.set('Cache-Control', 'public, max-age=300'); return r;
});
