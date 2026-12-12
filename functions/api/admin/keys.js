// Dashboard: Key ages (Security tab). GET -> each secret's age and when it's due; POST { name } -> "I changed it today".
// Never returns or stores secret values (see lib/secretage.js). Signed-in only.
import { adminOnly, noStore } from '../../../lib/admin.js';
import { keyAges, markChanged } from '../../../lib/secretage.js';
export const onRequestGet = adminOnly(async ({ env }) => noStore(await keyAges(env)));
export const onRequestPost = adminOnly(async ({ env, request }) => {
  const b = await request.json().catch(() => ({}));
  const r = await markChanged(env, String(b.name || ''));
  return noStore(r.error ? r : await keyAges(env), r.error ? 400 : 200);
});
