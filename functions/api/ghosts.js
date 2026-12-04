// GET /api/ghosts -> { ghosts, window, last } for the overlay and logger (polled every few seconds).
// GET /api/ghosts?stats=1 -> also the public ghost page stats and guessing leaderboard. See lib/ghosts.js.
import { guard, json } from '../../lib/arcade.js';
import { ghostTables, ghostLive, ghostStats } from '../../lib/ghosts.js';
export const onRequestGet = guard(async ({ request, env }) => {
  await ghostTables(env.ARCADE);
  const stats = new URL(request.url).searchParams.get('stats') === '1';
  const r = json({ ...(await ghostLive(env.ARCADE)), ...(stats ? { stats: await ghostStats(env.ARCADE) } : {}) });
  r.headers.set('Cache-Control', stats ? 'public, max-age=30' : 'no-store');
  return r;
});
