// GET /api/sponsor?t=<code>: a sponsor's private report (see lib/sponsors.js). Only someone with the link can read it.
import { sponsorTables, dealReport } from '../../lib/sponsors.js';
import { statTables } from '../../lib/streamstats.js';
const out = (d, s = 200) => Response.json(d, { status: s, headers: { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex', 'Referrer-Policy': 'no-referrer' } });
export async function onRequestGet({ request, env }) {
  if (!env.ARCADE) return out({ error: 'Offline.' }, 503);
  try {
    await sponsorTables(env.ARCADE); await statTables(env.ARCADE);
    const r = await dealReport(env.ARCADE, new URL(request.url).searchParams.get('t'));
    return r ? out(r) : out({ error: 'This report link isn’t active. Ask Dismeigh for a new one.' }, 404);
  } catch { return out({ error: 'Something went wrong. Try again.' }, 500); }
}
