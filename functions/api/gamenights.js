// GET /api/gamenights -> { nights } (spots left only, never names); POST { id, name } claims a spot; DELETE { id } gives it back
import { guard, json, sameOrigin, visitorKey } from '../../lib/arcade.js';
import { nightTables, publicNights, claimSpot, dropSpot, hallOfFame } from '../../lib/gamenights.js';
import { alert } from '../../lib/push.js';
import { pausedResponse } from '../../lib/kill.js';
const fresh = (d, s = 200) => { const r = json(d, s); r.headers.set('Cache-Control', 'no-store'); return r; };
export const onRequestGet = guard(async ({ request, env }) => {
  await nightTables(env.ARCADE);
  return fresh({ nights: await publicNights(env.ARCADE, await visitorKey(request, env)), hall: await hallOfFame(env.ARCADE) });
});
export const onRequestPost = guard(async ({ request, env, waitUntil }) => {
  { const stop = await pausedResponse(env, 'gamenights'); if (stop) return stop; }  // pause switch (dashboard)
  if (!sameOrigin(request)) return json({ error: 'Not allowed.' }, 403);
  await nightTables(env.ARCADE);
  let b; try { b = await request.json(); } catch { return json({ error: 'Bad request.' }, 400); }
  const who = await visitorKey(request, env);
  const r = await claimSpot(env.ARCADE, b, who);
  if (r.error) return json(r, 400);
  if (r.name) {
    const ping = alert(env, 'collab', { title: r.waitlist ? 'Game night waitlist' : 'Game night sign-up', body: r.waitlist ? `${r.name} joined the waitlist` : `${r.name} claimed a spot`, tab: 'streams' });
    if (waitUntil) waitUntil(ping); else await ping;
  }
  return fresh({ ok: true, waitlist: !!r.waitlist, nights: await publicNights(env.ARCADE, who) });
});
export const onRequestDelete = guard(async ({ request, env }) => {
  if (!sameOrigin(request)) return json({ error: 'Not allowed.' }, 403);
  await nightTables(env.ARCADE);
  let b; try { b = await request.json(); } catch { return json({ error: 'Bad request.' }, 400); }
  const who = await visitorKey(request, env);
  await dropSpot(env.ARCADE, b?.id, who);
  return fresh({ ok: true, nights: await publicNights(env.ARCADE, who) });
});
