// Dashboard: a Discord recap of one stream (Streams tab). GET ?day=YYYY-MM-DD (default: the latest stream)
// -> { text, day, days }. Signed-in only. See lib/catchup.js.
import { adminOnly, noStore } from '../../../lib/admin.js';
import { recap } from '../../../lib/catchup.js';
export const onRequestGet = adminOnly(async ({ env, request }) => { const u = new URL(request.url); return noStore(await recap(env, u.searchParams.get('day'), Date.now(), u.origin)); });
