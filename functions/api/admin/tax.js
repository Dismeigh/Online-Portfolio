// Dashboard: tax set-aside tracker. GET -> { settings, periods, next, ytdSetAside }; POST { rate, remind }. Signed-in only.
import { adminOnly, noStore } from '../../../lib/admin.js';
import { taxBoard, saveTax } from '../../../lib/tax.js';
import { clientTables } from '../../../lib/clients.js';
import { kofiTables } from '../../../lib/kofi.js';
export const onRequestGet = adminOnly(async ({ env }) => { await clientTables(env.ARCADE); await kofiTables(env.ARCADE).catch(() => {}); return noStore(await taxBoard(env.ARCADE)); });
export const onRequestPost = adminOnly(async ({ env, request }) => {
  await saveTax(env.ARCADE, await request.json().catch(() => ({})));
  await clientTables(env.ARCADE);
  return noStore({ ok: true, ...(await taxBoard(env.ARCADE)) });
});
