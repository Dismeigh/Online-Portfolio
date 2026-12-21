// Dashboard: DayWeaver members and invite links (lib/dayweave.js). GET -> { members, max, pending, usage } (usage: counts and storage only, never anyone's content).
// POST { action: 'invite' } -> { path } (single-use, 72 hours) | { action: 'reset', user } -> { path } (24 hours) | { action: 'cancel' }.
// Invites and resets need a fresh Face ID / code (lib/admin.js stepUpFor): a reset link lets someone into that account.
import { adminOnly, noStore } from '../../../lib/admin.js';
import { assignScheduleAdmin, ownerView, makeInvite, cancelInvites } from '../../../lib/dayweave.js';
import { logAdmin } from '../../../lib/stats.js';
import { usage } from '../../../lib/dayweave-data.js';
import { setFitOwner } from '../../../lib/dayweave-fit.js';
export const onRequestGet = adminOnly(async ({ env }) => noStore({ ...(await ownerView(env)), usage: await usage(env).catch(() => null) }));
export const onRequestPost = adminOnly(async ({ env, request }) => {
  const b = await request.json().catch(() => ({}));
  if(b.action==='schedule-admin'){
    const result=await assignScheduleAdmin(env,b.user);
    if(result.error)return noStore(result,400);
    await logAdmin(env.ARCADE,request,b.user?'DayWeaver schedule admin assigned':'DayWeaver schedule admin removed');
    return noStore(result);
  }
  // Private fitness tracker: only this member sees it (lib/dayweave-fit.js). The other member is never told.
  if(b.action==='fitness-owner'){
    const result=await setFitOwner(env,b.user);
    if(result.error)return noStore(result,400);
    await logAdmin(env.ARCADE,request,b.user?'DayWeaver fitness tracker assigned':'DayWeaver fitness tracker turned off');
    return noStore(result);
  }
  let r;
  if (b.action === 'invite') r = await makeInvite(env, 'join');
  else if (b.action === 'reset') r = await makeInvite(env, 'reset', String(b.user || ''));
  else if (b.action === 'cancel') r = await cancelInvites(env);
  else return noStore({ error: 'Unknown action.' }, 400);
  if (r.error) return noStore({ error: r.error }, 400);
  if (b.action !== 'cancel') await logAdmin(env.ARCADE, request, b.action === 'invite' ? 'DayWeaver invite link made' : 'DayWeaver reset link made');
  return noStore(r);
});
