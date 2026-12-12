// Dashboard: Weekly stream coach (Streams tab). GET (?fresh=1 rebuilds now) -> the latest report and what you're trying;
// POST { action: try | untry | off, id, off }. Signed-in only. See lib/coach.js.
import { adminOnly, noStore } from '../../../lib/admin.js';
import { coachBoard, changeCoach } from '../../../lib/coach.js';
export const onRequestGet = adminOnly(async ({ env, request }) => noStore(await coachBoard(env, { fresh: new URL(request.url).searchParams.get('fresh') === '1' })));
export const onRequestPost = adminOnly(async ({ env, request }) => { const r = await changeCoach(env, await request.json().catch(() => ({}))); return noStore(r, r.error ? 400 : 200); });
