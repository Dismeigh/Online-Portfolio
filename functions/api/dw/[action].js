// DayWeave API (/api/dw/<action>). Separate from the dashboard: its own accounts and cookie (lib/dayweave.js).
// Signed out: POST join | signin | reset | check | passkey-options | passkey-signin, POST signout.
// Signed in: GET me | sessions | passkeys | data?kinds=&from=&to= | sync?since=; POST save | remove | bulk-shifts | bulk-groceries | vote | fav | tick | task-done | task-undo | subtask | routine-step | inv-adjust | note-pin | note-reveal; POST photo (form: full, thumb, w, h, date) / GET photo?id=&s=t; POST schedule-read (form: image) | idea-rate | bulk-ideas; POST profile | household | password | end-session | passkey-new | passkey-add | passkey-remove.
import { json, membersOnly, dwTables, join, signIn, signOut, resetPassword, checkInvite, passkeyLoginOptions, passkeyLogin,
  me as meView, saveProfile, saveHousehold, changePassword, sessions, endSession, passkeyOptions, passkeyAdd, passkeyList, passkeyRemove } from '../../../lib/dayweave.js';
import { readData, sync, saveItem, removeItem, bulkShifts, bulkGroceries, vote, favorite, checkItem, taskDone, taskUndo, subtaskTick, routineStep, invAdjust, notePin, noteReveal, uploadPhoto, photoFile, ideaRate, bulkIdeas, hhToday } from '../../../lib/dayweave-data.js';
import { readSchedule } from '../../../lib/dayweave-schedule.js';

const OPEN = { join, signin: signIn, signout: signOut, reset: resetPassword, check: checkInvite, 'passkey-options': passkeyLoginOptions, 'passkey-signin': passkeyLogin };
const body = async request => { const t = await request.text().catch(() => ''); if (t.length > 60000) return null; try { const b = JSON.parse(t || '{}'); return b && typeof b === 'object' && !Array.isArray(b) ? b : null; } catch { return null; } };

const GETS = { photo: ({ env, request }) => photoFile(env, new URL(request.url).searchParams), data: ({ env, me, request }) => readData(env, me, new URL(request.url).searchParams), sync: ({ env, request }) => sync(env, new URL(request.url).searchParams), me: ({ env, me }) => meView(env, me), sessions: ({ env, me }) => sessions(env, me), passkeys: ({ env, me }) => passkeyList(env, me) };
const POSTS = {
  profile: (c, b) => saveProfile(c.env, c.me, b), household: (c, b) => saveHousehold(c.env, c.me, b), password: (c, b) => changePassword(c.env, c.request, c.me, b),
  save: (c, b) => saveItem(c.env, c.me, b), remove: (c, b) => removeItem(c.env, c.me, b), 'bulk-shifts': (c, b) => bulkShifts(c.env, c.me, b), 'bulk-groceries': (c, b) => bulkGroceries(c.env, c.me, b),
  vote: (c, b) => vote(c.env, c.me, b), fav: (c, b) => favorite(c.env, c.me, b), tick: (c, b) => checkItem(c.env, c.me, b),
  'task-done': (c, b) => taskDone(c.env, c.me, b), 'task-undo': (c, b) => taskUndo(c.env, c.me, b), 'subtask': (c, b) => subtaskTick(c.env, c.me, b), 'routine-step': (c, b) => routineStep(c.env, c.me, b),
  'inv-adjust': (c, b) => invAdjust(c.env, c.me, b), 'note-pin': (c, b) => notePin(c.env, c.me, b), 'note-reveal': (c, b) => noteReveal(c.env, c.me, b), 'idea-rate': (c, b) => ideaRate(c.env, c.me, b), 'bulk-ideas': (c, b) => bulkIdeas(c.env, c.me, b),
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
  if (a === 'photo') return membersOnly(c => uploadPhoto(c.env, c.me, c.request))(ctx);
  if (a === 'schedule-read') return membersOnly(async c => readSchedule(c.env, c.me, c.request, await hhToday(c.env.ARCADE)))(ctx);
  const f = POSTS[a]; if (!f) return json({ error: 'Not found.' }, 404);
  return membersOnly(async c => { const b = await body(c.request); if (!b) return json({ error: 'Bad request.' }, 400); return f(c, b); })(ctx);
}
