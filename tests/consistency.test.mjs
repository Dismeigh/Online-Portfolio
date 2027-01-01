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
  const declared = new Set([...schema.matchAll(/CREATE (?:UNIQUE )?(?:TABLE|INDEX) IF NOT EXISTS (\w+)(?=\s|\()/g)].map(m => m[1]));
  for (const [f, s] of code) for (const m of s.matchAll(/CREATE (?:UNIQUE )?(?:TABLE|INDEX) IF NOT EXISTS (\w+)/g)) if (!declared.has(m[1])) missing.push(`${m[1]} (${f})`);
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
  await A.post('/api/admin/sponsors', { action: 'save', name: 'Bluebird', start: '2026-12-01', end: '2026-12-31', link: 'https://bluebird.example', segments: ['2026-12-05'] });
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
    const deal = (await F.get('/api/admin/sponsors')).json.deals[0];
    assert.equal(deal.code, 'bluebird'); assert.equal(deal.end, '2026-12-31'); assert.deepEqual(deal.segments, ['2026-12-05']);
  } finally { await fresh.close(); }
});

test('backups never include visitor data or secrets', async () => {
  const txt = (await A.get('/api/admin/backup')).text;
  for (const bad of ['visitor_salt', 'push_vapid', 'admin_totp', 'p256dh', '203.0.113.']) assert.ok(!txt.includes(bad), bad);
});

