// Production check: after a push, waits until Cloudflare has the new version live, then checks the real site the way a
// visitor (or an attacker) sees it. Exit code 1 if anything regressed, so GitHub emails you.
//   node scripts/prod-check.mjs                        # https://www.denizen-dismeigh.com, waits for this commit's version
//   BASE=http://localhost:8790 NO_WAIT=1 node scripts/prod-check.mjs   # try it against the local test server
// It never touches the decoy paths (they would block the runner) and never signs in.
import fs from 'node:fs';
const BASE = (process.env.BASE || 'https://www.denizen-dismeigh.com').replace(/\/$/, '');
const HTTPS = BASE.startsWith('https://');
const problems = [], ok = [];
const check = (cond, what) => { (cond ? ok : problems).push(what); };
const get = (p, init = {}) => fetch(BASE + p, { redirect: 'manual', ...init, headers: { 'User-Agent': 'denizen-dismeigh production check', ...(init.headers || {}) }, signal: AbortSignal.timeout(20000) });

// 1. wait for this version (the service worker's cache name changes with every release)
const want = /const CACHE = '([^']+)'/.exec(fs.readFileSync('dist/sw.js', 'utf8'))?.[1];
if (!process.env.NO_WAIT && want) {
  let live = '';
  for (let i = 0; i < 40; i++) {
    live = await get(`/sw.js?check=${Date.now()}`).then(r => r.text()).then(t => /const CACHE = '([^']+)'/.exec(t)?.[1] || '').catch(() => '');
    if (live === want) break;
    await new Promise(r => setTimeout(r, 20000));
  }
  check(live === want, `the new version is live (${want}; live: ${live || 'no answer'})`);
}

