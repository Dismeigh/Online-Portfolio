// Stash (/dashboard/stash/, lib/stash.js): the server must only ever hold ciphertext, only for the signed-in owner.
// Tries the things an attacker would: signed out, from another site, plaintext instead of ciphertext, odd item names,
// replacing the lock or erasing everything without a fresh Face ID / code, and running up the AI bill.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { site } from './helpers.mjs';
let S, A;
before(async () => { S = await site(); A = await S.admin(); });
after(() => S.close());

const box = () => ({ iv: Buffer.from('123456789012').toString('base64'), ct: Buffer.from('not-really-encrypted-but-shaped-right').toString('base64') });
const vault = (extra = {}) => JSON.stringify({ v: 1, rounds: 600000, pw: { salt: 'c2FsdHNhbHRzYWx0c2FsdA==', ...box() }, rec: { salt: 'c2FsdHNhbHRzYWx0c2FsdA==', ...box() }, pk: [], ...extra });
const item = () => JSON.stringify(box());

test('signed out: nothing readable or writable', async () => {
  const v = S.visitor();
  assert.equal((await v.get('/api/admin/stash')).status, 401);
  assert.equal((await v.post('/api/admin/stash', { ops: [{ op: 'put', k: 'tx/a1', v: item() }] })).status, 401);
  assert.equal((await v.post('/api/admin/stashai', { task: 'chat', context: '{}', messages: [{ role: 'user', content: 'hi' }] })).status, 401);
});

test('another site cannot write, even with the sign-in cookie', async () => {
  const r = await fetch(S.url + '/api/admin/stash', { method: 'POST', headers: { Origin: 'https://evil.example', 'Content-Type': 'application/json', Cookie: A.cookie(), 'x-fake-ip': '203.0.113.250' }, body: JSON.stringify({ action: 'wipe' }) });
  assert.equal(r.status, 403);
});

test('no items before the lock exists; a malformed lock is refused', async () => {
  assert.equal((await A.post('/api/admin/stash', { ops: [{ op: 'put', k: 'tx/a1', v: item() }] })).status, 409);
  assert.equal((await A.post('/api/admin/stash', { action: 'vault', vault: '{"v":1}' })).status, 400);
  assert.equal((await A.post('/api/admin/stash', { action: 'vault', vault: vault({ rounds: 10 }) })).status, 400);  // weak password stretching
  assert.equal((await A.post('/api/admin/stash', { action: 'vault', vault: vault() })).status, 200);
});

test('only encrypted items are stored, under safe names', async () => {
  const bad = [
    { op: 'put', k: 'tx/a1', v: JSON.stringify({ amount: 1200, note: 'Wawa' }) },        // plaintext
    { op: 'put', k: 'tx/a1', v: JSON.stringify({ ...box(), note: 'Wawa' }) },             // ciphertext plus a plaintext field
    { op: 'put', k: '../vault', v: item() }, { op: 'put', k: 'vault', v: item() },          // odd names, or overwriting the lock
    { op: 'put', k: 'secrets/a1', v: item() }, { op: 'put', k: 'tx/<script>', v: item() },
    { op: 'nuke', k: 'tx/a1' },
  ];
  for (const op of bad) assert.equal((await A.post('/api/admin/stash', { ops: [op] })).status, 400, JSON.stringify(op));
  assert.equal((await A.post('/api/admin/stash', { ops: [{ op: 'put', k: 'tx/a1', v: item() }, { op: 'put', k: 'settings/main', v: item() }, { op: 'put', k: 'logs/2026_11', v: item() }, { op: 'del', k: 'logs/2026_11' }] })).status, 200);
  const g = await A.get('/api/admin/stash');
  assert.equal(g.status, 200);
  assert.equal(g.json.items.length, 2);
  assert.ok(g.json.vault && !/Wawa/.test(g.text));
  assert.match(g.headers.get('Cache-Control') || '', /no-store/);
  const raw = await S.rawDb.prepare('SELECT v FROM stash_docs').all();
  assert.ok(raw.results.every(r => { const o = JSON.parse(r.v); return o.v === 1 || Object.keys(o).sort().join() === 'ct,iv'; }));
});

test('replacing the lock or erasing everything needs a fresh Face ID / code', async () => {
  const keep = S.env.STEPUP_LOGIN_GRACE; S.env.STEPUP_LOGIN_GRACE = 0;
  try {
    const r1 = await A.post('/api/admin/stash', { action: 'vault', vault: vault() });
    assert.equal(r1.status, 403); assert.equal(r1.json.stepUp, true);
    const r2 = await A.post('/api/admin/stash', { action: 'wipe' });
    assert.equal(r2.status, 403); assert.equal(r2.json.stepUp, true);
    assert.equal((await A.get('/api/admin/stash')).json.items.length, 2);  // still there
  } finally { S.env.STEPUP_LOGIN_GRACE = keep; }
});

