// Dashboard: The Dismeigh Dispatch (Content tab). GET -> issues and editor's notes; ?comics=YYYY-MM -> that month's
// comic strips and which is the comic of the month; POST { month, note } or { action: 'comic', month, day }. Signed-in only.
import { adminOnly, noStore } from '../../../lib/admin.js';
import { months, notes, setNote } from '../../../lib/dispatch.js';
import { monthComics, setComicPick } from '../../../lib/comic.js';
export const onRequestGet = adminOnly(async ({ env, request }) => {
  const m = new URL(request.url).searchParams.get('comics');
  if (m && /^\d{4}-\d{2}$/.test(m)) { const r = await monthComics(env, m); return noStore({ strips: r.strips.map(c => ({ day: c.day, caption: c.panels[0]?.caption || '' })), pick: r.pick?.day || null, chosen: r.chosen }); }
  return noStore({ months: months(), notes: await notes(env.ARCADE) });
});
export const onRequestPost = adminOnly(async ({ env, request }) => {
  const b = await request.json().catch(() => ({}));
  if (b.action === 'comic') { const r = await setComicPick(env.ARCADE, String(b.month || ''), b.day); return noStore(r, r.error ? 400 : 200); }
  const r = await setNote(env.ARCADE, String(b.month || ''), b.note);
  return noStore(r.error ? r : { ...r, months: months(), notes: await notes(env.ARCADE) }, r.error ? 400 : 200);
});
