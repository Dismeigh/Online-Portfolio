// DayWeave (/dayweave/, lib/dayweave.js): two members at most, invite-only, its own sessions, nothing shared with the
// dashboard's sign-in. Tries what an outsider or the other member would: no invite, reused invites, a third member,
// guessing passwords, another site, editing the partner's profile, and the dashboard cookie on DayWeave (and back).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { site } from './helpers.mjs';
let S, A;
before(async () => { S = await site(); A = await S.admin(); });
after(() => S.close());

const cookieFrom = r => (r.headers.getSetCookie?.() || []).map(c => c.split(';')[0]).filter(c => c.startsWith('dw_session=') && !c.endsWith('=')).join('; ');
const tokenOf = path => path.split('=')[1];
const member = (n, cookie) => { const v = S.visitor(n); return { get: p => v.get(p, { Cookie: cookie }), post: (p, b) => v.post(p, b, { Cookie: cookie }) }; };
let him, her, himCookie, herCookie;

test('invites: dashboard only, need a fresh Face ID / code, single use', async () => {
  assert.equal((await S.visitor().post('/api/admin/dayweave', { action: 'invite' })).status, 401);
  const keep = S.env.STEPUP_LOGIN_GRACE; S.env.STEPUP_LOGIN_GRACE = 0;
  try { const r = await A.post('/api/admin/dayweave', { action: 'invite' }); assert.equal(r.status, 403); assert.equal(r.json.stepUp, true); }
  finally { S.env.STEPUP_LOGIN_GRACE = keep; }
  const inv = await A.post('/api/admin/dayweave', { action: 'invite' });
  assert.equal(inv.status, 200); assert.match(inv.json.path, /^\/dayweave\/#invite=[A-Za-z0-9_-]{40,}$/);
  // stored only as a hash
  const raw = (await S.rawDb.prepare('SELECT h FROM dw_invites').all()).results.map(r => r.h);
  assert.ok(!raw.includes(tokenOf(inv.json.path)));
  const v = S.visitor(31);
  assert.equal((await v.post('/api/dw/join', { token: 'x'.repeat(43), name: 'X', email: 'x@example.com', password: 'long enough pw' })).status, 404);
  assert.equal((await v.post('/api/dw/join', { token: tokenOf(inv.json.path), name: 'Him', email: 'him@example.com', password: 'short' })).status, 400);
  const j = await v.post('/api/dw/join', { token: tokenOf(inv.json.path), name: 'Him', email: 'Him@Example.com', password: 'a long test password' });
  assert.equal(j.status, 200, j.text);
  himCookie = cookieFrom(j); assert.ok(himCookie);
  const sc = j.headers.getSetCookie().find(c => c.startsWith('dw_session='));
  assert.match(sc, /HttpOnly/); assert.match(sc, /Secure/); assert.match(sc, /SameSite=Strict/); assert.match(sc, /Path=\/api\/dw/);
  assert.equal((await S.visitor(32).post('/api/dw/join', { token: tokenOf(inv.json.path), name: 'Again', email: 'again@example.com', password: 'a long test password' })).status, 404, 'invite reused');
  him = member(31, himCookie);
});

test('two members at most, enforced on the server', async () => {
  const i2 = await A.post('/api/admin/dayweave', { action: 'invite' });
  const r = await S.visitor(33).post('/api/dw/join', { token: tokenOf(i2.json.path), name: 'Her', email: 'her@example.com', password: 'another long password' });
  assert.equal(r.status, 200); herCookie = cookieFrom(r); her = member(33, herCookie);
  assert.equal((await A.post('/api/admin/dayweave', { action: 'invite' })).status, 400, 'no third invite');
  // even with a leftover invite row, the insert refuses a third person
  const t = 'Z'.repeat(43), h = [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)))].map(b => b.toString(16).padStart(2, '0')).join('');
  await S.rawDb.prepare("INSERT INTO dw_invites (h, kind, user_id, created, expires) VALUES (?, 'join', '', ?, ?)").bind(h, Date.now(), Date.now() + 3600000).run();
  assert.equal((await S.visitor(34).post('/api/dw/join', { token: t, name: 'Third', email: 'third@example.com', password: 'yet another long one' })).status, 409);
  assert.equal((await S.rawDb.prepare('SELECT COUNT(*) AS n FROM dw_users').first()).n, 2);
});

