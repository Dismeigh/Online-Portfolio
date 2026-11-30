// Dashboard passkeys (lib/passkey.js).
//   Not signed in: POST { action: 'loginOptions' } -> challenge; POST { action: 'login', id, clientDataJSON, authenticatorData, signature, device }
//   Signed in:     GET -> { passkeys }; POST { action: 'registerOptions' | 'register' | 'remove' | 'rename', ... }
import { adminOnly, noStore } from '../../../lib/admin.js';
import { passkeyList, registerOptions, register, removePasskey, renamePasskey, loginOptions, loginWithPasskey } from '../../../lib/passkey.js';
import { alert } from '../../../lib/push.js';
const signedInActions = adminOnly(async ({ env, request, waitUntil }) => {
  const b = await request.json().catch(() => ({}));
  let r;
  if (b.action === 'registerOptions') r = await registerOptions(env, request);
  else if (b.action === 'register') {
    r = await register(env, request, b);
    if (r.ok) { const job = alert(env, 'login', { title: 'Passkey added', body: `A passkey called “${r.name}” can now sign in to your dashboard. If that wasn’t you, remove it in Security & backups and change DASHBOARD_PASSWORD.`, tab: 'security' }); if (waitUntil) waitUntil(job); else await job; }
  } else if (b.action === 'remove') r = await removePasskey(env, request, b.id);
  else if (b.action === 'rename') r = await renamePasskey(env, b.id, b.name);
  else return noStore({ error: 'Unknown action.' }, 400);
  return noStore(r.error ? r : { ...r, passkeys: await passkeyList(env) }, r.error ? 400 : 200);
});
export const onRequestGet = adminOnly(async ({ env }) => noStore({ passkeys: await passkeyList(env) }));
export async function onRequestPost(ctx) {
  const { request, env, waitUntil } = ctx;
  if (!env.ARCADE) return noStore({ error: 'Database is offline.' }, 503);
  let action = '';
  try { action = (await request.clone().json())?.action || ''; } catch {}
  try {
    if (action === 'loginOptions') return await loginOptions(env, request);
    if (action === 'login') {
      const res = await loginWithPasskey(env, request);
      if (res.status === 200) {
        const d = await res.clone().json().catch(() => ({}));
        if (d.newDevice) { const job = alert(env, 'login', { title: 'New device logged in', body: `${d.deviceLabel} in ${d.devicePlace} just signed in to your dashboard with a passkey. If that wasn’t you, tap Sign out everywhere in Security & backups.`, tab: 'security' }); if (waitUntil) waitUntil(job); else await job; }
      }
      return res;
    }
  } catch { return noStore({ error: 'Something went wrong. Try again.' }, 500); }
  return signedInActions(ctx);
}
