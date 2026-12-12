// Dashboard: your card layout (pinned to My desk, hidden, reordered). GET -> layout; POST layout -> saved. Signed-in only.
import { adminOnly, noStore } from '../../../lib/admin.js';
import { getLayout, saveLayout } from '../../../lib/layout.js';
export const onRequestGet = adminOnly(async ({ env }) => noStore(await getLayout(env.ARCADE)));
export const onRequestPost = adminOnly(async ({ env, request }) => noStore(await saveLayout(env.ARCADE, await request.json().catch(() => ({})))));
