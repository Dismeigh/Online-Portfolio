// Page view counter for the private stats: POST { p: '/garage/' }. Counts per page per day, plus (on arrival) the name of the
// site they came from (r: 'twitch.tv' or 'direct'). Stores nothing about the visitor.
import { sameOrigin } from '../../lib/arcade.js';
import { statsTables, countView, countSource, siteStats } from '../../lib/stats.js';
import { maybeWeeklyRecap, maybeMonthlyReport, maybeFlushHeld } from '../../lib/push.js';
import { maybeHealthCheck } from '../../lib/health.js';
import { maybeAutoAlert } from '../../lib/golive.js';
import { maybeAutoBackup } from '../../lib/autobackup.js';
import { maybeTaxReminder } from '../../lib/tax.js';
import { maybeInvoiceNudge, maybeSupportNudge } from '../../lib/nudges.js';
import { maybeRunScheduled } from '../../lib/scheduled.js';
import { maybeBriefing } from '../../lib/briefing.js';
import { maybeStashAlert } from '../../lib/stash.js';
import { noteHit } from '../../lib/spike.js';
export async function onRequestPost({ request, env, waitUntil }) {
  if (!env.ARCADE || !sameOrigin(request)) return new Response(null, { status: 204 });
  try {
    const body = (await request.text()).slice(0, 300);
    let p = '/', r = null; try { ({ p, r } = JSON.parse(body)); } catch {}
    await statsTables(env.ARCADE); const path = await countView(env.ARCADE, p);
    const source = r ? await countSource(env.ARCADE, r) : null;
    await noteHit(env, path, source);  // "something's happening" spike alerts (lib/spike.js)
    const recap = Promise.all([maybeWeeklyRecap(env, siteStats), maybeMonthlyReport(env), maybeHealthCheck(env), maybeAutoAlert(env), maybeAutoBackup(env, new URL(request.url).origin), maybeFlushHeld(env), maybeTaxReminder(env), maybeInvoiceNudge(env), maybeSupportNudge(env), maybeRunScheduled(env), maybeBriefing(env), maybeStashAlert(env)]);
    if (waitUntil) waitUntil(recap); else await recap;
  } catch {}
  return new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store' } });
}
