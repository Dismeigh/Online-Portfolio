// POST /api/vitals { p, d, lcp, cls, inp, ttfb } -> 204. Real-world speed numbers for one page view (lib/vitals.js).
import { sameOrigin } from '../../lib/arcade.js';
import { vitalsTables, recordVitals } from '../../lib/vitals.js';
export async function onRequestPost({ request, env }) {
  if (!env.ARCADE || !sameOrigin(request)) return new Response(null, { status: 204 });
  try { const raw = (await request.text()).slice(0, 400); await vitalsTables(env.ARCADE); await recordVitals(env.ARCADE, JSON.parse(raw)); } catch {}
  return new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store' } });
}
