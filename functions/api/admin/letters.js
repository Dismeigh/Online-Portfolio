// Dashboard: letters to The Dismeigh Dispatch (Content tab). Signed-in only.
import { adminOnly, noStore } from '../../../lib/admin.js';
import { letterTables, letterBoard, changeLetter } from '../../../lib/letters.js';
export const onRequestGet = adminOnly(async ({ env }) => { await letterTables(env.ARCADE); return noStore(await letterBoard(env.ARCADE)); });
export const onRequestPost = adminOnly(async ({ env, request }) => {
  await letterTables(env.ARCADE);
  const r = await changeLetter(env.ARCADE, await request.json().catch(() => ({})));
  if (r.error) return noStore(r, 400);
  return noStore({ ...r, ...(await letterBoard(env.ARCADE)) });
});
