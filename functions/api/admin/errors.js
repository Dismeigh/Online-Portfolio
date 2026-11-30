// Dashboard: error reports from visitors' browsers. GET -> { errors }; POST { action: fixed|delete|clearFixed, sig }.
import { adminOnly, noStore } from '../../../lib/admin.js';
import { errorTables, errorBoard, changeError } from '../../../lib/errors.js';
export const onRequestGet = adminOnly(async ({ env }) => { await errorTables(env.ARCADE); return noStore({ errors: await errorBoard(env.ARCADE) }); });
export const onRequestPost = adminOnly(async ({ env, request }) => {
  await errorTables(env.ARCADE);
  const r = await changeError(env.ARCADE, await request.json().catch(() => ({})));
  return noStore(r.error ? r : { ok: true, errors: await errorBoard(env.ARCADE) }, r.error ? 400 : 200);
});
