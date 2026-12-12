// Dashboard: Scheduled changes (Site tab). GET -> what's coming and what ran; POST { action: 'add', kind, at, data }
// or { action: 'cancel', id }. Signed-in only. See lib/scheduled.js.
import { adminOnly, noStore } from '../../../lib/admin.js';
import { scheduleBoard, addScheduled, cancelScheduled } from '../../../lib/scheduled.js';
export const onRequestGet = adminOnly(async ({ env }) => noStore(await scheduleBoard(env)));
export const onRequestPost = adminOnly(async ({ env, request }) => {
  const b = await request.json().catch(() => ({}));
  const r = b.action === 'cancel' ? await cancelScheduled(env, b.id) : await addScheduled(env, b);
  return noStore(r.error ? r : { ok: true, ...(await scheduleBoard(env)) }, r.error ? 400 : 200);
});
