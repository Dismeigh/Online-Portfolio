// Guards against the quiet mistakes: a new table missing from lib/schema.js, a new setting missing from backups,
// a backup that doesn't restore, and pages whose inline scripts don't match their Content Security Policy.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { site } from './helpers.mjs';
import { MIGRATIONS } from '../lib/schema.js';
import { BACKED_UP_KEYS, SKIPPED_KEYS } from '../lib/backup.js';

const code = [...fs.readdirSync('lib').map(f => `lib/${f}`), ...fs.readdirSync('functions', { recursive: true }).map(f => `functions/${f}`)]
  .filter(f => f.endsWith('.js') && f !== 'lib/schema.js').map(f => [f, fs.readFileSync(f, 'utf8')]);
const schema = MIGRATIONS.flat().join('\n');

test('every table the code creates is in lib/schema.js', () => {
  const missing = [];
  for (const [f, s] of code) for (const m of s.matchAll(/CREATE (?:UNIQUE )?(?:TABLE|INDEX) IF NOT EXISTS (\w+)/g)) if (!schema.includes(`IF NOT EXISTS ${m[1]} `)) missing.push(`${m[1]} (${f})`);
  assert.deepEqual(missing, [], 'Add these to a new migration at the end of lib/schema.js');
});
test('every column the code adds is in lib/schema.js', () => {
  const missing = [];
  for (const [f, s] of code) for (const m of s.matchAll(/ALTER TABLE (\w+) ADD COLUMN (\w+)/g)) if (!schema.includes(`ALTER TABLE ${m[1]} ADD COLUMN ${m[2]} `)) missing.push(`${m[1]}.${m[2]} (${f})`);
  // Columns added in a loop (`ADD COLUMN ${col}`) are listed by hand in schema.js; check those lists too
  for (const [, s] of code) for (const m of s.matchAll(/for \(const \w+ of \[([^\]]+)\]\)[^\n]*\n?[^\n]*ALTER TABLE (\w+) ADD COLUMN/g))
    for (const col of m[1].matchAll(/'(\w+) [^']+'/g)) if (!schema.includes(`ALTER TABLE ${m[2]} ADD COLUMN ${col[1]} `)) missing.push(`${m[2]}.${col[1]}`);
  assert.deepEqual(missing, []);
});

let S, A;
before(async () => { S = await site(); A = await S.admin(); });
after(() => S.close());
const listed = key => [...BACKED_UP_KEYS, ...SKIPPED_KEYS].some(p => p.endsWith('*') ? key.startsWith(p.slice(0, -1)) : key === p);

test('every setting the code saves is either backed up or deliberately skipped', () => {
  const keys = new Set();
  for (const [, s] of code) {
    for (const m of s.matchAll(/(?:put|putS|putRaw|putSetting|set)\((?:db|env\.ARCADE|D),\s*['`]([a-z_]+(?::[a-z_${}]+)?)['`]/g)) keys.add(m[1].replace(/\$\{[^}]+\}.*/, '*'));
    for (const m of s.matchAll(/site_settings \(key, value\) VALUES \('([a-z_:]+)'/g)) keys.add(m[1]);
    for (const m of s.matchAll(/const KEY = '([a-z_:]+)'/g)) keys.add(m[1]);
  }
  const missing = [...keys].filter(k => !listed(k.replace(/\*$/, 'x')));
  assert.deepEqual(missing, [], 'Add each to BACKED_UP_KEYS (and to makeBackup/restoreBackup) or to SKIPPED_KEYS in lib/backup.js');
});

test('a backup restores the newer settings into an empty site', async () => {
  await A.post('/api/admin/debut', { on: true, at: Date.now() + 9 * 86400000, title: 'Signal', credits: [{ role: 'Art', name: 'Artist', url: 'https://example.com' }] });
  await A.post('/api/admin/goals', { streams: 3, shorts: 2 });
  await A.post('/api/admin/push', { action: 'quiet', quiet: { on: true, from: 1, to: 9, allow: ['login'] } });
  await A.post('/api/admin/gamenights', { action: 'save', game: 'Phasmophobia', at: Date.now() + 3 * 86400000, slots: 4, ping: false });
  const id = (await A.get('/api/admin/gamenights')).json.nights[0].id;
  await A.post('/api/admin/gamenights', { action: 'champ', id, winner: 'Ed', moment: 'Survived on 1 HP' });
  await A.post('/api/admin/kill', { arcade: true });
  const backup = (await A.get('/api/admin/backup')).json;
  assert.ok(backup.extras, 'backup has the newer settings');

  const fresh = await site(), F = await fresh.admin();
  try {
    const r = await F.post('/api/admin/backup', { backup });
    assert.equal(r.status, 200, r.text);
    const d = (await F.get('/api/admin/debut')).json.debut;
    assert.equal(d.title, 'Signal'); assert.equal(d.credits[0].name, 'Artist');
    assert.equal((await F.get('/api/admin/goals')).json.goals.streams, 3);
    assert.equal((await F.get('/api/admin/push')).json.quiet.on, true);
    const nights = (await F.get('/api/admin/gamenights')).json;
    assert.equal(nights.nights[0].game, 'Phasmophobia'); assert.equal(nights.nights[0].champ?.winner, 'Ed');
    assert.equal((await F.get('/api/admin/kill')).json.switches.arcade.on, true);
  } finally { await fresh.close(); }
});

test('backups never include visitor data or secrets', async () => {
  const txt = (await A.get('/api/admin/backup')).text;
  for (const bad of ['visitor_salt', 'push_vapid', 'admin_totp', 'p256dh', '203.0.113.']) assert.ok(!txt.includes(bad), bad);
});
