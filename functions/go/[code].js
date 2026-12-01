// /go/<code>: a sponsor's tracked link (see lib/sponsors.js). Sends people to the sponsor's site and counts the tap.
import { sponsorTables, followLink } from '../../lib/sponsors.js';
import { visitorKey } from '../../lib/arcade.js';
export async function onRequestGet({ request, env, params }) {
  const code = String(params.code || '').toLowerCase();
  let to = null;
  try {
    if (env.ARCADE) { await sponsorTables(env.ARCADE); to = await followLink(env.ARCADE, code, await visitorKey(request, env), request.headers.get('User-Agent') || ''); }
  } catch {}
  if (!to) return new Response(null, { status: 302, headers: { Location: '/', 'Cache-Control': 'no-store' } });
  return new Response(null, { status: 302, headers: { Location: to, 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' } });
}
