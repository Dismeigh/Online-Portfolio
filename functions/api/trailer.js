// GET /api/trailer: the homepage intro trailer, or { on: false } while it's hidden. Public. See lib/trailer.js.
import { trailerPublic } from '../../lib/trailer.js';
export async function onRequestGet({ env }) {
  let d = { on: false };
  try { if (env.ARCADE) d = await trailerPublic(env.ARCADE); } catch {}
  return Response.json(d, { headers: { 'Cache-Control': 'public, max-age=60' } });
}
