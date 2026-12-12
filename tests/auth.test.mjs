// Every private dashboard endpoint stays private. Finds every file under functions/api/admin by itself, so a new
// endpoint is covered the moment it's added, and proves for each one:
//   - it refuses anyone who isn't signed in (reading and changing)
//   - it refuses changes coming from another site, even with a valid sign-in cookie (CSRF)
//   - its answers are never cached
//   - a broken request never leaks error details (stack traces, internal error names, file paths)
// The sign-in endpoints themselves (login, two-step, passkey sign-in, logout) are the only public ones.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { site } from './helpers.mjs';
let S, A, cookie;
before(async () => { S = await site(); A = await S.admin(); cookie = A.cookie; });
after(() => S.close());

const DIR = 'functions/api/admin';
const files = fs.readdirSync(DIR, { recursive: true }).filter(f => f.endsWith('.js')).map(f => f.replace(/\\/g, '/'));
const route = f => `/api/admin/${f.replace(/\.js$/, '').replace(/(^|\/)index$/, '')}`.replace(/\[\.{3}(\w+)\]/, 'x').replace(/\[(\w+)\]/g, '1');
const PUBLIC = { 'login.js': ['POST'], 'logout.js': ['POST'], 'twostep.js': ['POST'], 'passkey.js': ['POST'] };  // sign-in itself
const METHODS = { onRequestGet: 'GET', onRequestPost: 'POST', onRequestPut: 'PUT', onRequestPatch: 'PATCH', onRequestDelete: 'DELETE', onRequest: 'POST' };
const LEAK = /\bat [\w$.<>]+ \(|\.m?js:\d+|\b(TypeError|ReferenceError|SyntaxError|RangeError)\b|node:internal|D1_ERROR|SQLITE_/;
const endpoints = [];
for (const f of files) {
  const mod = await import(path.resolve(DIR, f));
  for (const [fn, method] of Object.entries(METHODS)) if (typeof mod[fn] === 'function') endpoints.push({ file: f, url: route(f), method, open: (PUBLIC[f] || []).includes(method) });
}
const call = (url, method, { withCookie = false, origin, body } = {}) => fetch(S.url + url, {
  method, redirect: 'manual',
  headers: { ...(origin !== null ? { Origin: origin || S.url } : {}), 'x-fake-ip': '203.0.113.77', ...(withCookie ? { Cookie: cookie() } : {}), ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}) },
  body: method === 'GET' ? undefined : body ?? '{}',
});

test('found the dashboard endpoints', () => { assert.ok(endpoints.length > 80, `only ${endpoints.length}`); });
test('every private endpoint refuses anyone who is not signed in', async () => {
  const leaks = [];
  for (const e of endpoints.filter(x => !x.open)) {
    const r = await call(e.url, e.method);
    if (![401, 403].includes(r.status)) leaks.push(`${e.method} ${e.url} -> ${r.status}`);
    await r.arrayBuffer();
  }
  assert.deepEqual(leaks, [], 'These answered without a sign-in (wrap the handler in adminOnly)');
});
test('changes from another site are refused even with a sign-in cookie', async () => {
  const open = [];
  for (const e of endpoints.filter(x => x.method !== 'GET' && !x.open)) {
    for (const origin of ['https://evil.example', null]) {
      const r = await call(e.url, e.method, { withCookie: true, origin, body: '{"action":"delete","id":1}' });
      if (r.status !== 403) open.push(`${e.method} ${e.url} (${origin === null ? 'no Origin' : 'other site'}) -> ${r.status}`);
      await r.arrayBuffer();
    }
  }
  assert.deepEqual(open, []);
});
test('signed-in answers are never cached', async () => {
  const cached = [];
  for (const e of endpoints.filter(x => x.method === 'GET')) {
    const r = await call(e.url, 'GET', { withCookie: true });
    const cc = r.headers.get('cache-control') || '';
    if (!/no-store|private/.test(cc)) cached.push(`${e.url} -> ${r.status} "${cc}"`);
    await r.arrayBuffer();
  }
  assert.deepEqual(cached, []);
});
test('broken requests never leak error details', async () => {
  const leaked = [];
  for (const e of endpoints.filter(x => x.method !== 'GET')) {
    for (const body of ['{not json', '{"action":"save","id":"1; DROP TABLE x","rule":{"trigger":null},"settings":[],"items":"x"}', JSON.stringify({ action: 'delete', id: { toString: 1 } })]) {
      const r = await call(e.url, e.method, { withCookie: !e.open, body });
      const t = await r.text();
      if (LEAK.test(t) || r.status >= 500 && !/^\{"error":"[^"]*"\}$/.test(t)) leaked.push(`${e.method} ${e.url} -> ${r.status} ${t.slice(0, 120)}`);
    }
  }
  assert.deepEqual(leaked, []);
});
test('the public sign-in endpoints also refuse other sites', async () => {
  for (const u of ['/api/admin/login', '/api/admin/twostep']) {
    const r = await call(u, 'POST', { origin: 'https://evil.example', body: '{"password":"x"}' });
    assert.ok([400, 401, 403].includes(r.status), `${u} -> ${r.status}`);
    assert.equal(r.headers.get('set-cookie'), null, `${u} set a cookie for another site`);
  }
});
