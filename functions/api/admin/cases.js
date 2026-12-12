// Dashboard: case studies. GET -> { cases }; POST { action: save|publish|delete, ... }. Signed-in only.
import { adminOnly, noStore } from '../../../lib/admin.js';
import { caseTables, caseBoard, changeCase, saveResults } from '../../../lib/cases.js';
import { serverCheck } from '../../../lib/checkups.js';
import { fileTables } from '../../../lib/jobfiles.js';
import { reviewTables } from '../../../lib/reviews.js';
export const onRequestGet = adminOnly(async ({ env }) => { await caseTables(env.ARCADE); return noStore(await caseBoard(env.ARCADE)); });
export const onRequestPost = adminOnly(async ({ env, request }) => {
  await caseTables(env.ARCADE); await fileTables(env.ARCADE); await reviewTables(env.ARCADE);
  const b = await request.json().catch(() => ({}));
  // Measured results: the dashboard runs Google's free test in the browser and sends the scores here (action
  // 'results'); if Google is busy there, the site asks Google itself (action 'measure', needs PAGESPEED_KEY)
  if (b.action === 'results' || b.action === 'measure') {
    const c = await env.ARCADE.prepare('SELECT id, link FROM case_studies WHERE id = ?').bind(Math.round(Number(b.id)) || 0).first();
    if (!c) return noStore({ error: 'That case study is gone.' }, 400);
    let lh = b.lighthouse;
    if (b.action === 'measure') { const res = await serverCheck(env, c.link, 'dashboard'); if (res.status !== 200) return noStore({ error: res.body.error || 'Google\u2019s test is busy. Try again in a minute.' }, 400); lh = res.body.lighthouseResult; }
    const r = await saveResults(env.ARCADE, c.id, lh);
    return noStore(r.error ? r : { ok: true, ...(await caseBoard(env.ARCADE)) }, r.error ? 400 : 200);
  }
  const r = await changeCase(env, b);
  return noStore(r.error ? r : { ok: true, ...(await caseBoard(env.ARCADE)) }, r.error ? 400 : 200);
});
