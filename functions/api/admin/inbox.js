// Dashboard: one inbox. GET -> { items, snoozed, resolved, archived, count, unread, categories, states }; POST { key,
// action: read|unread|pending|responded|done|archived|snooze|undo|note, hours, note }. Signed-in only. See lib/inbox.js.
import { adminOnly, noStore } from '../../../lib/admin.js';
import { inboxTables, inboxBoard, changeInbox } from '../../../lib/inbox.js';
export const onRequestGet = adminOnly(async ({ env }) => { await inboxTables(env.ARCADE); return noStore(await inboxBoard(env.ARCADE)); });
export const onRequestPost = adminOnly(async ({ env, request }) => {
  await inboxTables(env.ARCADE);
  const r = await changeInbox(env.ARCADE, await request.json().catch(() => ({})));
  return noStore(r.error ? r : { ok: true, ...(await inboxBoard(env.ARCADE)) }, r.error ? 400 : 200);
});