test('signed out sees nothing; the dashboard cookie is not a DayWeave sign-in (and the other way round)', async () => {
  for (const p of ['/api/dw/me', '/api/dw/sessions', '/api/dw/passkeys']) assert.equal((await S.visitor(40).get(p)).status, 401, p);
  assert.equal((await S.visitor(41).get('/api/dw/me', { Cookie: A.cookie() })).status, 401);
  assert.equal((await S.visitor(41).get('/api/admin/notes', { Cookie: himCookie })).status, 401);
  assert.equal((await S.visitor(41).get('/api/admin/dayweave', { Cookie: himCookie })).status, 401);
});

test('me: own profile, partner shows only name and colors', async () => {
  const r = await him.get('/api/dw/me');
  assert.equal(r.status, 200);
  assert.equal(r.json.me.email, 'him@example.com');
  assert.deepEqual(Object.keys(r.json.partner).sort(), ['accent', 'id', 'name', 'workColor']);
  assert.ok(!/pw|pbkdf2|her@example/.test(r.text), 'no partner email or any password hash');
});

test('profile: only your own, validated; theme never changes the work color', async () => {
  assert.equal((await him.post('/api/dw/profile', { workColor: '#12AB34' })).status, 200);
  assert.equal((await him.post('/api/dw/profile', { theme: 'evening', mode: 'light' })).status, 200);
  const me = (await him.get('/api/dw/me')).json.me;
  assert.equal(me.prefs.workColor, '#12AB34'); assert.equal(me.prefs.theme, 'evening');
  for (const b of [{ workColor: 'red' }, { theme: 'hacker' }, { mode: 'x' }, { name: '' }]) assert.equal((await him.post('/api/dw/profile', b)).status, 400, JSON.stringify(b));
  // there is no way to name the other person: a user id in the body is ignored
  const herId = (await her.get('/api/dw/me')).json.me.id;
  await him.post('/api/dw/profile', { id: herId, user_id: herId, name: 'Changed by him' });
  assert.notEqual((await her.get('/api/dw/me')).json.me.name, 'Changed by him');
  assert.equal((await him.post('/api/dw/profile', { name: '<b>Him</b>' })).json.name, ' b Him /b '.trim().replace(/\s+/g, ' '));
});

test('household: shared, validated', async () => {
  assert.equal((await her.post('/api/dw/household', { name: 'Our place', anniversary: '2024-05-04', timezone: 'America/New_York' })).status, 200);
  assert.equal((await him.get('/api/dw/me')).json.household.anniversary, '2024-05-04');
  for (const b of [{ anniversary: '2999-01-01' }, { anniversary: 'soon' }, { timezone: 'Mars/Base' }]) assert.equal((await him.post('/api/dw/household', b)).status, 400);
});

test('another site cannot act, even with the cookie', async () => {
  const r = await fetch(S.url + '/api/dw/profile', { method: 'POST', headers: { Origin: 'https://evil.example', 'Content-Type': 'application/json', Cookie: himCookie, 'x-fake-ip': '203.0.113.31' }, body: JSON.stringify({ name: 'pwned' }) });
  assert.equal(r.status, 403);
  const s = await fetch(S.url + '/api/dw/signin', { method: 'POST', headers: { Origin: 'https://evil.example', 'Content-Type': 'application/json', 'x-fake-ip': '203.0.113.60' }, body: JSON.stringify({ email: 'him@example.com', password: 'a long test password' }) });
  assert.equal(s.status, 403);
});

test('sign in: same answer for wrong email and wrong password, then rate limited', async () => {
  const v = S.visitor(70);
  const a = await v.post('/api/dw/signin', { email: 'nobody@example.com', password: 'whatever whatever' });
  const b = await v.post('/api/dw/signin', { email: 'him@example.com', password: 'wrong password here' });
  assert.equal(a.status, 401); assert.equal(b.status, 401); assert.equal(a.json.error, b.json.error);
  for (let i = 0; i < 3; i++) await v.post('/api/dw/signin', { email: 'him@example.com', password: 'nope nope nope' });
  assert.equal((await v.post('/api/dw/signin', { email: 'him@example.com', password: 'a long test password' })).status, 429);
  const ok = await S.visitor(71).post('/api/dw/signin', { email: 'HIM@example.com ', password: 'a long test password' });
  assert.equal(ok.status, 200); assert.ok(cookieFrom(ok));
});

