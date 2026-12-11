// Dashboard: Crew TV guide (Streams tab). GET -> guide + usual nights + whether Twitch schedules work; POST { login, days, time, minutes, note }.
import { adminOnly, noStore } from '../../../lib/admin.js';
import { crewGuide, usualNights, setUsual } from '../../../lib/crewguide.js';
import { hasHelix } from '../../../lib/twitch.js';
const board = async (env, origin) => { const g = await crewGuide(env, Date.now(), origin); return { ...g, usual: await usualNights(env.ARCADE), hasKeys: hasHelix(env) }; };
export const onRequestGet = adminOnly(async ({ env, request }) => noStore(await board(env, new URL(request.url).origin)));
export const onRequestPost = adminOnly(async ({ env, request }) => {
  const r = await setUsual(env.ARCADE, await request.json().catch(() => ({})));
  if (r.error) return noStore(r, 400);
  return noStore({ ok: true, ...(await board(env, new URL(request.url).origin)) });
});
