// Client file drop (see lib/jobfiles.js). POST /api/jobfile?s=<status code> with the file as the body and its name in
// X-File-Name (and optionally X-Need: which "What I need from you" item it's for). DELETE /api/jobfile?s=...&id=...
// removes one of their files. Pings Dismeigh's phone on each upload.
import { sameOrigin } from '../../lib/arcade.js';
import { clientTables } from '../../lib/clients.js';
import { fileTables, upload, clientDelete, LIMITS } from '../../lib/jobfiles.js';
import { pausedResponse } from '../../lib/kill.js';
import { alert } from '../../lib/push.js';
const out = (d, s = 200) => Response.json(d, { status: s, headers: { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex', 'Referrer-Policy': 'no-referrer' } });
const kb = n => n >= 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`;
export async function onRequestPost({ request, env, waitUntil }) {
  if (!env.ARCADE) return out({ error: 'Offline.' }, 503);
  if (!sameOrigin(request)) return out({ error: 'Not allowed.' }, 403);
  { const stop = await pausedResponse(env, 'forms'); if (stop) return stop; }
  const len = Number(request.headers.get('Content-Length') || 0);
  if (len > LIMITS.file + 1024) return out({ error: 'That file is over 8 MB. Send a smaller version, or share a link to it instead.' }, 413);
  try {
    await clientTables(env.ARCADE); await fileTables(env.ARCADE);
    const buf = new Uint8Array(await request.arrayBuffer());
    if (buf.length > LIMITS.file) return out({ error: 'That file is over 8 MB. Send a smaller version, or share a link to it instead.' }, 413);
    let name = ''; try { name = decodeURIComponent(request.headers.get('X-File-Name') || ''); } catch {}
    const q = new URL(request.url).searchParams;
    const r = await upload(env, q.get('s'), name, buf, request.headers.get('X-Need') ?? '');
    if (r.error) return out({ error: r.error }, r.status || 400);
    const a = r.alert, ping = alert(env, 'quote', { title: `${a.client} uploaded a file`, body: `${a.name} (${kb(a.size)})${a.need ? ` for \u201c${a.need}\u201d` : ''}`, tab: 'clients', focus: `job-${a.id}` });
    if (waitUntil) waitUntil(ping); else await ping;
    return out({ ok: true, files: r.files, needs: r.needs });
  } catch { return out({ error: 'That upload didn\u2019t go through. Try again.' }, 500); }
}
export async function onRequestDelete({ request, env }) {
  if (!env.ARCADE) return out({ error: 'Offline.' }, 503);
  if (!sameOrigin(request)) return out({ error: 'Not allowed.' }, 403);
  try {
    await clientTables(env.ARCADE); await fileTables(env.ARCADE);
    const q = new URL(request.url).searchParams;
    const r = await clientDelete(env, q.get('s'), q.get('id'));
    return r.error ? out(r, 400) : out(r);
  } catch { return out({ error: 'Couldn\u2019t remove that. Try again.' }, 500); }
}