test('sessions: listed, ended, sign-out really ends it', async () => {
  const extra = cookieFrom(await S.visitor(72).post('/api/dw/signin', { email: 'him@example.com', password: 'a long test password' }));
  const list = (await him.get('/api/dw/sessions')).json.sessions;
  assert.ok(list.length >= 2 && list.filter(s => s.current).length === 1);
  const other = list.find(s => !s.current);
  assert.equal((await him.post('/api/dw/end-session', { id: other.id })).status, 200);
  const x = member(72, extra);
  await him.post('/api/dw/end-session', { all: true });
  assert.equal((await x.get('/api/dw/me')).status, 401);
  assert.equal((await him.get('/api/dw/me')).status, 200, 'the current one stays');
  // stored hashed only
  assert.ok(!(await S.rawDb.prepare('SELECT h FROM dw_sessions').all()).results.some(r => himCookie.includes(r.h)));
  const out = cookieFrom(await S.visitor(73).post('/api/dw/signin', { email: 'him@example.com', password: 'a long test password' }));
  const o = member(73, out); await o.post('/api/dw/signout', {});
  assert.equal((await o.get('/api/dw/me')).status, 401);
});

test('password change needs the current one and signs out other devices', async () => {
  assert.equal((await her.post('/api/dw/password', { current: 'wrong', password: 'a brand new password' })).status, 401);
  const other = member(74, cookieFrom(await S.visitor(74).post('/api/dw/signin', { email: 'her@example.com', password: 'another long password' })));
  assert.equal((await her.post('/api/dw/password', { current: 'another long password', password: 'a brand new password' })).status, 200);
  assert.equal((await other.get('/api/dw/me')).status, 401);
  assert.equal((await her.get('/api/dw/me')).status, 200);
});

test('reset links: dashboard-made, single use, sign out everywhere, leave a note', async () => {
  const herId = (await her.get('/api/dw/me')).json.me.id;
  const r = await A.post('/api/admin/dayweave', { action: 'reset', user: herId });
  assert.equal(r.status, 200); assert.match(r.json.path, /#reset=/);
  const t = tokenOf(r.json.path);
  assert.equal((await S.visitor(80).post('/api/dw/reset', { token: t, password: 'x' })).status, 400);
  const ok = await S.visitor(80).post('/api/dw/reset', { token: t, password: 'reset to this one' });
  assert.equal(ok.status, 200);
  assert.equal((await her.get('/api/dw/me')).status, 401, 'old sessions gone');
  her = member(80, cookieFrom(ok));
  assert.ok((await her.get('/api/dw/me')).json.me.resetNote > 0);
  assert.equal((await S.visitor(81).post('/api/dw/reset', { token: t, password: 'reset to this again' })).status, 404, 'single use');
});

test('passkeys: challenge is per person and one-time; junk is refused', async () => {
  const o = await him.post('/api/dw/passkey-new', {});
  assert.equal(o.status, 200); assert.ok(o.json.challenge); assert.equal(o.json.authenticatorSelection.userVerification, 'required');
  assert.equal((await him.post('/api/dw/passkey-add', { id: 'abc', clientDataJSON: 'e30', authenticatorData: 'AAAA' })).status, 400);
  assert.equal((await S.visitor(90).post('/api/dw/passkey-signin', { id: 'nope', clientDataJSON: 'e30', authenticatorData: 'AAAA', signature: 'AA' })).status, 401);
  assert.deepEqual((await him.get('/api/dw/passkeys')).json.passkeys, []);
});

test('the page: private headers, strict CSP, no inline handlers, not in the sitemap', async () => {
  const r = await S.visitor().get('/dayweave/');
  assert.equal(r.status, 200);
  assert.match(r.headers.get('x-robots-tag') || '', /noindex/);
  assert.equal(r.headers.get('referrer-policy'), 'no-referrer');
  assert.match(r.headers.get('content-security-policy') || '', /frame-ancestors 'none'/);
  assert.doesNotMatch(r.text, /\son[a-z]+\s*=/i);
  const js = fs.readFileSync(new URL('../dist/dayweave/weave.js', import.meta.url), 'utf8');
  assert.doesNotMatch(js, /\son[a-z]+=\\?["']/i, 'no inline event handlers in generated markup');
  assert.doesNotMatch((await S.visitor().get('/sitemap.xml')).text, /dayweave/);
  assert.equal((await S.visitor().get('/dayweave/manifest.webmanifest')).status, 200);
});

test('passkey sign-in challenges are capped so no one can fill the table', async () => {
  const v = S.visitor(95);
  let last;
  for (let i = 0; i < 55; i++) last = await v.post('/api/dw/passkey-options', {});
  assert.equal(last.status, 429);
  assert.ok((await S.rawDb.prepare('SELECT COUNT(*) AS n FROM dw_challenges').first()).n <= 50);
});
