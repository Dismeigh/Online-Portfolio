// Passkey sign-in, with a software "authenticator" standing in for Face ID / a fingerprint reader.
// Checks the happy path and the attacks it must refuse: replayed sign-ins, forged signatures, other websites,
// copied passkeys (use count going backwards) and missing device verification.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { site } from './helpers.mjs';
let S, A;
before(async () => { S = await site(); A = await S.admin(); });
after(() => S.close());
const b64u = b => Buffer.from(b).toString('base64url');
const keys = crypto.generateKeyPairSync('ec', { namedCurve: 'P-256' });
const credId = crypto.randomBytes(16);
const rpHash = () => crypto.createHash('sha256').update('localhost').digest();
const authData = (flags, count, attested) => {
  const c = Buffer.alloc(4); c.writeUInt32BE(count);
  const parts = [rpHash(), Buffer.from([flags]), c];
  if (attested) { const len = Buffer.alloc(2); len.writeUInt16BE(credId.length); parts.push(Buffer.alloc(16), len, credId, Buffer.from([0xa0])); }
  return Buffer.concat(parts);
};
const clientData = (type, challenge, origin) => Buffer.from(JSON.stringify({ type, challenge, origin, crossOrigin: false }));
const post = (who, body, origin) => who.post('/api/admin/passkey', body, origin ? { Origin: origin } : {});

test('add a passkey while signed in', async () => {
  const o = await A.post('/api/admin/passkey', { action: 'registerOptions' });
  assert.equal(o.status, 200); assert.equal(o.json.rp.id, 'localhost'); assert.equal(o.json.authenticatorSelection.userVerification, 'required');
  const r = await A.post('/api/admin/passkey', { action: 'register', id: b64u(credId), clientDataJSON: b64u(clientData('webauthn.create', o.json.challenge, S.url)),
    authenticatorData: b64u(authData(0x45, 0, true)), publicKey: b64u(keys.publicKey.export({ type: 'spki', format: 'der' })), alg: -7, name: 'Test key' });
  assert.equal(r.status, 200, r.text); assert.equal(r.json.passkeys.length, 1);
});
test('cannot add a passkey when signed out', async () => {
  assert.equal((await S.visitor().post('/api/admin/passkey', { action: 'registerOptions' })).status, 401);
});

let count = 0;
async function signIn(v, { origin = S.url, flags = 0x05, cnt = ++count, tamper = false, reuse = null } = {}) {
  const o = reuse || (await post(v, { action: 'loginOptions' })).json;
  const ad = authData(flags, cnt), cd = clientData('webauthn.get', o.challenge, origin);
  let sig = crypto.sign('sha256', Buffer.concat([ad, crypto.createHash('sha256').update(cd).digest()]), keys.privateKey);
  if (tamper) sig = crypto.sign('sha256', Buffer.from('something else'), keys.privateKey);
  const r = await post(v, { action: 'login', id: b64u(credId), clientDataJSON: b64u(cd), authenticatorData: b64u(ad), signature: b64u(sig) }, origin === S.url ? null : origin);
  return { r, o };
}
test('signs in with a good passkey and gets a session', async () => {
  const { r } = await signIn(S.visitor(60));
  assert.equal(r.status, 200, r.text); assert.match(r.headers.get('set-cookie') || '', /dm_admin=/);
});
test('refuses a replayed sign-in (each challenge works once)', async () => {
  const v = S.visitor(61), first = await signIn(v); assert.equal(first.r.status, 200);
  const again = await signIn(v, { reuse: first.o }); assert.equal(again.r.status, 401);
});
test('refuses a forged signature', async () => assert.equal((await signIn(S.visitor(62), { tamper: true })).r.status, 401));
test('refuses a sign-in made for another website', async () => assert.equal((await signIn(S.visitor(63), { origin: 'https://evil.example' })).r.status, 403));
test('refuses a copied passkey (use count going backwards)', async () => assert.equal((await signIn(S.visitor(64), { cnt: 1 })).r.status, 401));
test('refuses when the device did not verify the person (no Face ID / PIN)', async () => assert.equal((await signIn(S.visitor(65), { flags: 0x01 })).r.status, 401));
test('removing the passkey stops it working', async () => {
  const list = (await A.get('/api/admin/passkey')).json.passkeys;
  await A.post('/api/admin/passkey', { action: 'remove', id: list[0].id });
  assert.equal((await post(S.visitor(66), { action: 'loginOptions' })).status, 404);
});
