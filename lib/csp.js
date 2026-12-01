// Security-rule reports: the site's Content Security Policy only lets a page run its own scripts. If something the site
// itself needs gets blocked (a changed inline script, a new embed), the feature quietly stops working. Browsers report
// every block to /api/csp; this keeps them grouped (what was blocked, where, how often) with no visitor info, ignores
// the noise browser extensions cause, and the endpoint sends one phone alert for a new problem (at most every 3 hours).
const NOISE = /^(chrome|moz|safari|ms-browser|webkit-masked)-extension|^about|^chrome|^data:|^blob:|^android-webview|^safari-web-extension/i;
const text = (v, n) => String(v ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, n);
let ready = false;
export async function cspTables(db) {
  if (ready) return;
  await db.prepare("CREATE TABLE IF NOT EXISTS csp_reports (sig TEXT PRIMARY KEY, directive TEXT NOT NULL, blocked TEXT NOT NULL, page TEXT NOT NULL, sample TEXT NOT NULL DEFAULT '', first INTEGER NOT NULL, last INTEGER NOT NULL, n INTEGER NOT NULL)").run();
  ready = true;
}
// Both report formats: the older { "csp-report": {...} } and the newer [{ type: "csp-violation", body: {...} }]
export function readReports(raw, host) {
  let d; try { d = JSON.parse(raw); } catch { return []; }
  const list = Array.isArray(d) ? d.filter(r => r?.type === 'csp-violation').map(r => r.body || {}) : d?.['csp-report'] ? [d['csp-report']] : [];
  return list.slice(0, 10).map(r => {
    const doc = r.documentURL || r['document-uri'] || '', blockedRaw = String(r.blockedURL ?? r['blocked-uri'] ?? '');
    let page = ''; try { const u = new URL(doc); if (u.hostname === host || u.hostname.endsWith('.denizen-dismeigh.com') || u.hostname === 'denizen-dismeigh.com') page = u.pathname; } catch {}
    if (!page || !/^\/[a-z0-9/_.-]{0,80}$/i.test(page)) return null;
    if (NOISE.test(blockedRaw) || NOISE.test(String(r.sourceFile ?? r['source-file'] ?? ''))) return null;
    let blocked = blockedRaw;
    if (/^https?:/i.test(blockedRaw)) { try { const u = new URL(blockedRaw); blocked = u.origin + (u.hostname === host ? u.pathname : ''); } catch { return null; } }
    else if (!['inline', 'eval', 'wasm-eval', 'trusted-types-policy', 'trusted-types-sink'].includes(blockedRaw)) blocked = blockedRaw ? 'other' : 'inline';
    const directive = text(r.effectiveDirective || r['effective-directive'] || r.violatedDirective || r['violated-directive'], 40).split(' ')[0];
    if (!/^[a-z-]{3,40}$/.test(directive)) return null;
    return { page, blocked: text(blocked, 160), directive, sample: blocked === 'inline' ? text(r.sample ?? r['script-sample'], 60) : '' };
  }).filter(Boolean);
}
export async function saveReport(db, r, now = Date.now()) {
  const sig = `${r.directive}|${r.blocked}|${r.page}`.slice(0, 260);
  const fresh = !(await db.prepare('SELECT 1 FROM csp_reports WHERE sig = ?').bind(sig).first());
  await db.prepare('INSERT INTO csp_reports (sig, directive, blocked, page, sample, first, last, n) VALUES (?, ?, ?, ?, ?, ?, ?, 1) ON CONFLICT(sig) DO UPDATE SET last = excluded.last, n = n + 1, sample = CASE WHEN sample = \'\' THEN excluded.sample ELSE sample END')
    .bind(sig, r.directive, r.blocked, r.page, r.sample, now, now).run();
  if (fresh && Math.random() < 0.1) await db.prepare('DELETE FROM csp_reports WHERE sig NOT IN (SELECT sig FROM csp_reports ORDER BY last DESC LIMIT 200)').run();
  return fresh;
}
export async function cspBoard(db) {
  return { reports: ((await db.prepare('SELECT * FROM csp_reports ORDER BY last DESC LIMIT 100').all()).results || []).map(r => ({ ...r, first: new Date(r.first).toISOString(), last: new Date(r.last).toISOString() })) };
}
