// Dashboard: the ghost tracker logger (the stream remote, /dashboard/remote/). Signed-in only.
import { adminOnly, noStore } from '../../../lib/admin.js';
import { ghostTables, ghostBoard, changeGhosts } from '../../../lib/ghosts.js';
export const onRequestGet = adminOnly(async ({ env }) => { await ghostTables(env.ARCADE); return noStore(await ghostBoard(env.ARCADE)); });
export const onRequestPost = adminOnly(async ({ request, env }) => {
  await ghostTables(env.ARCADE);
  const b = await request.json().catch(() => ({}));
  const r = await changeGhosts(env.ARCADE, b);
  if (r.error) return noStore(r, 400);
  return noStore({ ...r, ...(await ghostBoard(env.ARCADE)) });
});
