// Stream remote: live co-pilot hints and the thank-you list. GET only, signed-in only. See lib/copilot.js.
import { adminOnly, noStore } from '../../../lib/admin.js';
import { copilot } from '../../../lib/copilot.js';
export const onRequestGet = adminOnly(async ({ env }) => noStore(await copilot(env)));
