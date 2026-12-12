// Dashboard: Stream heartbeat (Streams tab). GET ?stream=<id> -> recent streams, one stream's viewer timeline with what
// happened when and plain findings, and how each game does. Signed-in only. See lib/heartbeat.js.
import { adminOnly, noStore } from '../../../lib/admin.js';
import { heartbeatBoard } from '../../../lib/heartbeat.js';
export const onRequestGet = adminOnly(async ({ env, request }) => noStore(await heartbeatBoard(env, new URL(request.url).searchParams.get('stream') || '')));
