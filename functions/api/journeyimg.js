// GET /api/journeyimg?id=N: one picture from a published Journey milestone (the signed-in dashboard also sees drafts').
// Pictures only, from the site's own storage. See lib/journey.js.
import { journeyTables, journeyImage } from '../../lib/journey.js';
import { signedIn } from '../../lib/admin.js';
export async function onRequestGet({ env, request }) {
  try {
    if (env.ARCADE) {
      await journeyTables(env.ARCADE);
      const admin = await signedIn(env, request).catch(() => false);
      const img = await journeyImage(env, new URL(request.url).searchParams.get('id'), { admin });
      if (img) return new Response(img.body, { headers: { 'Content-Type': img.type, 'Cache-Control': admin ? 'private, no-store' : 'public, max-age=86400', 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'; sandbox" } });
    }
  } catch {}
  return new Response('Not found', { status: 404 });
}
