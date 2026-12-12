// Dashboard: Morning briefing. GET -> { settings, last } (last = the latest briefing, shown on Overview);
// POST { settings } -> save; POST { action: 'now' } -> make one now and send it. Signed-in only. See lib/briefing.js.
import { adminOnly, noStore } from '../../../lib/admin.js';
import { getBriefingSettings, saveBriefingSettings, lastBriefing, sendBriefing, buildBriefing } from '../../../lib/briefing.js';
export const onRequestGet = adminOnly(async ({ env, request }) => {
  const fresh = new URL(request.url).searchParams.get('fresh') === '1';  // "Refresh" on the card: build it again (no alert)
  return noStore({ settings: await getBriefingSettings(env.ARCADE), last: fresh ? await buildBriefing(env) : await lastBriefing(env.ARCADE) });
});
export const onRequestPost = adminOnly(async ({ env, request }) => {
  const b = await request.json().catch(() => ({}));
  if (b.action === 'now') return noStore({ ok: true, settings: await getBriefingSettings(env.ARCADE), last: await sendBriefing(env) });
  return noStore({ ok: true, settings: await saveBriefingSettings(env.ARCADE, b.settings), last: await lastBriefing(env.ARCADE) });
});
