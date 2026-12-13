// Shared test helpers: one local copy of the site per test file (scripts/devserver.mjs), plus small fetch wrappers.
import { startServer, PASSWORD } from '../scripts/devserver.mjs';
import crypto from 'node:crypto';
// 6-digit authenticator code for a base32 key (same math as an authenticator app)
export function totp(secret, t = Date.now()) {
  const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'; let bits = '';
  for (const c of secret.replace(/=+$/, '')) bits += A.indexOf(c).toString(2).padStart(5, '0');
  const key = Buffer.from(bits.match(/.{8}/g).map(b => parseInt(b, 2)));
  const msg = Buffer.alloc(8); msg.writeBigUInt64BE(BigInt(Math.floor(t / 30000)));
  const h = crypto.createHmac('sha1', key).update(msg).digest(), o = h[19] & 15;
  return String((h.readUInt32BE(o) & 0x7fffffff) % 1e6).padStart(6, '0');
}
export async function site() {
  const s = await startServer({ port: 0 });
  s.env.STEPUP_LOGIN_GRACE = 3600000;
  s.rawDb = s.db;  // the database exactly as stored
  if (process.env.TEST_CLIENT_DATA_KEY) {  // run every test with client data encrypted, reading through the same layer the site uses
    s.env.CLIENT_DATA_KEY = process.env.TEST_CLIENT_DATA_KEY;
    const { withFieldCrypto } = await import('../lib/fieldcrypt.js');
    s.db = withFieldCrypto(s.db, s.env);
    s.env.ARCADE = s.db;  // direct calls in tests read through it too, like every request on the real site
  }  // long test files: a sign-in stays "fresh" for an hour (tests/features: Re-verify sets 0)
  let ip = 10;
  // A "visitor": its own fake IP (so rate limits and one-per-person rules see different people)
  const visitor = (n = ip++) => {
    const h = { Origin: s.url, 'x-fake-ip': `203.0.113.${n}`, 'User-Agent': `test-visitor-${n}` };
    const call = async (method, p, body, extra = {}) => {
      const r = await fetch(s.url + p, { method, headers: { ...h, ...(body ? { 'Content-Type': 'application/json' } : {}), ...extra }, body: body ? JSON.stringify(body) : undefined, redirect: 'manual' });
      const text = await r.text(); let json = null; try { json = JSON.parse(text); } catch {}
      return { status: r.status, json, text, headers: r.headers };
    };
    return { get: (p, x) => call('GET', p, null, x), post: (p, b, x) => call('POST', p, b, x), del: (p, b, x) => call('DELETE', p, b, x) };
  };
  // Dashboard: logs in once and keeps the cookie
  let cookie = '';
  const admin = async () => {
    const v = visitor(250);
    if (!cookie) {
      const H = { Origin: s.url, 'Content-Type': 'application/json', 'x-fake-ip': '203.0.113.250' };
      // First login on a fresh database: password, then two-step setup with an authenticator code
      const r = await fetch(s.url + '/api/admin/login', { method: 'POST', headers: H, body: JSON.stringify({ password: PASSWORD }) });
      const d = await r.json();
      const setup = r.headers.getSetCookie().map(c => c.split(';')[0]).join('; ');
      const f = await fetch(s.url + '/api/admin/twostep', { method: 'POST', headers: { ...H, Cookie: setup }, body: JSON.stringify({ code: totp(d.secret) }) });
      cookie = f.headers.getSetCookie().map(c => c.split(';')[0]).filter(c => !c.endsWith('=')).join('; ');
      if (f.status !== 200 || !cookie) throw new Error('Login failed: ' + f.status + ' ' + await f.text());
    }
    // raw: send bytes (like a picture) instead of JSON
    const raw = async (p, body, type) => { const r = await fetch(s.url + p, { method: 'POST', headers: { Origin: s.url, 'x-fake-ip': '203.0.113.250', 'Content-Type': type, Cookie: cookie }, body }); const t = await r.text(); let json = null; try { json = JSON.parse(t); } catch {} return { status: r.status, json }; };
    const form = async (p, fd) => { const r = await fetch(s.url + p, { method: 'POST', headers: { Origin: s.url, 'x-fake-ip': '203.0.113.250', Cookie: cookie }, body: fd }); const t = await r.text(); let json = null; try { json = JSON.parse(t); } catch {} return { status: r.status, json }; };
    return { get: p => v.get(p, { Cookie: cookie }), post: (p, b) => v.post(p, b, { Cookie: cookie }), raw, form, cookie: () => cookie, setCookie: c => { cookie = c; } };
  };
  return { ...s, visitor, admin };
}
export const wait = ms => new Promise(r => setTimeout(r, ms));
