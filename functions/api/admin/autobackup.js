// Dashboard: automatic weekly backups (lib/autobackup.js). GET -> { store, last, backups }; GET ?id=... downloads one;
// POST { action: 'now' } makes one right away. Signed-in only.
import { adminOnly, noStore } from '../../../lib/admin.js';
import { listAutoBackups, getAutoBackup, runAutoBackup, backupStore } from '../../../lib/autobackup.js';
export const onRequestGet = adminOnly(async ({ env, request }) => {
  const id = new URL(request.url).searchParams.get('id');
  if (id) {
    const data = await getAutoBackup(env, id);
    if (!data) return noStore({ error: 'That backup is gone.' }, 404);
    return new Response(data, { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'Content-Disposition': `attachment; filename="dismeigh-backup-${id}.json"` } });
  }
  const last = Number((await env.ARCADE.prepare("SELECT value FROM site_settings WHERE key = 'autobackup:at'").first())?.value || 0);
  return noStore({ store: backupStore(env), last, backups: await listAutoBackups(env) });
});
export const onRequestPost = adminOnly(async ({ env, request }) => {
  const b = await request.json().catch(() => ({}));
  if (b?.action !== 'now') return noStore({ error: 'Unknown action.' }, 400);
  const r = await runAutoBackup(env, new URL(request.url).origin);
  if (r.error) return noStore(r, 400);
  return noStore({ ok: true, id: r.id, store: backupStore(env), backups: await listAutoBackups(env) });
});
