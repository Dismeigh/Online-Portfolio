// Dashboard: the footer odometer (Site tab). GET -> settings, a preview of every choice and the private visitor
// total; POST settings. Signed-in only. See lib/creatorstat.js.
import { adminOnly, noStore } from '../../../lib/admin.js';
import { statSettings, saveStat, creatorStat, KINDS } from '../../../lib/creatorstat.js';
async function board(env) {
  const s = await statSettings(env.ARCADE), previews = {};
  for (const k of Object.keys(KINDS)) previews[k] = await creatorStat(env, Date.now(), { ...s, on: true, kind: k }).catch(() => ({ on: false }));
  const visitors = (await env.ARCADE.prepare('SELECT MAX(n) AS t FROM visitors').first().catch(() => null))?.t ?? null;
  return { settings: s, kinds: KINDS, previews, visitors };
}
export const onRequestGet = adminOnly(async ({ env }) => noStore(await board(env)));
export const onRequestPost = adminOnly(async ({ env, request }) => { await saveStat(env.ARCADE, await request.json().catch(() => ({}))); return noStore(await board(env)); });
