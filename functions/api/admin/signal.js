// Dashboard: The Signal. GET -> the whole feed as visitors would see it plus drafts, scheduled and hidden entries
// (marked), and the settings; POST { action: 'settings', sources, home, hideCats } | { action: 'hide'|'unhide', id }.
// Posts themselves are What's New entries (Content tab). Signed-in only. See lib/signal.js.
import { adminOnly, noStore } from '../../../lib/admin.js';
import { signalFeed, changeSignal } from '../../../lib/signal.js';
export const onRequestGet = adminOnly(async ({ env }) => noStore(await signalFeed(env, { admin: true, limit: 80 })));
export const onRequestPost = adminOnly(async ({ env, request }) => {
  const r = await changeSignal(env.ARCADE, await request.json().catch(() => ({})));
  return noStore(r.error ? r : { ...r, ...(await signalFeed(env, { admin: true, limit: 80 })) }, r.error ? 400 : 200);
});
