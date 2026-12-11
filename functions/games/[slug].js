// /games/<slug>/: one game's page in the Game library. Serves the game page template with that game's title and
// description filled in (for search engines and link previews); /games/ itself is the static library page, and the
// page's own script files pass straight through.
import { gamePage } from '../../lib/games.js';
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export async function onRequestGet(ctx) {
  const { request, env, params } = ctx, slug = String(params.slug || '');
  if (slug.includes('.')) return ctx.next();  // the page's own files (games.js, game.js)
  const url = new URL(request.url);
  if (!/^[a-z0-9-]{1,64}$/.test(slug) || slug === 'game') return notFound(env, url);
  if (!url.pathname.endsWith('/')) return Response.redirect(`${url.origin}/games/${slug}/`, 301);
  let g = null; try { g = env.ARCADE ? await gamePage(env, slug, url.origin) : null; } catch {}
  if (!g) return notFound(env, url);
  const tpl = await env.ASSETS.fetch(new URL('/games/game/', url.origin));
  const title = esc(`${g.name} | Game library | Dismeigh`);
  const desc = esc(`${g.name} on Dismeigh's stream: ${g.hours} hours over ${g.streams} stream${g.streams === 1 ? '' : 's'}${g.choiceWins ? `, ${g.choiceWins} Your Choice win${g.choiceWins === 1 ? '' : 's'}` : ''}${g.verdict ? `, rated ${g.verdict.score}/5` : ''}.`);
  const canon = esc(`https://www.denizen-dismeigh.com/games/${slug}/`);
  const html = (await tpl.text())
    .replace(/<title>[^<]*<\/title>/, `<title>${title}</title>`)
    .replace(/(<meta property="og:title" content=")[^"]*(")/, `$1${title}$2`).replace(/(<meta name="twitter:title" content=")[^"]*(")/, `$1${title}$2`)
    .replace(/(<meta\s+name="description"\s+content=")[^"]*(")/, `$1${desc}$2`).replace(/(<meta\s+property="og:description"\s+content=")[^"]*(")/, `$1${desc}$2`).replace(/(<meta\s+name="twitter:description"\s+content=")[^"]*(")/, `$1${desc}$2`)
    .replace(/(<link rel="canonical" href=")[^"]*(")/, `$1${canon}$2`).replace(/(<meta property="og:url" content=")[^"]*(")/, `$1${canon}$2`)
    .replace('  <meta name="robots" content="noindex">\n', '')
    .replace('<h1 class="split-title" id="g-name">Loading&hellip;</h1>', `<h1 class="split-title" id="g-name">${esc(g.name)}</h1>`);
  return new Response(html, { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache' } });
}
async function notFound(env, url) {
  const r = await env.ASSETS.fetch(new URL('/404.html', url.origin)).catch(() => null);
  return new Response(r ? await r.text() : 'Not found', { status: 404, headers: { 'Content-Type': 'text/html; charset=utf-8' } });
}
