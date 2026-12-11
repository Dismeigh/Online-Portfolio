// Dashboard: streaming streak (Streams tab). GET -> streak info; POST { public: true|false }. Signed-in only.
import { adminOnly, noStore } from '../../../lib/admin.js';
import { streakInfo, setStreakPublic } from '../../../lib/streak.js';
export const onRequestGet = adminOnly(async ({ env }) => noStore(await streakInfo(env.ARCADE)));
export const onRequestPost = adminOnly(async ({ env, request }) => {
  const b = await request.json().catch(() => ({}));
  await setStreakPublic(env.ARCADE, b.public === true);
  return noStore(await streakInfo(env.ARCADE));
});
