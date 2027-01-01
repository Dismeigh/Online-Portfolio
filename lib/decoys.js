// Decoys (honeytokens): bait that only an attacker would touch.
//   - Scanner paths (/wp-admin, /.env, /.git/config ...): bots try these on every site all day. Touching one blocks that
//     visitor from the site's API and dashboard for 24 hours, quietly (counted on the dashboard, no phone alert).
//   - Targeted bait, found only by reading this site's own source: a fake "site export" link in a page comment, a fake
//     admin endpoint, and a fake access key in the dashboard page's source. Touching any of these blocks for 24 hours
//     AND sends a phone alert right away (someone is studying your site specifically).
// Real visitors never see or touch any of these, and a signed-in dashboard is never blocked.
// Stored: decoy_hits (a scrambled visitor code like the rest of the site uses, the bait touched, the city/country
// Cloudflare reports, when; kept 30 days) and site_settings 'decoy:scans' (scanner hits per day, numbers only).
import { visitorKey } from './arcade.js';
const DAY = 86400000, BLOCK = DAY, KEEP = 30 * DAY;
export const DECOY_KEY = 'dmk_live_4f7Tq9ZcB2xLm8RwV1sNyK3pJ6hD';  // fake: unlocks nothing; anyone presenting it is an intruder
export const TARGETED = ['/backups/site-export-2025.zip', '/api/admin/legacy-export'];
const SCANNER = /^\/(wp-admin|wp-login\.php|wp-content|wp-includes|xmlrpc\.php|phpmyadmin|pma|admin\.php|administrator|config\.php|server-status|cgi-bin|\.env(\.\w+)?|\.git(\/|$)|\.aws|\.ssh|\.DS_Store|backup\.(sql|zip|tar\.gz)|db\.sql|dump\.sql|vendor\/phpunit|actuator|solr|boaform|HNAP1|owa|ecp)(\/|$|\?)/i;
const text = (v, n) => String(v ?? '').replace(/[\u0000-\u001f\u007f<>]/g, ' ').trim().slice(0, n);
let ready = false;
async function tables(db) {
  if (ready) return;
  await db.prepare('CREATE TABLE IF NOT EXISTS decoy_hits (id INTEGER PRIMARY KEY AUTOINCREMENT, who TEXT NOT NULL, at INTEGER NOT NULL, until INTEGER NOT NULL, bait TEXT NOT NULL, targeted INTEGER NOT NULL, place TEXT NOT NULL DEFAULT \'\')').run();
  await db.prepare('CREATE INDEX IF NOT EXISTS decoy_hits_who ON decoy_hits (who, until)').run();
  // The gate runs before the normal schema migrator. Try the new covering index here too;
  // if it isn't available yet, the existing query must continue enforcing blocks.
  try { await db.prepare('CREATE INDEX IF NOT EXISTS decoy_hits_until_who ON decoy_hits (until, who)').run(); } catch {}
  ready = true;
}
const placeOf = request => { const cf = request.cf || {}; return text([cf.city, cf.country || request.headers.get('CF-IPCountry')].filter(Boolean).join(', '), 60); };
// What a request touched, if anything: null, { bait, targeted }
export function baitOf(request) {
  const url = new URL(request.url), path = url.pathname;
  if (TARGETED.includes(path)) return { bait: path, targeted: true };
  const auth = request.headers.get('Authorization') || '', key = url.searchParams.get('key') || url.searchParams.get('token') || '';
  if (auth.includes(DECOY_KEY) || key.includes(DECOY_KEY)) return { bait: 'the decoy access key', targeted: true };
  if (SCANNER.test(path)) return { bait: path.slice(0, 60), targeted: false };
  return null;
}
// In-memory copy of who's blocked right now, refreshed every minute, so most requests cost nothing extra
let blocked = { at: 0, set: new Set() };
async function blockedNow(db, now) {
  if (now - blocked.at < 60000) return blocked.set;
  await tables(db);
  // DISTINCT can make SQLite prefer scanning the entire (who, until) index, including expired hits.
  // Use the expiry-led covering index to visit only active hits, retaining duplicate elimination.
  let result;
  try {
    result = await db.prepare('SELECT DISTINCT who FROM decoy_hits INDEXED BY decoy_hits_until_who WHERE until > ?').bind(now).all();
  } catch (e) {
    if (!/no such index:\s*decoy_hits_until_who\b/i.test(String(e?.message || e))) throw e;
    // A partially migrated database must still enforce the same blocklist.
    result = await db.prepare('SELECT DISTINCT who FROM decoy_hits WHERE until > ?').bind(now).all();
  }
  const rows = result.results || [];
  blocked = { at: now, set: new Set(rows.map(r => r.who)) };
  return blocked.set;
}
// Called by the middleware. Returns a Response to send (decoy hit or blocked visitor), or null to carry on.
export async function decoyGate(ctx, now = Date.now()) {
  const { request, env, waitUntil } = ctx; const db = env.ARCADE;
  if (!db || env.DECOYS === 'off') return null;
  const path = new URL(request.url).pathname;
  const hit = baitOf(request);
  if (hit) {
    const { signedIn } = await import('./admin.js');
    if (await signedIn(env, request).catch(() => false)) return notFound();  // you poking around your own site: no block
    const who = await visitorKey(request, env).catch(() => null); if (!who) return notFound();
    const job = record(env, request, who, hit, now);
    if (waitUntil) waitUntil(job); else await job;
    return notFound();
  }
  if (!/^\/(api|dashboard)(\/|$)/.test(path)) return null;  // pages are static and public: only guard the API and dashboard
  const set = await blockedNow(db, now).catch(() => new Set());
  if (!set.size) return null;
  const who = await visitorKey(request, env).catch(() => null);
  if (!who || !set.has(who)) return null;
  const { signedIn } = await import('./admin.js');
  if (await signedIn(env, request).catch(() => false)) return null;
  return new Response('Blocked for a while. If this is a mistake, try again tomorrow.', { status: 403, headers: { 'Content-Type': 'text/plain', 'Cache-Control': 'no-store' } });
}
const notFound = () => new Response('Not found', { status: 404, headers: { 'Content-Type': 'text/plain', 'Cache-Control': 'no-store' } });
async function record(env, request, who, hit, now) {
  try {
    const db = env.ARCADE; await tables(db);
    await db.prepare('INSERT INTO decoy_hits (who, at, until, bait, targeted, place) VALUES (?, ?, ?, ?, ?, ?)').bind(who, now, now + BLOCK, hit.bait, hit.targeted ? 1 : 0, placeOf(request)).run();
    blocked.at = 0;  // pick up the new block right away
    if (Math.random() < 0.05) await db.prepare('DELETE FROM decoy_hits WHERE at < ?').bind(now - KEEP).run();
    const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(now);
    const scans = JSON.parse((await db.prepare("SELECT value FROM site_settings WHERE key = 'decoy:scans'").first())?.value || '{}') || {};
    scans[day] = (scans[day] || 0) + 1; for (const k of Object.keys(scans)) if (k < new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(now - KEEP)) delete scans[k];
    await db.prepare("INSERT INTO site_settings (key, value) VALUES ('decoy:scans', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").bind(JSON.stringify(scans)).run();
    if (!hit.targeted) return;
    // targeted bait: one phone alert per 10 minutes at most
    const last = Number((await db.prepare("SELECT value FROM site_settings WHERE key = 'decoy:alerted'").first())?.value) || 0;
    if (now - last < 10 * 60000) return;
    await db.prepare("INSERT INTO site_settings (key, value) VALUES ('decoy:alerted', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").bind(String(now)).run();
    const { alert } = await import('./push.js');
    const place = placeOf(request);
    await alert(env, 'login', { title: 'Someone touched a decoy', body: `${hit.bait} was tried${place ? ` from ${place}` : ''}. Only someone reading your site's source would find it. They're blocked from the dashboard and API for 24 hours.`, tab: 'security' });
  } catch {}
}
// Dashboard (Security tab)
export async function decoyBoard(db, now = Date.now()) {
  await tables(db);
  const scans = JSON.parse((await db.prepare("SELECT value FROM site_settings WHERE key = 'decoy:scans'").first())?.value || '{}') || {};
  const day = k => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(now - k * DAY);
  const week = [...Array(7)].reduce((a, _, i) => a + (scans[day(i)] || 0), 0);
  const targeted = ((await db.prepare('SELECT id, at, bait, place FROM decoy_hits WHERE targeted = 1 ORDER BY at DESC LIMIT 20').all()).results || []).map(r => ({ ...r, at: new Date(r.at).toISOString() }));
  const active = (await db.prepare('SELECT who, MAX(until) AS until, COUNT(*) AS hits, MAX(targeted) AS targeted, MAX(place) AS place FROM decoy_hits WHERE until > ? GROUP BY who ORDER BY until DESC LIMIT 50').bind(now).all()).results || [];
  return { today: scans[day(0)] || 0, week, targeted, blocked: active.map(b => ({ id: b.who.slice(-8), until: new Date(b.until).toISOString(), hits: b.hits, targeted: !!b.targeted, place: b.place })) };
}
export async function unblock(db, id, now = Date.now()) {
  await tables(db);
  if (id === 'all') await db.prepare('UPDATE decoy_hits SET until = ? WHERE until > ?').bind(now, now).run();
  else await db.prepare("UPDATE decoy_hits SET until = ? WHERE until > ? AND substr(who, -8) = ?").bind(now, now, String(id).slice(0, 8)).run();
  blocked.at = 0;
  return decoyBoard(db, now);
}
