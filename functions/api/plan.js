// GET /api/plan?k=<friend's link code> -> that friend's collab plan. POST { k, answers: { "YYYY-MM-DD HH:MM": yes|maybe|no }, note }.
// See lib/collabplan.js. The link code is the only key: no sign-in, and nothing is listed anywhere.
import { guard, json, sameOrigin } from '../../lib/arcade.js';
import { planTables, forFriend, saveAnswers } from '../../lib/collabplan.js';
import { alert } from '../../lib/push.js';
const noStore = r => { r.headers.set('Cache-Control', 'no-store'); r.headers.set('X-Robots-Tag', 'noindex'); return r; };
export const onRequestGet = guard(async ({ request, env }) => {
  await planTables(env.ARCADE);
  const f = await forFriend(env.ARCADE, new URL(request.url).searchParams.get('k'));
  return noStore(f ? json(f) : json({ error: 'This link doesn’t work anymore. Ask Dismeigh for a new one.' }, 404));
});
export const onRequestPost = guard(async ({ request, env, waitUntil }) => {
  if (!sameOrigin(request)) return json({ error: 'Not allowed.' }, 403);
  let b; try { b = await request.json(); } catch { return json({ error: 'Bad request.' }, 400); }
  await planTables(env.ARCADE);
  const r = await saveAnswers(env.ARCADE, b?.k, b);
  // Phones set up for collab request alerts get these too (the "collab" kind)
  if (r.notify) { const job = alert(env, 'collab', r.notify); if (waitUntil) waitUntil(job); else await job; }
  delete r.notify;
  return noStore(json(r, r.error ? 404 : 200));
});
