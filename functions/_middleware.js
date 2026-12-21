// Runs before every request: maintenance mode for public pages, and keeping Captain's Quarters (/gear/), Transmissions and the VTuber debut page hidden
// (404) until they're switched on in the dashboard. /gear/?preview=1 always loads the page shell; the list itself then comes from the
// signed-in admin API, so only Dismeigh sees anything in a preview.
import { decoyGate } from '../lib/decoys.js';
import { withFieldCrypto } from '../lib/fieldcrypt.js';
import { maintenanceState, isPage, shopPage } from '../lib/maintenance.js';
import { gearOn, readContent } from '../lib/content.js';
import { debutOn } from '../lib/debut.js';
import { transmissionsLive } from '../lib/transmissions.js';
import { migrate, skipSchema } from '../lib/schema.js';
import { totTables, settle } from '../lib/thisorthat.js';
import { dispatchIssue } from '../lib/dispatch.js';
let cache = { at: 0, v: null }; // small per-server cache so most page loads skip the database
const hidden = { gear: { at: 0, on: false, test: /^\/gear(\/|\/index\.html)?$/, check: gearOn }, debut: { at: 0, on: false, test: /^\/debut(\/|\/index\.html)?$/, check: debutOn },
  transmissions: { own: true, at: 0, on: false, test: /^\/transmissions(\/|\/index\.html|\/post\/(index\.html)?)?$/, check: transmissionsLive } };
