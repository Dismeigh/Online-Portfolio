// Dashboard: weekly security digest (Security tab). GET -> latest; POST { action: 'refresh' } | { action: 'off', off }.
// Signed-in only. See lib/secdigest.js.
import { adminOnly, noStore } from '../../../lib/admin.js';
import { digestBoard } from '../../../lib/secdigest.js';
export const onRequestGet = adminOnly(async ({ env }) => noStore(await digestBoard(env)));
export const onRequestPost = adminOnly(async ({ env, request }) => {
  const b = await request.json().catch(() => ({}));
  if (b.action === 'refresh') return noStore(await digestBoard(env, { fresh: true }));
  if (b.action === 'off') { await env.ARCADE.prepare("INSERT INTO site_settings (key, value) VALUES ('secdigest:off', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").bind(b.off ? '1' : '0').run(); return noStore(await digestBoard(env)); }
  return noStore({ error: 'Unknown action.' }, 400);
});
