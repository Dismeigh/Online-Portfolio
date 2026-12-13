// /transmissions/feed.xml: an RSS feed of the newest published posts (titles, summaries, links). 404 until the first
// post is out, like the rest of Transmissions. See lib/transmissions.js.
import { transmissionsForFeed, CATEGORIES } from '../../lib/transmissions.js';
const x = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }[c])).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '');
export async function onRequestGet({ env }) {
  let posts = []; try { if (env.ARCADE) posts = await transmissionsForFeed(env.ARCADE); } catch {}
  if (!posts.length) return new Response('Not found', { status: 404, headers: { 'X-Robots-Tag': 'noindex' } });
  const B = 'https://www.denizen-dismeigh.com';
  const items = posts.map(p => `    <item>\n      <title>${x(p.title)}</title>\n      <link>${B}/transmissions/${p.slug}/</link>\n      <guid isPermaLink="true">${B}/transmissions/${p.slug}/</guid>\n      <pubDate>${new Date(p.publish_at).toUTCString()}</pubDate>\n      <category>${x(CATEGORIES[p.category] || '')}</category>\n${p.summary ? `      <description>${x(p.summary)}</description>\n` : ''}    </item>`).join('\n');
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">\n  <channel>\n    <title>Transmissions | Dismeigh</title>\n    <link>${B}/transmissions/</link>\n    <atom:link href="${B}/transmissions/feed.xml" rel="self" type="application/rss+xml"/>\n    <description>Posts from Dismeigh: stream notes, dev logs, the Garage, voice acting and life aboard the ship.</description>\n    <language>en-us</language>\n    <lastBuildDate>${new Date(posts[0].publish_at).toUTCString()}</lastBuildDate>\n${items}\n  </channel>\n</rss>\n`;
  return new Response(xml, { headers: { 'Content-Type': 'application/rss+xml; charset=utf-8', 'Cache-Control': 'public, max-age=600' } });
}
