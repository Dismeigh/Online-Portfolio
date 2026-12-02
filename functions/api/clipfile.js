// GET /api/clipfile?slot=N (video, supports Range) or ?slot=N&poster=1: a home page clip uploaded in the dashboard
import { clipTables, slotFile } from '../../lib/clipslots.js';
export async function onRequestGet({ env, request }) {
  try { if (env.ARCADE) { await clipTables(env.ARCADE); const r = await slotFile(env, request); if (r) return r; } } catch {}
  return new Response('Not found', { status: 404 });
}
