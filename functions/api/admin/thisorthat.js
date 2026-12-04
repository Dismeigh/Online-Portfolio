// Dashboard: This or that questions (Content tab). Signed-in only.
import { adminOnly, noStore } from '../../../lib/admin.js';
import { totTables, totBoard, changeTot } from '../../../lib/thisorthat.js';
export const onRequestGet = adminOnly(async ({ env }) => { await totTables(env.ARCADE); return noStore(await totBoard(env.ARCADE)); });
export const onRequestPost = adminOnly(async ({ request, env }) => {
  const b = await request.json().catch(() => ({})); await totTables(env.ARCADE);
  const r = await changeTot(env.ARCADE, b);
  if (r.error) return noStore(r, 400);
  return noStore({ ...r, ...(await totBoard(env.ARCADE)) });
});
