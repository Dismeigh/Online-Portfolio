// Dashboard: game nights. GET -> { nights (with sign-up names) }; POST { action: save|toggle|delete|kick, ... }.
import { adminOnly, noStore } from '../../../lib/admin.js';
import { nightTables, nightBoard, changeNights } from '../../../lib/gamenights.js';
export const onRequestGet = adminOnly(async ({ env }) => { await nightTables(env.ARCADE); return noStore({ nights: await nightBoard(env.ARCADE) }); });
export const onRequestPost = adminOnly(async ({ env, request }) => {
  await nightTables(env.ARCADE);
  const r = await changeNights(env.ARCADE, await request.json().catch(() => ({})));
  return noStore(r.error ? r : { ok: true, nights: await nightBoard(env.ARCADE) }, r.error ? 400 : 200);
});
