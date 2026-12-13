// Dashboard: Transmissions. GET -> every post (drafts too); GET ?cover=<slug> -> that post's cover picture; POST JSON { action: save|publish|unpublish|delete|coverAlt|
// coverRemove, ... }; POST a picture body (image/*, ?id=&w=&h=&alt=) sets a post's cover. Signed-in only.
// See lib/transmissions.js.
import { adminOnly, noStore } from '../../../lib/admin.js';
import { transmissionTables, transmissionsAdmin, changeTransmission, setTransmissionCover, transmissionImage } from '../../../lib/transmissions.js';
export const onRequestGet = adminOnly(async ({ env, request }) => {
  await transmissionTables(env.ARCADE);
  const cover = new URL(request.url).searchParams.get('cover');
  if (cover != null) {  // ?cover=<slug>: a cover picture, drafts' too (the sign-in cookie only reaches /api/admin/)
    const img = await transmissionImage(env, cover, { admin: true });
    return img ? new Response(img.body, { headers: { 'Content-Type': img.type, 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'; sandbox" } }) : new Response('Not found', { status: 404 });
  }
  return noStore(await transmissionsAdmin(env.ARCADE, env));
});
export const onRequestPost = adminOnly(async ({ env, request }) => {
  await transmissionTables(env.ARCADE);
  let r;
  if (/^image\//.test(request.headers.get('Content-Type') || '')) {
    if (Number(request.headers.get('Content-Length') || 0) > 2 * 1024 * 1024) return noStore({ error: 'That picture is too big. Try a smaller one.' }, 413);
    const q = new URL(request.url).searchParams;
    r = await setTransmissionCover(env, q.get('id'), new Uint8Array(await request.arrayBuffer()), { w: q.get('w'), h: q.get('h'), alt: q.get('alt') });
  } else r = await changeTransmission(env, await request.json().catch(() => ({})));
  return noStore(r.error ? r : { ...r, ...(await transmissionsAdmin(env.ARCADE, env)) }, r.error ? 400 : 200);
});
