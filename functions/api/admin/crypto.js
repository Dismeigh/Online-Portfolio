// Dashboard: Client data encryption (Security tab). GET -> on/off and how many records are encrypted; POST
// { action: 'encrypt' } encrypts (or re-encrypts with the current key) every record that isn't yet. Signed-in only.
// See lib/fieldcrypt.js. The key itself is never sent here: it's made in your browser and added in Cloudflare.
import { adminOnly, noStore } from '../../../lib/admin.js';
import { cryptoStatus, encryptExisting } from '../../../lib/fieldcrypt.js';
const raw = env => env.ARCADE._raw || env.ARCADE;
export const onRequestGet = adminOnly(async ({ env }) => noStore(await cryptoStatus(env, raw(env))));
export const onRequestPost = adminOnly(async ({ env, request }) => {
  const b = await request.json().catch(() => ({}));
  if (b.action !== 'encrypt') return noStore({ error: 'Unknown action.' }, 400);
  const r = await encryptExisting(env, raw(env));
  return noStore(r.error ? r : { ...r, ...(await cryptoStatus(env, raw(env))) }, r.error ? 400 : 200);
});
