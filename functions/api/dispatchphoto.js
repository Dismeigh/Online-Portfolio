// GET /api/dispatchphoto?m=YYYY-MM: the front-page photo of one Dispatch issue (pictures only; see lib/dispatchphoto.js)
import { photoFile } from '../../lib/dispatchphoto.js';
export async function onRequestGet({ env, request }) {
  try {
    const img = env.ARCADE && await photoFile(env, new URL(request.url).searchParams.get('m'));
    if (img) return new Response(img.body, { headers: { 'Content-Type': img.type, 'Cache-Control': 'public, max-age=86400', 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'" } });
  } catch {}
  return new Response('Not found', { status: 404 });
}
