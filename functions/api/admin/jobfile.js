// Dashboard: client files. GET ?id=<file> downloads one (always as a download, never opened in the browser);
// POST { action: 'delete', id }. Signed-in only.
import { adminOnly, noStore } from '../../../lib/admin.js';
import { fileTables, readFile, adminDelete } from '../../../lib/jobfiles.js';
export const onRequestGet = adminOnly(async ({ env, request }) => {
  await fileTables(env.ARCADE);
  const f = await readFile(env, new URL(request.url).searchParams.get('id'));
  if (!f) return noStore({ error: 'That file is gone.' }, 404);
  const ascii = f.name.replace(/[^\x20-\x7e]/g, '_').replace(/["\\]/g, '_');
  return new Response(f.body, { headers: {
    'Content-Type': 'application/octet-stream', 'Content-Disposition': `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(f.name)}`,
    'Content-Security-Policy': "default-src 'none'; sandbox", 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'private, no-store',
  } });
});
export const onRequestPost = adminOnly(async ({ env, request }) => {
  await fileTables(env.ARCADE);
  const b = await request.json().catch(() => ({}));
  if (b?.action !== 'delete') return noStore({ error: 'Unknown action.' }, 400);
  return noStore(await adminDelete(env, b.id));
});
