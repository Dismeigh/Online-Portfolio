// GET /api/plutophoto?id=N: one photo from Pluto's photo corner (pictures only; see lib/plutophotos.js)
import { plutoTables, photoFile } from '../../lib/plutophotos.js';
export async function onRequestGet({ env, request }) {
  try {
    if (env.ARCADE) { await plutoTables(env.ARCADE); const img = await photoFile(env, new URL(request.url).searchParams.get('id'));
      if (img) return new Response(img.body, { headers: { 'Content-Type': img.type, 'Cache-Control': 'public, max-age=86400', 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'" } }); }
  } catch {}
  return new Response('Not found', { status: 404 });
}
