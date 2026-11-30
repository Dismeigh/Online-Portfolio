// POST /api/errors { msg, src, line, page }: a script broke in a visitor's browser (see lib/errors.js). Same-site only.
import { sameOrigin, visitorKey } from '../../lib/arcade.js';
import { errorTables, reportError } from '../../lib/errors.js';
import { alert } from '../../lib/push.js';
export async function onRequestPost({ request, env, waitUntil }) {
  try {
    if (!env.ARCADE || !sameOrigin(request)) return new Response(null, { status: 204 });
    const body = await request.text(); if (body.length > 1500) return new Response(null, { status: 204 });
    let b = {}; try { b = JSON.parse(body); } catch {}
    const db = env.ARCADE; await errorTables(db);
    const host = new URL(request.url).host;
    const r = await reportError(db, b, { host, ua: request.headers.get('User-Agent'), who: await visitorKey(request, env) });
    if (r.fresh) {
      // One alert per new error, and at most one every 3 hours so a bad deploy doesn't flood the phone
      await db.prepare("INSERT OR IGNORE INTO site_settings (key, value) VALUES ('errors:alert_at', '0')").run();
      const now = Date.now();
      const claim = await db.prepare("UPDATE site_settings SET value = ? WHERE key = 'errors:alert_at' AND CAST(value AS INTEGER) < ?").bind(String(now), now - 3 * 3600000).run();
      if (claim.meta?.changes) {
        const ping = alert(env, 'health', { title: 'A page hit an error', body: `${r.page}: ${r.msg}`.slice(0, 170), tab: 'site' });
        if (waitUntil) waitUntil(ping); else await ping;
      }
    }
  } catch {}
  return new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store' } });
}
