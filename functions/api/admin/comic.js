// Dashboard: Pluto's comic strip (Content tab). GET ?day= -> the strip (hidden ones too);
// POST { day, action: edit|hide|show|reset, captions, bubbles } -> the strip. Signed-in only. See lib/comic.js.
import { adminOnly, noStore } from '../../../lib/admin.js';
import { comicFor, changeComic } from '../../../lib/comic.js';
export const onRequestGet = adminOnly(async ({ env, request }) => noStore(await comicFor(env, new URL(request.url).searchParams.get('day'), Date.now(), { withHidden: true })));
export const onRequestPost = adminOnly(async ({ env, request }) => {
  const b = await request.json().catch(() => ({}));
  const r = await changeComic(env, b);
  if (r.error) return noStore(r, 400);
  return noStore(await comicFor(env, b.day, Date.now(), { withHidden: true }));
});
