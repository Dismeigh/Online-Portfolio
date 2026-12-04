// /api/thisorthat: GET -> { poll: { id, prompt, a, b, mine, result }, past }; POST { poll, pick: 0|1 }. See lib/thisorthat.js.
import { guard, json, sameOrigin, visitorKey } from '../../lib/arcade.js';
import { totTables, publicPoll, castPick } from '../../lib/thisorthat.js';
import { pausedResponse } from '../../lib/kill.js';
export const onRequestGet = guard(async ({ request, env }) => {
  await totTables(env.ARCADE);
  return json(await publicPoll(env.ARCADE, await visitorKey(request, env)));
});
export const onRequestPost = guard(async ({ request, env }) => {
  { const stop = await pausedResponse(env, 'votes'); if (stop) return stop; }  // pause switch (dashboard)
  if (!sameOrigin(request)) return json({ error: 'Not allowed.' }, 403);
  let b; try { b = await request.json(); } catch { return json({ error: 'Bad request.' }, 400); }
  await totTables(env.ARCADE);
  const r = await castPick(env.ARCADE, await visitorKey(request, env), b?.poll, b?.pick);
  return json(r, r.error ? 400 : 200);
});