// Content Security Policy: the browser only runs scripts this site shipped. Inline scripts are allowed by their exact
// fingerprint (SHA-256), worked out here for each page as it's served, so editing a page never needs a manual update.
// Outside content is limited to the services the site actually embeds or calls.
const FRAMES = ['https://player.twitch.tv', 'https://clips.twitch.tv', 'https://www.youtube-nocookie.com', 'https://www.tiktok.com', 'https://open.spotify.com', 'https://w.soundcloud.com', 'https://ko-fi.com', 'https://challenges.cloudflare.com'];
const CONNECT = ['https://decapi.me', 'https://discord.com', 'https://cloudflareinsights.com'];
const CHECKUP_CONNECT = ['https://www.googleapis.com'];  // only on /checkup/ and the dashboard: Google's free PageSpeed test (check-ups, case-study results)
const DAYWEAVE_CONNECT = ['https://overpass-api.de', 'https://z.overpass-api.de', 'https://lz4.overpass-api.de', 'https://overpass.private.coffee', 'https://overpass.kumi.systems'];  // only on the DayWeaver app page: the phone searches OpenStreetMap for food rounds (their servers refuse Cloudflare's network)
const OVERLAY_CONNECT = ['wss://irc-ws.chat.twitch.tv'];  // only on /overlay/, the ghost logger and the homepage (chat steers Pluto while live): public chat, read-only and anonymous
const SCRIPTS = ['https://static.cloudflareinsights.com', 'https://challenges.cloudflare.com'];  // Cloudflare's visitor counter (if on) and Turnstile's human check (lib/turnstile.js)
const INLINE = /<script(?![^>]*\bsrc=)(?![^>]*type="application\/(?:ld\+)?json")[^>]*>([\s\S]*?)<\/script>/gi;
const b64 = buf => btoa(String.fromCharCode(...new Uint8Array(buf)));
export async function cspFor(html, path) {
  const hashes = [];
  for (const m of html.matchAll(INLINE)) if (m[1].trim()) hashes.push(`'sha256-${b64(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(m[1])))}'`);
  return [
    "default-src 'self'", `script-src 'self' ${SCRIPTS.join(' ')} ${[...new Set(hashes)].join(' ')}`.trim(), "style-src 'self' 'unsafe-inline'", "img-src 'self' data: blob: https:",
    "media-src 'self' blob:", "font-src 'self'", `connect-src 'self' ${[...CONNECT, ...(/^\/(checkup|dashboard)(\/|$)/.test(path) ? CHECKUP_CONNECT : []), ...(/^\/(index\.html)?$|^\/(overlay|dashboard\/remote)(\/|$)/.test(path) ? OVERLAY_CONNECT : []), ...(/^\/dayweave\/(index\.html)?$/.test(path) ? DAYWEAVE_CONNECT : [])].join(' ')}`, `frame-src ${FRAMES.join(' ')}`, "worker-src 'self'", "manifest-src 'self'",
    "object-src 'none'", "base-uri 'self'", "form-action 'self'", `frame-ancestors ${/^\/(dashboard|dayweave)(\/|$)/.test(path) ? "'none'" : "'self'"}`, 'upgrade-insecure-requests',
    'report-uri /api/csp', 'report-to csp',
  ].join('; ');
}
async function withCSP(res, path) {
  try {
    if (!res || !(res.headers.get('Content-Type') || '').includes('text/html')) return res;
    let html = await res.text();
    if (Date.now() - outageAt < 60000 && !/^\/dashboard(\/|$)/.test(path)) html = html.replace(/(<body[^>]*>)/i, `$1${OUTAGE_NOTE}`);
    const out = new Response(html, res);
    out.headers.set('Content-Security-Policy', await cspFor(html, path));
    out.headers.set('Reporting-Endpoints', 'csp="/api/csp"');  // where browsers send blocked-script reports
    out.headers.set('X-Content-Type-Options', 'nosniff');
    out.headers.set('Permissions-Policy', `camera=${/^\/dayweave\//.test(path) ? '(self)' : '()'}, microphone=${/^\/(dashboard\/nexus|dayweave)\//.test(path) ? '(self)' : '()'}, geolocation=${/^\/dayweave\//.test(path) ? '(self)' : '()'}, payment=(), usb=()`);  // DayWeaver's live barcode scanner needs the camera; NEXUS push-to-talk and DayWeaver voice notes need the mic (only when the person taps record)
    // Private-link pages (client status, invoice, agreement, sponsor report): never indexed, cached or leaked in a Referer
    if (/^\/(status|invoice|agree|sponsor|proposal|dayweave)\//.test(path)) { out.headers.set('Referrer-Policy', 'no-referrer'); out.headers.set('X-Robots-Tag', 'noindex, nofollow'); out.headers.set('Cache-Control', 'no-store'); }
    if (!out.headers.has('Referrer-Policy')) out.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
    return out;
  } catch { return res; }
}
// Ship map: the newest 3 notice-board posts are written into the page as it's served, so the map below doesn't jump
// down when they load (the page's script then fills in the rest, the same way)
const escHtml = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
async function withNotices(res, ctx, path) {
  if (!/^\/map\/(index\.html)?$/.test(path) || res.status !== 200 || !(res.headers.get('Content-Type') || '').includes('text/html')) return res;
  try {
    const { postLive } = await import('../lib/signal.js');
    const list = ((await readContent(ctx.env, 'updates', new URL(ctx.request.url).origin)).updates || []).filter(u => postLive(u)).slice(0, 3);
    if (!list.length) return res;
    const day = d => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-US', { timeZone: 'UTC', month: 'long', day: 'numeric', year: 'numeric' });
    const items = list.map(u => `<li class="new-item"><time class="new-date" datetime="${escHtml(u.date)}">${escHtml(day(u.date))}</time><h3 class="new-title">${escHtml(u.title)}</h3>${u.text ? `<p class="new-text">${escHtml(u.text)}</p>` : ''}${/^(https:\/\/|\/(?!\/))/.test(u.link || '') ? `<a class="new-link" href="${escHtml(u.link)}"${u.link.startsWith('https:') ? ' target="_blank" rel="noopener noreferrer"' : ''}>Check it out</a>` : ''}</li>`).join('');
    const html = (await res.text()).replace('<ol class="new-list" id="new-list"></ol>', `<ol class="new-list" id="new-list">${items}</ol>`).replace('<p class="log-empty" id="new-empty">Loading&hellip;</p>', '<p class="log-empty" id="new-empty"></p>');
    return new Response(html, res);
  } catch { return res; }
}
// Your Choice vote page: the link preview (Discord, texts) shows the current vote instead of a general title
async function withVoteCard(res, ctx, path) {
  if (!/^\/vote\/(index\.html)?$/.test(path) || res.status !== 200 || !ctx.env.ARCADE || !(res.headers.get('Content-Type') || '').includes('text/html')) return res;
  try {
    await totTables(ctx.env.ARCADE); await settle(ctx.env.ARCADE);
    const now = Date.now();
    const p = await ctx.env.ARCADE.prepare("SELECT prompt, options, stream_date FROM tot_polls WHERE status = 'set' AND started <= ? AND closes > ? ORDER BY closes LIMIT 1").bind(now, now).first();
    if (!p) return res;
    let opts = []; try { opts = JSON.parse(p.options); } catch {}
    const list = opts.length > 2 ? `${opts.slice(0, -1).join(', ')} or ${opts.at(-1)}` : opts.join(' or ');
    const title = escHtml(`Your Choice vote: ${list}?`), desc = escHtml(`${p.prompt} Tap to vote for what Dismeigh streams.`);
    const html = (await res.text())
      .replace(/(<meta property="og:title" content=")[^"]*(")/, `$1${title}$2`).replace(/(<meta name="twitter:title" content=")[^"]*(")/, `$1${title}$2`)
      .replace(/(<meta\s+property="og:description"\s+content=")[^"]*(")/, `$1${desc}$2`).replace(/(<meta\s+name="twitter:description"\s+content=")[^"]*(")/, `$1${desc}$2`);
    const out = new Response(html, res); out.headers.set('Cache-Control', 'no-cache'); return out;
  } catch { return res; }
}
// The Dispatch: a shared link (?m=YYYY-MM) previews that issue's headline instead of a general title
async function withDispatchCard(res, ctx) {
  const url = new URL(ctx.request.url);
  if (!/^\/dispatch\/(index\.html)?$/.test(url.pathname) || res.status !== 200 || !ctx.env.ARCADE || !(res.headers.get('Content-Type') || '').includes('text/html')) return res;
  try {
    const d = await dispatchIssue(ctx.env, (url.searchParams.get('m') || '').match(/^\d{4}-\d{2}$/)?.[0] || '', Date.now(), url.origin);
    const title = escHtml(`The Dismeigh Dispatch, ${d.name}: ${d.headline}`), desc = escHtml(`${d.deck} Issue No. ${d.issue}${d.early ? ' (early edition)' : ''}.`);
    const html = (await res.text())
      .replace(/(<meta property="og:title" content=")[^"]*(")/, `$1${title}$2`).replace(/(<meta name="twitter:title" content=")[^"]*(")/, `$1${title}$2`)
      .replace(/(<meta\s+property="og:description"\s+content=")[^"]*(")/, `$1${desc}$2`).replace(/(<meta\s+name="twitter:description"\s+content=")[^"]*(")/, `$1${desc}$2`)
      .replace(/(<meta property="og:url" content=")[^"]*(")/, `$1${escHtml(`${url.origin}/dispatch/?m=${d.month}`)}$2`)
      .replace(/(<meta (?:property="og:image"|name="twitter:image") content=")[^"]*(")/g, (m, a, z) => (d.photo ? `${a}${escHtml(url.origin + d.photo.src)}${z}` : m))
      .replace(/(<meta property="og:image:width" content=")[^"]*(")/, (m, a, z) => (d.photo ? `${a}${d.photo.w}${z}` : m))
      .replace(/(<meta property="og:image:height" content=")[^"]*(")/, (m, a, z) => (d.photo ? `${a}${d.photo.h}${z}` : m));
    const out = new Response(html, res); out.headers.set('Cache-Control', 'no-cache'); return out;
  } catch { return res; }
}
// One address per page for search engines: the bare domain sends people (and Google) to www with a permanent
// redirect, and Cloudflare's preview copies (*.pages.dev) are marked "don't index" so they never compete with the
// real site. (If Cloudflare already redirects the bare domain, this simply never runs.)
export function canonicalHost(request) {
  const u = new URL(request.url);
  if (u.hostname === 'denizen-dismeigh.com') { u.hostname = 'www.denizen-dismeigh.com'; u.protocol = 'https:'; return Response.redirect(u.toString(), 301); }
  return null;
}
export async function onRequest(ctx) {
  { const moved = canonicalHost(ctx.request); if (moved) return moved; }
  const res = await handle(ctx);
  if (res && /\.pages\.dev$/.test(new URL(ctx.request.url).hostname)) { try { const out = new Response(res.body, res); out.headers.set('X-Robots-Tag', 'noindex'); return out; } catch {} }
  return res;
}
async function handle(ctx) {
  const path = new URL(ctx.request.url).pathname;
  // Decoys (lib/decoys.js): bait paths, and visitors who touched them kept out of the API and dashboard for a day
  const gate = await decoyGate(ctx).catch(() => null);
  if (gate) return withBaseHeaders(gate, path);
  // Size cap on public data requests: none of the public forms, games or counters need more than a few KB, so a huge
  // body (meant to tie up the server) is turned away before anything reads it. File uploads (/api/jobfile, its own
  // 8 MB check) and the signed-in dashboard (/api/admin) have their own limits.
  { const big = tooBig(ctx.request, path); if (big) return withBaseHeaders(big, path); }
  const res = await route(ctx);
  if (res?.headers?.get('X-Edge-Cache') === 'HIT') return withBaseHeaders(res, path);  // a finished page straight from the edge cache
  const out = await withCSP(await withDispatchCard(await withVoteCard(await withNotices(res, ctx, path), ctx, path), ctx), path);
  return withBaseHeaders(ctx.edgeKey && out ? edgeStore(ctx, out) : out, path);
}
// Security headers on every response (pages, data, scripts, images, files, redirects, errors), not only on pages:
// - nosniff: browsers use a file only as the type the site says it is (an uploaded "image" can't run as a script)
// - HSTS: once seen, browsers only ever use HTTPS for a year, even if someone types http:// (not subdomains, so
//   nothing else on the domain is forced; turn on includeSubDomains only once every subdomain has HTTPS)
// - Cross-Origin-Resource-Policy: other sites can't load the private dashboard or the site's data into their pages
// - Cross-Origin-Opener-Policy on pages: a page opened from another site can't reach back into this one
// For the local dev server's 404 page: everything a Cloudflare 404 gets on its way through this middleware
export async function finishPage(res, path) { return withBaseHeaders(await withCSP(res, path), path); }
export function withBaseHeaders(res, path) {
  if (!res) return res;
  let out;
  try { out = new Response(res.body, res); } catch { return res; }  // a response that can't be copied stays as it is
  const h = out.headers, type = h.get('Content-Type') || '';
  h.set('X-Content-Type-Options', 'nosniff');
  h.set('Strict-Transport-Security', 'max-age=31536000');
  if (!h.has('Permissions-Policy')) h.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=(), usb=()');
  if (!h.has('Referrer-Policy')) h.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  if (/^\/(dashboard|api\/admin)(\/|\.|$)/.test(path) || /json/i.test(type)) { if (!h.has('Cross-Origin-Resource-Policy')) h.set('Cross-Origin-Resource-Policy', 'same-origin'); }
  if (type.includes('text/html') && !h.has('Cross-Origin-Opener-Policy')) h.set('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
  // Data and files from /api are never pages: no scripts, no plugins, and no other site can frame them
  if (/^\/api\//.test(path) && !type.includes('text/html') && !h.has('Content-Security-Policy')) h.set('Content-Security-Policy', "default-src 'none'; frame-ancestors 'none'; sandbox");
  return out;
}
export const PUBLIC_BODY_MAX = 128 * 1024;
export function tooBig(request, path) {
  if (!/^\/api\//.test(path) || /^\/api\/(admin|jobfile)(\/|$)/.test(path) || /^(GET|HEAD|OPTIONS)$/.test(request.method)) return null;
  const len = Number(request.headers.get('Content-Length') || 0);
  return len > (/^\/api\/dw\/(photo|schedule-read|recipe-read|pantry-read|share-read|sitter-photo|audio|fit-read|fit-photo)$/.test(path) ? 3 * 1024 * 1024 : PUBLIC_BODY_MAX) ? Response.json({ error: 'That request is too big.' }, { status: 413, headers: { 'Cache-Control': 'no-store' } }) : null;
}
// ---------- Edge cache ----------
// Finished public pages (after the checks above, the Ship map notices and the CSP fingerprints) are kept in Cloudflare's
// cache for about a minute, so most visits skip the database and the page work entirely. Only plain GETs of public pages
// with no query (tracking tags like ?src= are ignored) are kept; private-link pages, the dashboard, the stream overlay,
// previews, hidden pages, maintenance mode and anything that sets a cookie never are. Browsers keep their usual rules.
const EDGE_SECONDS = 60;
const EDGE_SKIP = /^\/(dashboard|overlay|status|invoice|agree|sponsor|proposal|api|go|built)(\/|$)/;
const TRACKING = /^(src|source|ref|utm_[a-z]+|fbclid|gclid|igshid|si)$/i;
export function edgeKeyFor(request) {
  if (request.method !== 'GET' || typeof caches === 'undefined') return null;
  const url = new URL(request.url);
  if (EDGE_SKIP.test(url.pathname) || !isPage(url.pathname)) return null;
  for (const k of [...url.searchParams.keys()]) { if (!TRACKING.test(k)) return null; }
  return new Request(`${url.origin}${url.pathname}?__edge=1`);
}
async function edgeLookup(ctx) {
  const key = edgeKeyFor(ctx.request); if (!key) return null;
  const hit = await caches.default.match(key).catch(() => null);
  if (hit) {
    const out = new Response(hit.body, hit);
    const cc = hit.headers.get('X-Browser-Cache'); out.headers.delete('X-Browser-Cache');
    if (cc && cc !== 'none') out.headers.set('Cache-Control', cc); else out.headers.delete('Cache-Control');
    out.headers.set('X-Edge-Cache', 'HIT');
    return out;
  }
  ctx.edgeKey = key;
  return null;
}
function edgeStore(ctx, res) {
  if (res.status !== 200 || res.headers.has('Set-Cookie') || !(res.headers.get('Content-Type') || '').includes('text/html') || /no-store|private/.test(res.headers.get('Cache-Control') || '') || Date.now() - outageAt < 60000) return res;
  const copy = new Response(res.clone().body, res);
  copy.headers.set('X-Browser-Cache', res.headers.get('Cache-Control') || 'none');
  copy.headers.set('Cache-Control', `public, max-age=${EDGE_SECONDS}`);
  const job = caches.default.put(ctx.edgeKey, copy).catch(() => {});
  if (ctx.waitUntil) ctx.waitUntil(job);
  const out = new Response(res.body, res); out.headers.set('X-Edge-Cache', 'MISS');
  return out;
}
// ---------- Outage mode ----------
// Public data the site shows (schedule, content, answers, Ship's Log...) is the same for everyone, so a recent good
// copy is kept in Cloudflare's cache. If the database is down and a request fails, visitors get that saved copy
// (marked X-Served-From: saved-copy) instead of an error, and pages show a small "some features are resting" note.
// Anything personal to one visitor (their game night spot, their votes) is never saved or served this way.
const LASTGOOD = [/^\/api\/(site|schedule|ask|log|goal|deaths|debut|reviews|rewind|youtube)$/, /^\/api\/content\/[a-z]+$/, /^\/api\/arcade\/scores$/];
const saved = new Map();  // when each copy was last refreshed by this server (refresh at most every 10 minutes)
let outageAt = 0;         // last time the database failed while serving a page
const savedKey = url => new Request(`${url.origin}/__saved-copy${url.pathname}${url.search}`);
async function withSavedCopy(ctx, url) {
  const store = typeof caches !== 'undefined' ? caches.default : null;
  let res = null;
  try { res = await ctx.next(); } catch { res = null; }
  if (res && res.status < 500) {
    if (store && res.status === 200 && Date.now() - (saved.get(url.pathname + url.search) || 0) > 600000) {
      saved.set(url.pathname + url.search, Date.now());
      const copy = new Response(res.clone().body, { headers: { 'Content-Type': res.headers.get('Content-Type') || 'application/json', 'Cache-Control': 'public, max-age=1209600' } });
      const job = store.put(savedKey(url), copy).catch(() => {});
      if (ctx.waitUntil) ctx.waitUntil(job);
    }
    return res;
  }
  // The live version failed: hand out the saved copy if there is one
  outageAt = Date.now();
  const old = store ? await store.match(savedKey(url)).catch(() => null) : null;
  if (!old) return res || new Response(JSON.stringify({ error: 'This part of the site is resting for a bit. Try again soon.' }), { status: 503, headers: { 'Content-Type': 'application/json' } });
  const out = new Response(old.body, { status: 200, headers: { 'Content-Type': old.headers.get('Content-Type') || 'application/json', 'Cache-Control': 'no-store', 'X-Served-From': 'saved-copy' } });
  return out;
}
const OUTAGE_NOTE = '<div class="outage-note" role="status">Some features are resting for a bit. Everything you can see still works; posting and sign-ups will be back soon.</div>';

async function route(ctx) {
  const { request, env, next } = ctx;
  const url = new URL(request.url), path = url.pathname;
  // Database schema: bring it up to date once (lib/schema.js), then skip per-feature schema checks for this request
  if (env.ARCADE) {
    try { await migrate(env.ARCADE); env.ARCADE = skipSchema(env.ARCADE); } catch {}
    env.ARCADE = withFieldCrypto(env.ARCADE, env);  // client details encrypted at rest (lib/fieldcrypt.js)  // if it fails, features still create their own tables
  }
  // What's new moved onto the Ship map page
  if (/^\/new(\/|\/index\.html)?$/.test(path)) return Response.redirect(new URL('/map/#new', request.url).toString(), 301);
  // Old pages: the Ship's Log and Ask the Captain are now the two tabs of Crew mail (any #q-123 in the old link carries
  // over on its own), and the Wallpapers page is gone
  if (/^\/(log|ask)(\/|\/index\.html)?$/.test(path)) {
    const u = new URL(request.url), q = new URLSearchParams(u.search);
    if (path.startsWith('/ask')) q.set('tab', 'ask');
    return Response.redirect(new URL(`/mail/${q.size ? `?${q}` : ''}`, request.url).toString(), 301);
  }
  if (/^\/wallpapers(\/|\/index\.html)?$/.test(path)) return Response.redirect(new URL('/map/', request.url).toString(), 301);
  if (request.method === 'GET' && LASTGOOD.some(r => r.test(path))) return withSavedCopy(ctx, url);
  if (!['GET', 'HEAD'].includes(request.method) || !env.ARCADE || !isPage(path)) return next();
  try {
    if (Date.now() - cache.at > 15000) { await env.ARCADE.prepare('SELECT 1 AS ok').first(); cache = { at: Date.now(), v: await maintenanceState(env.ARCADE) }; }  // the SELECT notices an outage
    if (cache.v?.on || path === '/maintenance.html') return shopPage(env, request, cache.v?.note || '');
    // Pages that stay hidden until switched on in the dashboard (Captain's Quarters, Transmissions, VTuber debut). ?preview=1 loads the shell only.
    const h = Object.values(hidden).find(x => x.test.test(path));
    if (h) {
      if (h.own || Date.now() - h.at > 15000) { h.on = await h.check(env.ARCADE); h.at = Date.now(); }  // own: the check keeps its own cache
      if (!h.on && new URL(request.url).searchParams.get('preview') !== '1') {
        const page = await env.ASSETS.fetch(new URL('/404.html', request.url));
        return new Response(page.body, { status: 404, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' } });
      }
      const res = await next(); const out = new Response(res.body, res); out.headers.set('Cache-Control', 'no-store'); return out;
    }
  } catch { outageAt = Date.now(); }  // the database didn't answer: pages still load, with the "resting" note
  if (Date.now() - outageAt > 60000) { const hit = await edgeLookup(ctx); if (hit) return hit; }
  return next();
}
