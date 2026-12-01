// POST /api/checkup { e } -> 204. Counts one free check-up thing (see lib/checkups.js). Only a count per day is kept.
import { sameOrigin } from '../../lib/arcade.js';
import { checkupTables, countCheckup } from '../../lib/checkups.js';
export async function onRequestPost({ request, env }) {
  if (!env.ARCADE || !sameOrigin(request)) return new Response(null, { status: 204 });
  try { let e = ''; try { ({ e } = JSON.parse((await request.text()).slice(0, 200))); } catch {} await checkupTables(env.ARCADE); await countCheckup(env.ARCADE, e); } catch {}
  return new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store' } });
}
