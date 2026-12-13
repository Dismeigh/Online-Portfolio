// GET /api/creatorstat: the footer odometer's creator statistic (or { on: false }). Public. See lib/creatorstat.js.
import { creatorStat } from '../../lib/creatorstat.js';
export async function onRequestGet({ env }) {
  let d = { on: false };
  try { if (env.ARCADE) d = await creatorStat(env); } catch {}
  return Response.json(d, { headers: { 'Cache-Control': 'public, max-age=600' } });
}
