// Dashboard: Traffic right now (Overview). GET -> visits per 5 minutes for the last hour, the usual rate, and the last
// spike. Signed-in only. See lib/spike.js.
import { adminOnly, noStore } from '../../../lib/admin.js';
import { trafficNow } from '../../../lib/spike.js';
export const onRequestGet = adminOnly(async ({ env }) => noStore(await trafficNow(env.ARCADE)));
