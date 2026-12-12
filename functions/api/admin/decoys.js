// Dashboard: Decoys (Security tab). GET -> scanner hits, targeted bait hits, who's blocked; POST { action: 'unblock',
// id | 'all' }. Signed-in only. See lib/decoys.js.
import { adminOnly, noStore } from '../../../lib/admin.js';
import { decoyBoard, unblock } from '../../../lib/decoys.js';
export const onRequestGet = adminOnly(async ({ env }) => noStore(await decoyBoard(env.ARCADE)));
export const onRequestPost = adminOnly(async ({ env, request }) => {
  const b = await request.json().catch(() => ({}));
  if (b.action !== 'unblock') return noStore({ error: 'Unknown action.' }, 400);
  return noStore(await unblock(env.ARCADE, b.id === 'all' ? 'all' : String(b.id || '')));
});
