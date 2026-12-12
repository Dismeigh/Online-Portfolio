// Dashboard: Path to full-time (Clients tab). GET -> the plan; POST { settings } saves the target and the numbers only
// Dismeigh knows (active Twitch subs, per-sub value, other monthly income). Signed-in only. See lib/fulltime.js.
import { adminOnly, noStore } from '../../../lib/admin.js';
import { fulltimeBoard, saveFulltime } from '../../../lib/fulltime.js';
export const onRequestGet = adminOnly(async ({ env }) => noStore(await fulltimeBoard(env.ARCADE)));
export const onRequestPost = adminOnly(async ({ env, request }) => {
  const b = await request.json().catch(() => ({}));
  await saveFulltime(env.ARCADE, b.settings || {});
  return noStore(await fulltimeBoard(env.ARCADE));
});
