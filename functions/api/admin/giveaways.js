// Dashboard: giveaways. GET -> { giveaways }; POST { action: create|edit|close|draw|reroll|removeEntry|delete, ... }. Signed-in only.
import { adminOnly, noStore } from '../../../lib/admin.js';
import { giveawayTables, giveawayBoard, changeGiveaway } from '../../../lib/giveaways.js';
export const onRequestGet = adminOnly(async ({ env }) => { await giveawayTables(env.ARCADE); return noStore(await giveawayBoard(env.ARCADE)); });
export const onRequestPost = adminOnly(async ({ env, request }) => {
  await giveawayTables(env.ARCADE);
  const b = await request.json().catch(() => ({}));
  const r = await changeGiveaway(env.ARCADE, b);
  return noStore(r.error ? r : { ...r, ...(await giveawayBoard(env.ARCADE)) }, r.error ? 400 : 200);
});
