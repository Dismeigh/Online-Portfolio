// Dashboard: business card funnel. GET ?days=30|90|365 -> { days, scans, first, picks, actions }. Signed-in only.
import { adminOnly, noStore } from '../../../lib/admin.js';
import { cardTables, cardBoard } from '../../../lib/cardfunnel.js';
export const onRequestGet = adminOnly(async ({ env, request }) => {
  await cardTables(env.ARCADE);
  const d = Number(new URL(request.url).searchParams.get('days'));
  return noStore(await cardBoard(env.ARCADE, [30, 90, 365].includes(d) ? d : 90));
});
