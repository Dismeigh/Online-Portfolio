// GET /api/clipslots -> { slots: [{ slot, src, poster, label }] }: home page clip spots swapped in the dashboard (others keep the built-in clip)
import { clipTables, slotList } from '../../lib/clipslots.js';
export async function onRequestGet({ env }) {
  let slots = [];
  try { if (env.ARCADE) { await clipTables(env.ARCADE); slots = await slotList(env.ARCADE); } } catch {}
  return Response.json({ slots: slots.map(({ at, ...s }) => s) }, { headers: { 'Cache-Control': 'public, max-age=60' } });
}
