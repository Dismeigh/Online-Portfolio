// /sitemap.xml: the static sitemap (dist/sitemap.xml), plus the sections that are hidden until Dismeigh fills them
// in, once they're live: Captain's Quarters (/gear/) and Transmissions with each published post.
import { livePages } from '../lib/livepages.js';
import { transmissionsForFeed } from '../lib/transmissions.js';
export async function onRequestGet({ env, request }) {
  const base = await env.ASSETS.fetch(new URL('/sitemap.xml', request.url));
  let xml = await base.text();
  try {
    const live = await livePages(env), B = 'https://www.denizen-dismeigh.com', day = t => new Date(t).toISOString().slice(0, 10), add = [];
    if (live.gear) add.push(`  <url><loc>${B}/gear/</loc></url>`);
    if (live.transmissions) {
      const posts = await transmissionsForFeed(env.ARCADE);
      add.push(`  <url><loc>${B}/transmissions/</loc>${posts[0] ? `<lastmod>${day(posts[0].publish_at)}</lastmod>` : ''}</url>`);
      for (const p of posts) add.push(`  <url><loc>${B}/transmissions/${p.slug}/</loc><lastmod>${day(Math.max(p.publish_at, p.updated))}</lastmod></url>`);
    }
    if (add.length) xml = xml.replace('</urlset>', `${add.join('\n')}\n</urlset>`);
  } catch {}
  return new Response(xml, { headers: { 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'public, max-age=3600' } });
}
