// Dashboard: The Dismeigh Dispatch (Content tab). GET -> issues and editor's notes; POST { month, note }. Signed-in only.
import { adminOnly, noStore } from '../../../lib/admin.js';
import { months, notes, setNote } from '../../../lib/dispatch.js';
export const onRequestGet = adminOnly(async ({ env }) => noStore({ months: months(), notes: await notes(env.ARCADE) }));
export const onRequestPost = adminOnly(async ({ env, request }) => {
  const b = await request.json().catch(() => ({}));
  const r = await setNote(env.ARCADE, String(b.month || ''), b.note);
  return noStore(r.error ? r : { ...r, months: months(), notes: await notes(env.ARCADE) }, r.error ? 400 : 200);
});
