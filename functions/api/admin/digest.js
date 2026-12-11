// Dashboard: the weekly Discord digest (Streams tab). GET -> { text, week, streams, games }. Signed-in only.
import { adminOnly, noStore } from '../../../lib/admin.js';
import { digest } from '../../../lib/catchup.js';
export const onRequestGet = adminOnly(async ({ env }) => noStore(await digest(env)));