// 2. pages load, with every security header
const NEED = {
  'strict-transport-security': v => !HTTPS || /max-age=(\d+)/.exec(v)?.[1] >= 31536000,
  'x-content-type-options': v => v === 'nosniff',
  'referrer-policy': v => !!v,
  'content-security-policy': v => /default-src 'self'/.test(v) && /frame-ancestors|object-src 'none'/.test(v),
  'permissions-policy': v => !!v,
  'cross-origin-opener-policy': v => !!v,
};
for (const p of ['/', '/work/', '/privacy/', '/patches/', '/accessibility/', '/dispatch/', '/signal/', '/journey/', '/dashboard/']) {
  const r = await get(p).catch(e => ({ status: 0, headers: new Headers(), text: async () => String(e) }));
  check(r.status === 200, `${p} loads (${r.status})`);
  for (const [h, good] of Object.entries(NEED)) check(good(r.headers.get(h) || ''), `${p}: ${h}`);
  const cc = r.headers.get('cache-control') || '';
  if (p === '/dashboard/') check(!/public/.test(cc) || /no-cache|no-store|must-revalidate|max-age=0/.test(cc), `/dashboard/ isn't cached publicly ("${cc}")`);
  const html = await r.text();
  check(!/<!--\s*TODO|password\s*[:=]\s*['"][^'"]{6,}|sk_live_|AKIA[0-9A-Z]{16}/i.test(html), `${p}: no leftover secrets or TODO notes in the page`);
}

// 3. private endpoints say "not signed in", aren't cached, and refuse other sites
for (const p of ['/api/admin/notes', '/api/admin/clients', '/api/admin/backup', '/api/admin/automations', '/api/admin/heartbeat', '/api/admin/lockdown', '/api/admin/secdigest', '/api/admin/nexus', '/api/admin/journey', '/api/admin/trailer', '/api/admin/signal', '/api/admin/creatorstat', '/api/admin/transmissions']) {
  const r = await get(p).catch(() => ({ status: 0, headers: new Headers() }));
  check([401, 403].includes(r.status), `${p} needs a sign-in (${r.status})`);
  check(/no-store/.test(r.headers.get('cache-control') || ''), `${p} is never cached`);
}
const x = await get('/api/admin/clients', { method: 'POST', headers: { Origin: 'https://evil.example', 'Content-Type': 'application/json' }, body: '{}' }).catch(() => ({ status: 0 }));
check([401, 403].includes(x.status), `a change from another site is refused (${x.status})`);

// 4. public data answers, HTTP goes to HTTPS, unknown pages are a real 404
const live = await get('/api/live').catch(() => null);
check(live && live.status < 500, `/api/live answers (${live?.status})`);
// The Signal never leaks drafts or dashboard-only fields; the visitor count stays private
const sig = await get('/api/signal').then(r => r.text()).catch(() => '');
check(sig.startsWith('{') && !/"(state|hidden|draft|settings)"/.test(sig), '/api/signal has no drafts or dashboard-only fields');
const cs = await get('/api/creatorstat').then(r => r.text()).catch(() => '');
check(cs.startsWith('{') && !/visitor/i.test(cs), '/api/creatorstat shows no visitor count');
const lp = await get('/api/livepages').then(r => r.text()).catch(() => '');
check(/^\{"gear":(true|false),"transmissions":(true|false)\}$/.test(lp.trim()), `/api/livepages answers with true/false only (${lp.slice(0, 60)})`);
const txl = await get('/api/transmissions').then(r => r.text()).catch(() => '');
check(txl.startsWith('{') && !/"(body|published|scheduled|id)":/.test(txl), '/api/transmissions list has no drafts or dashboard-only fields');
const vis = await get('/api/visits').then(r => r.text()).catch(() => 'x');
check(vis.trim() === '{}', `/api/visits reveals nothing (${vis.slice(0, 40)})`);
const nf = await get(`/no-such-page-${Date.now()}/`).catch(() => ({ status: 0, headers: new Headers() }));
check(nf.status === 404, `missing pages are a real 404 (${nf.status})`);
check(/default-src 'self'/.test(nf.headers.get('content-security-policy') || ''), 'the 404 page has the content security policy too');
if (HTTPS) {
  const plain = await fetch(BASE.replace('https://', 'http://') + '/', { redirect: 'manual', signal: AbortSignal.timeout(20000) }).catch(() => null);
  check(plain && [301, 302, 307, 308].includes(plain.status) && /^https:\/\//.test(plain.headers.get('location') || ''), `http:// sends visitors to https:// (${plain?.status})`);
}

// NEXUS: the microphone is allowed on its page only
const nx = await get('/dashboard/nexus/').catch(() => null), home = await get('/').catch(() => null);
check(/microphone=\(self\)/.test(nx?.headers.get('permissions-policy') || ''), 'the NEXUS page may use the microphone');
check(/microphone=\(\)/.test(home?.headers.get('permissions-policy') || ''), 'no other page may use the microphone');

// The Journey, Pluto's guide and the trailer: public parts answer, private parts stay private
const jr = await get('/journey/').catch(() => null);
check(jr?.status === 200, `the Journey page loads (${jr?.status})`);
const jd = await get('/api/journey').then(r => r.json()).catch(() => null);
check(Array.isArray(jd?.sessions) && !JSON.stringify(jd).includes('sortDate'), 'the Journey API shows published sessions only');
const td = await get('/api/trailer').then(r => r.json()).catch(() => null);
check(td && typeof td.on === 'boolean' && !JSON.stringify(td).includes('public/trailer'), 'the trailer API answers without storage details');
const pg = await get('/pluto-guide.js').catch(() => null);
check(pg?.status === 200, `Pluto's guide script is live (${pg?.status})`);

// 5. signing certificates: the checker the client's browser uses is live
const seal = await get('/agree/seal.js').catch(() => null);
check(seal?.status === 200 && /signing certificate v1/.test(await seal.text().catch(() => '')), `the agreement fingerprint checker is live (${seal?.status})`);

console.log(`${ok.length} checks passed.`);
if (problems.length) { console.log(`\n${problems.length} problem(s) on ${BASE}:\n  - ${problems.join('\n  - ')}`); process.exit(1); }
