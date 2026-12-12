// Dashboard: Support desk (Clients tab). GET -> requests (open first, by when the reply is due) and reply-time
// promises; POST { action: reply|close|reopen|delete, id, text, close } or { action: 'promise', promise }.
// Signed-in only. See lib/support.js.
import { adminOnly, noStore } from '../../../lib/admin.js';
import { supportBoard, changeSupport } from '../../../lib/support.js';
export const onRequestGet = adminOnly(async ({ env }) => noStore(await supportBoard(env.ARCADE)));
export const onRequestPost = adminOnly(async ({ env, request }) => {
  const b = await request.json().catch(() => ({}));
  const r = await changeSupport(env.ARCADE, b);
  return noStore(r.error ? r : { ...r, ...(await supportBoard(env.ARCADE)) }, r.error ? 400 : 200);
});
