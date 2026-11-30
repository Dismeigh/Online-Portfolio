// Dashboard: game nights. GET -> { nights (with sign-up names) }; POST { action: save|toggle|delete|kick, ... }.
import { adminOnly, noStore } from '../../../lib/admin.js';
import { nightTables, nightBoard, changeNights, champBoard } from '../../../lib/gamenights.js';
import { goliveTables, startPing, workAlert } from '../../../lib/golive.js';
export const onRequestGet = adminOnly(async ({ env }) => { await nightTables(env.ARCADE); return noStore({ nights: await nightBoard(env.ARCADE), champs: await champBoard(env.ARCADE) }); });
export const onRequestPost = adminOnly(async ({ env, request }) => {
  await nightTables(env.ARCADE);
  const b = await request.json().catch(() => ({}));
  const r = await changeNights(env.ARCADE, b);
  // A brand-new game night pings viewers who asked for game night alerts (at most once a day)
  if (!r.error && b.action === 'save' && !Number(b.id) && b.ping !== false) {
    try {
      await goliveTables(env.ARCADE);
      const when = new Date(Number(b.at)).toLocaleString('en-US', { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'America/New_York' });
      const p = await startPing(env, 'nights', { message: `${String(b.game).slice(0, 40)} on ${when} ET. Grab a spot before they're gone!` });
      if (p.ok) await workAlert(env);
    } catch {}
  }
  return noStore(r.error ? r : { ok: true, nights: await nightBoard(env.ARCADE), champs: await champBoard(env.ARCADE) }, r.error ? 400 : 200);
});
