// Dashboard: game recommendations from the Shelf page (Content tab). Signed-in only. See lib/gamerecs.js.
// GET -> { recs }; POST { action: answer|decline|reopen|delete, id, status, reply } -> { ok, backlog, recs }
import { adminOnly, noStore } from '../../../lib/admin.js';
import { recTables, recBoard, changeRec } from '../../../lib/gamerecs.js';
export const onRequestGet = adminOnly(async ({ env }) => { await recTables(env.ARCADE); return noStore(await recBoard(env.ARCADE)); });
export const onRequestPost = adminOnly(async ({ env, request }) => {
  await recTables(env.ARCADE);
  const b = await request.json().catch(() => ({}));
  const r = await changeRec(env, b);
  if (r.error) return noStore(r, 400);
  return noStore({ ...r, ...(await recBoard(env.ARCADE)) });
});
