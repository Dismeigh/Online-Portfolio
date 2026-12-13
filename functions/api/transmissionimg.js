// GET /api/transmissionimg?slug=<slug>: a post's cover picture, only once the post is live (the signed-in dashboard
// also sees drafts'). Pictures only, from the site's own storage. See lib/transmissions.js.
import { transmissionTables, transmissionImage } from '../../lib/transmissions.js';
import { signedIn } from '../../lib/admin.js';
export async function onRequestGet({ env, request }) {
  try {
    if (env.ARCADE) {
      await transmissionTables(env.ARCADE);
      const admin = await signedIn(env, request).catch(() => false);
      const img = await transmissionImage(env, new URL(request.url).searchParams.get('slug'), { admin });
      if (img) return new Response(img.body, { headers: { 'Content-Type': img.type, 'Cache-Control': admin ? 'private, no-store' : 'public, max-age=86400', 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'; sandbox" } });
    }
  } catch {}
  return new Response('Not found', { status: 404 });
}
