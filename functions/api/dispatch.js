// GET /api/dispatch?m=YYYY-MM -> one issue of The Dismeigh Dispatch (newest finished month by default). See lib/dispatch.js.
import { guard, json } from '../../lib/arcade.js';
import { dispatchIssue } from '../../lib/dispatch.js';
export const onRequestGet = guard(async ({ request, env }) => {
  const u = new URL(request.url), m = /^\d{4}-\d{2}$/.test(u.searchParams.get('m') || '') ? u.searchParams.get('m') : '';
  const r = json(await dispatchIssue(env, m, Date.now(), u.origin));
  r.headers.set('Cache-Control', 'public, max-age=300');
  return r;
});
