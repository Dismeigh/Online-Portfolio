// Automatic weekly backups: the first site visit 7+ days after the last one makes a backup (same file as the dashboard's
// Download backup) and keeps the newest 8. Stored in a Cloudflare KV namespace bound as BACKUPS if there is one (separate
// from the database, so it survives even if the database is damaged), otherwise in the database itself (still protects
// against mistakes and bad restores).
import { makeBackup } from './backup.js';
import { statsTables } from './stats.js';
import { ensureTable } from '../functions/api/log/index.js';
const KEEP = 8, WEEK = 7 * 86400000;
let ready = false;
async function tables(db) {
  if (ready) return;
  await db.prepare('CREATE TABLE IF NOT EXISTS auto_backups (id TEXT PRIMARY KEY, at INTEGER NOT NULL, size INTEGER NOT NULL, data TEXT NOT NULL)').run();
  ready = true;
}
export const backupStore = env => env.BACKUPS && typeof env.BACKUPS.put === 'function' ? 'kv' : 'db';

export async function listAutoBackups(env) {
  if (backupStore(env) === 'kv') {
    const { keys } = await env.BACKUPS.list({ prefix: 'backup:' });
    return keys.map(k => ({ id: k.name.slice(7), at: k.metadata?.at || 0, size: k.metadata?.size || 0 })).sort((a, b) => b.at - a.at);
  }
  await tables(env.ARCADE);
  return (await env.ARCADE.prepare('SELECT id, at, size FROM auto_backups ORDER BY at DESC').all()).results;
}
export async function getAutoBackup(env, id) {
  if (!/^\d{4}-\d{2}-\d{2}(-\d+)?$/.test(String(id))) return null;
  if (backupStore(env) === 'kv') return env.BACKUPS.get(`backup:${id}`);
  await tables(env.ARCADE);
  return (await env.ARCADE.prepare('SELECT data FROM auto_backups WHERE id = ?').bind(id).first())?.data ?? null;
}
export async function runAutoBackup(env, origin, now = Date.now()) {
  const db = env.ARCADE;
  await statsTables(db); await ensureTable(db);
  const data = JSON.stringify(await makeBackup(env, origin));
  if (data.length > 1500000) return { error: 'The backup is too big to keep automatically. Download it instead.' };
  let id = new Date(now).toISOString().slice(0, 10);
  const all = await listAutoBackups(env);
  if (all.some(b => b.id === id)) id = `${id}-${now % 100000}`;       // "Back up now" twice in a day
  if (backupStore(env) === 'kv') {
    await env.BACKUPS.put(`backup:${id}`, data, { metadata: { at: now, size: data.length } });
    for (const old of [{ id, at: now }, ...all].sort((a, b) => b.at - a.at).slice(KEEP)) await env.BACKUPS.delete(`backup:${old.id}`);
  } else {
    await tables(db);
    await db.prepare('INSERT INTO auto_backups (id, at, size, data) VALUES (?, ?, ?, ?)').bind(id, now, data.length, data).run();
    await db.prepare('DELETE FROM auto_backups WHERE id NOT IN (SELECT id FROM auto_backups ORDER BY at DESC LIMIT ?)').bind(KEEP).run();
  }
  await db.prepare("INSERT INTO site_settings (key, value) VALUES ('autobackup:at', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").bind(String(now)).run();
  return { ok: true, id, size: data.length };
}
// Called from /api/hit: at most once a week, claimed so two visits at once don't both run it
export async function maybeAutoBackup(env, origin) {
  try {
    const db = env.ARCADE, now = Date.now();
    await db.prepare("INSERT OR IGNORE INTO site_settings (key, value) VALUES ('autobackup:at', '0')").run();
    const claim = await db.prepare("UPDATE site_settings SET value = ? WHERE key = 'autobackup:at' AND CAST(value AS INTEGER) < ?").bind(String(now), now - WEEK).run();
    if (!claim.meta?.changes) return;
    const r = await runAutoBackup(env, origin, now);
    if (r.error) await db.prepare("UPDATE site_settings SET value = ? WHERE key = 'autobackup:at'").bind(String(now - WEEK + 86400000)).run(); // try again tomorrow
  } catch {}
}
