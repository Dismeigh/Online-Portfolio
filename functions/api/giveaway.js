// /api/giveaway: GET -> { giveaway } (the running one, or the last one drawn in the past 2 weeks); POST { id, name, elapsed, website } -> { ticket }.
// See lib/giveaways.js for the fair draw and what's kept.
import { guard, json, sameOrigin, visitorKey } from '../../lib/arcade.js';
import { giveawayTables, currentGiveaway, enterGiveaway } from '../../lib/giveaways.js';
export const onRequestGet = guard(async ({ env }) => { await giveawayTables(env.ARCADE); return json({ giveaway: await currentGiveaway(env.ARCADE) }); });
export const onRequestPost = guard(async ({ request, env }) => {
  if (!sameOrigin(request)) return json({ error: 'Not allowed.' }, 403);
  await giveawayTables(env.ARCADE);
  let b = {}; try { b = JSON.parse((await request.text()).slice(0, 2000)); } catch {}
  const r = await enterGiveaway(env.ARCADE, b, await visitorKey(request, env));
  return json(r, r.error ? 400 : 200);
});
