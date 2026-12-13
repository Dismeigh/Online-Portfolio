// GET /api/transmissions: the published posts, newest first (?cat= one category). ?slug=<slug>: one post with its body
// and the posts either side. Public, read-only; drafts and scheduled posts never appear. See lib/transmissions.js.
import { transmissionTables, transmissionsPublic, transmissionPost, CATEGORIES } from '../../lib/transmissions.js';
export async function onRequestGet({ env, request }) {
  const json = (v, s = 200) => new Response(JSON.stringify(v), { status: s, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': s === 200 ? 'public, max-age=120' : 'no-store' } });
  const q = new URL(request.url).searchParams;
  try {
    if (!env.ARCADE) return json({ posts: [], categories: CATEGORIES });
    await transmissionTables(env.ARCADE);
    if (q.has('slug')) { const p = await transmissionPost(env.ARCADE, q.get('slug')); return p ? json({ post: p }) : json({ error: 'Not found.' }, 404); }
    return json(await transmissionsPublic(env.ARCADE, { cat: q.get('cat') || '' }));
  } catch { return json({ posts: [], categories: CATEGORIES }); }
}
