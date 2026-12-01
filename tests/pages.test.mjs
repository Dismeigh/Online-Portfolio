// Every public page loads, links to files that exist, and hidden pages stay hidden.
import { test, after, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { site } from './helpers.mjs';
let S, v;
before(async () => { S = await site(); v = S.visitor(); });
after(() => S.close());
const DIST = path.resolve('dist');
const PAGES = fs.readdirSync(DIST, { withFileTypes: true }).filter(d => d.isDirectory() && fs.existsSync(path.join(DIST, d.name, 'index.html'))).map(d => `/${d.name}/`);
const HIDDEN = ['/gear/', '/debut/', '/dashboard/'];

test('home page loads', async () => { const r = await v.get('/'); assert.equal(r.status, 200); assert.match(r.text, /<title>/); });
for (const p of ['/', ...PAGES]) {
  test(`${p}: every local file it points to exists`, () => {
    const html = fs.readFileSync(path.join(DIST, p === '/' ? 'index.html' : p.slice(1) + 'index.html'), 'utf8');
    const refs = [...html.matchAll(/(?:src|href)="(\/[^"#?]*)(?:\?[^"]*)?"/g)].map(m => m[1]).filter(u => !u.startsWith('//') && !/^\/(api|q)\//.test(u));
    const missing = refs.filter(u => { const f = path.join(DIST, decodeURIComponent(u)); return !(fs.existsSync(f) && (fs.statSync(f).isFile() || fs.existsSync(path.join(f, 'index.html')))) && !HIDDEN.includes(u); });
    assert.deepEqual([...new Set(missing)], []);
  });
}
for (const p of PAGES.filter(p => !HIDDEN.includes(p) && !['/status/', '/agree/', '/invoice/'].includes(p))) {
  test(`${p} returns 200`, async () => assert.equal((await v.get(p)).status, 200));
}
test('Gear and debut pages are hidden (404) until switched on', async () => {
  assert.equal((await v.get('/gear/')).status, 404);
  assert.equal((await v.get('/debut/')).status, 404);
  assert.equal((await v.get('/debut/?preview=1')).status, 200);
});
test('old /new/ link redirects to the notice board', async () => {
  const r = await v.get('/new/'); assert.equal(r.status, 301); assert.match(r.headers.get('location'), /\/map\/#new$/);
});
test('stylesheets are built from styles/styles.css and up to date', async () => {
  const { execFileSync } = await import('node:child_process');
  execFileSync('python3', ['scripts/split-css.py', '--check'], { stdio: 'pipe' });  // throws (and fails) if out of date
});
test('version numbers match: every page asks for the same core.css and app.js version', () => {
  const seen = { css: new Set(), app: new Set() };
  for (const p of ['/', ...PAGES]) {
    const html = fs.readFileSync(path.join(DIST, p === '/' ? 'index.html' : p.slice(1) + 'index.html'), 'utf8');
    for (const m of html.matchAll(/\/core\.css\?v=(\w+)/g)) seen.css.add(m[1]);
    for (const m of html.matchAll(/\/app\.js\?v=(\d+)/g)) seen.app.add(m[1]);
  }
  assert.ok(seen.css.size === 1, `core.css versions: ${[...seen.css]}`);
  assert.ok(seen.app.size <= 1, `app.js versions: ${[...seen.app]}`);
});
test('the service worker precaches files that exist', () => {
  const sw = fs.readFileSync(path.join(DIST, 'sw.js'), 'utf8');
  const list = JSON.parse(sw.match(/PRECACHE = (\[[^\]]*\])/)[1].replace(/'/g, '"'));
  for (const u of list) assert.ok(fs.existsSync(path.join(DIST, u.split('?')[0])), u);
});
test('an unknown page gets the 404 page with the cat', async () => {
  let r; try { r = await v.get('/no-such-page/'); } catch (e) { throw new Error('fetch: ' + (e.cause?.code || e.cause?.message || e.message)); }
  assert.equal(r.status, 404); assert.match(r.text, /knocked this page off the desk/);
});
test('app shortcuts point at real pages and icons', () => {
  const m = JSON.parse(fs.readFileSync(path.join(DIST, 'manifest.webmanifest'), 'utf8'));
  assert.ok(m.shortcuts.length >= 4);
  for (const s of m.shortcuts) {
    const page = s.url.split(/[?#]/)[0];
    assert.ok(fs.existsSync(path.join(DIST, page === '/' ? 'index.html' : page.slice(1) + 'index.html')), s.url);
    for (const i of s.icons) assert.ok(fs.existsSync(path.join(DIST, i.src.slice(1))), i.src);
  }
});
