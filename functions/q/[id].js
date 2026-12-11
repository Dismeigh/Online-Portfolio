// /q/<id>: share link for one answered Ask the Captain question. Link previews (Discord, X, iMessage...) get the
// question as the title and the start of the answer as the description; people are sent on to it on Crew mail (/mail/).
// Only answered, visible questions work; anything else is a 404. No visitor data is read or kept.
import { askTables } from '../../lib/ask.js';
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const cut = (s, n) => { s = String(s).replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n - 1).replace(/\s+\S*$/, '') + '…' : s; };
export async function onRequestGet({ params, env, request }) {
  const id = /^\d{1,9}$/.test(params?.id || '') ? Number(params.id) : 0;
  let row = null;
  try { if (id && env.ARCADE) { await askTables(env.ARCADE); row = await env.ARCADE.prepare('SELECT id, q, answer FROM questions WHERE id = ? AND answered_at IS NOT NULL AND hidden = 0').bind(id).first(); } } catch {}
  if (!row) {
    const page = env.ASSETS ? await env.ASSETS.fetch(new URL('/404.html', request.url)) : null;
    return new Response(page ? page.body : 'Not found', { status: 404, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } });
  }
  const origin = 'https://www.denizen-dismeigh.com', to = `/mail/#q-${row.id}`, title = `Q: ${cut(row.q, 90)}`, desc = `Dismeigh answers: ${cut(row.answer, 180)}`;
  const html = `<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"><title>${esc(title)} | Ask the Captain</title>
<meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex">
<meta name="description" content="${esc(desc)}"><link rel="canonical" href="${origin}${to}">
<meta property="og:type" content="article"><meta property="og:site_name" content="Dismeigh"><meta property="og:url" content="${origin}/q/${row.id}">
<meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}">
<meta property="og:image" content="${origin}/share-card-bebop.jpg"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image"><meta name="theme-color" content="#14110f">
<meta http-equiv="refresh" content="0; url=${to}"></head>
<body style="background:#14110f;color:#efe6d2;font-family:sans-serif;padding:2rem"><p><a href="${to}" style="color:#e3a92b">Read the answer on Ask the Captain</a></p></body></html>`;
  return new Response(html, { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'public, max-age=300', 'X-Robots-Tag': 'noindex' } });
}
