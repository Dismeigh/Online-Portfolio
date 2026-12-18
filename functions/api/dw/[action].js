// DayWeave API (/api/dw/<action>). Separate from the dashboard: its own accounts and cookie (lib/dayweave.js).
// Signed out: POST join | signin | reset | check | passkey-options | passkey-signin, POST signout.
// Signed in: GET me | sessions | passkeys; POST profile | household | password | end-session | passkey-new | passkey-add | passkey-remove.
import { json, membersOnly, dwTables, join, signIn, signOut, resetPassword, checkInvite, passkeyLoginOptions, passkeyLogin,
  me as meView, saveProfile, saveHousehold, changePassword, sessions, endSession, passkeyOptions, passkeyAdd, passkeyList, passkeyRemove } from '../../../lib/dayweave.js';

const OPEN = { join, signin: signIn, signout: signOut, reset: resetPassword, check: checkInvite, 'passkey-options': passkeyLoginOptions, 'passkey-signin': passkeyLogin };
const body = async request => { const t = await request.text().catch(() => ''); if (t.length > 20000) return null; try { const b = JSON.parse(t || '{}'); return b && typeof b === 'object' && !Array.isArray(b) ? b : null; } catch { return null; } };

const GETS = { me: ({ env, me }) => meView(env, me), sessions: ({ env, me }) => sessions(env, me), passkeys: ({ env, me }) => passkeyList(env, me) };
const POSTS = {
  profile: (c, b) => saveProfile(c.env, c.me, b), household: (c, b) => saveHousehold(c.env, c.me, b), password: (c, b) => changePassword(c.env, c.request, c.me, b),
  'end-session': (c, b) => endSession(c.env, c.me, b), 'passkey-new': c => passkeyOptions(c.env, c.request, c.me), 'passkey-add': (c, b) => passkeyAdd(c.env, c.request, c.me, b), 'passkey-remove': (c, b) => passkeyRemove(c.env, c.me, b),
};

export async function onRequestGet(ctx) {
  const f = GETS[ctx.params.action]; if (!f) return json({ error: 'Not found.' }, 404);
  return membersOnly(f)(ctx);
}
export async function onRequestPost(ctx) {
  const a = ctx.params.action;
  if (!ctx.env.ARCADE) return json({ error: 'Not available.' }, 503);
  if (OPEN[a]) { await dwTables(ctx.env.ARCADE); return OPEN[a](ctx.env, ctx.request); }
  const f = POSTS[a]; if (!f) return json({ error: 'Not found.' }, 404);
  return membersOnly(async c => { const b = await body(c.request); if (!b) return json({ error: 'Bad request.' }, 400); return f(c, b); })(ctx);
}
