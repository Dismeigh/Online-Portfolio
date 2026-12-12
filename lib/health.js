// Site health: green/yellow/red lights for the outside services the site leans on, shown on the dashboard.
// A background check (started by a normal site visit, at most every 30 minutes) phones you when one goes down or comes back.
import { ownSchedule } from './streams.js';
import { fetchFeed } from '../functions/api/youtube.js';
import { maintenanceState } from './maintenance.js';
import { keyAges } from './secretage.js';
import { alert, pushTables } from './push.js';
import { channelStatus, hasHelix } from './twitch.js';

const get = async (db, k) => (await db.prepare('SELECT value FROM site_settings WHERE key = ?').bind(k).first())?.value ?? null;
const put = (db, k, v) => db.prepare('INSERT INTO site_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').bind(k, v).run();
const ago = ms => { const m = Math.round(ms / 60000); return m < 60 ? `${m} min ago` : m < 2880 ? `${Math.round(m / 60)} hours ago` : `${Math.round(m / 1440)} days ago`; };

// The outside services (also used by the background check)
async function outside(env) {
  const run = async (id, name, fn) => { try { return { id, name, ...(await fn()) }; } catch (e) { return { id, name, state: 'down', detail: String(e?.message || 'No answer') }; } };
  return Promise.all([
    run('youtube', 'YouTube feed', async () => { const v = await fetchFeed(3); return v.length ? { state: 'ok', detail: `Newest: ${v[0].title}` } : { state: 'warn', detail: 'Feed answered but had no videos' }; }),
    run('calendar', 'Stream calendar', async () => {
      const s = await ownSchedule(env);
      return s.next ? { state: 'ok', detail: `Next: ${s.next.title || 'stream'}` } : { state: 'ok', detail: 'Working. Nothing on the schedule yet (add streams in the Streams tab)' };
    }),
    run('twitch', 'Twitch live check', async () => {
      const st = await channelStatus(env, { fresh: true });
      const now = st.live ? 'You’re live right now' : 'You’re offline right now';
      if (st.source === 'twitch') return { state: 'ok', detail: `${now} (checked with Twitch directly)` };
      return hasHelix(env) ? { state: 'warn', detail: `${now}, but Twitch’s own check failed, so the backup (decapi.me) answered. Check TWITCH_CLIENT_ID / TWITCH_CLIENT_SECRET` }
        : { state: 'ok', detail: `${now} (via decapi.me; add TWITCH_CLIENT_ID + TWITCH_CLIENT_SECRET for a direct check)` };
    }),
  ]);
}

export async function healthReport(env) {
  const db = env.ARCADE, list = [];
  try { await db.prepare('SELECT 1').first(); list.push({ id: 'db', name: 'Database', state: 'ok', detail: 'Connected' }); }
  catch { list.push({ id: 'db', name: 'Database', state: 'down', detail: 'Not answering' }); }
  list.push(...(await outside(env)));
  let kofi;
  if (!env.KOFI_VERIFICATION_TOKEN) kofi = { state: 'warn', detail: 'KOFI_VERIFICATION_TOKEN isn’t set, so tips won’t count' };
  else {
    const last = (await db.prepare('SELECT MAX(at) AS at FROM kofi_payments').first().catch(() => null))?.at;
    kofi = { state: 'ok', detail: last ? `Connected. Last payment ${ago(Date.now() - last)}` : 'Connected. No payments yet' };
  }
  list.push({ id: 'kofi', name: 'Ko-fi webhook', ...kofi });
  try {
    await pushTables(db);
    const n = (await db.prepare('SELECT COUNT(*) AS n FROM push_subs').first())?.n || 0;
    list.push({ id: 'alerts', name: 'Phone alerts', state: n ? 'ok' : 'warn', detail: n ? `${n} device${n === 1 ? '' : 's'} signed up` : 'No devices yet (Alerts tab)' });
  } catch { list.push({ id: 'alerts', name: 'Phone alerts', state: 'warn', detail: 'Couldn’t check' }); }
  if (env.BACKUP_EXPORT_TOKEN) {  // Off-site backup (GitHub, weekly): the last time it took a copy
    const at = Number((await db.prepare("SELECT value FROM site_settings WHERE key = 'offsite:at'").first().catch(() => null))?.value) || 0;
    const days = at ? Math.floor((Date.now() - at) / 86400000) : null;
    list.push({ id: 'offsite', name: 'Off-site backup', state: at && days <= 8 ? 'ok' : 'warn', detail: !at ? 'Set up, but no copy yet. Run "Off-site backup" once on GitHub (Actions tab).' : days <= 8 ? `Last copy ${days === 0 ? 'today' : `${days} day${days === 1 ? '' : 's'} ago`}, encrypted on GitHub` : `No copy for ${days} days. Check the "Off-site backup" run on GitHub.` });
  }
  try {  // Key ages (Security tab): a heads-up, never a phone alert
    const k = await keyAges(env), old = k.keys.filter(x => x.overdue);
    list.push({ id: 'keys', name: 'Key ages', state: old.length ? 'warn' : 'ok', detail: old.length ? `Time to change: ${old.map(x => x.label).join(', ')} (Security tab)` : 'No keys due for a change' });
  } catch {}
  const m = await maintenanceState(db);
  list.push({ id: 'shop', name: 'Public site', state: m.on ? 'warn' : 'ok', detail: m.on ? 'Closed for maintenance' : 'Open' });
  const lastBg = Number(await get(db, 'health:at')) || 0;
  return { checks: list, checkedAt: new Date().toISOString(), lastBackground: lastBg ? new Date(lastBg).toISOString() : null };
}

// Background: at most every 30 minutes, claimed so only one request runs it
export async function maybeHealthCheck(env) {
  try {
    const db = env.ARCADE, now = Date.now();
    await db.prepare("INSERT OR IGNORE INTO site_settings (key, value) VALUES ('health:at', '0')").run();
    const claim = await db.prepare("UPDATE site_settings SET value = ? WHERE key = 'health:at' AND CAST(value AS INTEGER) < ?").bind(String(now), now - 30 * 60000).run();
    if (!claim.meta?.changes) return;
    const results = await outside(env);
    // Only phone about a real outage: a service has to fail two checks in a row (30+ minutes apart) before a "down"
    // alert, and "back" is only sent after a "down" alert went out. One slow answer from a free service (like
    // decapi.me for the Twitch check) no longer sends a down-and-back pair.
    let fails = {}; try { fails = JSON.parse((await get(db, 'health:fails')) || '{}') || {}; } catch {}
    let alerted = []; try { alerted = JSON.parse((await get(db, 'health:alerted')) || '[]') || []; } catch {}
    await put(db, 'health:last', JSON.stringify(Object.fromEntries(results.map(r => [r.id, r.state]))));
    for (const r of results) {
      if (r.state === 'down') {
        fails[r.id] = (fails[r.id] || 0) + 1;
        if (fails[r.id] === 2 && !alerted.includes(r.id)) { alerted.push(r.id); await alert(env, 'health', { title: `${r.name} is down`, body: `${r.detail}. The site keeps working; that part just won’t update until it’s back.`, tab: 'overview' }); }
      } else {
        fails[r.id] = 0;
        if (alerted.includes(r.id)) { alerted = alerted.filter(x => x !== r.id); await alert(env, 'health', { title: `${r.name} is back`, body: 'All good again.', tab: 'overview' }); }
      }
    }
    await put(db, 'health:fails', JSON.stringify(fails));
    await put(db, 'health:alerted', JSON.stringify(alerted));
  } catch {}
}
