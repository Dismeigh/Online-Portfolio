// Public, private-link pages for clients: GET /api/job?s=<status code>, ?i=<invoice code> or ?a=<agreement code>. See lib/clients.js.
import { clientTables, jobStatus, jobInvoice, jobAgreement, signAgreement, tickNeed, submitChange, jobProposal, acceptProposal, submitIntake } from '../../lib/clients.js';
import { sameOrigin } from '../../lib/arcade.js';
import { deviceName, placeOf } from '../../lib/admin.js';
const whoOf = request => ({ ip: request.headers.get('CF-Connecting-IP') || '', device: deviceName(request.headers.get('User-Agent') || ''), place: placeOf(request) });
import { alert } from '../../lib/push.js';
import { reviewTables, reviewState, submitReview } from '../../lib/reviews.js';
import { fileTables, clientFiles, uploadsOn } from '../../lib/jobfiles.js';
import { clientSupport, submitTicket, clientClose } from '../../lib/support.js';
import { termsStamp } from '../../lib/terms.js';
import { careBill, clientBills, clientRenewals, markOpened } from '../../lib/care.js';
const jobByCode = (db, s) => (/^[A-Za-z0-9_-]{20,40}$/.test(String(s || '')) ? db.prepare('SELECT id, client, service, stage, updated FROM jobs WHERE token = ?').bind(String(s)).first() : null);
const out = (d, s = 200) => Response.json(d, { status: s, headers: { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex', 'Referrer-Policy': 'no-referrer' } });
export async function onRequestGet({ request, env, waitUntil }) {
  if (!env.ARCADE) return out({ error: 'Offline.' }, 503);
  try {
    await clientTables(env.ARCADE);
    const q = new URL(request.url).searchParams;
    if (q.get('s')) await reviewTables(env.ARCADE);
    const d = q.get('s') ? (r => r && { ...r })(await jobStatus(env.ARCADE, q.get('s'))) : q.get('i') ? await jobInvoice(env.ARCADE, q.get('i')) : q.get('c') ? await careBill(env.ARCADE, q.get('c')) : q.get('a') ? await jobAgreement(env.ARCADE, q.get('a')) : q.get('p') ? await jobProposal(env.ARCADE, q.get('p')) : null;
    if (d && q.get('s')) { d.review = await reviewState(env.ARCADE, q.get('s')); await fileTables(env.ARCADE); d.files = await clientFiles(env.ARCADE, q.get('s')); d.uploads = uploadsOn(env) && d.stage !== 'done'; }
    if (d && q.get('s')) {
      const job = await jobByCode(env.ARCADE, q.get('s'));
      if (job) {
        d.support = await clientSupport(env.ARCADE, job);
        d.bills = await clientBills(env.ARCADE, job.id);  // monthly care-plan invoices
        d.renewals = clientRenewals((await env.ARCADE.prepare('SELECT renewals FROM jobs WHERE id = ?').bind(job.id).first())?.renewals);
      }
    }
    // "Opened" receipt: the first time the client opens a proposal, agreement or invoice (not when Dismeigh checks it:
    // pages opened on a device signed in to the dashboard send me=1). One phone alert, then nothing more is kept.
    const kind = ['p', 'a', 'i', 'c'].find(k => q.get(k));
    if (d && kind && q.get('me') !== '1') {
      const seen = markOpened(env.ARCADE, kind, q.get(kind)).then(o => o && alert(env, 'quote', { title: `${o.client} opened your ${o.what}`, body: 'Just now, for the first time. A good moment to follow up.', tab: 'clients', focus: `job-${o.id}` })).catch(() => {});
      if (waitUntil) waitUntil(seen); else await seen;
    }
    if (d && (q.get('a') || q.get('p') || q.get('s'))) d.terms = await termsStamp(env.ARCADE);  // the terms that apply (signed ones keep their own version)
    return d ? out(d) : out({ error: 'This link isn\u2019t active. Ask Dismeigh for a new one.' }, 404);
  } catch { return out({ error: 'Something went wrong. Try again.' }, 500); }
}

// POST /api/job { a, name, agree: true }: the client signs their agreement. { review: true, s, rating, text, name, consent: true }: review
export async function onRequestPost({ request, env, waitUntil }) {
  if (!env.ARCADE) return out({ error: 'Offline.' }, 503);
  if (!sameOrigin(request)) return out({ error: 'Not allowed.' }, 403);
  try {
    await clientTables(env.ARCADE);
    const b = await request.json().catch(() => ({}));
    // "What I need from you": the client ticks an item on their page
    if (b.need) {
      const r = await tickNeed(env.ARCADE, b);
      if (r.error) return out(r, 400);
      if (r.alert) {
        const a = r.alert, ping = alert(env, 'quote', { title: `${a.client} sent something`, body: `Ticked: ${a.item}${a.left ? ` (${a.left} left)` : ' (that\u2019s everything!)'}`, tab: 'clients', focus: `job-${a.id}` });
        if (waitUntil) waitUntil(ping); else await ping;
      }
      return out({ ok: true, needs: r.needs });
    }
    // Intake answers from the status page
    if (b.intake) {
      const r = await submitIntake(env.ARCADE, b);
      if (r.error) return out(r, 400);
      const a = r.alert, ping = alert(env, 'quote', { title: a.first ? `${a.client} answered your questions` : `${a.client} updated their answers`, body: 'Their answers are on the job in the Clients tab.', tab: 'clients', focus: `job-${a.id}` });
      if (waitUntil) waitUntil(ping); else await ping;
      return out({ ok: true, intake: r.intake });
    }
    // Accepting a proposal (becomes the signed agreement)
    if (b.accept) {
      const r = await acceptProposal(env.ARCADE, b, whoOf(request));
      if (r.error) return out(r, 400);
      const a = r.alert, ping = alert(env, 'quote', { title: `${a.client} accepted your proposal`, body: `${a.option}${a.price ? ` (${a.price})` : ''}. Their agreement is signed and the job moved to Booked.`, tab: 'clients', focus: `job-${a.id}` });
      if (waitUntil) waitUntil(ping); else await ping;
      return out({ ok: true, ...(await jobProposal(env.ARCADE, b.p)) });
    }
    // Change request from the status page (one round each)
    if (b.change) {
      const r = await submitChange(env.ARCADE, b);
      if (r.error) return out(r, 400);
      const a = r.alert, ping = alert(env, 'quote', { title: `${a.client} sent change requests`, body: a.extra ? `Round ${a.n}: an extra round (${a.rounds} included).` : `Round ${a.n} of ${a.rounds}.`, tab: 'clients', focus: `job-${a.id}` });
      if (waitUntil) waitUntil(ping); else await ping;
      return out({ ok: true, changes: r.changes });
    }
    // Support desk: a question or problem from the client's project page, or marking one as sorted
    if (b.support) {
      const job = await jobByCode(env.ARCADE, b.s); if (!job) return out({ error: 'This link isn\u2019t active.' }, 404);
      if (b.support === 'close') { const r = await clientClose(env.ARCADE, job, b.id); return r.error ? out(r, 400) : out({ ok: true, support: await clientSupport(env.ARCADE, job) }); }
      const r = await submitTicket(env.ARCADE, job, b);
      if (r.error) return out(r, 400);
      const a = r.alert, by = new Date(a.due).toLocaleString('en-US', { timeZone: 'America/New_York', weekday: 'short', hour: 'numeric', minute: '2-digit' });
      const ping = alert(env, 'quote', { title: `${a.client} needs help: ${a.kind}`, body: `Reply by ${by} (Eastern). Open the Clients tab to answer.`, tab: 'clients', focus: `sup-${a.id}` });
      if (waitUntil) waitUntil(ping); else await ping;
      return out({ ok: true, support: await clientSupport(env.ARCADE, job) });
    }
    // Review from the status page (once the job is done)
    if (b.review) {
      await reviewTables(env.ARCADE);
      const rv = await submitReview(env.ARCADE, b);
      if (rv.error) return out(rv, 400);
      if (rv.ping) { // one alert per review waiting for approval, not one per edit
        const ping = alert(env, 'quote', { title: rv.edited ? 'A client updated their review' : 'New client review', body: 'Waiting for your OK in the dashboard (Clients tab).', tab: 'clients' });
        if (waitUntil) waitUntil(ping); else await ping;
      }
      return out({ ok: true });
    }
    if (b.agree !== true) return out({ error: 'Tick the box to agree.' }, 400);
    const r = await signAgreement(env.ARCADE, b.a, b.name, whoOf(request));
    if (r.error) return out(r, 400);
    const job = alert(env, 'quote', { title: 'Agreement signed', body: `${r.signed.name} signed their project agreement.`, tab: 'clients' });
    if (waitUntil) waitUntil(job); else await job;
    return out({ ok: true, signed: r.signed });
  } catch { return out({ error: 'Something went wrong. Try again.' }, 500); }
}
