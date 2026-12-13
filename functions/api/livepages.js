// GET /api/livepages -> { gear, transmissions }: which hidden-until-ready sections are live, so the menu can show
// their links. Public, true/false only. See lib/livepages.js.
import { livePages } from '../../lib/livepages.js';
export async function onRequestGet({ env }) {
  let v = { gear: false, transmissions: false }; try { v = await livePages(env); } catch {}
  return Response.json(v, { headers: { 'Cache-Control': 'public, max-age=300' } });
}
