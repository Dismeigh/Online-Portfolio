// /api/askvote: GET -> { up } (questions Dismeigh put up for votes, with your own votes); POST { id } toggles "Me too".
import { guard, json, sameOrigin, visitorKey } from '../../lib/arcade.js';
import { askTables, upForVotes, voteQuestion } from '../../lib/ask.js';
import { pausedResponse } from '../../lib/kill.js';
const fresh = (d, s = 200) => { const r = json(d, s); r.headers.set('Cache-Control', 'no-store'); return r; };
export const onRequestGet = guard(async ({ request, env }) => {
  await askTables(env.ARCADE);
  return fresh({ up: await upForVotes(env.ARCADE, await visitorKey(request, env)) });
});
export const onRequestPost = guard(async ({ request, env }) => {
  { const stop = await pausedResponse(env, 'votes'); if (stop) return stop; }  // pause switch (dashboard)
  if (!sameOrigin(request)) return json({ error: 'Not allowed.' }, 403);
  let b; try { b = await request.json(); } catch { return json({ error: 'Bad request.' }, 400); }
  await askTables(env.ARCADE);
  const who = await visitorKey(request, env);
  const r = await voteQuestion(env.ARCADE, b?.id, who);
  if (r.error) return json(r, 400);
  return fresh({ ok: true, up: await upForVotes(env.ARCADE, who) });
});
