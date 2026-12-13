// Dashboard: The Journey So Far. GET -> every milestone (drafts too); POST JSON { action: save|up|down|publish|
// unpublish|feature|unfeature|delete|sortByDate|next|mediaAlt|mediaRemove|mediaUp, ... }; POST a picture body (image/*,
// ?item=&w=&h=&alt=) adds one to a milestone. Signed-in only. See lib/journey.js.
import { adminOnly, noStore } from '../../../lib/admin.js';
import { journeyTables, journeyAdmin, changeJourney, addJourneyMedia, journeyImage } from '../../../lib/journey.js';
export const onRequestGet = adminOnly(async ({ env, request }) => {
  await journeyTables(env.ARCADE);
  const img = new URL(request.url).searchParams.get('img');
  if (img != null) {  // ?img=<id>: one picture, drafts' too (the sign-in cookie only reaches /api/admin/)
    const pic = await journeyImage(env, img, { admin: true });
    return pic ? new Response(pic.body, { headers: { 'Content-Type': pic.type, 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'; sandbox" } }) : new Response('Not found', { status: 404 });
  }
  return noStore(await journeyAdmin(env.ARCADE, env));
});
export const onRequestPost = adminOnly(async ({ env, request }) => {
  await journeyTables(env.ARCADE);
  let r;
  if (/^image\//.test(request.headers.get('Content-Type') || '')) {
    if (Number(request.headers.get('Content-Length') || 0) > 2 * 1024 * 1024) return noStore({ error: 'That picture is too big. Try a smaller one.' }, 413);
    const q = new URL(request.url).searchParams;
    r = await addJourneyMedia(env, q.get('item'), new Uint8Array(await request.arrayBuffer()), { w: q.get('w'), h: q.get('h'), alt: q.get('alt') });
  } else r = await changeJourney(env, await request.json().catch(() => ({})));
  return noStore(r.error ? r : { ...r, ...(await journeyAdmin(env.ARCADE, env)) }, r.error ? 400 : 200);
});
