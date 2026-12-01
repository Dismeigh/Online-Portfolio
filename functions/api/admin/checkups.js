// Dashboard: free check-up counts. GET ?days= -> { days, counts }. Signed-in only.
import { adminOnly, noStore } from '../../../lib/admin.js';
import { checkupTables, checkupBoard } from '../../../lib/checkups.js';
export const onRequestGet = adminOnly(async ({ env, request }) => {
  await checkupTables(env.ARCADE);
  const d = Number(new URL(request.url).searchParams.get('days')); return noStore(await checkupBoard(env.ARCADE, [30, 90, 365].includes(d) ? d : 90));
});
