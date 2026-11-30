// Runs before every request: maintenance mode for public pages, and keeping the Gear and VTuber debut pages hidden
// (404) until they're switched on in the dashboard. /gear/?preview=1 always loads the page shell; the list itself then comes from the
// signed-in admin API, so only Dismeigh sees anything in a preview.
import { maintenanceState, isPage, shopPage } from '../lib/maintenance.js';
import { gearOn } from '../lib/content.js';
import { debutOn } from '../lib/debut.js';
import { migrate, skipSchema } from '../lib/schema.js';
let cache = { at: 0, v: null }; // small per-server cache so most page loads skip the database
const hidden = { gear: { at: 0, on: false, test: /^\/gear(\/|\/index\.html)?$/, check: gearOn }, debut: { at: 0, on: false, test: /^\/debut(\/|\/index\.html)?$/, check: debutOn } };
// Content Security Policy: the browser only runs scripts this site shipped. Inline scripts are allowed by their exact
// fingerprint (SHA-256), worked out here for each page as it's served, so editing a page never needs a manual update.
// Outside content is limited to the services the site actually embeds or calls.
const FRAMES = ['https://player.twitch.tv', 'https://clips.twitch.tv', 'https://www.youtube-nocookie.com', 'https://www.tiktok.com', 'https://open.spotify.com', 'https://w.soundcloud.com', 'https://ko-fi.com'];
const CONNECT = ['https://decapi.me', 'https://discord.com', 'https://cloudflareinsights.com'];
const SCRIPTS = ['https://static.cloudflareinsights.com'];  // Cloudflare's own visitor counter, if it's switched on
const INLINE = /<script(?![^>]*\bsrc=)(?![^>]*type="application\/(?:ld\+)?json")[^>]*>([\s\S]*?)<\/script>/gi;
const b64 = buf => btoa(String.fromCharCode(...new Uint8Array(buf)));
export async function cspFor(html, path) {
  const hashes = [];
  for (const m of html.matchAll(INLINE)) if (m[1].trim()) hashes.push(`'sha256-${b64(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(m[1])))}'`);
  return [
    "default-src 'self'", `script-src 'self' ${SCRIPTS.join(' ')} ${[...new Set(hashes)].join(' ')}`.trim(), "style-src 'self' 'unsafe-inline'", "img-src 'self' data: blob: https:",
    "media-src 'self' blob:", "font-src 'self'", `connect-src 'self' ${CONNECT.join(' ')}`, `frame-src ${FRAMES.join(' ')}`, "worker-src 'self'", "manifest-src 'self'",
    "object-src 'none'", "base-uri 'self'", "form-action 'self'", `frame-ancestors ${/^\/dashboard(\/|$)/.test(path) ? "'none'" : "'self'"}`, 'upgrade-insecure-requests',
  ].join('; ');
}
async function withCSP(res, path) {
  try {
    if (!res || !(res.headers.get('Content-Type') || '').includes('text/html')) return res;
    const html = await res.text();
    const out = new Response(html, res);
    out.headers.set('Content-Security-Policy', await cspFor(html, path));
    out.headers.set('X-Content-Type-Options', 'nosniff');
    out.headers.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=(), usb=()');
    if (!out.headers.has('Referrer-Policy')) out.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
    return out;
  } catch { return res; }
}
export async function onRequest(ctx) {
  const res = await route(ctx);
  return withCSP(res, new URL(ctx.request.url).pathname);
}
async function route(ctx) {
  const { request, env, next } = ctx;
  const path = new URL(request.url).pathname;
  // Database schema: bring it up to date once (lib/schema.js), then skip per-feature schema checks for this request
  if (env.ARCADE) {
    try { await migrate(env.ARCADE); env.ARCADE = skipSchema(env.ARCADE); } catch {}  // if it fails, features still create their own tables
  }
  // What's new moved onto the Ship map page
  if (/^\/new(\/|\/index\.html)?$/.test(path)) return Response.redirect(new URL('/map/#new', request.url).toString(), 301);
  if (!['GET', 'HEAD'].includes(request.method) || !env.ARCADE || !isPage(path)) return next();
  try {
    if (Date.now() - cache.at > 15000) cache = { at: Date.now(), v: await maintenanceState(env.ARCADE) };
    if (cache.v?.on || path === '/maintenance.html') return shopPage(env, request, cache.v?.note || '');
    // Pages that stay hidden until switched on in the dashboard (Gear, VTuber debut). ?preview=1 loads the shell only.
    const h = Object.values(hidden).find(x => x.test.test(path));
    if (h) {
      if (Date.now() - h.at > 15000) { h.on = await h.check(env.ARCADE); h.at = Date.now(); }
      if (!h.on && new URL(request.url).searchParams.get('preview') !== '1') {
        const page = await env.ASSETS.fetch(new URL('/404.html', request.url));
        return new Response(page.body, { status: 404, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' } });
      }
      const res = await next(); const out = new Response(res.body, res); out.headers.set('Cache-Control', 'no-store'); return out;
    }
  } catch {}
  return next();
}
