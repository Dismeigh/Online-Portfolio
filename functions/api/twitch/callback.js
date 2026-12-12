// GET /api/twitch/callback: Twitch sends Dismeigh back here after approving the site (Connect Twitch, Streams tab).
// The one-time code in "state" proves it started from the dashboard; only the dismeigh account is accepted.
import { finishConnect } from '../../../lib/twitchevents.js';
export async function onRequestGet({ request, env }) {
  const u = new URL(request.url), back = r => Response.redirect(`${u.origin}/dashboard/#streams:twitch-${r}`, 303);
  if (u.searchParams.get('error')) return back('0');
  const r = await finishConnect(env, u.origin, u.searchParams.get('code'), u.searchParams.get('state')).catch(e => ({ error: String(e?.message || 'failed') }));
  if (r.error) {
    await env.ARCADE.prepare("INSERT INTO site_settings (key, value) VALUES ('twitch:es_error', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").bind(String(r.error).slice(0, 200)).run().catch(() => {});
    return back('0');
  }
  return back('1');
}
