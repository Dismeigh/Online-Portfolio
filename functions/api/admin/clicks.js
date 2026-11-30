// Dashboard: link tap counts. GET ?days=7|30|90 -> { days, links: [{ name, n }] }. Signed-in only.
import { adminOnly, noStore } from '../../../lib/admin.js';
import { clickTables, clickBoard, pageBoard } from '../../../lib/clicks.js';
export const onRequestGet = adminOnly(async ({ env, request }) => {
  await clickTables(env.ARCADE);
  const d = Number(new URL(request.url).searchParams.get('days'));
  const days = [7, 30, 90].includes(d) ? d : 30;
  return noStore({ ...await clickBoard(env.ARCADE, days), pages: await pageBoard(env.ARCADE, days) });
});