test('AI: off without Workers AI, size-capped, and capped per day', async () => {
  const had = S.env.AI;
  try {
    delete S.env.AI;
    assert.equal((await A.post('/api/admin/stashai', { task: 'json', prompt: 'x' })).status, 503);
    let calls = 0;
    S.env.AI = { run: async () => { calls++; return { response: '{"ok":true}' }; } };
    assert.equal((await A.post('/api/admin/stashai', { task: 'json', prompt: 'x', image: 'A'.repeat(2_100_000) })).status, 413);
    const ok = await A.post('/api/admin/stashai', { task: 'json', prompt: 'x' });
    assert.equal(ok.status, 200); assert.deepEqual(ok.json.value, { ok: true });
    await S.db.prepare('UPDATE stash_ai SET n = 1000').run();
    const capped = await A.post('/api/admin/stashai', { task: 'json', prompt: 'x' });
    assert.equal(capped.status, 429);
    assert.equal(calls, 1);  // the capped call never reached the AI
    const none = await S.db.prepare("SELECT COUNT(*) AS n FROM sqlite_master WHERE name LIKE 'stash%' AND sql LIKE '%prompt%'").first();
    assert.equal(none.n, 0);  // nothing from AI requests is stored
  } finally { if (had) S.env.AI = had; else delete S.env.AI; }
});

test('the Stash page ships no inline code and keeps the strict security policy', async () => {
  const r = await fetch(S.url + '/dashboard/stash/');
  const html = await r.text(), csp = r.headers.get('Content-Security-Policy') || '';
  assert.equal(r.status, 200);
  assert.doesNotMatch(html, /\son(click|change|input|submit|load|error)=/i);
  assert.doesNotMatch(csp, /unsafe-inline'[^;]*;?\s*$|script-src[^;]*unsafe-(inline|eval)/);
  assert.match(csp, /frame-ancestors 'none'/);
  const js = await (await fetch(S.url + '/dashboard/stash/app.js')).text();
  assert.doesNotMatch(js, /\beval\(|new Function\(|\.innerHTML\s*=\s*[^;]*\b(location|document\.cookie)\b/);
});

test('income from the dashboard: owner only, Ko-fi and client payments since the chosen day', async () => {
  assert.equal((await S.visitor().get('/api/admin/stash?income=2026-01-01')).status, 401);
  const db = S.rawDb, now = Date.now();
  await db.prepare('INSERT INTO kofi_payments (message_id, type, amount_cents, currency, at) VALUES (?, ?, ?, ?, ?)').bind('abc-123<x>', 'Donation', 500, 'USD', now).run();
  await db.prepare('INSERT INTO kofi_payments (message_id, type, amount_cents, currency, at) VALUES (?, ?, ?, ?, ?)').bind('old-1', 'Donation', 900, 'USD', now - 90 * 864e5).run();
  const job = await db.prepare("INSERT INTO jobs (at, updated, client, service, stage) VALUES (?, ?, 'Test Client', 'Discord server', 'paid')").bind(now, now).run();
  const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(now);
  await db.prepare("INSERT INTO payments (day, job_id, amount_cents, method, note) VALUES (?, ?, 15000, 'cashapp', '')").bind(day, job.meta.last_row_id).run();
  const since = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(now - 30 * 864e5);
  const r = await A.get('/api/admin/stash?income=' + since);
  assert.equal(r.status, 200);
  assert.match(r.headers.get('Cache-Control') || '', /no-store/);
  const ids = r.json.events.map(e => e.id);
  assert.ok(ids.includes('kofi_abc-123x'), ids.join());           // ids are made safe for item names
  assert.ok(!ids.includes('kofi_old-1'), 'older than the chosen day');
  const pay = r.json.events.find(e => e.src === 'client');
  assert.equal(pay.cents, 15000); assert.equal(pay.service, 'Discord server');
  assert.ok(ids.every(id => /^[A-Za-z0-9_-]{1,64}$/.test(id)));
  assert.deepEqual(r.json.services, ['Discord server']);
});

test('overdraft guardian: only times are stored, one generic alert goes out once', async () => {
  const soon = Date.now() + 864e5;
  for (const alerts of [
    [{ at: soon, lvl: 'neg', amount: -4500 }].map(({ amount, ...a }) => ({ ...a, lvl: 'bad' })),  // unknown level
    [{ at: Date.now() + 200 * 864e5, lvl: 'neg' }],                                               // too far out
    Array.from({ length: 7 }, () => ({ at: soon, lvl: 'neg' })),                                  // too many
    'neg',
  ]) assert.equal((await A.post('/api/admin/stash', { action: 'alerts', alerts })).status, 400, JSON.stringify(alerts));
  assert.equal((await A.post('/api/admin/stash', { action: 'alerts', alerts: [{ at: soon, lvl: 'neg', amount: -4500, note: 'rent' }] })).status, 200);
  const saved = (await S.rawDb.prepare("SELECT value FROM site_settings WHERE key = 'stash:alerts'").first()).value;
  assert.deepEqual(JSON.parse(saved), [{ at: soon, lvl: 'neg' }], 'nothing but the time and level');
  const { maybeStashAlert } = await import('../lib/stash.js');
  await maybeStashAlert(S.env, soon - 1000);
  assert.equal(JSON.parse((await S.rawDb.prepare("SELECT value FROM site_settings WHERE key = 'stash:alerts'").first()).value).length, 1, 'not before its time');
  await maybeStashAlert(S.env, soon + 1000);
  assert.equal((await S.rawDb.prepare("SELECT value FROM site_settings WHERE key = 'stash:alerts'").first()).value, '[]', 'sent, then cleared');
  const { KINDS } = await import('../lib/push.js');
  assert.ok(KINDS.includes('stash'));
  assert.equal((await S.visitor().post('/api/admin/stash', { action: 'alerts', alerts: [] })).status, 401);
});
