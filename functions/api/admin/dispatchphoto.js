// Dashboard: the Dispatch front-page photo (Content tab). GET -> { uploads, photos }; POST with a picture body
// (image/*, ?m=YYYY-MM&w=&h=&caption=) sets that issue's photo; POST JSON { month, action: caption|remove, caption }.
// Signed-in only. See lib/dispatchphoto.js.
import { adminOnly, noStore } from '../../../lib/admin.js';
import { adminPhotos, setPhoto, changePhoto } from '../../../lib/dispatchphoto.js';
export const onRequestGet = adminOnly(async ({ env }) => noStore(await adminPhotos(env)));
export const onRequestPost = adminOnly(async ({ env, request }) => {
  let r;
  if (/^image\//.test(request.headers.get('Content-Type') || '')) {
    if (Number(request.headers.get('Content-Length') || 0) > 2 * 1024 * 1024) return noStore({ error: 'That picture is too big. Try a smaller one.' }, 413);
    const q = new URL(request.url).searchParams;
    r = await setPhoto(env, String(q.get('m') || ''), new Uint8Array(await request.arrayBuffer()), { w: q.get('w'), h: q.get('h'), caption: q.get('caption') });
  } else r = await changePhoto(env, await request.json().catch(() => ({})));
  return noStore(r.error ? r : { ...r, ...(await adminPhotos(env)) }, r.error ? 400 : 200);
});
