// Dashboard: the Dispatch word search pool (Content tab). GET -> { base, learned, removed };
// POST { action: remove|restore, word } -> same. Signed-in only. See lib/wordpool.js.
import { adminOnly, noStore } from '../../../lib/admin.js';
import { adminWords, changeWord } from '../../../lib/wordpool.js';
export const onRequestGet = adminOnly(async ({ env, request }) => noStore(await adminWords(env, new URL(request.url).origin)));
export const onRequestPost = adminOnly(async ({ env, request }) => {
  const r = await changeWord(env, await request.json().catch(() => ({})));
  if (r.error) return noStore(r, 400);
  return noStore({ ...r, ...(await adminWords(env, new URL(request.url).origin)) });
});
