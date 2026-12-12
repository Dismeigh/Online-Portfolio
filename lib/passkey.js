// Passkeys for the dashboard: sign in with Face ID, Touch ID, a fingerprint, Windows Hello or a security key instead
// of the password + 6-digit code. Standard WebAuthn. A passkey needs the device's own lock (user verification), so it
// counts as both steps on its own. The password + code (and backup codes) keep working as the fallback.
//
// Stored: each passkey's public key, ID, name and use count, encrypted with the dashboard password (like the
// authenticator key). So changing DASHBOARD_PASSWORD resets passkeys too: "change the password" stays the one
// button that locks everyone out. The private keys never leave the devices.
import { noStore, seal, unseal, sessionCookie, noteDevice, throttle, adminTables, getSetting, putSetting, tooMany, notSetUp, configured, twoStepOf } from './admin.js';
import { logAdmin } from './stats.js';
import { sameOrigin } from './arcade.js';

const MAX_KEYS = 10, CH_MINUTES = 5;
const b64u = buf => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64u = s => { s = String(s || '').replace(/-/g, '+').replace(/_/g, '/'); const bin = atob(s + '='.repeat((4 - (s.length % 4)) % 4)); return Uint8Array.from(bin, c => c.charCodeAt(0)); };
const sha256 = async data => new Uint8Array(await crypto.subtle.digest('SHA-256', typeof data === 'string' ? new TextEncoder().encode(data) : data));
const same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
const line = (v, max) => String(v ?? '').replace(/[\u0000-\u001f\u007f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);

// The passkey belongs to the main domain, so it works on both www.denizen-dismeigh.com and denizen-dismeigh.com
export function rpIdFor(request) {
  const host = new URL(request.url).hostname;
  return host === 'denizen-dismeigh.com' || host.endsWith('.denizen-dismeigh.com') ? 'denizen-dismeigh.com' : host;
}
const originOk = (origin, rpId) => { try { const u = new URL(origin); return (u.protocol === 'https:' || u.hostname === 'localhost') && (u.hostname === rpId || u.hostname.endsWith(`.${rpId}`)); } catch { return false; } };

async function store(env) { const v = await unseal(env, await getSetting(env.ARCADE, 'admin_passkeys')); return v && Array.isArray(v.keys) ? v : { user: b64u(crypto.getRandomValues(new Uint8Array(16))), keys: [] }; }
const save = async (env, v) => putSetting(env.ARCADE, 'admin_passkeys', await seal(env, v));
export async function passkeyList(env) { return (await store(env)).keys.map(k => ({ id: k.id, name: k.name, created: k.created, last: k.last || null })); }

// One-time challenges (5 minutes), kept encrypted; at most 5 waiting at once
async function newChallenge(env, kind) {
  const ch = b64u(crypto.getRandomValues(new Uint8Array(32))), now = Date.now();
  let list = (await unseal(env, await getSetting(env.ARCADE, 'admin_pk_challenges'))) || [];
  list = [...list.filter(c => c.exp > now), { ch, kind, exp: now + CH_MINUTES * 60000 }].slice(-5);
  await putSetting(env.ARCADE, 'admin_pk_challenges', await seal(env, list));
  return ch;
}
async function useChallenge(env, ch, kind) {
  const now = Date.now(), list = ((await unseal(env, await getSetting(env.ARCADE, 'admin_pk_challenges'))) || []).filter(c => c.exp > now);
  const hit = list.find(c => c.ch === ch && c.kind === kind);
  await putSetting(env.ARCADE, 'admin_pk_challenges', await seal(env, list.filter(c => c !== hit)));
  return !!hit;
}

// Checks the browser's signed "client data" and the authenticator data: right challenge, right site, device lock used
async function checkCommon(env, request, kind, clientB64, authB64, wantType) {
  const client = unb64u(clientB64), auth = unb64u(authB64);
  let cd; try { cd = JSON.parse(new TextDecoder().decode(client)); } catch { return { error: 'Bad passkey response.' }; }
  const rpId = rpIdFor(request);
  if (cd.type !== wantType) return { error: 'Bad passkey response.' };
  if (!originOk(cd.origin, rpId) || cd.origin !== request.headers.get('Origin')) return { error: 'That passkey response came from somewhere else.' };
  if (!(await useChallenge(env, cd.challenge, kind))) return { error: 'That took too long. Try again.' };
  if (auth.length < 37 || !same(auth.slice(0, 32), await sha256(rpId))) return { error: 'That passkey is for a different site.' };
  const flags = auth[32];
  if (!(flags & 0x01) || !(flags & 0x04)) return { error: 'Your device needs to confirm it’s you (Face ID, fingerprint or PIN).' };
  const count = new DataView(auth.buffer, auth.byteOffset + 33, 4).getUint32(0);
  return { client, auth, flags, count };
}

const ALGS = { '-7': { imp: { name: 'ECDSA', namedCurve: 'P-256' }, ver: { name: 'ECDSA', hash: 'SHA-256' }, der: true }, '-257': { imp: { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, ver: { name: 'RSASSA-PKCS1-v1_5' } }, '-8': { imp: { name: 'Ed25519' }, ver: { name: 'Ed25519' } } };
// ECDSA signatures arrive in DER; Web Crypto wants raw r||s (32 bytes each)
function derToRaw(der) {
  let i = 2; if (der[1] & 0x80) i += der[1] & 0x7f;
  const part = () => { i++; const len = der[i++]; let v = der.slice(i, i + len); i += len; while (v.length > 32 && v[0] === 0) v = v.slice(1); const out = new Uint8Array(32); out.set(v, 32 - v.length); return out; };
  const r = part(), s = part(); const raw = new Uint8Array(64); raw.set(r); raw.set(s, 32); return raw;
}

// ---------- Adding a passkey (signed in) ----------
export async function registerOptions(env, request) {
  const v = await store(env);
  if (v.keys.length >= MAX_KEYS) return { error: `That’s ${MAX_KEYS} passkeys already. Remove one first.` };
  await save(env, v);  // keeps the user handle stable
  return {
    challenge: await newChallenge(env, 'reg'), rp: { id: rpIdFor(request), name: 'Dismeigh dashboard' },
    user: { id: v.user, name: 'Dismeigh', displayName: 'Dismeigh (dashboard)' },
    pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -8 }, { type: 'public-key', alg: -257 }],
    authenticatorSelection: { residentKey: 'preferred', userVerification: 'required' }, attestation: 'none', timeout: 120000,
    excludeCredentials: v.keys.map(k => ({ type: 'public-key', id: k.id })),
  };
}
export async function register(env, request, b) {
  const c = await checkCommon(env, request, 'reg', b?.clientDataJSON, b?.authenticatorData, 'webauthn.create');
  if (c.error) return c;
  if (!(c.flags & 0x40) || c.auth.length < 55) return { error: 'Bad passkey response.' };
  const idLen = (c.auth[53] << 8) | c.auth[54], credId = c.auth.slice(55, 55 + idLen);
  if (!idLen || idLen > 1023 || b64u(credId) !== b?.id) return { error: 'Bad passkey response.' };
  const alg = String(Number(b?.alg)), A = ALGS[alg];
  if (!A) return { error: 'This device uses a kind of passkey the dashboard doesn’t support yet.' };
  try { await crypto.subtle.importKey('spki', unb64u(b.publicKey), A.imp, false, ['verify']); } catch { return { error: 'Bad passkey response.' }; }
  const v = await store(env);
  if (v.keys.some(k => k.id === b.id)) return { error: 'That passkey is already added.' };
  if (v.keys.length >= MAX_KEYS) return { error: 'Too many passkeys.' };
  v.keys.push({ id: b.id, pk: b.publicKey, alg: Number(alg), name: line(b?.name, 40) || 'Passkey', created: Date.now(), count: c.count });
  await save(env, v);
  await logAdmin(env.ARCADE, request, 'Passkey added');
  return { ok: true, name: v.keys.at(-1).name };
}
export async function removePasskey(env, request, id) {
  const v = await store(env), before = v.keys.length;
  v.keys = v.keys.filter(k => k.id !== String(id)); await save(env, v);
  if (v.keys.length < before) await logAdmin(env.ARCADE, request, 'Passkey removed');
  return { ok: true };
}
export async function renamePasskey(env, id, name) {
  const v = await store(env), k = v.keys.find(x => x.id === String(id)); if (k) { k.name = line(name, 40) || k.name; await save(env, v); }
  return { ok: true };
}

