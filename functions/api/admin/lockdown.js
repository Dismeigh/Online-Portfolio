// Dashboard: Lockdown (Security tab). GET -> state; POST { action: 'on' } (fast, no re-verify) | { action: 'off' }
// (needs a fresh Face ID / passkey or code, see stepUpFor). Signed-in only. See lib/lockdown.js.
import { adminOnly, noStore } from '../../../lib/admin.js';
import { lockdownState, lockdownOn, lockdownOff } from '../../../lib/lockdown.js';
import { logAdmin } from '../../../lib/stats.js';
const out = v => ({ on: !!v.on, since: v.since ? new Date(v.since).toISOString() : null, by: v.by || null, lifted: v.lifted ? new Date(v.lifted).toISOString() : null });
export const onRequestGet = adminOnly(async ({ env }) => noStore(out(await lockdownState(env.ARCADE, true))));
export const onRequestPost = adminOnly(async ({ env, request }) => {
  const b = await request.json().catch(() => ({}));
  if (b.action === 'on') {
    const r = await lockdownOn(env, request);
    await logAdmin(env.ARCADE, request, 'Lockdown turned on');
    return noStore(out(r), 200, r.cookie ? { 'Set-Cookie': r.cookie } : {});
  }
  if (b.action === 'off') { await lockdownOff(env, request); await logAdmin(env.ARCADE, request, 'Lockdown lifted'); return noStore(out(await lockdownState(env.ARCADE, true))); }
  return noStore({ error: 'Unknown action.' }, 400);
});
