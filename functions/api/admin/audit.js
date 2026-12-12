// Dashboard: Audit trail (Security tab). GET (?sensitive=1) -> recent changes and whether the hash chain is intact.
// Read-only; signed-in only. See lib/audit.js.
import { adminOnly, noStore } from '../../../lib/admin.js';
import { auditBoard } from '../../../lib/audit.js';
export const onRequestGet = adminOnly(async ({ env, request }) => noStore(await auditBoard(env.ARCADE, { sensitiveOnly: new URL(request.url).searchParams.get('sensitive') === '1' })));