// ---------- Signing in with a passkey (not signed in) ----------
// Checks a passkey answer (signature over the challenge) for sign-in or for re-verification. { error, why } or { v, k, c }.
async function checkAssertion(env, request, b, kind) {
  const v = await store(env), k = v.keys.find(x => x.id === String(b?.id || ''));
  if (!k || !(await twoStepOf(env))) return { error: 'That passkey isn\u2019t one of this dashboard\u2019s. Use your password instead.', why: 'Passkey not recognized' };
  const c = await checkCommon(env, request, kind, b?.clientDataJSON, b?.authenticatorData, 'webauthn.get');
  if (c.error) return { error: c.error, why: 'Passkey check failed' };
  const A = ALGS[String(k.alg)];
  let ok = false;
  try {
    const key = await crypto.subtle.importKey('spki', unb64u(k.pk), A.imp, false, ['verify']);
    const data = new Uint8Array(c.auth.length + 32); data.set(c.auth); data.set(await sha256(c.client), c.auth.length);
    let sig = unb64u(b.signature); if (A.der) sig = derToRaw(sig);
    ok = await crypto.subtle.verify(A.ver, key, sig, data);
  } catch { ok = false; }
  if (!ok) return { error: 'That passkey didn\u2019t check out. Try again or use your password.', why: 'Passkey signature wrong' };
  // A copied (cloned) passkey shows up as a use count that goes backwards
  if (c.count && k.count && c.count <= k.count) return { error: 'That passkey looks copied, so it was refused. Use your password and remove it.', why: 'Passkey count went backwards' };
  return { v, k, c };
}
// Re-verification before risky changes (lib/admin.js): same passkeys, its own one-time challenge
export async function stepUpOptions(env, request) {
  const v = await store(env);
  if (!v.keys.length) return { passkeys: false };
  return { passkeys: true, challenge: await newChallenge(env, 'stepup'), rpId: rpIdFor(request), timeout: 120000, userVerification: 'required', allowCredentials: v.keys.map(k => ({ type: 'public-key', id: k.id })) };
}
export async function stepUpWithPasskey(env, request, b) {
  const r = await checkAssertion(env, request, b, 'stepup');
  if (r.error) return r;
  r.k.count = r.c.count; r.k.last = Date.now(); await save(env, r.v);
  return { ok: true, passkey: r.k.name };
}
export async function loginOptions(env, request) {
  if (!configured(env)) return notSetUp();
  if (!sameOrigin(request)) return noStore({ error: 'Not allowed.' }, 403);
  await adminTables(env.ARCADE);
  const t = await throttle(env.ARCADE, request); if (t.blocked) return tooMany();
  const v = await store(env);
  if (!v.keys.length || !(await twoStepOf(env))) return noStore({ error: 'No passkeys are set up yet. Sign in with your password, then add one in Security & backups.' }, 404);
  return noStore({ challenge: await newChallenge(env, 'login'), rpId: rpIdFor(request), timeout: 120000, userVerification: 'required', allowCredentials: v.keys.map(k => ({ type: 'public-key', id: k.id })) });
}
export async function loginWithPasskey(env, request) {
  if (!configured(env)) return notSetUp();
  if (!sameOrigin(request)) return noStore({ error: 'Not allowed.' }, 403);
  const db = env.ARCADE; await adminTables(db);
  const t = await throttle(db, request);
  if (t.blocked) { await logAdmin(db, request, 'Blocked: too many tries'); return tooMany(); }
  const b = await request.json().catch(() => ({}));
  const fail = async (msg, why) => { await t.fail(); await logAdmin(db, request, why); return noStore({ error: msg }, 401); };
  const r = await checkAssertion(env, request, b, 'login');
  if (r.error) return fail(r.error, r.why);
  const { v, k, c } = r;
  k.count = c.count; k.last = Date.now(); await save(env, v);
  await t.clear();
  await logAdmin(db, request, `Logged in with a passkey (${k.name})`);
  const dev = await noteDevice(env, request, b.device);
  if (dev.isNew) await logAdmin(db, request, 'New device');
  return noStore({ ok: true, passkey: k.name, newDevice: dev.isNew, deviceLabel: dev.label, devicePlace: dev.place }, 200, { 'Set-Cookie': await sessionCookie(env) });
}
