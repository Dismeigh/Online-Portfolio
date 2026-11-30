// POST /api/card { e } -> 204. Business card funnel: counts one thing a card scanner did (see lib/cardfunnel.js).
// Nothing about the visitor is stored, only a count per thing per day.
import { sameOrigin } from '../../lib/arcade.js';
import { cardTables, countCardEvent } from '../../lib/cardfunnel.js';
export async function onRequestPost({ request, env }) {
  if (!env.ARCADE || !sameOrigin(request)) return new Response(null, { status: 204 });
  try { let e = ''; try { ({ e } = JSON.parse((await request.text()).slice(0, 200))); } catch {} await cardTables(env.ARCADE); await countCardEvent(env.ARCADE, e); } catch {}
  return new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store' } });
}
