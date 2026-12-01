// Dashboard: sponsor deals. GET -> { deals }; POST { action: save|newlink|nolink|delete, ... }. Signed-in only.
import { adminOnly, noStore } from '../../../lib/admin.js';
import { sponsorTables, dealBoard, changeDeal } from '../../../lib/sponsors.js';
export const onRequestGet = adminOnly(async ({ env }) => { await sponsorTables(env.ARCADE); return noStore(await dealBoard(env.ARCADE)); });
export const onRequestPost = adminOnly(async ({ env, request }) => {
  await sponsorTables(env.ARCADE);
  const r = await changeDeal(env.ARCADE, await request.json().catch(() => ({})));
  return noStore(r.error ? r : { ok: true, ...(await dealBoard(env.ARCADE)) }, r.error ? 400 : 200);
});
