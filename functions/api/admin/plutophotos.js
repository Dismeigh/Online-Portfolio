// Dashboard: Pluto's photo corner. GET -> { photos, uploads }; POST with a picture body (image/*, ?w=&h=&caption=) adds one;
// POST JSON { id, action: caption|remove|up|down|hide|show, caption } changes one. Signed-in only. See lib/plutophotos.js.
import { adminOnly, noStore } from '../../../lib/admin.js';
import { plutoTables, photoList, addPhoto, changePhoto } from '../../../lib/plutophotos.js';
const board = async env => ({ photos: await photoList(env.ARCADE, { admin: true }), uploads: !!(env.UPLOADS && typeof env.UPLOADS.put === 'function') });
export const onRequestGet = adminOnly(async ({ env }) => { await plutoTables(env.ARCADE); return noStore(await board(env)); });
export const onRequestPost = adminOnly(async ({ env, request }) => {
  await plutoTables(env.ARCADE);
  let r;
  if (/^image\//.test(request.headers.get('Content-Type') || '')) {
    const len = Number(request.headers.get('Content-Length') || 0);
    if (len > 2 * 1024 * 1024) return noStore({ error: 'That photo is too big. Try a smaller one.' }, 413);
    const q = new URL(request.url).searchParams;
    r = await addPhoto(env, new Uint8Array(await request.arrayBuffer()), { w: q.get('w'), h: q.get('h'), caption: q.get('caption') });
  } else r = await changePhoto(env, await request.json().catch(() => ({})));
  return noStore(r.error ? r : { ...r, ...(await board(env)) }, r.error ? 400 : 200);
});
