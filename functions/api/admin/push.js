// Dashboard: phone alerts. GET -> { key, devices }; POST { action: subscribe|kinds|remove|test, ... }. Signed-in only.
import { adminOnly, noStore } from '../../../lib/admin.js';
import { publicKey, devices, changePush, quietSettings, isQuiet, heldCount, maybeFlushHeld } from '../../../lib/push.js';
export const onRequestGet = adminOnly(async ({ env }) => noStore({ key: await publicKey(env), devices: await devices(env), quiet: await quietSettings(env.ARCADE), quietNow: isQuiet(await quietSettings(env.ARCADE)), held: await heldCount(env.ARCADE) }));
export const onRequestPost = adminOnly(async ({ env, request }) => {
  const b = await request.json().catch(() => ({}));
  const r = await changePush(env, b);
  if (!r.error && (b.action === 'snooze' || b.action === 'quiet')) await maybeFlushHeld(env);  // ending early sends what waited
  return noStore(r, r.error ? 400 : 200);
});
