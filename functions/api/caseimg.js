// GET /api/caseimg?id=N: the picture for a published case study (pictures only; see lib/cases.js)
import { caseTables, caseImage } from '../../lib/cases.js';
export async function onRequestGet({ env, request }) {
  try {
    if (env.ARCADE) { await caseTables(env.ARCADE); const img = await caseImage(env, new URL(request.url).searchParams.get('id'));
      if (img) return new Response(img.body, { headers: { 'Content-Type': img.type, 'Cache-Control': 'public, max-age=86400', 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'" } }); }
  } catch {}
  return new Response('Not found', { status: 404 });
}
