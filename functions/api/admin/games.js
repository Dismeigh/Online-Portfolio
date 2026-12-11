// Dashboard: Game library (Content tab). GET -> { min, games, merged };
// POST { action: addHours|setHours|hide|show|note|merge|unmerge, key, name, hours, note, into } -> same. Signed-in only.
import { adminOnly, noStore } from '../../../lib/admin.js';
import { adminGames, changeGames } from '../../../lib/games.js';
export const onRequestGet = adminOnly(async ({ env, request }) => noStore(await adminGames(env, new URL(request.url).origin)));
export const onRequestPost = adminOnly(async ({ env, request }) => {
  const r = await changeGames(env, await request.json().catch(() => ({})));
  if (r.error) return noStore(r, 400);
  return noStore({ ...r, ...(await adminGames(env, new URL(request.url).origin)) });
});
