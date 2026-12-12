// POST /api/twitch/eventsub: where Twitch sends live channel events (see lib/twitchevents.js). Every message must carry a
// valid, fresh signature made with the secret only Twitch and the site know; anything else gets 403 and is ignored.
import { verify, handleEvent, TYPES } from '../../../lib/twitchevents.js';
import { alert } from '../../../lib/push.js';
const no = s => new Response(null, { status: s, headers: { 'Cache-Control': 'no-store' } });
export async function onRequestPost({ request, env, waitUntil }) {
  const body = await request.text();
  if (body.length > 64000 || !env.ARCADE) return no(413);
  const secret = (await env.ARCADE.prepare("SELECT value FROM site_settings WHERE key = 'twitch:es_secret'").first().catch(() => null))?.value;
  const h = k => request.headers.get(k) || '';
  const id = h('Twitch-Eventsub-Message-Id'), ts = h('Twitch-Eventsub-Message-Timestamp'), sig = h('Twitch-Eventsub-Message-Signature'), kind = h('Twitch-Eventsub-Message-Type');
  if (!(await verify(secret, id, ts, body, sig))) return no(403);
  let m; try { m = JSON.parse(body); } catch { return no(400); }
  if (kind === 'webhook_callback_verification') return new Response(String(m.challenge ?? '').slice(0, 300), { headers: { 'Content-Type': 'text/plain', 'Cache-Control': 'no-store' } });
  if (kind === 'revocation') {
    await env.ARCADE.prepare("INSERT INTO site_settings (key, value) VALUES ('twitch:es_revoked', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").bind(JSON.stringify({ type: String(m.subscription?.type || '').slice(0, 80), why: String(m.subscription?.status || '').slice(0, 80), at: Date.now() })).run();
    // let Dismeigh know (once a day at most): live alerts for that event stopped until Twitch is connected again
    const last = Number((await env.ARCADE.prepare("SELECT value FROM site_settings WHERE key = 'twitch:es_revoked_alert'").first())?.value) || 0;
    if (Date.now() - last > 86400000) {
      await env.ARCADE.prepare("INSERT INTO site_settings (key, value) VALUES ('twitch:es_revoked_alert', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").bind(String(Date.now())).run();
      const name = TYPES.find(t => t.type === m.subscription?.type)?.name || 'Some live events';
      await alert(env, 'health', { title: 'Twitch stopped sending live events', body: `${name} stopped (${String(m.subscription?.status || 'revoked').replace(/_/g, ' ')}). Open the Streams tab and connect Twitch again.`, tab: 'streams' });
    }
    return no(204);
  }
  if (kind === 'notification') {
    const work = handleEvent(env, id.slice(0, 100), String(m.subscription?.type || ''), m.event || {}).catch(() => null);
    if (waitUntil) waitUntil(work); else await work;  // answer Twitch fast; the work finishes in the background
  }
  return no(204);
}
