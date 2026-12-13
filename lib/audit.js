// Audit trail (dashboard, Security tab): every change made in the dashboard, with when, which device and where, and
// what changed (which setting, which action, which item; never passwords, codes or message text). Each entry carries a
// SHA-256 hash of itself plus the entry before it, so if anyone edits or deletes entries the chain visibly breaks.
// Changes to payment links, sign-in security, backups, webhooks and deletes also send a phone alert.
// Stored: admin_audit (kept 2 years; in backups).
const KEEP = 730 * 86400000;
const text = (v, n) => String(v ?? '').replace(/[\u0000-\u001f\u007f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
const sha = async s => hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));
let ready = false;
export async function auditTables(db) {
  if (ready) return;
  await db.prepare("CREATE TABLE IF NOT EXISTS admin_audit (id INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER NOT NULL, path TEXT NOT NULL, action TEXT NOT NULL DEFAULT '', summary TEXT NOT NULL DEFAULT '', device TEXT NOT NULL DEFAULT '', place TEXT NOT NULL DEFAULT '', sensitive INTEGER NOT NULL DEFAULT 0, prev TEXT NOT NULL, hash TEXT NOT NULL)").run();
  ready = true;
}
export const entryHash = (prev, e) => sha([prev, e.at, e.path, e.action, e.summary, e.device, e.place, e.sensitive].join('␟'));
// Never recorded, even as a key name's value: anything that looks like a secret
const SECRET = /pass|code|secret|token|otp|signature|clientdata|authenticator|credential|cookie|key$|^sig/i;
// What makes a change sensitive (alert + red in the trail)
function sensitiveOf(path, action, keys) {
  const p = path.replace('/api/admin/', '');
  if (keys.some(k => /paylink|pay_link|paylabel/i.test(k))) return 'payment link';
  if (['passkey', 'backupcodes', 'devices', 'kill', 'keys'].includes(p)) return 'sign-in security';
  if (p === 'backup' || p === 'autobackup') return 'backups';
  if (p === 'lockdown') return 'lockdown';
  if (p === 'twitch' && /connect|disconnect/.test(action)) return 'Twitch connection';
  if (p === 'push' && /subscribe|unsubscribe|remove/.test(action)) return 'alert devices';
  if (p === 'automations' && keys.includes('rule')) return null;
  if (/delete|remove|purge|wipe|restore/i.test(action)) return 'delete';
  return null;
}
// Describe a change without its values: the action, the item ids, and which fields were sent
export function describe(path, bodyText) {
  let b = {}; try { b = JSON.parse(bodyText || '{}') || {}; } catch {}
  if (typeof b !== 'object' || Array.isArray(b)) b = {};
  const action = text(b.action || b.what || '', 40);
  const ids = ['id', 'job', 'jobId', 'job_id', 'kind', 'tab', 'type'].filter(k => ['string', 'number'].includes(typeof b[k])).map(k => `${k} ${text(b[k], 30)}`);
  const keys = Object.keys(b).filter(k => !['action', 'what', 'id'].includes(k));
  const fields = keys.map(k => (SECRET.test(k) ? `${k} (hidden)` : k)).slice(0, 12);
  // for a payment link, note only which site it now points to (the one thing worth checking)
  const link = Object.entries(b).find(([k, v]) => /paylink/i.test(k) && typeof v === 'string')?.[1] || (b.invoice && typeof b.invoice.payLink === 'string' ? b.invoice.payLink : '') || (b.care && typeof b.care.payLink === 'string' ? b.care.payLink : '');
  let host = ''; try { host = link ? new URL(link).host : ''; } catch {}
  const allKeys = [...keys, ...(b.invoice ? Object.keys(b.invoice).map(k => `invoice.${k}`) : []), ...(b.care ? Object.keys(b.care).map(k => `care.${k}`) : [])];
  const summary = text([action && `action: ${action}`, ...ids, fields.length && `fields: ${fields.join(', ')}`, host && `payment link now goes to ${host}`].filter(Boolean).join(' · '), 300);
  return { action, summary, sensitive: sensitiveOf(path, action, allKeys.map(k => k.replace(/^\w+\./, ''))) };
}
export async function recordChange(env, request, bodyText, now = Date.now()) {
  try {
    const db = env.ARCADE; await auditTables(db);
    const { deviceName, placeOf } = await import('./admin.js');
    const path = text(new URL(request.url).pathname, 80);
    const d = describe(path, bodyText);
    const e = { at: now, path, action: d.action, summary: d.summary, device: text(deviceName(request.headers.get('User-Agent') || ''), 60), place: text(placeOf(request), 80), sensitive: d.sensitive ? 1 : 0 };
    // compare-and-swap on the last hash, so two changes at the same moment can't fork the chain
    for (let i = 0; i < 4; i++) {
      const prev = (await db.prepare('SELECT hash FROM admin_audit ORDER BY id DESC LIMIT 1').first())?.hash || 'genesis';
      const hash = await entryHash(prev, e);
      const r = await db.prepare("INSERT INTO admin_audit (at, path, action, summary, device, place, sensitive, prev, hash) SELECT ?, ?, ?, ?, ?, ?, ?, ?, ? WHERE COALESCE((SELECT hash FROM admin_audit ORDER BY id DESC LIMIT 1), 'genesis') = ?")
        .bind(e.at, e.path, e.action, e.summary, e.device, e.place, e.sensitive, prev, hash, prev).run();
      if (r.meta?.changes) { await setHead(db, hash); break; }
    }
    if (Math.random() < 0.01) await db.prepare('DELETE FROM admin_audit WHERE at < ?').bind(now - KEEP).run();
    if (d.sensitive) {
      const last = Number((await db.prepare("SELECT value FROM site_settings WHERE key = 'audit:alerted'").first())?.value) || 0;
      if (now - last > 2 * 60000) {
        await db.prepare("INSERT INTO site_settings (key, value) VALUES ('audit:alerted', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").bind(String(now)).run();
        const { alert } = await import('./push.js');
        await alert(env, 'login', { title: `Dashboard change: ${d.sensitive}`, body: `${path.replace('/api/admin/', '')}${d.action ? ` (${d.action})` : ''} from ${e.device} in ${e.place}. If that wasn't you, sign out everywhere in Security.`, tab: 'security' });
      }
    }
  } catch {}
}
// The head: the newest entry's hash and how many there are, kept apart from the trail itself, so deleting the newest
// entries (which a chain alone can't notice) shows up too
async function setHead(db, hash) {
  const n = (await db.prepare('SELECT COUNT(*) AS n FROM admin_audit').first())?.n || 0;
  await db.prepare("INSERT INTO site_settings (key, value) VALUES ('audit:head', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").bind(JSON.stringify({ hash, n })).run();
}
// Check the whole chain: every entry's hash matches its contents and the entry before it
export async function verifyChain(db) {
  await auditTables(db);
  const rows = (await db.prepare('SELECT * FROM admin_audit ORDER BY id').all()).results || [];
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    if (i > 0 && r.prev !== rows[i - 1].hash) return { ok: false, count: rows.length, brokenAt: new Date(r.at).toISOString(), why: 'an entry before this one was changed or deleted' };
    if ((await entryHash(r.prev, r)) !== r.hash) return { ok: false, count: rows.length, brokenAt: new Date(r.at).toISOString(), why: 'this entry was edited' };
  }
  const head = JSON.parse((await db.prepare("SELECT value FROM site_settings WHERE key = 'audit:head'").first())?.value || 'null');
  if (head && (rows.at(-1)?.hash || null) !== head.hash) return { ok: false, count: rows.length, brokenAt: rows.at(-1) ? new Date(rows.at(-1).at).toISOString() : new Date().toISOString(), why: 'the newest entries were deleted' };
  return { ok: true, count: rows.length };
}
export async function auditBoard(db, { sensitiveOnly = false } = {}) {
  await auditTables(db);
  const rows = (await db.prepare(`SELECT id, at, path, action, summary, device, place, sensitive FROM admin_audit ${sensitiveOnly ? 'WHERE sensitive = 1' : ''} ORDER BY id DESC LIMIT 150`).all()).results || [];
  return { entries: rows.map(r => ({ ...r, at: new Date(r.at).toISOString(), what: r.path.replace('/api/admin/', '') })), chain: await verifyChain(db) };
}
// Backups: copied exactly as they are (so the chain still checks out after a restore)
export async function auditRows(db) { await auditTables(db); return (await db.prepare('SELECT at, path, action, summary, device, place, sensitive, prev, hash FROM admin_audit ORDER BY id').all()).results || []; }
export async function restoreAudit(db, rows) {
  await auditTables(db);
  if (!Array.isArray(rows) || !rows.length || (await db.prepare('SELECT 1 FROM admin_audit LIMIT 1').first())) return 0;
  let n = 0;
  for (const r of rows.slice(0, 50000)) {
    if (!/^[0-9a-f]{64}$/.test(r?.hash || '') || !(/^[0-9a-f]{64}$/.test(r?.prev || '') || r?.prev === 'genesis')) continue;
    await db.prepare('INSERT INTO admin_audit (at, path, action, summary, device, place, sensitive, prev, hash) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)').bind(Number(r.at) || 0, text(r.path, 80), text(r.action, 40), text(r.summary, 300), text(r.device, 60), text(r.place, 80), r.sensitive ? 1 : 0, r.prev, r.hash).run();
    n++;
  }
  const last = await db.prepare('SELECT hash FROM admin_audit ORDER BY id DESC LIMIT 1').first();
  if (last) await setHead(db, last.hash);
  return n;
}
