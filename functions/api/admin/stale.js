// Dashboard: "getting stale" nudges for the Today card (see lib/stale.js)
import { adminOnly, noStore } from '../../../lib/admin.js';
import { staleNudges } from '../../../lib/stale.js';
export const onRequestGet = adminOnly(async ({ env, request }) => noStore({ nudges: await staleNudges(env, new URL(request.url).origin) }));
