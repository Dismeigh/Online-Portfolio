// POST /api/csp: browsers report scripts or embeds the security rules blocked (see lib/csp.js). Always answers 204.
import { cspTables, readReports, saveReport } from '../../lib/csp.js';
import { alert } from '../../lib/push.js';
export async function onRequestPost({ request, env, waitUntil }) {
  try {
    if (!env.ARCADE) return new Response(null, { status: 204 });
    const raw = (await request.text()).slice(0, 20000);
    const reports = readReports(raw, new URL(request.url).hostname);
    if (!reports.length) return new Response(null, { status: 204 });
    const db = env.ARCADE; await cspTables(db);
    let fresh = null;
    for (const r of reports) if (await saveReport(db, r) && !fresh) fresh = r;
    if (fresh) {
      const now = Date.now();
      await db.prepare("INSERT OR IGNORE INTO site_settings (key, value) VALUES ('csp:alert_at', '0')").run();
      const claim = await db.prepare("UPDATE site_settings SET value = ? WHERE key = 'csp:alert_at' AND CAST(value AS INTEGER) < ?").bind(String(now), now - 3 * 3600000).run();
      if (claim.meta?.changes) {
        const what = fresh.blocked === 'inline' ? 'a script on the page' : fresh.blocked;
        const ping = alert(env, 'health', { title: 'Something on the site got blocked', body: `${fresh.page}: the security rules blocked ${what} (${fresh.directive}). A feature there may not be working.`.slice(0, 180), tab: 'site' });
        if (waitUntil) waitUntil(ping); else await ping;
      }
    }
  } catch {}
  return new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store' } });
}
