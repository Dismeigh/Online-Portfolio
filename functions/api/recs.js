// GET /api/recs -> { recs }: answered game recommendations for the Shelf page.
// POST /api/recs { game, why, name, elapsed, website } -> { ok, dup }: recommend a game. It waits privately until
// Dismeigh answers it. See lib/gamerecs.js.
import { humanCheck } from '../../lib/turnstile.js';
import { guard, json, sameOrigin, visitorKey } from '../../lib/arcade.js';
import { recTables, submitRec, publicRecs } from '../../lib/gamerecs.js';
import { alert } from '../../lib/push.js';
import { pausedResponse } from '../../lib/kill.js';
export const onRequestGet = guard(async ({ env }) => { const r = json({ recs: await publicRecs(env.ARCADE) }); r.headers.set('Cache-Control', 'public, max-age=60'); return r; });
export const onRequestPost = guard(async ({ request, env, waitUntil }) => {
  { const stop = await pausedResponse(env, 'recs'); if (stop) return stop; }  // pause switch (dashboard)
  if (!sameOrigin(request)) return json({ error: 'Not allowed.' }, 403);
  let b; try { b = await request.json(); } catch { return json({ error: 'Bad request.' }, 400); }
  { const no = await humanCheck(env, request, b); if (no) return json(no, 400); }  // Turnstile (lib/turnstile.js), when switched on
  await recTables(env.ARCADE);
  const r = await submitRec(env.ARCADE, b, await visitorKey(request, env));
  if (r.error) return json(r, 400);
  if (r.id) { const job = alert(env, 'suggest', { title: r.kind === 'anime' ? 'New anime recommendation' : 'New game recommendation', body: `${r.name}: ${r.game}`, tab: 'content' }); if (waitUntil) waitUntil(job); else await job; }
  return json({ ok: true, dup: !!r.dup, answered: !!r.answered });
});
