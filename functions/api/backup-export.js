// GET /api/backup-export -> the full backup file (the same one as the dashboard's "Download backup"), for the weekly
// off-site backup on GitHub (.github/workflows/offsite-backup.yml), which encrypts it before storing it.
// Locked: only works when the Cloudflare secret BACKUP_EXPORT_TOKEN is set (40+ characters) and the request sends it as
// "Authorization: Bearer <token>". Otherwise it doesn't exist (404). Every use goes in the dashboard sign-in history,
// and a use sooner than expected (under 6 days since the last) sends a phone alert, in case the token ever leaked.
import { makeBackup } from '../../lib/backup.js';
import { statsTables, logAdmin } from '../../lib/stats.js';
import { ensureTable } from './log/index.js';
import { alert } from '../../lib/push.js';
const nope = () => new Response('Not found', { status: 404, headers: { 'Cache-Control': 'no-store' } });
async function same(a, b) {  // constant-time compare (by hashing both first)
  const h = async s => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));
  const [x, y] = await Promise.all([h(a), h(b)]); let d = 0; for (let i = 0; i < x.length; i++) d |= x[i] ^ y[i]; return d === 0;
}
export async function onRequestGet({ request, env, waitUntil }) {
  const want = env.BACKUP_EXPORT_TOKEN;
  if (typeof want !== 'string' || want.length < 40) return nope();
  const got = (request.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
  if (!got || !(await same(got, want))) return nope();
  const db = env.ARCADE;
  await statsTables(db); await ensureTable(db);
  const now = Date.now(), last = Number((await db.prepare("SELECT value FROM site_settings WHERE key = 'offsite:at'").first())?.value) || 0;
  await db.prepare("INSERT INTO site_settings (key, value) VALUES ('offsite:at', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").bind(String(now)).run();
  await logAdmin(db, request, 'Off-site backup taken');
  if (last && now - last < 6 * 86400000) {  // (no way to skip this: anyone holding the token could send a skip too)
    const ping = alert(env, 'quote', { title: 'Off-site backup taken early', body: 'Your backup export link was used outside the weekly schedule. If you didn’t run it, change BACKUP_EXPORT_TOKEN in Cloudflare and GitHub.', tab: 'security' }).catch(() => {});
    if (waitUntil) waitUntil(ping); else await ping;
  }
  const day = new Date(now).toISOString().slice(0, 10);
  return new Response(JSON.stringify(await makeBackup(env, new URL(request.url).origin)), { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'Content-Disposition': `attachment; filename="dismeigh-backup-${day}.json"` } });
}
