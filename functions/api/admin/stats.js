// Dashboard: private site stats (see lib/stats.js). Signed-in only.
import { adminOnly, noStore } from '../../../lib/admin.js';
import { statsTables, siteStats, handleSearch } from '../../../lib/stats.js';
export const onRequestGet = adminOnly(async ({ env }) => { await statsTables(env.ARCADE); return noStore(await siteStats(env.ARCADE)); });
// POST { action: 'handled' | 'unhandled', term }: hide or bring back a "found nothing" search
export const onRequestPost = adminOnly(async ({ env, request }) => {
  await statsTables(env.ARCADE);
  const b = await request.json().catch(() => ({}));
  if (!['handled', 'unhandled'].includes(b?.action)) return noStore({ error: 'Unknown action.' }, 400);
  const r = await handleSearch(env.ARCADE, b.term, b.action === 'unhandled');
  return noStore(r.error ? r : { ok: true, misses: (await siteStats(env.ARCADE)).misses }, r.error ? 400 : 200);
});
