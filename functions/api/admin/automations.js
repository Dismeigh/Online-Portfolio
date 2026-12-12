// Dashboard: Automations (Site tab). GET -> rules, recent runs, what's available; POST { action: save | starter | toggle |
// delete | try, ... }. Signed-in only. See lib/automations.js.
import { adminOnly, noStore } from '../../../lib/admin.js';
import { autoBoard, changeAutomations } from '../../../lib/automations.js';
export const onRequestGet = adminOnly(async ({ env }) => noStore(await autoBoard(env)));
export const onRequestPost = adminOnly(async ({ env, request }) => {
  const r = await changeAutomations(env, await request.json().catch(() => ({})));
  return noStore(r, r.error ? 400 : 200);
});
