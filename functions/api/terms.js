// GET /api/terms -> the current terms of service; ?v=N -> an older version (clients who signed it can still read it).
// Public. See lib/terms.js.
import { getTerms } from '../../lib/terms.js';
export async function onRequestGet({ env, request }) {
  const v = new URL(request.url).searchParams.get('v');
  let t = null;
  try { t = await getTerms(env.ARCADE, v && /^\d{1,4}$/.test(v) ? Number(v) : null); } catch { t = await getTerms(null); }
  return t ? Response.json(t, { headers: { 'Cache-Control': 'public, max-age=300' } }) : Response.json({ error: 'There’s no version with that number.' }, { status: 404 });
}
