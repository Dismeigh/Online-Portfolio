// Re-verify before a risky change (lib/admin.js, stepUpFor): POST { action: 'options' } -> passkey challenge (if any
// passkeys); { action: 'passkey', id, clientDataJSON, authenticatorData, signature } or { action: 'code', code }.
// Good for 5 minutes on this device. Signed-in only; throttled like signing in.
import { adminOnly, noStore, markVerified, stepUpWithCode } from '../../../lib/admin.js';
import { stepUpOptions, stepUpWithPasskey } from '../../../lib/passkey.js';
import { logAdmin } from '../../../lib/stats.js';
export const onRequestPost = adminOnly(async ({ env, request }) => {
  const b = await request.json().catch(() => ({}));
  if (b.action === 'options') return noStore(await stepUpOptions(env, request));
  const r = b.action === 'passkey' ? await stepUpWithPasskey(env, request, b) : b.action === 'code' ? await stepUpWithCode(env, request, b.code) : { error: 'Unknown action.' };
  if (r.error) return noStore({ error: r.error }, r.status || 401);
  await markVerified(env, request);
  await logAdmin(env.ARCADE, request, `Re-verified with ${b.action === 'passkey' ? `a passkey (${r.passkey})` : r.usedBackup ? 'a backup code' : 'an authenticator code'}`);
  return noStore({ ok: true });
});
