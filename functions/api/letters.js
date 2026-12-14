// POST /api/letters { name, body, elapsed, website } -> { ok }: a letter to The Dismeigh Dispatch. It waits privately
// until Dismeigh approves it. See lib/letters.js.
import { humanCheck } from '../../lib/turnstile.js';
import { guard, json, sameOrigin, visitorKey } from '../../lib/arcade.js';
import { letterTables, submitLetter } from '../../lib/letters.js';
import { alert } from '../../lib/push.js';
import { pausedResponse } from '../../lib/kill.js';
export const onRequestPost = guard(async ({ request, env, waitUntil }) => {
  { const stop = await pausedResponse(env, 'letters'); if (stop) return stop; }  // pause switch (dashboard)
  if (!sameOrigin(request)) return json({ error: 'Not allowed.' }, 403);
  let b; try { b = await request.json(); } catch { return json({ error: 'Bad request.' }, 400); }
  { const no = await humanCheck(env, request, b); if (no) return json(no, 400); }  // Turnstile (lib/turnstile.js), when switched on
  await letterTables(env.ARCADE);
  const r = await submitLetter(env.ARCADE, b, await visitorKey(request, env));
  if (r.error) return json(r, 400);
  if (r.id) { const job = alert(env, 'ask', { title: r.pluto ? 'New letter for Dear Pluto' : 'New letter to the Dispatch', body: `${r.name}: ${r.body.slice(0, 120)}`, tab: 'content' }); if (waitUntil) waitUntil(job); else await job; }
  return json({ ok: true });
});
