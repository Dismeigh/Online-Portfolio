// Error reports: when a page breaks in a visitor's browser, app.js sends a short note (what failed, which file and line,
// which page, which browser family). Same errors are counted together. Nothing about the visitor is stored: no IP, no
// full browser string, no page address beyond its path. Old reports are trimmed to the newest 200.
let ready = false;
export async function errorTables(db) {
  if (ready) return;
  await db.prepare(`CREATE TABLE IF NOT EXISTS client_errors (sig TEXT PRIMARY KEY, msg TEXT NOT NULL, src TEXT NOT NULL, line INTEGER NOT NULL,
    page TEXT NOT NULL, browser TEXT NOT NULL, first INTEGER NOT NULL, last INTEGER NOT NULL, n INTEGER NOT NULL, fixed_at INTEGER NOT NULL DEFAULT 0)`).run();
  await db.prepare('CREATE TABLE IF NOT EXISTS client_error_rate (visitor TEXT NOT NULL, hour INTEGER NOT NULL, n INTEGER NOT NULL, PRIMARY KEY (visitor, hour))').run();
  ready = true;
}
// Scrub anything that could be personal: emails, long numbers, query strings, tokens
const scrub = s => String(s ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ')
  .replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, '[email]').replace(/\?[^\s'")]*/g, '').replace(/\b[A-Za-z0-9_-]{24,}\b/g, '[token]')
  .replace(/\d{5,}/g, '[number]').replace(/\s+/g, ' ').trim();
const path = (v, host) => { try { const u = new URL(String(v), `https://${host}`); return u.host === host ? u.pathname.slice(0, 80) : null; } catch { return null; } };
export const browserFamily = ua => {
  ua = String(ua || '');
  const name = /Edg\//.test(ua) ? 'Edge' : /OPR\//.test(ua) ? 'Opera' : /Firefox\//.test(ua) ? 'Firefox' : /Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : 'Other';
  return name + (/Mobi|iPhone|Android/.test(ua) ? ' (phone)' : '');
};
async function hash(s) { const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)); return [...new Uint8Array(d)].slice(0, 10).map(b => b.toString(16).padStart(2, '0')).join(''); }

// Returns { ok, fresh } (fresh = an error not seen before, or back after being marked fixed)
export async function reportError(db, b, { host, ua, who, now = Date.now() }) {
  const msg = scrub(b?.msg).slice(0, 200), src = path(b?.src, host), page = path(b?.page, host);
  if (!msg || msg === 'Script error.' || !src || !page) return { ok: false };     // other sites' scripts: nothing useful
  const line = Math.max(0, Math.min(1e6, Math.round(Number(b?.line) || 0)));
  const hour = Math.floor(now / 3600000);
  const used = (await db.prepare('SELECT n FROM client_error_rate WHERE visitor = ? AND hour = ?').bind(who, hour).first())?.n || 0;
  if (used >= 20) return { ok: false };
  await db.prepare('INSERT INTO client_error_rate (visitor, hour, n) VALUES (?, ?, 1) ON CONFLICT(visitor, hour) DO UPDATE SET n = n + 1').bind(who, hour).run();
  const sig = await hash(`${msg}|${src}|${line}`), browser = browserFamily(ua);
  const old = await db.prepare('SELECT last, fixed_at FROM client_errors WHERE sig = ?').bind(sig).first();
  await db.prepare(`INSERT INTO client_errors (sig, msg, src, line, page, browser, first, last, n) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)
    ON CONFLICT(sig) DO UPDATE SET last = excluded.last, n = n + 1, page = excluded.page, browser = excluded.browser`).bind(sig, msg, src, line, page, browser, now, now).run();
  if (Math.random() < 0.05) {
    await db.prepare('DELETE FROM client_error_rate WHERE hour < ?').bind(hour - 2).run();
    await db.prepare('DELETE FROM client_errors WHERE sig NOT IN (SELECT sig FROM client_errors ORDER BY last DESC LIMIT 200)').run();
  }
  return { ok: true, fresh: !old || (old.fixed_at && old.fixed_at >= old.last) , msg, page };
}
export async function errorBoard(db) {
  const rows = (await db.prepare('SELECT sig, msg, src, line, page, browser, first, last, n, fixed_at FROM client_errors ORDER BY last DESC LIMIT 60').all()).results;
  return rows.map(r => ({ ...r, open: !(r.fixed_at && r.fixed_at >= r.last) }));
}
export async function changeError(db, b) {
  const sig = String(b?.sig || ''); if (b?.action !== 'clearFixed' && !/^[0-9a-f]{20}$/.test(sig)) return { error: 'Unknown report.' };
  if (b.action === 'fixed') await db.prepare('UPDATE client_errors SET fixed_at = ? WHERE sig = ?').bind(Date.now(), sig).run();
  else if (b.action === 'delete') await db.prepare('DELETE FROM client_errors WHERE sig = ?').bind(sig).run();
  else if (b.action === 'clearFixed') await db.prepare('DELETE FROM client_errors WHERE fixed_at > 0 AND fixed_at >= last').run();
  else return { error: 'Unknown action.' };
  return { ok: true };
}
