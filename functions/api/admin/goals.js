// Dashboard: weekly content goals. GET -> progress, streak; POST { streams, shorts, posts, answers } sets the targets.
import { adminOnly, noStore } from '../../../lib/admin.js';
import { goalBoard, saveGoals } from '../../../lib/goals.js';
export const onRequestGet = adminOnly(async ({ env, request }) => noStore(await goalBoard(env, new URL(request.url).origin)));
export const onRequestPost = adminOnly(async ({ env, request }) => {
  await saveGoals(env.ARCADE, await request.json().catch(() => ({})));
  return noStore(await goalBoard(env, new URL(request.url).origin));
});
