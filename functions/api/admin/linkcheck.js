// Dashboard: outside link checker (Site tab). Signed-in only. See lib/linkcheck.js.
// GET -> { content: [{ url, where }], last, batch }
// POST { action: 'check', urls: [...] } -> { results }  (up to `batch` links per call)
// POST { action: 'save', checked, broken, unsure } -> { last }
import { adminOnly, noStore } from '../../../lib/admin.js';
import { contentLinks, lastCheck, checkBatch, saveCheck, BATCH } from '../../../lib/linkcheck.js';
export const onRequestGet = adminOnly(async ({ env, request }) => noStore({ content: await contentLinks(env, new URL(request.url).origin), last: await lastCheck(env.ARCADE), batch: BATCH }));
export const onRequestPost = adminOnly(async ({ env, request }) => {
  const b = await request.json().catch(() => ({}));
  if (b.action === 'check') return noStore({ results: await checkBatch(b.urls) });
  if (b.action === 'save') return noStore({ last: await saveCheck(env.ARCADE, b) });
  return noStore({ error: 'Unknown action.' }, 400);
});
