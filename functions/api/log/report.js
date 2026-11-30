// POST /api/log/report { id }: report a Ship's Log entry (see lib/logreport.js). Same-origin only.
import { guard, json, sameOrigin, visitorKey } from '../../../lib/arcade.js';
import { ensureTable } from './index.js';
import { reportTables, reportEntry } from '../../../lib/logreport.js';
import { alert } from '../../../lib/push.js';
export const onRequestPost = guard(async ({ request, env, waitUntil }) => {
  if (!sameOrigin(request)) return json({ error: 'Not allowed.' }, 403);
  const db = env.ARCADE; await ensureTable(db); await reportTables(db);
  let b; try { b = await request.json(); } catch { return json({ error: 'Bad request.' }, 400); }
  const r = await reportEntry(db, b?.id, await visitorKey(request, env));
  if (r.error) return json(r, 400);
  if (r.newlyHidden) {
    const job = alert(env, 'log', { title: 'Ship’s Log entry hidden', body: `An entry by ${r.name} got 2 reports and is hidden until you check it.`, tab: 'guestbook' });
    if (waitUntil) waitUntil(job); else await job;
  }
  return json({ ok: true, hidden: r.hidden });
});
