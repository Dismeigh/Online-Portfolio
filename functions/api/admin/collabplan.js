// Dashboard: collab planner (not collab requests: those are admin/collab.js) (Streams tab). Signed-in only. "decide" with schedule: true also adds the night as a stream.
import { adminOnly, noStore } from '../../../lib/admin.js';
import { planTables, collabBoard, changeCollab } from '../../../lib/collabplan.js';
import { changeStreams } from '../../../lib/streams.js';
export const onRequestGet = adminOnly(async ({ env }) => { await planTables(env.ARCADE); return noStore(await collabBoard(env.ARCADE)); });
export const onRequestPost = adminOnly(async ({ request, env }) => {
  const b = await request.json().catch(() => ({})); await planTables(env.ARCADE);
  const r = await changeCollab(env.ARCADE, b);
  if (r.error) return noStore(r, 400);
  let scheduled = null;
  if (b.action === 'decide' && b.schedule === true) {
    const p = r.plan, s = await changeStreams(env.ARCADE, { action: 'save', title: p.title, repeat: 'none', date: r.decided.date, time: r.decided.time, minutes: p.minutes, note: '' });
    scheduled = s.error ? { error: s.error } : { ok: true };
  }
  return noStore({ ...r, scheduled, ...(await collabBoard(env.ARCADE)) });
});
