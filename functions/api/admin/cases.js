// Dashboard: case studies. GET -> { cases }; POST { action: save|publish|delete, ... }. Signed-in only.
import { adminOnly, noStore } from '../../../lib/admin.js';
import { caseTables, caseBoard, changeCase } from '../../../lib/cases.js';
import { fileTables } from '../../../lib/jobfiles.js';
import { reviewTables } from '../../../lib/reviews.js';
export const onRequestGet = adminOnly(async ({ env }) => { await caseTables(env.ARCADE); return noStore(await caseBoard(env.ARCADE)); });
export const onRequestPost = adminOnly(async ({ env, request }) => {
  await caseTables(env.ARCADE); await fileTables(env.ARCADE); await reviewTables(env.ARCADE);
  const r = await changeCase(env, await request.json().catch(() => ({})));
  return noStore(r.error ? r : { ok: true, ...(await caseBoard(env.ARCADE)) }, r.error ? 400 : 200);
});
