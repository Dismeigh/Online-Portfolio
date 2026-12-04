// Dashboard: Your Choice stream votes (Content tab). Signed-in only. Also lists upcoming stream nights to tie a vote to.
import { adminOnly, noStore } from '../../../lib/admin.js';
import { totTables, totBoard, changeTot } from '../../../lib/thisorthat.js';
import { streamBoard } from '../../../lib/streams.js';
const nights = async env => { try { return (await streamBoard(env)).upcoming.filter(e => e.sid).slice(0, 30).map(e => ({ id: e.sid, date: e.date, start: e.start, title: e.title })); } catch { return []; } };
export const onRequestGet = adminOnly(async ({ env }) => { await totTables(env.ARCADE); return noStore({ ...(await totBoard(env.ARCADE)), nights: await nights(env) }); });
export const onRequestPost = adminOnly(async ({ request, env }) => {
  const b = await request.json().catch(() => ({})); await totTables(env.ARCADE);
  const r = await changeTot(env.ARCADE, b);
  if (r.error) return noStore(r, 400);
  return noStore({ ...r, ...(await totBoard(env.ARCADE)), nights: await nights(env) });
});
