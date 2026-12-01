// GET /api/cases: published case studies for the Work page (see lib/cases.js)
import { caseTables, publicCases } from '../../lib/cases.js';
export async function onRequestGet({ env }) {
  if (!env.ARCADE) return Response.json({ cases: [] });
  try { await caseTables(env.ARCADE); return Response.json(await publicCases(env.ARCADE), { headers: { 'Cache-Control': 'public, max-age=60' } }); }
  catch { return Response.json({ cases: [] }); }
}
