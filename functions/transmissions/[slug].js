// /transmissions/<slug>/: one post. Serves the post template with the title, summary, cover and address filled in
// (for search engines and link previews); the body itself is drawn on the page from /api/transmissions?slug=.
// A post that isn't published (or whose day hasn't come) is a plain 404. /transmissions/post/ is the template and
// only opens with ?preview=1 (the signed-in dashboard's preview). See lib/transmissions.js.
import { transmissionTables, transmissionPost } from '../../lib/transmissions.js';
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export async function onRequestGet(ctx) {
  const { request, env, params } = ctx, slug = String(params.slug || ''), url = new URL(request.url);
  if (slug.includes('.')) return ctx.next();
  if (slug === 'post') return url.searchParams.get('preview') === '1' ? ctx.next() : notFound(env, url);
  if (!/^[a-z0-9-]{1,60}$/.test(slug)) return notFound(env, url);
  if (!url.pathname.endsWith('/')) return Response.redirect(`${url.origin}/transmissions/${slug}/`, 301);
  let p = null; try { if (env.ARCADE) { await transmissionTables(env.ARCADE); p = await transmissionPost(env.ARCADE, slug); } } catch {}
  if (!p) return notFound(env, url);
  const tpl = await env.ASSETS.fetch(new URL('/transmissions/post/', url.origin));
  const title = esc(`${p.title} | Transmissions | Dismeigh`), desc = esc((p.summary || p.body).replace(/\s+/g, ' ').slice(0, 200));
  const canon = esc(`https://www.denizen-dismeigh.com/transmissions/${slug}/`);
  let html = (await tpl.text())
    .replace(/<title>[^<]*<\/title>/, `<title>${title}</title>`)
    .replace(/(<meta property="og:title" content=")[^"]*(")/, `$1${title}$2`)
    .replace(/(<meta\s+name="description"\s+content=")[^"]*(")/, `$1${desc}$2`).replace(/(<meta\s+property="og:description"\s+content=")[^"]*(")/, `$1${desc}$2`)
    .replace(/(<link rel="canonical" href=")[^"]*(")/, `$1${canon}$2`).replace(/(<meta property="og:url" content=")[^"]*(")/, `$1${canon}$2`)
    .replace('<meta property="og:type" content="website">', `<meta property="og:type" content="article">\n  <meta property="article:published_time" content="${new Date(p.date).toISOString()}">`)
    .replace('<h1 class="tx-h" id="tx-h">Loading&hellip;</h1>', `<h1 class="tx-h" id="tx-h">${esc(p.title)}</h1>`);
  if (p.cover) html = html.replace(/(<meta property="og:image" content=")[^"]*(")/, `$1${esc(`https://www.denizen-dismeigh.com${p.cover.src}`)}$2`);
  const ld = { '@context': 'https://schema.org', '@type': 'BlogPosting', headline: p.title, datePublished: new Date(p.date).toISOString(), author: { '@type': 'Person', name: 'Dismeigh', url: 'https://www.denizen-dismeigh.com/' }, mainEntityOfPage: `https://www.denizen-dismeigh.com/transmissions/${slug}/`, ...(p.summary ? { description: p.summary } : {}) };
  html = html.replace('</head>', `  <script type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script>\n</head>`);
  return new Response(html, { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache' } });
}
async function notFound(env, url) {
  const r = await env.ASSETS.fetch(new URL('/404.html', url.origin)).catch(() => null);
  return new Response(r ? await r.text() : 'Not found', { status: 404, headers: { 'Content-Type': 'text/html; charset=utf-8', 'X-Robots-Tag': 'noindex' } });
}
