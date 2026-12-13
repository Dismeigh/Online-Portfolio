// Lockdown (dashboard, Security tab): one switch for "I think someone got in".
// Turning it on (no re-verify needed, so it's fast): signs out every other device (this one gets a fresh sign-in),
// pauses every public form (pause switches), puts up a maintenance banner, and from then on every risky change
// (payment links, backups, passkeys, alert devices, deletes) needs a fresh Face ID / passkey or code, even right after
// signing in. Lifting it needs that fresh check too, so whoever got in can't undo it. Lifting restores the pause
// switches and banner as they were.
import { saveKill, killSwitches, SWITCHES } from './kill.js';
import { saveSite, siteSettings } from './content.js';
const KEY = 'lockdown';
const BANNER = 'A few features are paused for maintenance. Back soon!';
const getS = async (db, k) => (await db.prepare('SELECT value FROM site_settings WHERE key = ?').bind(k).first())?.value ?? null;
const putS = (db, k, v) => db.prepare('INSERT INTO site_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').bind(k, v).run();
let cache = { at: 0, v: null };
export async function lockdownState(db, fresh = false) {
  if (!fresh && Date.now() - cache.at < 10000 && cache.v) return cache.v;
  let v = { on: false }; try { v = JSON.parse((await getS(db, KEY)) || '{"on":false}'); } catch {}
  cache = { at: Date.now(), v };
  return v;
}
export async function lockdownOn(env, request) {
  const db = env.ARCADE, now = Date.now();
  const state = await lockdownState(db, true); if (state.on) return { ...state, already: true };
  const { signOutEverywhere, deviceName, placeOf } = await import('./admin.js');
  const prevKill = await killSwitches(db, true);
  const site = await siteSettings(db).catch(() => ({}));
  const v = { on: true, since: now, by: `${deviceName(request.headers.get('User-Agent') || '')} in ${placeOf(request)}`, prevKill, prevBanner: site.banner?.text ? site.banner : null };
  await putS(db, KEY, JSON.stringify(v)); cache = { at: 0, v: null };
  await saveKill(db, Object.fromEntries(Object.keys(SWITCHES).map(k => [k, true])));
  await saveSite(db, { what: 'banner', text: BANNER });
  const cookie = await signOutEverywhere(env);
  const { alert } = await import('./push.js');
  await alert(env, 'login', { title: 'Lockdown is on', body: `Turned on from ${v.by}. Every other device is signed out, public forms are paused, and risky changes need Face ID or a code.`, tab: 'security' }).catch(() => {});
  return { ...v, cookie };
}
export async function lockdownOff(env, request) {
  const db = env.ARCADE, state = await lockdownState(db, true); if (!state.on) return { on: false };
  await saveKill(db, state.prevKill || {});
  const site = await siteSettings(db).catch(() => ({}));
  if (site.banner?.text === BANNER) await saveSite(db, state.prevBanner ? { what: 'banner', text: state.prevBanner.text, link: state.prevBanner.link || '', until: state.prevBanner.until || null } : { what: 'banner', text: '' });
  await putS(db, KEY, JSON.stringify({ on: false, lifted: Date.now(), last: { since: state.since, by: state.by } })); cache = { at: 0, v: null };
  const { alert } = await import('./push.js'); const { deviceName, placeOf } = await import('./admin.js');
  await alert(env, 'login', { title: 'Lockdown lifted', body: `Lifted from ${deviceName(request.headers.get('User-Agent') || '')} in ${placeOf(request)}. Public forms are back.`, tab: 'security' }).catch(() => {});
  return { on: false };
}
