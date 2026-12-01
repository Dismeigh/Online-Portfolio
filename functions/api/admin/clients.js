// Dashboard: quote requests and the client board. GET -> { requests, jobs }; POST { action, ... }. Signed-in only.
import { adminOnly, noStore } from '../../../lib/admin.js';
import { clientTables, clientBoard, changeClients, income } from '../../../lib/clients.js';
import { kofiTables } from '../../../lib/kofi.js';
import { fileTables, allFiles, tidyFiles, uploadsOn } from '../../../lib/jobfiles.js';
export const onRequestGet = adminOnly(async ({ env, request }) => {
  await clientTables(env.ARCADE); await kofiTables(env.ARCADE);
  if (new URL(request.url).searchParams.get('income')) return noStore({ months: await income(env.ARCADE) });
  await fileTables(env.ARCADE); await tidyFiles(env).catch(() => {});
  return noStore({ ...(await clientBoard(env.ARCADE)), files: await allFiles(env.ARCADE), uploads: uploadsOn(env) });
});
export const onRequestPost = adminOnly(async ({ env, request }) => {
  await clientTables(env.ARCADE);
  const r = await changeClients(env.ARCADE, await request.json().catch(() => ({})));
  return noStore(r, r.error ? 400 : 200);
});
