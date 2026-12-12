// Dashboard: Terms of service (Clients tab). GET -> current terms + version list; POST { sections, fix } -> save (a new
// version unless fix is true, for typos). Signed-in only. See lib/terms.js.
import { adminOnly, noStore } from '../../../lib/admin.js';
import { getTerms, saveTerms } from '../../../lib/terms.js';
export const onRequestGet = adminOnly(async ({ env }) => {
  const t = await getTerms(env.ARCADE);
  let versions = [];
  try { versions = (JSON.parse((await env.ARCADE.prepare("SELECT value FROM site_settings WHERE key = 'terms'").first())?.value || '{}').history || []).map(h => ({ version: h.version, updated: h.updated })); } catch {}
  return noStore({ ...t, versions });
});
export const onRequestPost = adminOnly(async ({ env, request }) => {
  const b = await request.json().catch(() => ({}));
  const r = await saveTerms(env.ARCADE, b.sections, { fix: b.fix === true });
  return noStore(r, r.error ? 400 : 200);
});
