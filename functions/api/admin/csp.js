// Dashboard: blocked-by-security-rules reports. GET -> { reports }; POST { action: 'clear' | 'delete', sig }. Signed-in only.
import { adminOnly, noStore } from '../../../lib/admin.js';
import { cspTables, cspBoard } from '../../../lib/csp.js';
export const onRequestGet = adminOnly(async ({ env }) => { await cspTables(env.ARCADE); return noStore(await cspBoard(env.ARCADE)); });
export const onRequestPost = adminOnly(async ({ env, request }) => {
  await cspTables(env.ARCADE);
  const b = await request.json().catch(() => ({}));
  if (b?.action === 'clear') await env.ARCADE.prepare('DELETE FROM csp_reports').run();
  else if (b?.action === 'delete') await env.ARCADE.prepare('DELETE FROM csp_reports WHERE sig = ?').bind(String(b.sig ?? '').slice(0, 260)).run();
  else return noStore({ error: 'Unknown action.' }, 400);
  return noStore({ ok: true, ...(await cspBoard(env.ARCADE)) });
});
