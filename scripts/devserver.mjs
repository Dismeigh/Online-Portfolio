// Local stand-in for Cloudflare Pages, used by the test suite (npm test) and for trying changes before pushing.
// It follows Pages' rules closely: files in dist/ are the site, functions/ are routed by their file path
// (functions/api/ask.js -> /api/ask, functions/q/[id].js -> /q/:id), functions/_middleware.js runs before everything,
// and dist/_headers is applied. The database is a throwaway in-memory SQLite that speaks D1's API.
// Outside calls (Twitch, YouTube, Discord, the calendar, push services) are answered with canned replies, so tests
// never touch the real internet.
//
//   node scripts/devserver.mjs [port]      -> http://localhost:8790, dashboard password: test-password-123
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { DatabaseSync } from 'node:sqlite';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(ROOT, 'dist'), FUNCS = path.join(ROOT, 'functions');
export const PASSWORD = 'test-password-123';

// ---------- Outside calls: canned replies ----------
const FAKE_FEED = '<feed>' + Array.from({ length: 8 }, (_, i) => `<entry><yt:videoId>vid${String(i).padStart(8, '0')}</yt:videoId><title>Video number ${i} #shorts</title><link rel="alternate" href="https://www.youtube.com/${i % 2 ? 'watch?v=' : 'shorts/'}vid${String(i).padStart(8, '0')}"/><published>2026-11-${String(20 - i).padStart(2, '0')}T12:00:00+00:00</published></entry>`).join('') + '</feed>';
const ICS = 'BEGIN:VCALENDAR\r\nVERSION:2.0\r\nBEGIN:VEVENT\r\nUID:a1\r\nDTSTART:20260105T010000Z\r\nDTEND:20260105T040000Z\r\nSUMMARY:Old weekly\r\nRRULE:FREQ=WEEKLY;COUNT=10\r\nEND:VEVENT\r\nBEGIN:VEVENT\r\nUID:a2\r\nDTSTART:20271105T010000Z\r\nDTEND:20271105T040000Z\r\nSUMMARY:Future one\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n';
const realFetch = globalThis.fetch;
export const outbound = [];  // every outside call, so tests can check what would have been sent
globalThis.fetch = (u, o) => {
  const url = String(u?.url ?? u);
  if (/^http:\/\/(localhost|127\.0\.0\.1)/.test(url)) return realFetch(u, o);
  outbound.push({ url, method: o?.method || 'GET' });
  if (url.includes('discord.com/api')) return Promise.resolve(Response.json({ guild: { name: 'Dismeigh' }, approximate_presence_count: 14, approximate_member_count: 212 }));
  if (url.includes('calendar.test')) return Promise.resolve(new Response(ICS));
  if (url.includes('youtube.com/feeds')) return Promise.resolve(new Response(FAKE_FEED));
  // DEV_LIVE="Game name|hours" pretends the channel is live (for trying the Game library and other live features locally)
  if (/decapi/.test(url) && process.env.DEV_LIVE) { const [game, h] = process.env.DEV_LIVE.split('|'); return Promise.resolve(new Response(/\/game\//.test(url) ? game : `${Number(h) || 1} hours, 5 minutes`)); }
  if (/decapi|twitch/.test(url)) return Promise.resolve(new Response('offline'));
  return Promise.resolve(new Response('', { status: 201 }));  // push services, webhooks, anything else
};

// ---------- Cloudflare's cache (caches.default), kept in memory ----------
if (typeof globalThis.caches === 'undefined') {
  const mem = new Map();
  globalThis.caches = { default: {
    put: async (req, res) => { const age = Number((res.headers.get('Cache-Control') || '').match(/max-age=(\d+)/)?.[1] ?? 31536000); mem.set(String(req.url ?? req), { body: await res.arrayBuffer(), headers: [...res.headers], until: Date.now() + age * 1000 }); },
    match: async req => { const hit = mem.get(String(req.url ?? req)); return hit && hit.until > Date.now() ? new Response(hit.body.slice(0), { headers: hit.headers }) : undefined; },
    clear: () => mem.clear(),
    delete: async req => mem.delete(String(req.url ?? req)),
  } };
}

// ---------- D1 on SQLite ----------
export function makeDB() {
  const sql = new DatabaseSync(':memory:');
  class Stmt {
    constructor(q) { this.q = q; this.args = []; }
    bind(...a) { this.args = a.map(v => (typeof v === 'boolean' ? Number(v) : v === undefined ? null : v)); return this; }
    async all() { return { success: true, results: sql.prepare(this.q).all(...this.args) }; }
    async first() { return sql.prepare(this.q).get(...this.args) ?? null; }
    async run() { const r = sql.prepare(this.q).run(...this.args); return { success: true, meta: { changes: Number(r.changes), last_row_id: Number(r.lastInsertRowid) } }; }
    async raw() { return sql.prepare(this.q).all(...this.args).map(r => Object.values(r)); }
  }
  return { prepare: q => new Stmt(q), batch: async list => { const out = []; for (const s of list) out.push(await s.run()); return out; }, exec: q => sql.exec(q), _sql: sql };
}

// ---------- Routing (Pages Functions rules) ----------
function routes() {
  const list = [];
  const walk = dir => {
    for (const f of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, f.name);
      if (f.isDirectory()) walk(full);
      else if (f.name.endsWith('.js') && f.name !== '_middleware.js') {
        let rel = path.relative(FUNCS, full).replace(/\\/g, '/').replace(/\.js$/, '').replace(/(^|\/)index$/, '');
        const keys = [];
        const re = new RegExp('^/' + rel.split('/').filter(Boolean).map(seg => { const m = seg.match(/^\[(\w+)\]$/); if (m) { keys.push(m[1]); return '([^/]+)'; } return seg.replace(/[.*+?^${}()|]/g, '\\$&'); }).join('/') + '/?$');
        list.push({ re, keys, file: full, dynamic: keys.length });
      }
    }
  };
  walk(FUNCS);
  return list.sort((a, b) => a.dynamic - b.dynamic);  // exact paths win over [param] ones
}

// ---------- _headers ----------
function parseHeaders() {
  const rules = []; let cur = null;
  const file = path.join(DIST, '_headers'); if (!fs.existsSync(file)) return rules;
  for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
    if (!line.trim() || line.trim().startsWith('#')) continue;
    if (!/^\s/.test(line)) { cur = { re: new RegExp('^' + line.trim().replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*') + '$'), headers: [] }; rules.push(cur); continue; }
    const i = line.indexOf(':'); if (cur && i > 0) cur.headers.push([line.slice(0, i).trim(), line.slice(i + 1).trim()]);
  }
  return rules;
}

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.woff': 'font/woff', '.woff2': 'font/woff2', '.ico': 'image/x-icon', '.mp4': 'video/mp4', '.ics': 'text/calendar', '.vcf': 'text/vcard; charset=utf-8', '.txt': 'text/plain', '.xml': 'application/xml', '.webmanifest': 'application/manifest+json' };
function asset(urlPath) {
  let p = decodeURIComponent(urlPath); if (p.includes('..')) return null;
  let f = path.join(DIST, p);
  if (fs.existsSync(f) && fs.statSync(f).isDirectory()) {
    if (!p.endsWith('/')) return new Response(null, { status: 308, headers: { Location: p + '/' } });
    f = path.join(f, 'index.html');
  }
  if (!fs.existsSync(f) && fs.existsSync(f + '.html')) f += '.html';
  if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) return null;
  return new Response(fs.readFileSync(f), { headers: { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' } });
}

export async function startServer({ port = 8790, env: extraEnv = {}, quiet = true } = {}) {
  const ROUTES = routes(), HEADERS = parseHeaders();
  const mw = await import(pathToFileURL(path.join(FUNCS, '_middleware.js')).href);
  const DB = makeDB();
  const ASSETS = { fetch: async u => asset(new URL(u.url ?? u).pathname) || new Response('Not found', { status: 404 }) };
  // In-memory stand-in for an R2 bucket (client file uploads)
  const r2 = new Map();
  const UPLOADS = { put: async (k, v) => { r2.set(k, new Uint8Array(v instanceof ArrayBuffer ? v : v.buffer ? v.buffer.slice(v.byteOffset, v.byteOffset + v.byteLength) : await new Response(v).arrayBuffer())); return {}; },
    get: async k => (r2.has(k) ? { body: new Blob([r2.get(k)]).stream(), size: r2.get(k).length } : null), delete: async k => { r2.delete(k); }, _keys: () => [...r2.keys()] };
  // Stand-in for Workers AI (Clip Studio): fake timed words for any audio, and three fake hook titles
  const AI = { run: async (model, input) => {
    if (/whisper/.test(model)) {
      const b = Uint8Array.from(input.audio || []), secs = b.length > 44 ? (b.length - 44) / 32000 : 0;
      const said = 'okay okay what was that noise oh no no no run run why is it chasing me what the hell'.split(' ');
      const words = []; for (let t = 0.3, i = 0; t < secs - 0.3 && i < 200; t += 0.42, i++) words.push({ word: said[i % said.length], start: +t.toFixed(2), end: +(t + 0.36).toFixed(2) });
      return { text: words.map(w => w.word).join(' '), word_count: words.length, words };
    }
    return { response: '1. It Was Behind Me The Whole Time\n2. Why Is It Chasing ME\n3. Run First, Ask Later' };
  } };
  const env = { ASSETS, ARCADE: DB, UPLOADS, AI, DASHBOARD_PASSWORD: PASSWORD, SECDIGEST_OUTSIDE: process.env.SECDIGEST_OUTSIDE, KOFI_VERIFICATION_TOKEN: 'tok-abc', CALENDAR_FEED_URL: 'https://calendar.test/feed.ics', ...(process.env.DECOYS ? { DECOYS: process.env.DECOYS } : {}), ...extraEnv };
  const server = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url, `http://${req.headers.host}`);
      const chunks = []; for await (const c of req) chunks.push(c);
      const headers = new Headers(); for (const [k, v] of Object.entries(req.headers)) if (typeof v === 'string') headers.set(k, v);
      headers.set('CF-Connecting-IP', req.headers['x-fake-ip'] || '1.2.3.4');
      const request = new Request(url, { method: req.method, headers, body: chunks.length && !['GET', 'HEAD'].includes(req.method) ? Buffer.concat(chunks) : undefined });
      if (req.headers['x-fake-country'] || req.headers['x-fake-asn']) Object.defineProperty(request, 'cf', { value: { country: req.headers['x-fake-country'] || undefined, asn: Number(req.headers['x-fake-asn']) || undefined, city: req.headers['x-fake-city'] || undefined } });  // like Cloudflare's request.cf
      const ctxEnv = { ...env };
      const waits = [];
      const runRoute = async () => {
        for (const r of ROUTES) {
          const m = url.pathname.match(r.re); if (!m) continue;
          const mod = await import(pathToFileURL(r.file).href);
          const name = 'onRequest' + req.method[0] + req.method.slice(1).toLowerCase();
          const fn = mod[name] || mod.onRequest;
          if (!fn) return new Response(null, { status: 405 });
          const params = Object.fromEntries(r.keys.map((k, i) => [k, decodeURIComponent(m[i + 1])]));
          return fn({ request, env: ctxEnv, params, waitUntil: p => waits.push(p), next: async () => asset(url.pathname) });
        }
        if (url.pathname.startsWith('/api/')) return null;
        return asset(url.pathname);
      };
      let out = await mw.onRequest({ request, env: ctxEnv, waitUntil: p => waits.push(p), next: runRoute });
      if (!out) out = (await ASSETS.fetch(new URL('/404.html', url))).status === 200 ? new Response(fs.readFileSync(path.join(DIST, '404.html')), { status: 404, headers: { 'Content-Type': 'text/html' } }) : new Response('Not found', { status: 404 });
      if (out.status === 404 && mw.withBaseHeaders && !out.headers.has('strict-transport-security')) out = mw.finishPage ? await mw.finishPage(out, url.pathname) : mw.withBaseHeaders(out, url.pathname);  // like Cloudflare, whose 404 page goes through the middleware too
      await Promise.allSettled(waits);
      const hs = new Headers(out.headers);
      if (!url.pathname.startsWith('/api/')) for (const rule of HEADERS) if (rule.re.test(url.pathname)) for (const [k, v] of rule.headers) if (!hs.has(k)) hs.set(k, v);
      const obj = {}; hs.forEach((v, k) => { if (k !== 'set-cookie') obj[k] = v; });
      const sc = out.headers.getSetCookie?.() || []; if (sc.length) obj['set-cookie'] = sc;
      res.writeHead(out.status, obj);
      res.end(out.body ? Buffer.from(await out.arrayBuffer()) : undefined);
    } catch (e) {
      if (!quiet) console.error(e);
      res.writeHead(500, { 'Content-Type': 'text/plain' }); res.end(String(e?.stack || e));
    }
  });
  // Keep idle connections open longer than the test client does, so a reused connection is never closed mid-request
  server.keepAliveTimeout = 65000; server.headersTimeout = 66000;
  await new Promise(r => server.listen(port, r));
  return { server, db: DB, env, url: `http://localhost:${server.address().port}`, close: () => new Promise(r => { server.close(r); server.closeAllConnections(); }) };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const s = await startServer({ port: Number(process.argv[2] || 8790), quiet: false });
  console.log(`Dev site on ${s.url} (dashboard password: ${PASSWORD})`);
}