test('every page has a Content Security Policy that allows exactly its own inline scripts', async () => {
  const crypto = await import('node:crypto');
  const dirs = ['/', ...fs.readdirSync('dist', { withFileTypes: true }).filter(d => d.isDirectory() && fs.existsSync(path.join('dist', d.name, 'index.html'))).map(d => `/${d.name}/`)];
  const v = S.visitor();
  for (const p of dirs) {
    const r = await v.get(p + (['/gear/', '/debut/'].includes(p) ? '?preview=1' : ''));
    const csp = r.headers.get('content-security-policy') || '';
    assert.match(csp, /script-src 'self'/, `${p} has no script policy`);
    assert.doesNotMatch(csp, /unsafe-inline'[^;]*;[^;]*style-src|script-src[^;]*unsafe-(inline|eval)/, `${p} allows unsafe scripts`);
    for (const m of r.text.matchAll(/<script(?![^>]*\bsrc=)(?![^>]*type="application\/(?:ld\+)?json")[^>]*>([\s\S]*?)<\/script>/gi)) {
      if (!m[1].trim()) continue;
      const h = crypto.createHash('sha256').update(m[1]).digest('base64');
      assert.ok(csp.includes(`'sha256-${h}'`), `${p}: an inline script isn't allowed by the policy`);
    }
  }
});

test('no page uses the same id twice (scripts and labels would grab the wrong element)', async () => {
  const fs = await import('node:fs'), path = await import('node:path');
  const files = []; const walk = d => { for (const f of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, f.name); if (f.isDirectory()) walk(p); else if (f.name.endsWith('.html')) files.push(p); } };
  walk('dist');
  const dupes = [];
  for (const f of files) {
    const html = fs.readFileSync(f, 'utf8').replace(/<script[\s\S]*?<\/script>/g, '').replace(/<template[\s\S]*?<\/template>/g, '');
    const seen = new Map(); for (const m of html.matchAll(/\sid="([^"$`{}]+)"/g)) seen.set(m[1], (seen.get(m[1]) || 0) + 1);
    for (const [id, n] of seen) if (n > 1) dupes.push(`${f}: #${id} x${n}`);
  }
  assert.deepEqual(dupes, []);
});

test('every GitHub workflow uses the Node version the project needs', () => {
  const need = Number(JSON.parse(fs.readFileSync(new URL('../package.json', import.meta.url), 'utf8')).engines.node.match(/(\d+)/)[1]);
  const dir = new URL('../.github/workflows/', import.meta.url);
  for (const f of fs.readdirSync(dir)) for (const m of fs.readFileSync(new URL(f, dir), 'utf8').matchAll(/node-version:\s*['"]?(\d+)/g)) assert.ok(Number(m[1]) >= need, `${f} uses Node ${m[1]}; the project needs ${need}+`);
});

test('Every dashboard content editor reads the same wrapper key the server saves (or saved items never load into the editor)', async () => {
  const { readFileSync } = await import('node:fs');
  const { CONTENT } = await import('../lib/content.js');
  const s = readFileSync(new URL('../dist/dashboard.js', import.meta.url), 'utf8');
  const WRAP = Function(`return ${s.match(/const WRAP = (\{[^}]*\})/)[1]}`)();
  const editors = [...s.matchAll(/^ {4}([a-z]+): \{ (?:single|note|fields)/gm)].map(m => m[1]).filter(k => CONTENT[k]);
  assert.ok(editors.length > 20);
  for (const k of editors) assert.equal(WRAP[k], CONTENT[k][0], `editor "${k}" reads data.${WRAP[k]} but the server wraps it in "${CONTENT[k][0]}"`);
});

test('The offline cache precaches the same file versions the home page loads', () => {
  const sw = fs.readFileSync(new URL('../dist/sw.js', import.meta.url), 'utf8');
  const pages = ['index.html', 'offline.html'].map(f => fs.readFileSync(new URL(`../dist/${f}`, import.meta.url), 'utf8')).join('');
  for (const u of sw.match(/PRECACHE = \[([^\]]*)\]/)[1].match(/'[^']+'/g).map(x => x.slice(1, -1))) {
    const [path, q] = u.split('?'); if (!q) continue;
    const name = path.split('/').pop().replace('.', '\\.');
    const used = [...pages.matchAll(new RegExp(`${name}\\?v=([0-9a-z]+)`, 'g'))].map(m => m[1]);
    if (used.length) assert.ok(used.includes(q.slice(2)), `sw.js precaches ${u} but the pages load ${[...new Set(used)].join(', ')}`);
  }
});

test('Every page has the same menu and footer (scripts/nav.mjs), and every menu link goes to a real page', async () => {
  const { execFileSync } = await import('node:child_process');
  execFileSync(process.execPath, ['scripts/nav.mjs', '--check'], { cwd: new URL('..', import.meta.url).pathname, stdio: 'pipe' });
  const { NAV } = await import('../scripts/nav.mjs');
  for (const g of NAV) for (const [href] of g.items) {
    const p = href.split('#')[0];
    assert.ok(fs.existsSync(new URL(`../dist${p}index.html`, import.meta.url)), `menu link ${href} has no page`);
  }
  const home = fs.readFileSync(new URL('../dist/index.html', import.meta.url), 'utf8');
  for (const id of ['live', 'schedule', 'highlights', 'support-heading']) assert.ok(home.includes(`id="${id}"`), `homepage has #${id}`);
});

test('Under the Hood: the case file’s numbers are still true', () => {
  const page = fs.readFileSync(new URL('../dist/under-the-hood/index.html', import.meta.url), 'utf8');
  const stat = label => Number(page.match(new RegExp(`<b>(\\d+)\\+?</b><span>${label}`))[1]);
  const root = new URL('../dist/', import.meta.url).pathname;
  let pages = 0; const walk = d => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = `${d}/${e.name}`; if (e.isDirectory()) walk(p); else if (e.name === 'index.html' && !/noindex/.test(fs.readFileSync(p, 'utf8'))) pages++; } };
  walk(root.replace(/\/$/, ''));
  assert.ok(pages >= stat('public pages'), `says ${stat('public pages')}+ pages, there are ${pages}`);
  const tests = fs.readdirSync(new URL('.', import.meta.url)).filter(f => f.endsWith('.test.mjs')).map(f => (fs.readFileSync(new URL(f, import.meta.url), 'utf8').match(/\btest\(/g) || []).length).reduce((a, b) => a + b, 0);
  assert.ok(tests >= stat('automated tests'), `says ${stat('automated tests')}+ tests, there are ${tests}`);
  const flows = fs.readdirSync(new URL('../.github/workflows/', import.meta.url)).filter(f => /\.ya?ml$/.test(f)).length;
  assert.equal(stat('automated checks'), flows, 'number of automated checks matches .github/workflows');
  const html = fs.readdirSync(root, { recursive: true }).filter(f => f.endsWith('.html')).map(f => fs.readFileSync(root + f, 'utf8')).join('');
  assert.ok(!/googletagmanager|google-analytics|gtag\(|plausible\.io|umami|hotjar|facebook\.net\/.*fbevents/i.test(html), 'still no trackers');
  assert.ok(!/fonts\.googleapis|fonts\.gstatic/.test(html), 'fonts still self-hosted');
});

test('Every script that uses dmGet defines it too (scripts load in different orders on different pages)', () => {
  for (const f of ['dist/app.js', 'dist/home.js', 'dist/log.js']) {
    const s = fs.readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
    if (s.includes('window.dmGet(')) assert.match(s, /window\.dmGet = window\.dmGet \|\| \(/, `${f} defines dmGet before using it`);
  }
  for (const f of fs.readdirSync(new URL('../dist/', import.meta.url), { recursive: true }).filter(f => /\.(js|html)$/.test(f) && !/^(app|home|log)\.js$/.test(f))) {
    const s = fs.readFileSync(new URL(`../dist/${f}`, import.meta.url), 'utf8');
    if (/window\.dmGet\(/.test(s)) assert.match(s, /window\.dmGet \?|DOMContentLoaded/, `${f} only uses dmGet once app.js has loaded, or falls back`);
  }
});
