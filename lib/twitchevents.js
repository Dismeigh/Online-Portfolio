// Live Twitch events (EventSub): Twitch tells the site the moment something happens on the channel, instead of the site
// asking every few minutes. Used for: exact go-live (go-live alerts, game time, Pluto's diary), game switches the moment
// the category changes, the exact end of a stream, real follower/sub counts per stream, the raid log, and alerts on the
// stream overlay (follows, subs, gifted subs, raids, cheers, channel point redemptions; a "Pluto"/"treat" reward makes
// Pluto react).
//
// Connecting (dashboard, Streams tab): Dismeigh approves the site on Twitch once (only the dismeigh account is accepted).
// The site keeps no Twitch login token afterwards; it only notes the channel's user id, then asks Twitch for the events
// with its own app key. Twitch signs every event with a secret only Twitch and the site know; anything without a valid,
// fresh signature is refused, and each event is handled once.
//
// Stored: twitch_events (overlay alerts and the dashboard's recent list: display names, kept 2 days), twitch_raids (who
// raided, kept for the raid log; raiders are other streamers' public channels), site_settings 'twitch:counts' (numbers only,
// per day), 'twitch:es' (connection), 'twitch:es_secret' (the signing secret), 'twitch:es_state' (one-time connect code).
import { CHANNEL } from './twitch.js';
const DAY = 86400000;
const dayOf = (t = Date.now()) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(t);
const text = (v, n) => String(v ?? '').replace(/[\u0000-\u001f\u007f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
const rand = (n = 32) => hex(crypto.getRandomValues(new Uint8Array(n)));
const getS = async (db, k) => (await db.prepare('SELECT value FROM site_settings WHERE key = ?').bind(k).first())?.value ?? null;
const putS = (db, k, v) => db.prepare('INSERT INTO site_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').bind(k, v).run();
const delS = (db, k) => db.prepare('DELETE FROM site_settings WHERE key = ?').bind(k).run();
const json = (v, d) => { try { return v ? JSON.parse(v) : d; } catch { return d; } };

// The events the site asks for, and what Twitch needs Dismeigh to approve for each
export const TYPES = [
  { type: 'stream.online', version: '1', scope: null, name: 'Going live' },
  { type: 'stream.offline', version: '1', scope: null, name: 'Going offline' },
  { type: 'channel.update', version: '2', scope: null, name: 'Game or title changes' },
  { type: 'channel.raid', version: '1', scope: null, name: 'Raids', to: true },
  { type: 'channel.follow', version: '2', scope: 'moderator:read:followers', name: 'New followers', mod: true },
  { type: 'channel.subscribe', version: '1', scope: 'channel:read:subscriptions', name: 'New subs' },
  { type: 'channel.subscription.gift', version: '1', scope: 'channel:read:subscriptions', name: 'Gifted subs' },
  { type: 'channel.subscription.message', version: '1', scope: 'channel:read:subscriptions', name: 'Resubs' },
  { type: 'channel.cheer', version: '1', scope: 'bits:read', name: 'Cheers' },
  { type: 'channel.channel_points_custom_reward_redemption.add', version: '1', scope: 'channel:read:redemptions', name: 'Channel point rewards' },
];
export const SCOPES = [...new Set(TYPES.map(t => t.scope).filter(Boolean))];

let ready = false;
export async function twitchTables(db) {
  if (ready) return;
  await db.prepare('CREATE TABLE IF NOT EXISTS twitch_events (id INTEGER PRIMARY KEY AUTOINCREMENT, msg_id TEXT NOT NULL UNIQUE, at INTEGER NOT NULL, type TEXT NOT NULL, name TEXT NOT NULL, detail TEXT NOT NULL)').run();
  await db.prepare('CREATE TABLE IF NOT EXISTS twitch_raids (id INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER NOT NULL, login TEXT NOT NULL, name TEXT NOT NULL, viewers INTEGER NOT NULL)').run();
  ready = true;
}
export const hasKeys = env => !!(env.TWITCH_CLIENT_ID && env.TWITCH_CLIENT_SECRET);
async function appToken(env) {
  const r = await fetch('https://id.twitch.tv/oauth2/token', { method: 'POST', body: new URLSearchParams({ client_id: env.TWITCH_CLIENT_ID, client_secret: env.TWITCH_CLIENT_SECRET, grant_type: 'client_credentials' }), signal: AbortSignal.timeout(8000) });
  if (!r.ok) throw new Error('Twitch didn’t accept the app keys (TWITCH_CLIENT_ID / TWITCH_CLIENT_SECRET).');
  return (await r.json()).access_token;
}
const helix = async (env, token, path, init = {}) => fetch(`https://api.twitch.tv/helix/${path}`, { ...init, headers: { 'Client-Id': env.TWITCH_CLIENT_ID, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', ...(init.headers || {}) }, signal: AbortSignal.timeout(10000) });

// ---------- Connecting (dashboard) ----------
export const callbackUrl = origin => `${origin}/api/twitch/callback`;
export const eventUrl = origin => `${origin}/api/twitch/eventsub`;
// Step 1: the link to Twitch's "Authorize" page, with a one-time code that proves the request came from the dashboard
export async function connectLink(env, origin) {
  if (!hasKeys(env)) return { error: 'Add TWITCH_CLIENT_ID and TWITCH_CLIENT_SECRET in Cloudflare first.' };
  const state = rand(24);
  await putS(env.ARCADE, 'twitch:es_state', JSON.stringify({ state, exp: Date.now() + 10 * 60000 }));
  const u = new URL('https://id.twitch.tv/oauth2/authorize');
  u.searchParams.set('response_type', 'code'); u.searchParams.set('client_id', env.TWITCH_CLIENT_ID);
  u.searchParams.set('redirect_uri', callbackUrl(origin)); u.searchParams.set('scope', SCOPES.join(' ')); u.searchParams.set('state', state);
  u.searchParams.set('force_verify', 'true');
  return { url: u.toString() };
}
// Step 2: Twitch sends Dismeigh back with a code. Check the one-time code, make sure it's the dismeigh account, note its
// user id, throw the login token away, and ask for the events.
export async function finishConnect(env, origin, code, state) {
  const db = env.ARCADE, saved = json(await getS(db, 'twitch:es_state'), null);
  await delS(db, 'twitch:es_state');  // single use
  if (!saved || !state || saved.state !== state || Date.now() > saved.exp) return { error: 'That link expired or wasn’t from your dashboard. Start again from the Streams tab.' };
  const r = await fetch('https://id.twitch.tv/oauth2/token', { method: 'POST', body: new URLSearchParams({ client_id: env.TWITCH_CLIENT_ID, client_secret: env.TWITCH_CLIENT_SECRET, code: String(code || ''), grant_type: 'authorization_code', redirect_uri: callbackUrl(origin) }), signal: AbortSignal.timeout(8000) });
  if (!r.ok) return { error: 'Twitch didn’t finish the approval. Try again.' };
  const tok = await r.json();
  const v = await fetch('https://id.twitch.tv/oauth2/validate', { headers: { Authorization: `OAuth ${tok.access_token}` }, signal: AbortSignal.timeout(8000) }).then(x => x.json()).catch(() => ({}));
  // the site doesn't keep the login token: revoke it right away (the approval itself stays, which is what events need)
  await fetch('https://id.twitch.tv/oauth2/revoke', { method: 'POST', body: new URLSearchParams({ client_id: env.TWITCH_CLIENT_ID, token: tok.access_token }) }).catch(() => {});
  if (String(v.login || '').toLowerCase() !== CHANNEL) return { error: `That was the ${text(v.login, 30) || 'wrong'} account. Sign in to Twitch as ${CHANNEL} and try again.` };
  const missing = SCOPES.filter(s => !(v.scopes || []).includes(s));
  await putS(db, 'twitch:es', JSON.stringify({ userId: String(v.user_id), login: CHANNEL, connectedAt: Date.now(), scopes: (v.scopes || []).filter(s => SCOPES.includes(s)) }));
  const subs = await subscribeAll(env, origin);
  return { ok: true, missing, ...subs };
}
// Ask Twitch for every event (again). Old subscriptions for this site are removed first, so there are never doubles.
export async function subscribeAll(env, origin) {
  const db = env.ARCADE, conn = json(await getS(db, 'twitch:es'), null);
  if (!conn?.userId) return { error: 'Not connected to Twitch yet.' };
  let secret = await getS(db, 'twitch:es_secret');
  if (!secret) { secret = rand(32); await putS(db, 'twitch:es_secret', secret); }
  const token = await appToken(env);
  await removeAll(env, token);
  const results = [];
  for (const t of TYPES) {
    const condition = t.to ? { to_broadcaster_user_id: conn.userId } : t.mod ? { broadcaster_user_id: conn.userId, moderator_user_id: conn.userId } : { broadcaster_user_id: conn.userId };
    const r = await helix(env, token, 'eventsub/subscriptions', { method: 'POST', body: JSON.stringify({ type: t.type, version: t.version, condition, transport: { method: 'webhook', callback: eventUrl(origin), secret } }) }).catch(() => null);
    results.push({ type: t.type, ok: !!r && (r.status === 202 || r.status === 409), status: r?.status || 0 });
  }
  return { subscriptions: results };
}
async function removeAll(env, token) {
  const r = await helix(env, token, 'eventsub/subscriptions').catch(() => null);
  const list = r?.ok ? ((await r.json()).data || []) : [];
  for (const s of list) await helix(env, token, `eventsub/subscriptions?id=${encodeURIComponent(s.id)}`, { method: 'DELETE' }).catch(() => {});
}
export async function disconnect(env) {
  if (hasKeys(env)) { try { await removeAll(env, await appToken(env)); } catch {} }
  for (const k of ['twitch:es', 'twitch:es_secret', 'twitch:es_state']) await delS(env.ARCADE, k);
  return { ok: true };
}
// Dashboard card
export async function twitchBoard(env) {
  const db = env.ARCADE; await twitchTables(db);
  const conn = json(await getS(db, 'twitch:es'), null);
  let subs = null;
  if (conn && hasKeys(env)) {
    try { const r = await helix(env, await appToken(env), 'eventsub/subscriptions'); if (r.ok) subs = ((await r.json()).data || []).map(s => ({ type: s.type, status: s.status, name: TYPES.find(t => t.type === s.type)?.name || s.type })); } catch {}
  }
  const recent = ((await db.prepare("SELECT id, at, type, name, detail FROM twitch_events WHERE type <> 'pending' ORDER BY id DESC LIMIT 25").all()).results || []).map(shape);
  const raids = ((await db.prepare('SELECT at, login, name, viewers FROM twitch_raids ORDER BY at DESC LIMIT 50').all()).results || []).map(r => ({ ...r, at: new Date(r.at).toISOString() }));
  const counts = json(await getS(db, 'twitch:counts'), {});
  return { keys: hasKeys(env), connected: !!conn, connectedAt: conn ? new Date(conn.connectedAt).toISOString() : null, subscriptions: subs, recent, raids, today: counts[dayOf()] || null, lastEvent: Number(await getS(db, 'twitch:es_last')) || null };
}
const shape = e => ({ id: e.id, at: new Date(e.at).toISOString(), type: e.type, name: e.name, ...json(e.detail, {}) });

// ---------- Receiving events ----------
// Checks Twitch's signature: HMAC-SHA256(secret, message id + timestamp + body), sent as "sha256=<hex>"
export async function verify(secret, id, ts, body, sig) {
  if (!secret || !id || !ts || !sig) return false;
  const t = Date.parse(ts); if (!Number.isFinite(t) || Math.abs(Date.now() - t) > 10 * 60000) return false;  // stale: could be a replay
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const want = `sha256=${hex(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(id + ts + body)))}`;
  if (want.length !== sig.length) return false;
  let d = 0; for (let i = 0; i < want.length; i++) d |= want.charCodeAt(i) ^ sig.charCodeAt(i); return d === 0;
}
async function bump(db, field, n = 1) {
  const all = json(await getS(db, 'twitch:counts'), {}), d = dayOf();
  all[d] = { follows: 0, subs: 0, gifts: 0, raids: 0, bits: 0, ...(all[d] || {}) }; all[d][field] = (all[d][field] || 0) + n;
  for (const k of Object.keys(all)) if (k < dayOf(Date.now() - 400 * DAY)) delete all[k];
  await putS(db, 'twitch:counts', JSON.stringify(all));
  return all[d][field];
}
// Handle one event. Returns what was stored for the overlay (or null).
export async function handleEvent(env, msgId, type, ev, now = Date.now(), { test = false } = {}) {
  const db = env.ARCADE; await twitchTables(db);
  // claim the message first, so a retry from Twitch (same message id) is never handled or counted twice
  const claim = await db.prepare("INSERT OR IGNORE INTO twitch_events (msg_id, at, type, name, detail) VALUES (?, ?, 'pending', '', '{}')").bind(msgId, now).run();
  if (!claim.meta?.changes) return null;
  if (!test) await putS(db, 'twitch:es_last', String(now));
  const store = async (kind, name, detail) => {
    await db.prepare('UPDATE twitch_events SET type = ?, name = ?, detail = ? WHERE msg_id = ?').bind(kind, text(name, 30) || 'Someone', JSON.stringify(detail), msgId).run();
    if (Math.random() < 0.1) await db.prepare('DELETE FROM twitch_events WHERE at < ?').bind(now - 2 * DAY).run();
    return { kind, name, detail };
  };
  const { noteGameTime, readGameTime } = await import('./gametime.js');
  if (test && !['channel.follow', 'channel.subscribe', 'channel.raid', 'channel.channel_points_custom_reward_redemption.add'].includes(type)) return null;
  const add = (field, n = 1) => (test ? null : bump(db, field, n));
  const out = await handle();
  if (out && !test) {  // automations (lib/automations.js)
    const { runAutomations, streamStarted, streamEnded, gameNow } = await import('./automations.js');
    const d = out.detail || {}, fire = (t, ctx) => runAutomations(env, t, ctx, now);
    const { noteMark } = await import('./heartbeat.js');  // stream heartbeat: what happened when (no viewer names)
    const mark = { raid: `${out.name} +${d.viewers}`, follow: '', sub: '', resub: '', gift: String(d.count || 1), cheer: String(d.bits || 0), reward: d.pluto ? 'Pluto treat' : d.reward }[out.kind];
    if (mark !== undefined) await noteMark(env, out.kind, mark, now);
    if (out.kind === 'online') await streamStarted(env, { startedAt: d.startedAt, game: d.game, title: d.title }, now);
    else if (out.kind === 'offline') await streamEnded(env, now);
    else if (out.kind === 'update') await gameNow(env, d.game, d.title, now);
    else if (out.kind === 'raid') await fire('raid', { name: out.name, viewers: d.viewers });
    else if (out.kind === 'follow') await fire('follows', { name: out.name, count: d.today });
    else if (['sub', 'resub', 'gift'].includes(out.kind)) await fire('sub', { name: out.name });
    else if (out.kind === 'cheer') await fire('cheer', { name: out.name, bits: d.bits });
    else if (out.kind === 'reward') await fire('reward', { name: out.name, reward: d.reward });
  }
  return out;
  async function handle() {
  switch (type) {
    case 'stream.online': {
      const started = Date.parse(ev.started_at) || now;
      const { onTwitchLive } = await import('./golive.js');
      const st = await onTwitchLive(env, new Date(started).toISOString());
      return store('online', '', { startedAt: new Date(started).toISOString(), game: text(st?.game, 80), title: text(st?.title, 140) });
    }
    case 'stream.offline': {
      // close the stream's last game exactly now
      const all = await readGameTime(db), id = Object.keys(all).sort().at(-1), last = id && all[id].segs.at(-1);
      if (last && now - Date.parse(id) < 2 * DAY) await noteGameTime(db, { live: true, game: last.game, startedAt: id }, now);
      await putS(db, 'golive:armed', '1');
      return store('offline', '', {});
    }
    case 'channel.update': {
      const { channelStatus } = await import('./twitch.js');
      const game = text(ev.category_name, 80);
      const st = await channelStatus(env, { fresh: true }).catch(() => null);
      let startedAt = st?.live ? st.startedAt : null;
      if (!startedAt) {  // Twitch's API didn't answer: use the stream the site is already timing, if it was seen in the last 20 minutes
        const all = await readGameTime(db), id = Object.keys(all).sort().at(-1), last = id && all[id].segs.at(-1);
        if (last && now - last.to < 20 * 60000) startedAt = id;
      }
      if (game && startedAt) await noteGameTime(db, { live: true, game, startedAt, exact: true }, now);
      return store('update', '', { game: text(ev.category_name, 80), title: text(ev.title, 140) });
    }
    case 'channel.follow': { const today = await add('follows'); const r = await store('follow', ev.user_name, {}); return { ...r, detail: { today } }; }
    case 'channel.subscribe': if (ev.is_gift) return null; await add('subs'); return store('sub', ev.user_name, { tier: tier(ev.tier) });
    case 'channel.subscription.message': await add('subs'); return store('resub', ev.user_name, { tier: tier(ev.tier), months: Number(ev.cumulative_months) || 0, message: text(ev.message?.text, 200) });
    case 'channel.subscription.gift': { const n = Math.min(999, Number(ev.total) || 1); await add('gifts', n); await add('subs', n); return store('gift', ev.is_anonymous ? 'An anonymous crew member' : ev.user_name, { count: n, tier: tier(ev.tier) }); }
    case 'channel.cheer': { const b = Math.min(1e6, Number(ev.bits) || 0); await add('bits', b); return store('cheer', ev.is_anonymous ? 'An anonymous crew member' : ev.user_name, { bits: b, message: text(ev.message, 200) }); }
    case 'channel.raid': {
      const viewers = Math.min(1e6, Number(ev.viewers) || 0);
      await add('raids');
      if (!test) await db.prepare('INSERT INTO twitch_raids (at, login, name, viewers) VALUES (?, ?, ?, ?)').bind(now, text(ev.from_broadcaster_user_login, 30).toLowerCase(), text(ev.from_broadcaster_user_name, 30), viewers).run();
      return store('raid', ev.from_broadcaster_user_name, { viewers });
    }
    case 'channel.channel_points_custom_reward_redemption.add': {
      const reward = text(ev.reward?.title, 60), pluto = /pluto|treat|pet the cat|feed/i.test(reward);
      return store('reward', ev.user_name, { reward, input: text(ev.user_input, 140), pluto });
    }
    default: return null;
  }
  }
}
const tier = t => (t === '3000' ? 3 : t === '2000' ? 2 : 1);
// What the overlay shows: alerts from the last 10 minutes, after the last one it saw
export async function overlayEvents(db, after = 0, now = Date.now()) {
  await twitchTables(db);
  const rows = (await db.prepare("SELECT id, at, type, name, detail FROM twitch_events WHERE id > ? AND at > ? AND type NOT IN ('pending', 'online', 'offline', 'update') ORDER BY id LIMIT 20").bind(Math.max(0, Math.round(Number(after)) || 0), now - 10 * 60000).all()).results || [];
  const last = (await db.prepare('SELECT MAX(id) AS id FROM twitch_events').first())?.id || 0;
  return { events: rows.map(shape).map(({ message, input, ...e }) => e), last };  // chat messages and reward text stay off the overlay
}
// Real follower and sub counts per day, for recaps, comics and patches (numbers only)
export async function dayCounts(db) { return json(await getS(db, 'twitch:counts'), {}); }
