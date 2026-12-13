// GET /api/trailerfile?kind=video|poster|captions: the trailer's files (video supports Range). Only while the trailer
// is switched on, or for the signed-in dashboard preview. See lib/trailer.js.
import { trailerFile } from '../../lib/trailer.js';
import { signedIn } from '../../lib/admin.js';
export async function onRequestGet({ env, request }) {
  try {
    if (env.ARCADE) {
      const r = await trailerFile(env, request, { admin: await signedIn(env, request).catch(() => false) });
      if (r) return r;
    }
  } catch {}
  return new Response('Not found', { status: 404 });
}
