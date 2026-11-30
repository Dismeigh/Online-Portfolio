// Dashboard: real-world speed. GET ?days=7|30|90&dev=phone|computer -> p75 per page and overall.
import { adminOnly, noStore } from '../../../lib/admin.js';
import { vitalsTables, vitalsBoard } from '../../../lib/vitals.js';
export const onRequestGet = adminOnly(async ({ env, request }) => {
  const u = new URL(request.url), d = Number(u.searchParams.get('days')), dev = ['phone', 'computer'].includes(u.searchParams.get('dev')) ? u.searchParams.get('dev') : '';
  await vitalsTables(env.ARCADE);
  return noStore(await vitalsBoard(env.ARCADE, [7, 30, 90].includes(d) ? d : 30, dev));
});
