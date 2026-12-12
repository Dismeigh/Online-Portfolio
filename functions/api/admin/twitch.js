// Dashboard: Live Twitch events (Streams tab). GET -> connection, subscriptions, recent events, raid log;
// POST { action: connect | resubscribe | disconnect | test }. Signed-in only. See lib/twitchevents.js.
import { adminOnly, noStore } from '../../../lib/admin.js';
import { twitchBoard, connectLink, subscribeAll, disconnect, handleEvent } from '../../../lib/twitchevents.js';
export const onRequestGet = adminOnly(async ({ env }) => {
  const err = (await env.ARCADE.prepare("SELECT value FROM site_settings WHERE key = 'twitch:es_error'").first().catch(() => null))?.value || null;
  if (err) await env.ARCADE.prepare("DELETE FROM site_settings WHERE key = 'twitch:es_error'").run();
  return noStore({ ...(await twitchBoard(env)), error: err });
});
export const onRequestPost = adminOnly(async ({ env, request }) => {
  const b = await request.json().catch(() => ({})), origin = new URL(request.url).origin;
  let r;
  if (b.action === 'connect') r = await connectLink(env, origin);
  else if (b.action === 'resubscribe') r = await subscribeAll(env, origin).catch(e => ({ error: String(e?.message || 'Twitch didn’t answer.') }));
  else if (b.action === 'disconnect') r = await disconnect(env);
  else if (b.action === 'test') {  // a pretend follow, sub, raid and treat, to see the overlay alerts
    const t = Date.now(), fake = [['channel.follow', { user_name: 'TestFollower' }], ['channel.subscribe', { user_name: 'TestSubscriber', tier: '1000' }], ['channel.raid', { from_broadcaster_user_name: 'TestRaider', from_broadcaster_user_login: 'testraider', viewers: 12 }], ['channel.channel_points_custom_reward_redemption.add', { user_name: 'TestViewer', reward: { title: 'Give Pluto a treat' } }]];
    for (const [i, [type, ev]] of fake.entries()) await handleEvent(env, `test-${t}-${i}`, type, ev, Date.now(), { test: true });  // test alerts don't count and skip the raid log
    r = { ok: true };
  } else r = { error: 'Unknown action.' };
  return noStore(r.error ? r : { ...r, ...(await twitchBoard(env)) }, r.error ? 400 : 200);
});
