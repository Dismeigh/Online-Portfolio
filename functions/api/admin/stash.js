// Dashboard: Stash, the encrypted budget app (/dashboard/stash/). Signed-in only. See lib/stash.js.
// GET -> { vault, items: [{ k, v, at }], ai } (all encrypted) | GET ?income=YYYY-MM-DD -> { events, services } | POST { ops } | { action: 'vault', vault } | { action: 'alerts', alerts } | { action: 'wipe' }
import { adminOnly } from '../../../lib/admin.js';
import { readAll, write, reply, incomeSince } from '../../../lib/stash.js';
const MAX_BODY = 4_000_000;
export const onRequestGet = adminOnly(async ({ env, request }) => {
  const income = new URL(request.url).searchParams.get('income');
  return reply(income !== null ? await incomeSince(env, income) : await readAll(env));
});
export const onRequestPost = adminOnly(async ({ env, request }) => {
  const text = await request.text().catch(() => '');
  if (text.length > MAX_BODY) return reply({ error: 'Too much at once.', status: 413 });
  let b; try { b = JSON.parse(text); } catch { return reply({ error: 'Bad request.', status: 400 }); }
  if (!b || typeof b !== 'object' || Array.isArray(b)) return reply({ error: 'Bad request.', status: 400 });
  return reply(await write(env, b));
});
