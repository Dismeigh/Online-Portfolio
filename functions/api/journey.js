// GET /api/journey: the published milestones of The Journey So Far (/journey/), numbered, with their pictures.
// GET /api/journey?featured=1: up to 3 featured ones for the homepage preview. Public, read-only. See lib/journey.js.
import { journeyTables, journeyPublic, journeyFeatured } from '../../lib/journey.js';
export async function onRequestGet({ env, request }) {
  const json = (v, s = 200) => new Response(JSON.stringify(v), { status: s, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'public, max-age=120' } });
  try {
    if (!env.ARCADE) return json({ sessions: [], next: null });
    await journeyTables(env.ARCADE);
    if (new URL(request.url).searchParams.get('featured')) return json({ featured: await journeyFeatured(env.ARCADE) });
    return json(await journeyPublic(env.ARCADE));
  } catch { return json({ sessions: [], next: null }); }
}
