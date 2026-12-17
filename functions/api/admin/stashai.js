// Dashboard: Stash's AI helper (receipt photos, quick log, "Ask your budget") on Workers AI. Signed-in only.
// POST { task: 'json', prompt, image? } | { task: 'chat', context, messages }. Nothing is stored; capped per day.
import { adminOnly } from '../../../lib/admin.js';
import { ai, reply } from '../../../lib/stash.js';
export const onRequestPost = adminOnly(async ({ env, request }) => {
  const text = await request.text().catch(() => '');
  if (text.length > 2_200_000) return reply({ error: 'That\u2019s too big.', status: 413 });
  let b; try { b = JSON.parse(text); } catch { return reply({ error: 'Bad request.', status: 400 }); }
  if (!b || typeof b !== 'object') return reply({ error: 'Bad request.', status: 400 });
  return reply(await ai(env, b));
});
