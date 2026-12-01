// /built/<code>: the "Built by Denizen Technologies" badge on a client's site (see lib/badges.js). Counts the visit for
// that job and sends people to the Work page with the referral filled in.
import { followBadge } from '../../lib/badges.js';
export async function onRequestGet({ env, params }) {
  let to = '/work/';
  try { if (env.ARCADE) to = await followBadge(env.ARCADE, params.code); } catch {}
  return new Response(null, { status: 302, headers: { Location: to, 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' } });
}
