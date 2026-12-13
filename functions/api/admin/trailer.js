// Dashboard: the intro trailer. GET -> settings; POST JSON { action: 'save', title, description, placement, youtube,
// captions, transcript, on } | { action: 'remove', what: 'video'|'poster' }; POST multipart (video?, poster?) uploads.
// Signed-in only. See lib/trailer.js.
import { adminOnly, noStore } from '../../../lib/admin.js';
import { trailerAdmin, saveTrailer, uploadTrailer, removeTrailerFile } from '../../../lib/trailer.js';
export const onRequestGet = adminOnly(async ({ env }) => noStore(await trailerAdmin(env.ARCADE, env)));
export const onRequestPost = adminOnly(async ({ env, request }) => {
  let r;
  if (/^multipart\/form-data/.test(request.headers.get('Content-Type') || '')) {
    if (Number(request.headers.get('Content-Length') || 0) > 99 * 1024 * 1024) return noStore({ error: 'That video is over 95 MB. Export it a little smaller and try again.' }, 413);
    const f = await request.formData().catch(() => null);
    if (!f) return noStore({ error: 'Couldn’t read that upload. Try again.' }, 400);
    const v = f.get('video'), p = f.get('poster');
    r = await uploadTrailer(env, v && typeof v !== 'string' && v.size ? v : null, p && typeof p !== 'string' && p.size ? new Uint8Array(await p.arrayBuffer()) : null);
  } else {
    const b = await request.json().catch(() => ({}));
    r = b.action === 'save' ? await saveTrailer(env, b) : b.action === 'remove' ? await removeTrailerFile(env, b.what) : { error: 'Unknown action.' };
  }
  return noStore(r.error ? r : { ...r, ...(await trailerAdmin(env.ARCADE, env)) }, r.error ? 400 : 200);
});
