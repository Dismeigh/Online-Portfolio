// Dashboard: trash. GET -> { items }; POST { action: restore|delete, id }. Signed-in only. See lib/trash.js.
import { adminOnly, noStore } from '../../../lib/admin.js';
import { trashTables, trashBoard, restoreTrash, deleteForGood, emptyOld } from '../../../lib/trash.js';
import { CONTENT, readContent, saveContent } from '../../../lib/content.js';
import { clientTables } from '../../../lib/clients.js';
import { sponsorTables } from '../../../lib/sponsors.js';
import { caseTables } from '../../../lib/cases.js';
export const onRequestGet = adminOnly(async ({ env }) => { await trashTables(env.ARCADE); await emptyOld(env).catch(() => {}); return noStore(await trashBoard(env.ARCADE)); });
export const onRequestPost = adminOnly(async ({ env, request }) => {
  const db = env.ARCADE; await trashTables(db); await clientTables(db); await sponsorTables(db); await caseTables(db);
  const b = await request.json().catch(() => ({}));
  const r = b?.action === 'restore' ? await restoreTrash(env, b.id, { CONTENT, readContent, saveContent, origin: new URL(request.url).origin })
    : b?.action === 'delete' ? await deleteForGood(env, b.id) : { error: 'Unknown action.' };
  return noStore(r.error ? r : { ...r, ...(await trashBoard(db)) }, r.error ? 400 : 200);
});
