import '../dist/dayweave/rest.js';
// DayWeaver (/dayweave/): a private planner for Dismeigh and his girlfriend. Its own accounts, sessions and tables:
// nothing here shares the dashboard's sign-in, and the dashboard's cookie never reaches these endpoints.
//
// Accounts: at most two, made only from single-use invite links (created in the dashboard, 72 hours, stored as a
// SHA-256 hash). Sign in with email + password (PBKDF2-SHA256, 100k rounds, per-user salt) or a passkey (Face ID).
// Sessions: a random token in an HttpOnly, Secure, SameSite=Strict cookie scoped to /api/dw; the database keeps
// only its hash. 30 days, renewed as it's used; listed and revocable in Settings. Wrong passwords: 5 per 15 minutes
// per visitor. Recovery: the dashboard owner can issue a one-time reset link (24 hours); it signs out every device
// of that person, and their Security screen says a reset was issued.
// Money never appears here (see docs/dayweave/PROJECT_SPECIFICATION.md).
import { sameOrigin, visitorKey } from './arcade.js';
import { isFitOwner, fitOwner } from './dayweave-fit.js';
import { rpIdFor } from './passkey.js';

export const MAX_MEMBERS = 2;
const COOKIE = 'dw_session', DAYS = 30, INVITE_HOURS = 72, RESET_HOURS = 24, ROUNDS = 100000, MAX_FAILS = 5, WINDOW = 15 * 60000;
const MAX_PASSKEYS = 5;
const THEMES = ['kyoto','bungalow','observatory','cafe','lanterns','springs','orbit','tide','slate', 'woven', 'evening', 'coast', 'sakura', 'aurora', 'cabin', 'tokyo', 'starfall', 'shrine', 'reef', 'autumn', 'hawaii', 'rooftop', 'meadow', 'library', 'train'], MODES = ['dark', 'light', 'auto'];
const enc = s => new TextEncoder().encode(s);
const hex = buf => [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
const b64u = buf => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64u = s => { s = String(s || '').replace(/-/g, '+').replace(/_/g, '/'); const bin = atob(s + '='.repeat((4 - (s.length % 4)) % 4)); return Uint8Array.from(bin, c => c.charCodeAt(0)); };
const sha256 = async data => new Uint8Array(await crypto.subtle.digest('SHA-256', typeof data === 'string' ? enc(data) : data));
const hashHex = async s => hex(await sha256(s));
const token = (n = 32) => b64u(crypto.getRandomValues(new Uint8Array(n)));
const line = (v, max) => String(v ?? '').replace(/[\u0000-\u001f\u007f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
const same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
const COLOR = /^#[0-9a-f]{6}$/i;

export const json = (data, status = 200, extra = {}) => {
  const h = new Headers({ 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex', 'Cross-Origin-Resource-Policy': 'same-origin' });
  for (const [k, v] of Object.entries(extra)) for (const one of [].concat(v)) h.append(k, one);
  return Response.json(data, { status, headers: h });
};
const err = (error, status = 400) => json({ error }, status);

export async function dwTables(db) {
  await db.batch([
    db.prepare('CREATE TABLE IF NOT EXISTS dw_users (id TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE, name TEXT NOT NULL, pw TEXT NOT NULL, prefs TEXT NOT NULL DEFAULT \'{}\', created INTEGER NOT NULL, updated INTEGER NOT NULL, pw_at INTEGER NOT NULL, reset_note INTEGER NOT NULL DEFAULT 0)'),
    db.prepare('CREATE TABLE IF NOT EXISTS dw_sessions (h TEXT PRIMARY KEY, user_id TEXT NOT NULL, created INTEGER NOT NULL, seen INTEGER NOT NULL, expires INTEGER NOT NULL, label TEXT NOT NULL DEFAULT \'\')'),
    db.prepare('CREATE TABLE IF NOT EXISTS dw_invites (h TEXT PRIMARY KEY, kind TEXT NOT NULL, user_id TEXT NOT NULL DEFAULT \'\', created INTEGER NOT NULL, expires INTEGER NOT NULL, used INTEGER NOT NULL DEFAULT 0)'),
    db.prepare('CREATE TABLE IF NOT EXISTS dw_fails (who TEXT NOT NULL, at INTEGER NOT NULL)'),
    db.prepare('CREATE TABLE IF NOT EXISTS dw_passkeys (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, pk TEXT NOT NULL, alg INTEGER NOT NULL, name TEXT NOT NULL, created INTEGER NOT NULL, last INTEGER, count INTEGER NOT NULL DEFAULT 0)'),
    db.prepare('CREATE TABLE IF NOT EXISTS dw_challenges (ch TEXT PRIMARY KEY, kind TEXT NOT NULL, user_id TEXT NOT NULL DEFAULT \'\', exp INTEGER NOT NULL)'),
    db.prepare('CREATE TABLE IF NOT EXISTS dw_household (k TEXT PRIMARY KEY, v TEXT NOT NULL)'),
    db.prepare('CREATE INDEX IF NOT EXISTS dw_sessions_user ON dw_sessions (user_id)'),
  ]);
}

// ---------- passwords ----------
async function pbkdf2(password, salt, rounds) {
  const k = await crypto.subtle.importKey('raw', enc(password), 'PBKDF2', false, ['deriveBits']);
  return hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: rounds }, k, 256));
}
async function hashPassword(password) { const salt = crypto.getRandomValues(new Uint8Array(16)); return `pbkdf2$${ROUNDS}$${b64u(salt)}$${await pbkdf2(password, salt, ROUNDS)}`; }
async function checkPassword(password, stored) {
  const [kind, rounds, salt, want] = String(stored || '').split('$');
  if (kind !== 'pbkdf2') return false;
  const got = await pbkdf2(password, unb64u(salt), Number(rounds));
  let d = got.length ^ want.length; for (let i = 0; i < Math.min(got.length, want.length); i++) d |= got.charCodeAt(i) ^ want.charCodeAt(i);
  return d === 0;
}
const DUMMY = 'pbkdf2$100000$AAAAAAAAAAAAAAAAAAAAAA$0000000000000000000000000000000000000000000000000000000000000000';
export function passwordProblem(p) {
  p = String(p || '');
  if (p.length < 10) return 'Use at least 10 characters.';
  if (p.length > 200) return 'That password is too long.';
  if (/^(.)\1+$/.test(p) || /^(password|1234567890|qwertyuiop|dayweave)/i.test(p)) return 'Pick something harder to guess.';
  return null;
}

// ---------- rate limit ----------
async function throttle(env, request) {
  const db = env.ARCADE, who = await visitorKey(request, env), since = Date.now() - WINDOW;
  await db.prepare('DELETE FROM dw_fails WHERE at < ?').bind(since).run();
  const n = (await db.prepare('SELECT COUNT(*) AS n FROM dw_fails WHERE who = ? AND at >= ?').bind(who, since).first())?.n || 0;
  return { blocked: n >= MAX_FAILS, fail: () => db.prepare('INSERT INTO dw_fails (who, at) VALUES (?, ?)').bind(who, Date.now()).run(), clear: () => db.prepare('DELETE FROM dw_fails WHERE who = ?').bind(who).run() };
}
const tooMany = () => err('Too many tries. Wait 15 minutes and try again.', 429);

// ---------- sessions ----------
const cookieOut = (value, maxAge) => `${COOKIE}=${value}; Path=/api/dw; HttpOnly; Secure; SameSite=Strict; Max-Age=${maxAge}`;
const cookieIn = request => (String(request.headers.get('Cookie') || '').match(new RegExp(`(?:^|;\\s*)${COOKIE}=([A-Za-z0-9_-]{20,100})`)) || [])[1] || '';
function deviceLabel(request) {
  const ua = String(request.headers.get('User-Agent') || '');
  const dev = /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) ? 'iPad' : /Android/.test(ua) ? 'Android' : /Mac OS X/.test(ua) ? 'Mac' : /Windows/.test(ua) ? 'Windows PC' : 'Device';
  const br = /Edg\//.test(ua) ? 'Edge' : /CriOS|Chrome\//.test(ua) ? 'Chrome' : /FxiOS|Firefox\//.test(ua) ? 'Firefox' : /Safari\//.test(ua) ? 'Safari' : '';
  return br ? `${dev} · ${br}` : dev;
}
async function startSession(env, request, userId) {
  const t = token(), now = Date.now();
  await env.ARCADE.prepare('INSERT INTO dw_sessions (h, user_id, created, seen, expires, label) VALUES (?, ?, ?, ?, ?, ?)').bind(await hashHex(t), userId, now, now, now + DAYS * 864e5, deviceLabel(request)).run();
  try {
    const { notify } = await import('./dayweave-notify.js');
    await notify(env,userId,{cat:'security',title:'New DayWeaver sign-in',body:deviceLabel(request)+' · Review signed-in devices in Security.',act:'dwDevices'});
  } catch {} // Alerts must never prevent a sign-in.
  return cookieOut(t, DAYS * 86400);
}
// The signed-in member for this request, or null. Sessions with an idle limit track recent activity more closely.
export async function member(env, request) {
  const t = cookieIn(request); if (!t) return null;
  const db = env.ARCADE, h = await hashHex(t), now = Date.now();
  const s = await db.prepare("SELECT s.h, s.user_id, s.expires, s.seen, u.id, u.email, u.name, u.prefs, u.reset_note, (SELECT v FROM dw_household WHERE k = 'scheduleAdmin') AS schedule_admin FROM dw_sessions s JOIN dw_users u ON u.id = s.user_id WHERE s.h = ?").bind(h).first();
  if (!s || s.expires < now) { if (s) await db.prepare('DELETE FROM dw_sessions WHERE h = ?').bind(h).run(); return null; }
  let idle=0;
  try { idle=JSON.parse(s.prefs)?.studio?.idle || 0; } catch {}
  if (idle && now-s.seen>idle*60000) {
    await db.prepare('DELETE FROM dw_sessions WHERE h = ?').bind(h).run();
    return null;
  }
  if (now - s.seen > (idle ? 30000 : 3600000)) await db.prepare('UPDATE dw_sessions SET seen = ?, expires = ? WHERE h = ?').bind(now, now + DAYS * 864e5, h).run();
  let prefs = {}; try { prefs = JSON.parse(s.prefs) || {}; } catch {}
  return { id: s.id, scheduleAdmin: s.schedule_admin === s.id, email: s.email, name: s.name, prefs, resetNote: s.reset_note, session: h };
}
// Wraps a handler: tables ready, signed in, same-site for anything that changes data
export function membersOnly(handler) {
  return async ctx => {
    const { env, request } = ctx;
    if (!env.ARCADE) return err('Not available.', 503);
    await dwTables(env.ARCADE);
    if (request.method !== 'GET' && !sameOrigin(request)) return err('Not allowed.', 403);
    const me = await member(env, request);
    if (!me) return json({ error: 'Signed out.', signedOut: true }, 401, { 'Set-Cookie': cookieOut('', 0) });
    return handler({ ...ctx, me });
  };
}
async function readBody(request, max = 20000) {
  const text = await request.text().catch(() => '');
  if (text.length > max) return null;
  try { const b = JSON.parse(text); return b && typeof b === 'object' && !Array.isArray(b) ? b : null; } catch { return null; }
}
const normEmail = e => String(e || '').trim().toLowerCase().slice(0, 120);
const emailOk = e => /^[^\s@<>]{1,64}@[^\s@<>]{1,100}\.[a-z]{2,24}$/i.test(e);

// ---------- invites and resets (made in the dashboard) ----------
export async function makeInvite(env, kind = 'join', userId = '') {
  const db = env.ARCADE; await dwTables(db);
  if (kind === 'join' && (await db.prepare('SELECT COUNT(*) AS n FROM dw_users').first()).n >= MAX_MEMBERS) return { error: 'DayWeaver already has two members.' };
  if (kind === 'reset' && !(await db.prepare('SELECT id FROM dw_users WHERE id = ?').bind(userId).first())) return { error: 'No such member.' };
  const t = token(), now = Date.now(), hours = kind === 'reset' ? RESET_HOURS : INVITE_HOURS;
  await db.prepare('DELETE FROM dw_invites WHERE expires < ? OR used = 1').bind(now).run();
  if (kind === 'reset') await db.prepare("DELETE FROM dw_invites WHERE kind = 'reset' AND user_id = ?").bind(userId).run();
  await db.prepare('INSERT INTO dw_invites (h, kind, user_id, created, expires) VALUES (?, ?, ?, ?, ?)').bind(await hashHex(t), kind, userId, now, now + hours * 3600000).run();
  return { ok: true, path: `/dayweave/#${kind === 'reset' ? 'reset' : 'invite'}=${t}`, expires: now + hours * 3600000 };
}
export async function ownerView(env) {
  const db = env.ARCADE; await dwTables(db); const now = Date.now();
  const users = (await db.prepare('SELECT id, name, email, created FROM dw_users ORDER BY created').all()).results;
  const invites = (await db.prepare('SELECT kind, user_id, created, expires FROM dw_invites WHERE used = 0 AND expires > ? ORDER BY created').bind(now).all()).results;
  const scheduleAdmin=(await db.prepare("SELECT v FROM dw_household WHERE k='scheduleAdmin'").first())?.v||'';
  return { scheduleAdmin, fitOwner: await fitOwner(db), members: users, max: MAX_MEMBERS, pending: invites };
}
// The site owner selects a DayWeaver member after dashboard step-up verification.
export async function assignScheduleAdmin(env,id) {
  const db=env.ARCADE;await dwTables(db);
  if(typeof id!=='string'||(id&&!(await db.prepare('SELECT id FROM dw_users WHERE id = ?').bind(id).first())))return {error:'Choose a current member.'};
  await db.prepare("INSERT INTO dw_household(k,v) VALUES ('scheduleAdmin',?) ON CONFLICT(k) DO UPDATE SET v=excluded.v").bind(id).run();
  return {ok:true};
}
export async function cancelInvites(env) { await dwTables(env.ARCADE); await env.ARCADE.prepare('DELETE FROM dw_invites WHERE used = 0').run(); return { ok: true }; }
// Uses an invite or reset token once. Returns the row, or null.
async function spend(env, t, kind) {
  if (!/^[A-Za-z0-9_-]{30,60}$/.test(String(t || ''))) return null;
  const db = env.ARCADE, h = await hashHex(t), now = Date.now();
  const r = await db.prepare('UPDATE dw_invites SET used = 1 WHERE h = ? AND kind = ? AND used = 0 AND expires > ? RETURNING user_id').bind(h, kind, now).first();
  return r || null;
}
export async function checkInvite(env, request) {
  await dwTables(env.ARCADE);
  const b = await readBody(request); const t = String(b?.token || ''), kind = b?.kind === 'reset' ? 'reset' : 'join';
  if (!/^[A-Za-z0-9_-]{30,60}$/.test(t)) return err('That link isn’t valid.', 404);
  const r = await env.ARCADE.prepare('SELECT kind, expires FROM dw_invites WHERE h = ? AND kind = ? AND used = 0 AND expires > ?').bind(await hashHex(t), kind, Date.now()).first();
  return r ? json({ ok: true, kind, expires: r.expires }) : err('That link has expired or was already used. Ask for a new one.', 404);
}

// ---------- joining, signing in and out ----------
export async function join(env, request) {
  const db = env.ARCADE; await dwTables(db);
  if (!sameOrigin(request)) return err('Not allowed.', 403);
  const tr = await throttle(env, request); if (tr.blocked) return tooMany();
  const b = await readBody(request); if (!b) return err('Bad request.');
  const name = line(b.name, 40), email = normEmail(b.email), pw = String(b.password || '');
  if (!name) return err('Add your name.');
  if (!emailOk(email)) return err('Add a valid email. It’s how you sign in.');
  const p = passwordProblem(pw); if (p) return err(p);
  if (await db.prepare('SELECT 1 FROM dw_users WHERE email = ?').bind(email).first()) return err('That email already has an account here.');
  const inv = await spend(env, b.token, 'join');
  if (!inv) { await tr.fail(); return err('That invite has expired or was already used. Ask for a new one.', 404); }
  const id = crypto.randomUUID(), now = Date.now(), hash = await hashPassword(pw);
  const prefs = JSON.stringify({ theme: 'slate', mode: 'dark', workColor: (await db.prepare('SELECT COUNT(*) AS n FROM dw_users').first()).n ? '#B8A5D9' : '#5F7FA6', accent: '#B8A5D9', onboarded: false });
  // The two-member cap is enforced in the same statement that adds the person
  const r = await db.prepare(`INSERT INTO dw_users (id, email, name, pw, prefs, created, updated, pw_at) SELECT ?, ?, ?, ?, ?, ?, ?, ? WHERE (SELECT COUNT(*) FROM dw_users) < ${MAX_MEMBERS}`).bind(id, email, name, hash, prefs, now, now, now).run();
  if (!r.meta?.changes) return err('DayWeaver already has two members.', 409);
  await tr.clear();
  return json({ ok: true }, 200, { 'Set-Cookie': await startSession(env, request, id) });
}
export async function signIn(env, request) {
  const db = env.ARCADE; await dwTables(db);
  if (!sameOrigin(request)) return err('Not allowed.', 403);
  const tr = await throttle(env, request); if (tr.blocked) return tooMany();
  const b = await readBody(request); if (!b) return err('Bad request.');
  const u = await db.prepare('SELECT id, pw FROM dw_users WHERE email = ?').bind(normEmail(b.email)).first();
  const ok = await checkPassword(String(b.password || ''), u ? u.pw : DUMMY);  // same work either way, so timing doesn't reveal accounts
  if (!u || !ok) { await tr.fail(); return err('That email and password don’t match.', 401); }
  await tr.clear();
  return json({ ok: true }, 200, { 'Set-Cookie': await startSession(env, request, u.id) });
}
export async function signOut(env, request) {
  await dwTables(env.ARCADE);
  const t = cookieIn(request); if (t) await env.ARCADE.prepare('DELETE FROM dw_sessions WHERE h = ?').bind(await hashHex(t)).run();
  return json({ ok: true }, 200, { 'Set-Cookie': cookieOut('', 0) });
}
export async function resetPassword(env, request) {
  const db = env.ARCADE; await dwTables(db);
  if (!sameOrigin(request)) return err('Not allowed.', 403);
  const tr = await throttle(env, request); if (tr.blocked) return tooMany();
  const b = await readBody(request); if (!b) return err('Bad request.');
  const p = passwordProblem(b.password); if (p) return err(p);
  const inv = await spend(env, b.token, 'reset');
  if (!inv) { await tr.fail(); return err('That reset link has expired or was already used.', 404); }
  const now = Date.now();
  await db.batch([
    db.prepare('UPDATE dw_users SET pw = ?, pw_at = ?, updated = ?, reset_note = ? WHERE id = ?').bind(await hashPassword(b.password), now, now, now, inv.user_id),
    db.prepare('DELETE FROM dw_sessions WHERE user_id = ?').bind(inv.user_id),
  ]);
  await tr.clear();
  return json({ ok: true }, 200, { 'Set-Cookie': await startSession(env, request, inv.user_id) });
}

// ---------- the signed-in view ----------
async function household(db) {
  const rows = (await db.prepare('SELECT k, v FROM dw_household').all()).results; const h = {};
  for (const r of rows) h[r.k] = r.v;
  let cap = null; try { cap = JSON.parse(h.roundCap || 'null'); } catch {}
  return { name: h.name || '', anniversary: h.anniversary || '', timezone: h.timezone || 'America/New_York', near: h.near || '', feedTimes: h.feedTimes || '', roundCap: roundCap(cap), updated: Number(h.updated) || 0 };
}
export async function me(env, me) {
  const db = env.ARCADE;
  const partner = await db.prepare('SELECT id, name, prefs FROM dw_users WHERE id != ? LIMIT 1').bind(me.id).first();
  let pp = {}; try { pp = JSON.parse(partner?.prefs || '{}'); } catch {}
  const keys = (await db.prepare('SELECT COUNT(*) AS n FROM dw_passkeys WHERE user_id = ?').bind(me.id).first()).n;
  return json({
    me: { id: me.id, scheduleAdmin: me.scheduleAdmin === true, name: me.name, email: me.email, prefs: me.prefs, passkeys: keys, resetNote: me.resetNote || 0, ...(await isFitOwner(db, me.id) ? { fitness: true } : {}) },  // fitness: only ever sent to the member it belongs to
    partner: partner ? { buffers: pp.buffers, sleep: pp.sleep ? { ...pp.sleep, quiet: undefined } : undefined, id: partner.id, name: partner.name, portrait:pp.portrait, workColor: COLOR.test(pp.workColor || '') ? pp.workColor : '#B8A5D9', accent: COLOR.test(pp.accent || '') ? pp.accent : '#B8A5D9' } : null,
    household: await household(db), members: (await db.prepare('SELECT COUNT(*) AS n FROM dw_users').first()).n, max: MAX_MEMBERS,
  });
}
// Only the person's own profile and preferences. Theme never touches the work color.
export async function saveProfile(env, me, b) {
  const db = env.ARCADE, prefs = { ...me.prefs };
  if ('buffers' in b) {
    const {meal,rest}=b.buffers||{};
    if (![meal,rest].every(v=>Number.isInteger(v)&&v>=0&&v<=180)) return err('Choose 0–180 minutes.');
    prefs.buffers={meal,rest};
  }
  if ('studio' in b) {
    const {font,cards,clock,privacy,idle,lab,contrast,sounds}=b.studio||{};
    if (!['system','serif','rounded','editorial','minimal','romantic'].includes(font)||!['theme','compact','square'].includes(cards)||![12,24].includes(clock)||![0,5,15,30].includes(idle)) return err('Check your preferences.');
    prefs.studio={font,cards,clock,privacy:!!privacy,idle,editing:b.studio.editing===true,lab:!!lab,contrast:!!contrast,sounds:Object.fromEntries(['plans','social','urgent'].map(k=>[k,['bell','drop','off'].includes(sounds?.[k])?sounds[k]:'off']))};
  }
  if('tint' in b){if(b.tint!==''&&!COLOR.test(String(b.tint)))return err('Choose an accent color.');prefs.tint=String(b.tint)}
  const visual=['season','lighting','rotation','tint','theme','mode','accent','appearance','reduceMotion','quick','dashboard','timeView','favoriteThemes'];
  const snapshot=p=>Object.fromEntries(visual.filter(k=>k in p).map(k=>[k,p[k]]));
  if ('restoreLook' in b) {
    const save=me.prefs.lookHistory?.find(x=>x.at===b.restoreLook);
    if (!save) return err('That version is no longer available.');
    for(const k of visual)delete prefs[k];
    Object.assign(prefs,snapshot(save.values));
  }
  if ('season' in b && ['auto','spring','summer','autumn','winter','off'].includes(b.season))prefs.season=b.season;
  if ('lighting' in b)prefs.lighting=b.lighting===true;
  if ('rotation' in b) {
    const {mode,ids}=b.rotation||{};
    if(!['off','daily','weekly','period'].includes(mode)||!Array.isArray(ids)||ids.some(k=>!THEMES.includes(k))||ids.length>THEMES.length||(mode==='period'&&ids.length>4)||(mode!=='off'&&new Set(ids).size<2))return err('Choose at least two different themes.');
    prefs.rotation={mode,ids:[...new Set(ids)]};
  }
  if ('favoriteThemes' in b) {
    if (!Array.isArray(b.favoriteThemes)||b.favoriteThemes.some(id=>!THEMES.includes(id))) return err('Unknown favorite theme.');
    prefs.favoriteThemes=[...new Set(b.favoriteThemes)];
  }
  if ('theme' in b) { if (!THEMES.includes(b.theme)) return err('Unknown theme.'); prefs.theme = b.theme; }
  if ('mode' in b) { if (!MODES.includes(b.mode)) return err('Unknown mode.'); prefs.mode = b.mode; }
  for (const k of ['workColor', 'accent']) if (k in b) { if (!COLOR.test(String(b[k]))) return err('Colors are #RRGGBB.'); prefs[k] = String(b[k]).toUpperCase(); }
  if ('appearance' in b) {
    const a = b.appearance;
    if (!a || !['dynamic','animation','particles','saver'].every(k => typeof a[k] === 'boolean') ||
        !Number.isInteger(a.transparency) || a.transparency < 0 || a.transparency > 40 ||
        ('wallpaper' in a && (!Number.isInteger(a.wallpaper)||a.wallpaper<0||a.wallpaper>100)) ||
        !Number.isInteger(a.glow) || a.glow < 0 || a.glow > 100) return err('Check appearance settings.');
    const {dynamic,animation,particles,saver,transparency,glow}=a;
    prefs.appearance={wallpaper:a.wallpaper??prefs.appearance?.wallpaper??48,dynamic,animation,particles,saver,transparency,glow};
  }
  if ('reduceMotion' in b) prefs.reduceMotion = !!b.reduceMotion;
  if ('onboarded' in b) prefs.onboarded = !!b.onboarded;
  if ('notify' in b) prefs.notify = (await import('./dayweave-notify.js')).cleanNotify(b.notify, prefs.notify || {});
  if ('dock' in b) {
    const valid=['lists','us','openMeals','openGroceries','openChores','storyHub','scheduleHub'];
    if(!Array.isArray(b.dock)||b.dock.length!==2||new Set(b.dock).size!==2||!b.dock.every(x=>valid.includes(x)))return err('Choose two different destinations.');
    prefs.dock=b.dock;
  }
  if ('dashboard' in b) {
    const layout = b.dashboard;
    if (!layout || !['Default','Essentials','Relationship','Household','Custom'].includes(layout.name) ||
        !Array.isArray(layout.items) || !layout.items.length || layout.items.length > 40) return err('Invalid dashboard layout.');
    const ids = new Set();
    const items = [];
    for (const item of layout.items) {
      if (typeof item?.id !== 'string' || !/^[a-zA-Z]{1,32}$/.test(item.id) || ids.has(item.id)) return err('Invalid dashboard card.');
      ids.add(item.id);
      items.push({ id: item.id, pin: !!item.pin && !item.hide, hide: !!item.hide, small: !!item.small });
    }
    prefs.dashboard = { name: layout.name, items };
  }
  if ('sleep' in b) {
    const schedule = DWRest.clean(b.sleep);
    if (!schedule) return err('Check sleep times, naps and settings.');
    prefs.sleep = schedule;
    await db.prepare('CREATE TABLE IF NOT EXISTS dw_changes (seq INTEGER PRIMARY KEY AUTOINCREMENT, kind TEXT NOT NULL, at INTEGER NOT NULL)').run();
  }
  if ('timeView' in b && ['summary','timeline'].includes(b.timeView)) prefs.timeView = b.timeView;
  // "What Weaver has learned": only this person's own edits are stored here (the learning itself happens on the phone).
  if(typeof b.forgetDining==='string')prefs.dining=(prefs.dining||[]).filter(v=>v.round!==b.forgetDining);
  if ('restaurantList' in b) {
    const x=b.restaurantList;
    const saved=prefs.restaurantLists||[], key=p=>JSON.stringify([p.name,p.lat,p.lon]);
    if(typeof x?.attach==='string'){
      const entry=saved.find(p=>key(p)===x.attach);
      if(!entry)return err('Reopen the collection.');
      if(x.photo&&!await db.prepare("SELECT id FROM dw_items WHERE id=? AND kind='photo' AND deleted=0").bind(String(x.photo)).first())return err('Choose a photo from your album.');
      prefs.restaurantLists=saved.map(p=>p===entry?{...p,photo:x.photo?String(x.photo):''}:p);
    }else if(typeof x?.remove==='string')prefs.restaurantLists=saved.filter(p=>key(p)!==x.remove);
    else {
      if(!['favorite','try','special','avoid'].includes(x?.list))return err('Choose a collection.');
      const row=await db.prepare("SELECT data FROM dw_items WHERE id=? AND kind='eatround' AND deleted=0").bind(String(x.id||'')).first();
      const round=row&&JSON.parse(row.data),p=round?.deck.find(p=>p.id===x.place);
      if(!p||round.mode!=='eat'||!Number.isFinite(p.lat)||!Number.isFinite(p.lon))return err('Reopen the restaurant round.');
      const rest=saved.filter(s=>key(s)!==key(p));
      if(rest.length>=500)return err('Remove a saved place before adding another.');
      prefs.restaurantLists=[{photo:saved.find(s=>key(s)===key(p))?.photo||'',name:p.name,lat:p.lat,lon:p.lon,addr:p.addr,cuisine:p.cuisine,list:x.list},...rest];
    }
  }
  if ('portrait' in b) {
    const p=b.portrait||{};
    prefs.portrait={color:COLOR.test(p.color||'')?p.color:'#72ccb8',art:['ridge','sea','stars'].includes(p.art)?p.art:'ridge',symbol:['heart','paw','moon','sparkles'].includes(p.symbol)?p.symbol:'heart'};
  }
  if ('little' in b) prefs.little=(await import('./dayweave-little.js')).settings(b.little);
  if ('diningReview' in b) {
    const x=b.diningReview;
    if(!x||![x.food,x.value].every(n=>Number.isInteger(n)&&n>=1&&n<=5)||!['yes','maybe','no'].includes(x.again))return err('Check your ratings.');
    const row=await db.prepare("SELECT data FROM dw_items WHERE id=? AND kind='eatround' AND deleted=0").bind(String(x.id||'')).first();
    const round=row&&JSON.parse(row.data),place=round?.deck.find(p=>p.id===round.match);
    if(!place||round.mode!=='eat')return err('This restaurant round is no longer available.');
    if(x.photo&&!await db.prepare("SELECT id FROM dw_items WHERE id=? AND kind='photo' AND deleted=0").bind(String(x.photo)).first())return err('Choose a photo from your album.');
    if(x.service&&(!Number.isInteger(x.service)||x.service<1||x.service>5))return err('Check the service rating.');
    prefs.dining=[{round:x.id,lat:place.lat,lon:place.lon,service:x.service||0,spent:line(x.spent,25),favorite:line(x.favorite,80),photo:line(x.photo,60),name:line(place.name,60),cuisine:line(place.cuisine,40),food:x.food,value:x.value,again:x.again,order:line(x.order,100),at:Date.now()},...(prefs.dining||[]).filter(v=>v.round!==x.id)].slice(0,40);
  }
  if ('tastes' in b) {
    const t = b.tastes && typeof b.tastes === 'object' ? b.tastes : {};
    const words = v => [...new Set((Array.isArray(v) ? v : []).map(x => line(x, 120)).filter(Boolean))].slice(-20);
    prefs.tastes = { off: t.off === true, hide: [...new Set((Array.isArray(t.hide) ? t.hide : []).map(String).filter(x => /^(recipe|idea|cuisine|dish|cat|setting):[^<>"]{1,60}$/.test(x)))].slice(-80), like: words(t.like), avoid: words(t.avoid ?? me.prefs?.tastes?.avoid), dislike: words(t.dislike) };
  }
  if ('quick' in b) prefs.quick = (Array.isArray(b.quick) ? b.quick : []).map(String).filter(x => /^[a-zA-Z]{2,30}(:[A-Za-z0-9_-]{0,40})?$/.test(x)).slice(0, 8);
  if ('clearResetNote' in b) await db.prepare('UPDATE dw_users SET reset_note = 0 WHERE id = ?').bind(me.id).run();
  const prior=snapshot(me.prefs);
  if(JSON.stringify(prior)!==JSON.stringify(snapshot(prefs))) {
    const fields=visual.filter(k=>JSON.stringify(prior[k])!==JSON.stringify(prefs[k]));
    prefs.lookHistory=[{at:Date.now(),fields,values:prior},...(me.prefs.lookHistory||[])].slice(0,6);
  }
  let name = me.name; if ('name' in b) { name = line(b.name, 40); if (!name) return err('Add your name.'); }
  await db.prepare('UPDATE dw_users SET name = ?, prefs = ?, updated = ? WHERE id = ?').bind(name, JSON.stringify(prefs), Date.now(), me.id).run();
  if ('portrait' in b) await db.prepare("INSERT INTO dw_changes (kind, at) VALUES ('portrait', ?)").bind(Date.now()).run();
  if ('sleep' in b || 'buffers' in b) await db.prepare('INSERT INTO dw_changes (kind, at) VALUES (?, ?)').bind('sleep', Date.now()).run();
  return json({ ok: true, prefs, name });
}
// How many restaurants a voting round may hold: shared by both of you, 10 to 500 in steps of 10 (default 30).
export const ROUND_CAP = 30;
export function roundCap(v) { const n = Number(v?.n); return { n: Number.isInteger(n) && n >= 10 && n <= 500 && n % 10 === 0 ? n : ROUND_CAP, by: typeof v?.by === 'string' ? v.by : '', at: Number(v?.at) || 0 }; }
export async function saveHousehold(env, me, b) {
  const db = env.ARCADE, ops = [];
  const put = (k, v) => ops.push(db.prepare('INSERT INTO dw_household (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v').bind(k, v));
  if ('name' in b) put('name', line(b.name, 60));
  if ('anniversary' in b) { const a = String(b.anniversary || ''); if (a && (!/^\d{4}-\d{2}-\d{2}$/.test(a) || isNaN(Date.parse(a)) || a > new Date().toISOString().slice(0, 10))) return err('Pick a past date for your anniversary.'); put('anniversary', a); }
  if ('timezone' in b) { const z = String(b.timezone || ''); try { new Intl.DateTimeFormat('en-US', { timeZone: z }); } catch { return err('Unknown time zone.'); } put('timezone', z); }
  if ('roundCap' in b) { const n = Number(b.roundCap); if (!Number.isInteger(n) || n < 10 || n > 500 || n % 10) return err('Pick 10 to 500, in steps of 10.'); put('roundCap', JSON.stringify({ n, by: me.id, at: Date.now() })); }
  if (!ops.length) return err('Nothing to save.');
  put('updated', String(Date.now()));
  await db.batch(ops);
  return json({ ok: true, household: await household(db) });
}
export async function changePassword(env, request, me, b) {
  const db = env.ARCADE; const tr = await throttle(env, request); if (tr.blocked) return tooMany();
  const u = await db.prepare('SELECT pw FROM dw_users WHERE id = ?').bind(me.id).first();
  if (!(await checkPassword(String(b.current || ''), u.pw))) { await tr.fail(); return err('Your current password isn’t right.', 401); }
  const p = passwordProblem(b.password); if (p) return err(p);
  const now = Date.now();
  await db.batch([db.prepare('UPDATE dw_users SET pw = ?, pw_at = ?, updated = ? WHERE id = ?').bind(await hashPassword(b.password), now, now, me.id), db.prepare('DELETE FROM dw_sessions WHERE user_id = ? AND h != ?').bind(me.id, me.session)]);
  await tr.clear();
  return json({ ok: true });
}
export async function sessions(env, me) {
  const rows = (await env.ARCADE.prepare('SELECT h, label, created, seen FROM dw_sessions WHERE user_id = ? AND expires > ? ORDER BY seen DESC').bind(me.id, Date.now()).all()).results;
  return json({ sessions: rows.map(r => ({ id: r.h.slice(0, 16), label: r.label, created: r.created, seen: r.seen, current: r.h === me.session })) });
}
export async function endSession(env, me, b) {
  const db = env.ARCADE;
  if (b.all) await db.prepare('DELETE FROM dw_sessions WHERE user_id = ? AND h != ?').bind(me.id, me.session).run();
  else if (/^[0-9a-f]{16}$/.test(String(b.id || ''))) await db.prepare("DELETE FROM dw_sessions WHERE user_id = ? AND substr(h, 1, 16) = ? AND h != ?").bind(me.id, b.id, me.session).run();
  else return err('Bad request.');
  return json({ ok: true });
}

// ---------- passkeys (Face ID / Touch ID) ----------
const ALGS = { '-7': { imp: { name: 'ECDSA', namedCurve: 'P-256' }, ver: { name: 'ECDSA', hash: 'SHA-256' }, der: true }, '-257': { imp: { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, ver: { name: 'RSASSA-PKCS1-v1_5' } }, '-8': { imp: { name: 'Ed25519' }, ver: { name: 'Ed25519' } } };
function derToRaw(der) {
  let i = 2; if (der[1] & 0x80) i += der[1] & 0x7f;
  const part = () => { i++; const len = der[i++]; let v = der.slice(i, i + len); i += len; while (v.length > 32 && v[0] === 0) v = v.slice(1); const out = new Uint8Array(32); out.set(v, 32 - v.length); return out; };
  const r = part(), s = part(); const raw = new Uint8Array(64); raw.set(r); raw.set(s, 32); return raw;
}
const originOk = (origin, rpId) => { try { const u = new URL(origin); return (u.protocol === 'https:' || u.hostname === 'localhost') && (u.hostname === rpId || u.hostname.endsWith(`.${rpId}`)); } catch { return false; } };
async function newChallenge(db, kind, userId = '') {
  const ch = token(), now = Date.now();
  await db.prepare('DELETE FROM dw_challenges WHERE exp < ?').bind(now).run();
  if ((await db.prepare('SELECT COUNT(*) AS n FROM dw_challenges').first()).n >= 50) throw Object.assign(new Error('busy'), { busy: true });  // stops anyone filling the table
  await db.prepare('INSERT INTO dw_challenges (ch, kind, user_id, exp) VALUES (?, ?, ?, ?)').bind(ch, kind, userId, now + 300000).run();
  return ch;
}
async function useChallenge(db, ch, kind, userId = '') {
  const r = await db.prepare('DELETE FROM dw_challenges WHERE ch = ? AND kind = ? AND user_id = ? AND exp > ? RETURNING ch').bind(String(ch || ''), kind, userId, Date.now()).first();
  return !!r;
}
async function checkCommon(env, request, kind, userId, clientB64, authB64, wantType) {
  let client, auth; try { client = unb64u(clientB64); auth = unb64u(authB64); } catch { return { error: 'Bad passkey response.' }; }
  let cd; try { cd = JSON.parse(new TextDecoder().decode(client)); } catch { return { error: 'Bad passkey response.' }; }
  const rpId = rpIdFor(request);
  if (cd.type !== wantType) return { error: 'Bad passkey response.' };
  if (!originOk(cd.origin, rpId) || cd.origin !== request.headers.get('Origin')) return { error: 'That passkey response came from somewhere else.' };
  if (!(await useChallenge(env.ARCADE, cd.challenge, kind, userId))) return { error: 'That took too long. Try again.' };
  if (auth.length < 37 || !same(auth.slice(0, 32), await sha256(rpId))) return { error: 'That passkey is for a different site.' };
  const flags = auth[32];
  if (!(flags & 0x01) || !(flags & 0x04)) return { error: 'Your phone needs to confirm it’s you (Face ID, fingerprint or passcode).' };
  return { client, auth, flags, count: new DataView(auth.buffer, auth.byteOffset + 33, 4).getUint32(0) };
}
export async function passkeyOptions(env, request, me) {
  const db = env.ARCADE, keys = (await db.prepare('SELECT id FROM dw_passkeys WHERE user_id = ?').bind(me.id).all()).results;
  if (keys.length >= MAX_PASSKEYS) return err(`That’s ${MAX_PASSKEYS} passkeys already. Remove one first.`);
  let ch; try { ch = await newChallenge(db, 'reg', me.id); } catch { return err('Too many tries at once. Try again in a few minutes.', 429); }
  return json({ challenge: ch, rp: { id: rpIdFor(request), name: 'DayWeaver' }, user: { id: b64u(enc(me.id)), name: me.email, displayName: `${me.name} (DayWeaver)` },
    pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -8 }, { type: 'public-key', alg: -257 }], authenticatorSelection: { residentKey: 'required', userVerification: 'required' }, attestation: 'none', timeout: 120000,
    excludeCredentials: keys.map(k => ({ type: 'public-key', id: k.id })) });
}
export async function passkeyAdd(env, request, me, b) {
  const c = await checkCommon(env, request, 'reg', me.id, b?.clientDataJSON, b?.authenticatorData, 'webauthn.create'); if (c.error) return err(c.error);
  if (!(c.flags & 0x40) || c.auth.length < 55) return err('Bad passkey response.');
  const idLen = (c.auth[53] << 8) | c.auth[54], credId = c.auth.slice(55, 55 + idLen);
  if (!idLen || idLen > 1023 || b64u(credId) !== b?.id) return err('Bad passkey response.');
  const alg = String(Number(b?.alg)), A = ALGS[alg]; if (!A) return err('This device uses a kind of passkey DayWeaver doesn’t support yet.');
  try { await crypto.subtle.importKey('spki', unb64u(b.publicKey), A.imp, false, ['verify']); } catch { return err('Bad passkey response.'); }
  const db = env.ARCADE;
  if (await db.prepare('SELECT 1 FROM dw_passkeys WHERE id = ?').bind(b.id).first()) return err('That passkey is already added.');
  await db.prepare('INSERT INTO dw_passkeys (id, user_id, pk, alg, name, created, count) VALUES (?, ?, ?, ?, ?, ?, ?)').bind(b.id, me.id, b.publicKey, Number(alg), line(b?.name, 40) || deviceLabel(request), Date.now(), c.count).run();
  return json({ ok: true });
}
export async function passkeyList(env, me) {
  return json({ passkeys: (await env.ARCADE.prepare('SELECT id, name, created, last FROM dw_passkeys WHERE user_id = ? ORDER BY created').bind(me.id).all()).results });
}
export async function passkeyRemove(env, me, b) { await env.ARCADE.prepare('DELETE FROM dw_passkeys WHERE id = ? AND user_id = ?').bind(String(b?.id || ''), me.id).run(); return json({ ok: true }); }
export async function passkeyLoginOptions(env, request) {
  const db = env.ARCADE; await dwTables(db);
  if (!sameOrigin(request)) return err('Not allowed.', 403);
  const tr = await throttle(env, request); if (tr.blocked) return tooMany();
  let ch; try { ch = await newChallenge(db, 'login'); } catch { return err('Too many sign-ins at once. Try again in a few minutes.', 429); }
  return json({ challenge: ch, rpId: rpIdFor(request), timeout: 120000, userVerification: 'required' });
}
export async function passkeyLogin(env, request) {
  const db = env.ARCADE; await dwTables(db);
  if (!sameOrigin(request)) return err('Not allowed.', 403);
  const tr = await throttle(env, request); if (tr.blocked) return tooMany();
  const b = await readBody(request); if (!b) return err('Bad request.');
  const k = await db.prepare('SELECT * FROM dw_passkeys WHERE id = ?').bind(String(b.id || '')).first();
  if (!k) { await tr.fail(); return err('That passkey isn’t one of DayWeaver’s. Use your password.', 401); }
  const c = await checkCommon(env, request, 'login', '', b.clientDataJSON, b.authenticatorData, 'webauthn.get');
  if (c.error) { await tr.fail(); return err(c.error, 401); }
  let ok = false;
  try {
    const A = ALGS[String(k.alg)], key = await crypto.subtle.importKey('spki', unb64u(k.pk), A.imp, false, ['verify']);
    const data = new Uint8Array(c.auth.length + 32); data.set(c.auth); data.set(await sha256(c.client), c.auth.length);
    let sig = unb64u(b.signature); if (A.der) sig = derToRaw(sig);
    ok = await crypto.subtle.verify(A.ver, key, sig, data);
  } catch { ok = false; }
  if (!ok) { await tr.fail(); return err('That passkey didn’t check out. Use your password.', 401); }
  if (c.count && k.count && c.count <= k.count) { await tr.fail(); return err('That passkey looks copied, so it was refused. Use your password and remove it.', 401); }
  await db.prepare('UPDATE dw_passkeys SET count = ?, last = ? WHERE id = ?').bind(c.count, Date.now(), k.id).run();
  await tr.clear();
  return json({ ok: true }, 200, { 'Set-Cookie': await startSession(env, request, k.user_id) });
}
