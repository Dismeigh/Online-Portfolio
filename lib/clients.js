// Quote requests from the Work page, and the client board in the dashboard (Clients tab).
// Requests delete themselves after 90 days unless kept or turned into a job. Nothing about the visitor is stored
// except a scrambled key used for the "3 a day" limit, and that's cleared after a day.
import { fingerprint } from '../dist/agree/seal.js';
import { trashJob } from './trash.js';
import { badgeStats } from './badges.js';
import { termsStamp } from './terms.js';
export const SERVICES = ['Discord server setup', 'Mod team setup & training', 'Monthly server care', 'One-page website', 'Multi-page website', 'Monthly site care', 'Voice acting', 'Something else'];
export const BUDGETS = ['Under $100', '$100 to $300', '$300 to $750', '$750 to $1,500', '$1,500+', 'Not sure yet'];
export const TIMELINES = ['As soon as possible', 'Within a month', '1 to 3 months', 'No rush'];
export const STAGES = ['quote', 'booked', 'deposit', 'progress', 'done'];
const KEEP_DAYS = 90;
const line = (v, max) => String(v ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
const para = (v, max) => String(v ?? '').replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '').replace(/\n{3,}/g, '\n\n').trim().slice(0, max);
const links = v => String(v ?? '').split(/[\s,]+/).map(s => s.trim()).filter(s => /^https:\/\/[^\s<>"]{3,290}$/.test(s)).slice(0, 3);

let ready = false;
export async function clientTables(db) {
  if (ready) return;
  await db.batch([
    db.prepare('CREATE TABLE IF NOT EXISTS quote_requests (id INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER NOT NULL, name TEXT NOT NULL, contact TEXT NOT NULL, service TEXT NOT NULL, budget TEXT, timeline TEXT, links TEXT, message TEXT NOT NULL, visitor TEXT, status TEXT NOT NULL DEFAULT \'new\', keep INTEGER NOT NULL DEFAULT 0)'),
    db.prepare('CREATE TABLE IF NOT EXISTS jobs (id INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER NOT NULL, updated INTEGER NOT NULL, client TEXT NOT NULL, contact TEXT, service TEXT, price TEXT, stage TEXT NOT NULL, due TEXT, notes TEXT, request_id INTEGER)'),
    db.prepare('CREATE TABLE IF NOT EXISTS payments (id INTEGER PRIMARY KEY AUTOINCREMENT, day TEXT NOT NULL, job_id INTEGER, amount_cents INTEGER NOT NULL, method TEXT NOT NULL, note TEXT)'),
    db.prepare('CREATE TABLE IF NOT EXISTS expenses (id INTEGER PRIMARY KEY AUTOINCREMENT, day TEXT NOT NULL, amount_cents INTEGER NOT NULL, category TEXT NOT NULL, note TEXT)'),
    db.prepare('CREATE TABLE IF NOT EXISTS auditions (id INTEGER PRIMARY KEY AUTOINCREMENT, project TEXT NOT NULL, role TEXT, sent TEXT, deadline TEXT, status TEXT NOT NULL, link TEXT, notes TEXT, updated INTEGER NOT NULL)'),
  ]);
  // Newer job columns: client status link + note, invoice (added to older tables one at a time)
  for (const col of ['needs TEXT', 'token TEXT', 'client_note TEXT', 'invoice TEXT', 'inv_token TEXT', 'agreement TEXT', 'agr_token TEXT', 'ref_code TEXT', 'rounds INTEGER', 'changes TEXT', 'proposal TEXT', 'prop_token TEXT', 'intake TEXT', 'milestones TEXT', 'care TEXT', 'renewals TEXT']) {
    try { await db.prepare(`ALTER TABLE jobs ADD COLUMN ${col}`).run(); } catch {}
  }
  try { await db.prepare('ALTER TABLE quote_requests ADD COLUMN ref_job INTEGER').run(); } catch {}
  // Monthly care-plan bills (lib/care.js)
  await db.prepare("CREATE TABLE IF NOT EXISTS care_bills (id INTEGER PRIMARY KEY AUTOINCREMENT, job_id INTEGER NOT NULL, month TEXT NOT NULL, number TEXT NOT NULL, issued TEXT NOT NULL, cents INTEGER NOT NULL, label TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'unpaid', token TEXT, pay_link TEXT, pay_label TEXT, paid_day TEXT, opened INTEGER, nudged INTEGER)").run();
  await db.prepare('CREATE UNIQUE INDEX IF NOT EXISTS care_bills_month ON care_bills (job_id, month)').run();
  ready = true;
}

export async function tidy(db) {
  const now = Date.now();
  await db.prepare('DELETE FROM quote_requests WHERE keep = 0 AND at < ?').bind(now - KEEP_DAYS * 86400000).run();
  await db.prepare('UPDATE quote_requests SET visitor = NULL WHERE visitor IS NOT NULL AND at < ?').bind(now - 86400000).run();
}

// Public form. Returns { ok } or { error, field }
export async function submitQuote(db, b, visitor) {
  if (b?.website) return { ok: true };                                   // bot trap
  if (!(Number(b?.elapsed) >= 4000)) return { error: 'Take a second, then try again.' };
  const name = line(b?.name, 60); if (name.length < 2) return { error: 'Add your name (or your server or business name).', field: 'q-name' };
  const contact = line(b?.contact, 120); if (contact.length < 3) return { error: 'Add an email or Discord username so I can reply.', field: 'q-contact' };
  const service = SERVICES.includes(b?.service) ? b.service : null; if (!service) return { error: 'Pick what you need.', field: 'q-service' };
  const budget = BUDGETS.includes(b?.budget) ? b.budget : 'Not sure yet';
  const timeline = TIMELINES.includes(b?.timeline) ? b.timeline : 'No rush';
  const message = para(b?.message, 1500); if (message.length < 10) return { error: 'Tell me a little about the project.', field: 'q-message' };
  const now = Date.now();
  const recent = await db.prepare('SELECT COUNT(*) AS n, MAX(at) AS last FROM quote_requests WHERE visitor = ? AND at > ?').bind(visitor, now - 86400000).first();
  if (recent?.last && now - recent.last < 120000) return { error: 'Got your last one! Give it a couple of minutes before sending another.' };
  if ((recent?.n || 0) >= 3) return { error: 'That’s 3 requests today. I’ll get back to you soon!' };
  const ref = /^[A-Z2-9]{6}$/.test(String(b?.ref || '')) ? (await db.prepare('SELECT id FROM jobs WHERE ref_code = ?').bind(b.ref).first())?.id || null : null;
  const r = await db.prepare('INSERT INTO quote_requests (at, name, contact, service, budget, timeline, links, message, visitor, ref_job) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
    .bind(now, name, contact, service, budget, timeline, JSON.stringify(links(b?.links)), message, visitor, ref).run();
  if (Math.random() < 0.2) await tidy(db);
  return { ok: true, id: r.meta?.last_row_id, name, service };
}

// Dashboard
export async function clientBoard(db) {
  await tidy(db);
  const reqs = (await db.prepare('SELECT q.id, q.at, q.name, q.contact, q.service, q.budget, q.timeline, q.links, q.message, q.status, q.keep, j.client AS referred_by FROM quote_requests q LEFT JOIN jobs j ON j.id = q.ref_job ORDER BY q.at DESC LIMIT 200').all()).results
    .map(r => ({ ...r, links: JSON.parse(r.links || '[]'), keep: !!r.keep, at: new Date(r.at).toISOString(), expires: r.keep ? null : new Date(r.at + KEEP_DAYS * 86400000).toISOString() }));
  const payments = (await db.prepare('SELECT * FROM payments ORDER BY day DESC, id DESC LIMIT 500').all()).results;
  const jobs = (await db.prepare('SELECT * FROM jobs ORDER BY CASE stage WHEN \'done\' THEN 1 ELSE 0 END, COALESCE(due, \'9999\'), updated DESC LIMIT 300').all()).results
    .map(j => ({ ...j, needs: readNeeds(j.needs), changes: readChanges(j.changes), proposal: j.proposal ? JSON.parse(j.proposal) : null, intake: readJson(j.intake, null), intakeQuestions: INTAKE[intakeKind(j.service)], milestones: readJson(j.milestones, []), agreement: j.agreement ? JSON.parse(j.agreement) : null, invoice: j.invoice ? JSON.parse(j.invoice) : null, at: new Date(j.at).toISOString(), updated: new Date(j.updated).toISOString() }));
  const expenses = (await db.prepare('SELECT * FROM expenses ORDER BY day DESC, id DESC LIMIT 500').all()).results;
  const auditions = (await db.prepare("SELECT * FROM auditions ORDER BY CASE status WHEN 'sent' THEN 0 WHEN 'callback' THEN 0 ELSE 1 END, COALESCE(deadline, sent, '9999') DESC LIMIT 300").all()).results;
  let badges = {}; try { badges = await badgeStats(db); } catch {}
  for (const j of jobs) j.badge = badges[j.id] || { recent: 0, total: 0, referred: 0 };
  const { jobBills, renewalsText, upcomingRenewals, getBooking } = await import('./care.js');
  for (const j of jobs) {
    j.care = readJson(j.care, null); j.renewals = readJson(j.renewals, []); j.renewalsText = renewalsText(j.renewals);
    j.bills = j.care ? await jobBills(db, j.id) : [];
  }
  const renewalsSoon = await upcomingRenewals(db), booking = await getBooking(db);
  return { requests: reqs, jobs, payments, expenses, auditions, renewalsSoon, booking, services: SERVICES, stages: STAGES, methods: METHODS, categories: CATEGORIES, auditionStatus: AUD_STATUS };
}
const cleanJob = b => ({
  client: line(b?.client, 80), contact: line(b?.contact, 120), service: line(b?.service, 60), price: line(b?.price, 40),
  stage: STAGES.includes(b?.stage) ? b.stage : 'quote', due: /^\d{4}-\d{2}-\d{2}$/.test(b?.due || '') ? b.due : null, notes: para(b?.notes, 3000),
});
// Private links: long random codes, so they can't be guessed
export const newToken = () => btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(18)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const okToken = t => /^[A-Za-z0-9_-]{20,40}$/.test(String(t || ''));
// "What I need from you": a short list on the client page that the client ticks off. [{ t, done, told }]
const readNeeds = v => { try { const a = JSON.parse(v || '[]'); return Array.isArray(a) ? a : []; } catch { return []; } };
export async function tickNeed(db, b) {
  if (!okToken(b?.s)) return { error: 'This link isn\u2019t active.' };
  const j = await db.prepare('SELECT id, client, needs, stage FROM jobs WHERE token = ?').bind(b.s).first();
  if (!j) return { error: 'This link isn\u2019t active.' };
  const needs = readNeeds(j.needs), i = Math.round(Number(b?.i));
  if (!(i >= 0 && i < needs.length)) return { error: 'That item is gone. Refresh the page.' };
  const done = b?.done === true, first = done && !needs[i].told;   // alert only the first time each item is ticked
  needs[i] = { ...needs[i], done, ...(done ? { told: true } : {}) };
  await db.prepare('UPDATE jobs SET needs = ? WHERE id = ?').bind(JSON.stringify(needs), j.id).run();
  return { ok: true, needs: needs.map(n => ({ t: n.t, done: !!n.done })), alert: first ? { client: j.client, item: needs[i].t, id: j.id, left: needs.filter(n => !n.done).length } : null };
}
// Rounds of changes: how many the price includes (jobs.rounds, null = not tracked) and the client's change requests
// from their page (jobs.changes: [{ at, text, done, extra }]). Each request is one round; past the included ones it's
// an extra round, which the client has to agree to before sending.
const readChanges = v => { try { const a = JSON.parse(v || '[]'); return Array.isArray(a) ? a : []; } catch { return []; } };
const showChanges = (rounds, list) => rounds == null ? null : { included: rounds, used: list.length, list: list.map((c, i) => ({ n: i + 1, at: c.at, text: c.text, done: !!c.done, extra: !!c.extra })) };
export async function submitChange(db, b) {
  if (!okToken(b?.s)) return { error: 'This link isn\u2019t active.' };
  const j = await db.prepare('SELECT id, client, rounds, changes FROM jobs WHERE token = ?').bind(b.s).first();
  if (!j || j.rounds == null) return { error: 'Change requests aren\u2019t open for this project.' };
  const text = para(b?.text, 2000); if (text.length < 10) return { error: 'Describe the changes you\u2019d like (a sentence or more).', field: 'ch-text' };
  const list = readChanges(j.changes), now = Date.now();
  if (list.length && now - list[list.length - 1].at < 10 * 60000) return { error: 'Got your last request! If you thought of more, add it in a few minutes, or email me.' };
  if (list.length >= 30) return { error: 'That\u2019s a lot of rounds! Email me to keep going.' };
  const extra = list.length >= j.rounds;
  if (extra && b?.extraOk !== true) return { error: 'This would be an extra round. Tick the box to say that\u2019s OK.', field: 'ch-extra', needExtra: true };
  list.push({ at: now, text, done: false, extra });
  await db.prepare('UPDATE jobs SET changes = ?, updated = ? WHERE id = ?').bind(JSON.stringify(list), now, j.id).run();
  return { ok: true, changes: showChanges(j.rounds, list), alert: { client: j.client, id: j.id, n: list.length, extra, rounds: j.rounds } };
}
export const CATEGORIES = ['Software & subscriptions', 'Domains & hosting', 'Hardware & gear', 'Car', 'Marketing', 'Contractors', 'Other'];
export const AUD_STATUS = ['sent', 'callback', 'booked', 'passed'];
const newRef = () => [...crypto.getRandomValues(new Uint8Array(6))].map(x => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[x % 32]).join('');
// Project agreement: what's included, price, rounds and payment terms. The client signs on a private link.
export function cleanAgreement(v) {
  return {
    scope: para(v?.scope, 2000), price: line(v?.price, 40), rounds: line(v?.rounds, 60), payment: para(v?.payment, 600), timeline: line(v?.timeline, 120),
    extra: para(v?.extra, 1500), made: /^\d{4}-\d{2}-\d{2}$/.test(v?.made || '') ? v.made : new Date().toISOString().slice(0, 10), signed: null,
  };
}
export async function jobAgreement(db, token) {
  if (!okToken(token)) return null;
  const j = await db.prepare('SELECT client, service, agreement FROM jobs WHERE agr_token = ?').bind(token).first();
  return j?.agreement ? { client: j.client, service: j.service, ...JSON.parse(j.agreement) } : null;
}
// Signing certificate: a SHA-256 fingerprint of exactly what was signed (dist/agree/seal.js), plus the device, rough
// place and a scrambled code for the network it was signed from (not the address itself: a salted hash). Stored inside
// the agreement, which is encrypted at rest with client data (lib/fieldcrypt.js).
export async function sealOf(db, job, agreement, signed, who) {
  const seal = { v: 1, hash: await fingerprint({ client: job.client, service: job.service, ...agreement }, signed) };
  if (who) {
    let salt = (await db.prepare("SELECT value FROM site_settings WHERE key = 'seal:salt'").first().catch(() => null))?.value;
    if (!salt) { salt = newToken(); await db.prepare("INSERT OR IGNORE INTO site_settings (key, value) VALUES ('seal:salt', ?)").bind(salt).run(); salt = (await db.prepare("SELECT value FROM site_settings WHERE key = 'seal:salt'").first()).value; }
    const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`seal|${who.ip || ''}|${salt}`));
    Object.assign(seal, { device: line(who.device, 60), place: who.place === 'Unknown place' ? '' : line(who.place, 80), net: [...new Uint8Array(h)].slice(0, 5).map(b => b.toString(16).padStart(2, '0')).join('').toUpperCase() });
  }
  return seal;
}
export async function signAgreement(db, token, name, who = null) {
  if (!okToken(token)) return { error: 'This link isn\u2019t active.' };
  const j = await db.prepare('SELECT id, client, service, agreement FROM jobs WHERE agr_token = ?').bind(token).first();
  if (!j?.agreement) return { error: 'This link isn\u2019t active.' };
  const a = JSON.parse(j.agreement);
  if (a.signed) return { error: 'This agreement is already signed.' };
  const n = line(name, 80); if (n.length < 2) return { error: 'Type your full name to sign.' };
  a.signed = { name: n, at: new Date().toISOString(), terms: await termsStamp(db) };  // the terms version they agreed to
  a.signed.seal = await sealOf(db, j, a, a.signed, who);
  await db.prepare('UPDATE jobs SET agreement = ?, updated = ? WHERE id = ?').bind(JSON.stringify(a), Date.now(), j.id).run();
  return { ok: true, signed: a.signed, jobId: j.id };
}
// Proposals: up to 3 options (like Basic, Standard, Full) on a private link. The client picks one, types their name and
// agrees; that becomes their signed agreement (with the option's price and rounds of changes) and the job moves to Booked.
export function cleanProposal(v) {
  const opts = (Array.isArray(v?.options) ? v.options : []).slice(0, 3).map(o => {
    const name = line(o?.name, 40); if (!name) return null;
    const points = String(o?.points ?? '').split('\n').map(x => line(x, 140)).filter(Boolean).slice(0, 10).join('\n');
    const r = String(o?.rounds ?? '').trim() === '' ? null : Math.round(Number(o.rounds));
    return { name, price: line(o?.price, 40), summary: line(o?.summary, 200), points, rounds: r !== null && r >= 0 && r <= 10 ? r : null };
  }).filter(Boolean);
  return {
    intro: para(v?.intro, 1200), options: opts, pick: Math.max(0, Math.min(opts.length - 1, Math.round(Number(v?.pick)) || 0)),
    timeline: line(v?.timeline, 120), payment: para(v?.payment, 600), extra: para(v?.extra, 1500),
    valid: /^\d{4}-\d{2}-\d{2}$/.test(v?.valid || '') ? v.valid : null, made: today(), accepted: null,
  };
}
const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(new Date());
export async function jobProposal(db, token) {
  if (!okToken(token)) return null;
  const j = await db.prepare('SELECT client, service, proposal, agr_token FROM jobs WHERE prop_token = ?').bind(token).first();
  if (!j?.proposal) return null;
  const p = JSON.parse(j.proposal);
  return { client: j.client, service: j.service, intro: p.intro, options: p.options, pick: p.pick, timeline: p.timeline, payment: p.payment, extra: p.extra, valid: p.valid, made: p.made,
    expired: !p.accepted && !!p.valid && p.valid < today(), accepted: p.accepted ? { option: p.accepted.option, name: p.accepted.name, at: p.accepted.at, terms: p.accepted.terms || null, agreement: j.agr_token || null } : null };
}
export async function acceptProposal(db, b, who = null) {
  if (!okToken(b?.p)) return { error: 'This link isn\u2019t active.' };
  const j = await db.prepare('SELECT id, client, service, stage, proposal, agreement FROM jobs WHERE prop_token = ?').bind(b.p).first();
  if (!j?.proposal) return { error: 'This link isn\u2019t active.' };
  const p = JSON.parse(j.proposal);
  if (p.accepted) return { error: 'This proposal was already accepted.' };
  if (p.valid && p.valid < today()) return { error: 'This proposal has expired. Ask Dismeigh for a fresh one.' };
  const i = Math.round(Number(b?.option)); const o = p.options[i]; if (!o) return { error: 'Pick one of the options.' };
  const name = line(b?.name, 80); if (name.length < 2) return { error: 'Type your full name to accept.', field: 'pp-name' };
  if (b?.agree !== true) return { error: 'Tick the box to agree.', field: 'pp-agree' };
  if (j.agreement && JSON.parse(j.agreement).signed) return { error: 'There\u2019s already a signed agreement for this project. Ask Dismeigh.' };
  const at = new Date().toISOString();
  const scope = [`${o.name}${o.summary ? `: ${o.summary}` : ''}`, ...o.points.split('\n').filter(Boolean).map(x => `\u2022 ${x}`)].join('\n');
  const terms = await termsStamp(db);  // the terms version they agreed to
  const agreement = { ...cleanAgreement({ scope, price: o.price, rounds: o.rounds == null ? '' : `${o.rounds} round${o.rounds === 1 ? '' : 's'} of changes`, payment: p.payment, timeline: p.timeline, extra: p.extra }), signed: { name, at, terms }, fromProposal: true };
  agreement.signed.seal = await sealOf(db, j, agreement, agreement.signed, who);
  p.accepted = { option: i, name, at, terms };
  await db.prepare('UPDATE jobs SET proposal = ?, agreement = ?, agr_token = ?, price = ?, rounds = COALESCE(?, rounds), stage = ?, updated = ? WHERE id = ?')
    .bind(JSON.stringify(p), JSON.stringify(agreement), newToken(), o.price || null, o.rounds, j.stage === 'quote' ? 'booked' : j.stage, Date.now(), j.id).run();
  return { ok: true, alert: { client: j.client, id: j.id, option: o.name, price: o.price } };
}
// Intake questions: a short questionnaire on the client page (questions depend on the kind of job). jobs.intake:
// { on, answers: { key: text }, at }. Clients can update their answers until the project is done.
export const INTAKE = {
  web: [['name', 'Business or project name'], ['about', 'What do you do, in a sentence or two?'], ['audience', 'Who is the site for?'], ['colors', 'Brand colors, fonts or style (if you have them)'],
    ['likes', 'Sites you like (links), and what you like about them'], ['pages', 'Pages or features you must have'], ['avoid', 'Anything you don\u2019t want'], ['domain', 'Do you have a domain name? Which one?'], ['deadline', 'Any date it needs to be ready for?']],
  discord: [['name', 'Server name'], ['about', 'What\u2019s the community about?'], ['size', 'How many members now, and how many are you hoping for?'], ['roles', 'Roles you need (like mods, VIPs, game or color roles)'],
    ['bots', 'Bots you use now or want'], ['rules', 'How strict should moderation be?'], ['channels', 'Channels you must have'], ['avoid', 'Anything you don\u2019t want'], ['deadline', 'Any date it needs to be ready for?']],
  voice: [['project', 'Project name'], ['character', 'The character(s), with a short description'], ['amount', 'About how many lines or minutes?'], ['direction', 'Voice direction or a reference clip'],
    ['usage', 'Where will it be used (game, video, stream alerts\u2026)?'], ['format', 'File format and delivery (like WAV, 48 kHz, one file per line)'], ['deadline', 'Deadline']],
};
export const intakeKind = service => /voice/i.test(service || '') ? 'voice' : /discord|mod team|server care/i.test(service || '') ? 'discord' : 'web';
const readJson = (v, d) => { try { return v ? JSON.parse(v) : d; } catch { return d; } };
export async function submitIntake(db, b) {
  if (!okToken(b?.s)) return { error: 'This link isn\u2019t active.' };
  const j = await db.prepare('SELECT id, client, service, stage, intake FROM jobs WHERE token = ?').bind(b.s).first();
  const intake = readJson(j?.intake, null);
  if (!j || !intake?.on) return { error: 'The questions aren\u2019t open for this project.' };
  if (j.stage === 'done') return { error: 'This project is finished.' };
  const qs = INTAKE[intakeKind(j.service)], answers = {};
  for (const [k] of qs) { const a = para(b?.answers?.[k], 1000); if (a) answers[k] = a; }
  if (Object.keys(answers).length < 2) return { error: 'Answer at least a couple of the questions first.' };
  const first = !intake.at, now = Date.now();
  const next = { on: true, answers, at: intake.at || now, edited: first ? null : now };
  await db.prepare('UPDATE jobs SET intake = ?, updated = ? WHERE id = ?').bind(JSON.stringify(next), now, j.id).run();
  return { ok: true, intake: { questions: qs, answers, at: new Date(next.at).toISOString() }, alert: { client: j.client, id: j.id, first } };
}
// Milestones: dated steps for the client page. One per line in the dashboard: "Design | 2026-12-05", "x " in front = done.
export function parseMilestones(text) {
  return String(text ?? '').split('\n').map(l => l.trim()).filter(Boolean).slice(0, 12).map(l => {
    const done = /^(x|\u2713)\s+/i.test(l), rest = l.replace(/^(x|\u2713)\s+/i, '');
    const [name, date] = rest.split('|').map(s => s.trim());
    return name ? { name: line(name, 60), date: /^\d{4}-\d{2}-\d{2}$/.test(date || '') ? date : null, done } : null;
  }).filter(Boolean);
}
// Unpaid invoice nudges: once a day, one phone alert listing invoices unpaid for 5+ days (each again every 5 days)
export async function invoiceNudges(db, now = Date.now()) {
  const rows = (await db.prepare("SELECT id, client, invoice FROM jobs WHERE invoice IS NOT NULL AND inv_token IS NOT NULL AND stage != 'quote'").all()).results || [];
  const due = [];
  for (const r of rows) {
    const inv = readJson(r.invoice, null); if (!inv || inv.status === 'paid') continue;
    const total = inv.items.reduce((s, i) => s + i.cents, 0), owed = inv.status === 'deposit' ? total - Math.round(total * inv.deposit / 100) : inv.deposit ? Math.round(total * inv.deposit / 100) : total;
    const days = Math.floor((now - Date.parse(`${inv.issued}T12:00:00Z`)) / 86400000);
    if (days < 5 || (inv.nudged && now - inv.nudged < 5 * 86400000) || owed <= 0) continue;
    inv.nudged = now;
    await db.prepare('UPDATE jobs SET invoice = ? WHERE id = ?').bind(JSON.stringify(inv), r.id).run();
    due.push({ client: r.client, id: r.id, owed, days, what: inv.status === 'deposit' ? 'balance' : inv.deposit ? 'deposit' : 'invoice' });
  }
  return due;
}
export const METHODS = ['Ko-fi', 'PayPal', 'Cash App', 'Venmo', 'Zelle', 'Stripe', 'Cash', 'Other'];
const cents = v => { const n = Math.round(Number(String(v ?? '').replace(/[$,\s]/g, '')) * 100); return Number.isFinite(n) && n > 0 && n < 1e9 ? n : 0; };
const payLink = v => (/^https:\/\/[^\s<>"]{3,300}$/.test(String(v ?? '').trim()) ? String(v).trim() : '');
export function cleanInvoice(v) {
  const items = (Array.isArray(v?.items) ? v.items : []).slice(0, 20).map(i => ({ desc: line(i?.desc, 120), cents: cents(i?.amount ?? (i?.cents / 100)) })).filter(i => i.desc && i.cents);
  return {
    number: line(v?.number, 20), issued: /^\d{4}-\d{2}-\d{2}$/.test(v?.issued || '') ? v.issued : new Date().toISOString().slice(0, 10),
    items, deposit: Math.max(0, Math.min(100, Math.round(Number(v?.deposit) || 0))), payLink: payLink(v?.payLink), payLabel: line(v?.payLabel, 40) || 'Pay now',
    terms: para(v?.terms, 600), status: ['unpaid', 'deposit', 'paid'].includes(v?.status) ? v.status : 'unpaid',
  };
}

// What a client sees on their status link: no contact info, price or private notes
export async function jobStatus(db, token) {
  if (!okToken(token)) return null;
  const j = await db.prepare('SELECT client, service, stage, due, client_note, updated, agreement, agr_token, invoice, inv_token, needs, rounds, changes, proposal, prop_token, intake, milestones FROM jobs WHERE token = ?').bind(token).first();
  if (!j) return null;
  // One page for the client: their agreement and invoice show here too (only while those links are on)
  const ag = j.agreement && j.agr_token ? JSON.parse(j.agreement) : null, inv = j.invoice && j.inv_token ? JSON.parse(j.invoice) : null;
  const total = inv ? inv.items.reduce((s, i) => s + i.cents, 0) : 0;
  return {
    client: j.client, service: j.service, stage: j.stage, due: j.due, note: j.client_note || '', updated: new Date(j.updated).toISOString(),
    needs: readNeeds(j.needs).map(n => ({ t: n.t, done: !!n.done })),
    changes: showChanges(j.rounds, readChanges(j.changes)),
    intake: (() => { const i = readJson(j.intake, null); return i?.on ? { questions: INTAKE[intakeKind(j.service)], answers: i.answers || {}, at: i.at ? new Date(i.at).toISOString() : null } : null; })(),
    milestones: readJson(j.milestones, []),
    proposal: j.proposal && j.prop_token ? { code: j.prop_token, accepted: !!JSON.parse(j.proposal).accepted } : null,
    agreement: ag ? { code: j.agr_token, signed: ag.signed ? { name: ag.signed.name, at: ag.signed.at } : null } : null,
    invoice: inv ? { code: j.inv_token, number: inv.number, total, deposit: inv.deposit, status: inv.status, payLink: inv.status !== 'paid' ? inv.payLink : '', payLabel: inv.payLabel } : null,
  };
}
export async function jobInvoice(db, token) {
  if (!okToken(token)) return null;
  const j = await db.prepare('SELECT client, service, invoice FROM jobs WHERE inv_token = ?').bind(token).first();
  return j?.invoice ? { client: j.client, service: j.service, ...JSON.parse(j.invoice) } : null;
}

// Money in per month: Ko-fi (all kinds) plus payments you record. Ko-fi payments you record are skipped in totals,
// since the Ko-fi webhook already counted them.
export async function income(db) {
  const months = new Map(), key = d => d.slice(0, 7);
  const add = (m, k, c) => { if (!months.has(m)) months.set(m, { month: m, tips: 0, memberships: 0, kofiSales: 0, clients: 0, expenses: 0 }); months.get(m)[k] += c; };
  const fmt = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' });
  const kofi = (await db.prepare("SELECT type, amount_cents, at FROM kofi_payments WHERE currency = 'USD'").all().catch(() => ({ results: [] }))).results;
  for (const k of kofi) add(key(fmt.format(new Date(k.at))), k.type === 'Donation' ? 'tips' : k.type === 'Subscription' ? 'memberships' : 'kofiSales', k.amount_cents);
  const pays = (await db.prepare('SELECT day, amount_cents, method FROM payments').all()).results;
  for (const p of pays) if (p.method !== 'Ko-fi') add(key(p.day), 'clients', p.amount_cents);
  for (const e of (await db.prepare('SELECT day, amount_cents FROM expenses').all()).results) add(key(e.day), 'expenses', e.amount_cents);
  return [...months.values()].map(m => { const total = m.tips + m.memberships + m.kofiSales + m.clients; return { ...m, total, profit: total - m.expenses }; }).sort((a, b) => b.month.localeCompare(a.month)).slice(0, 24);
}

export async function changeClients(db, b) {
  const id = Number(b?.id), now = Date.now();
  switch (b?.action) {
    case 'reqStatus': await db.prepare('UPDATE quote_requests SET status = ? WHERE id = ?').bind(['new', 'replied', 'archived'].includes(b.status) ? b.status : 'new', id).run(); break;
    case 'reqKeep': await db.prepare('UPDATE quote_requests SET keep = ? WHERE id = ?').bind(b.keep ? 1 : 0, id).run(); break;
    case 'reqDelete': await db.prepare('DELETE FROM quote_requests WHERE id = ?').bind(id).run(); break;
    case 'toJob': {
      const r = await db.prepare('SELECT * FROM quote_requests WHERE id = ?').bind(id).first(); if (!r) return { error: 'That request is gone.' };
      const notes = [r.message, r.budget && `Budget: ${r.budget}`, r.timeline && `Timeline: ${r.timeline}`, ...JSON.parse(r.links || '[]')].filter(Boolean).join('\n');
      await db.prepare('INSERT INTO jobs (at, updated, client, contact, service, price, stage, due, notes, request_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
        .bind(now, now, r.name, r.contact, r.service, '', 'quote', null, notes, id).run();
      await db.prepare("UPDATE quote_requests SET status = 'archived', keep = 1 WHERE id = ?").bind(id).run();
      break;
    }
    case 'jobSave': {
      const j = cleanJob(b); if (!j.client) return { error: 'Give the job a client name.' };
      if (id) await db.prepare('UPDATE jobs SET updated = ?, client = ?, contact = ?, service = ?, price = ?, stage = ?, due = ?, notes = ? WHERE id = ?').bind(now, j.client, j.contact, j.service, j.price, j.stage, j.due, j.notes, id).run();
      else {
        const n = (await db.prepare('SELECT COUNT(*) AS n FROM jobs').first())?.n || 0; if (n >= 300) return { error: 'That’s 300 jobs. Delete some finished ones first.' };
        await db.prepare('INSERT INTO jobs (at, updated, client, contact, service, price, stage, due, notes) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)').bind(now, now, j.client, j.contact, j.service, j.price, j.stage, j.due, j.notes).run();
      }
      break;
    }
    case 'jobStage': await db.prepare('UPDATE jobs SET stage = ?, updated = ? WHERE id = ?').bind(STAGES.includes(b.stage) ? b.stage : 'quote', now, id).run(); break;
    case 'jobDelete': await trashJob(db, id); break;   // to the trash for 30 days (lib/trash.js)
    case 'jobShare': await db.prepare('UPDATE jobs SET token = ? WHERE id = ?').bind(b.on ? newToken() : null, id).run(); break;
    case 'jobNeeds': { // one per line; items that stay keep their ticks
      const old = readNeeds((await db.prepare('SELECT needs FROM jobs WHERE id = ?').bind(id).first())?.needs);
      const lines = [...new Set(String(b.needs ?? '').split('\n').map(x => line(x, 120)).filter(Boolean))].slice(0, 15);
      const needs = lines.map(t => { const o = old.find(n => n.t === t); return o ? o : { t, done: false }; });
      await db.prepare('UPDATE jobs SET needs = ?, updated = ? WHERE id = ?').bind(needs.length ? JSON.stringify(needs) : null, now, id).run();
      break;
    }
    case 'jobRounds': {
      const v = String(b.rounds ?? '').trim(), r = v === '' ? null : Math.round(Number(v));
      if (r !== null && !(r >= 0 && r <= 10)) return { error: 'Rounds included: a number from 0 to 10, or empty to turn it off.' };
      await db.prepare('UPDATE jobs SET rounds = ?, updated = ? WHERE id = ?').bind(r, now, id).run(); break;
    }
    case 'changeDone': {
      const list = readChanges((await db.prepare('SELECT changes FROM jobs WHERE id = ?').bind(id).first())?.changes), i = Math.round(Number(b.i));
      if (!(i >= 0 && i < list.length)) return { error: 'That request is gone. Refresh.' };
      list[i].done = b.done === true;
      await db.prepare('UPDATE jobs SET changes = ?, updated = ? WHERE id = ?').bind(JSON.stringify(list), now, id).run(); break;
    }
    case 'jobClientNote': await db.prepare('UPDATE jobs SET client_note = ?, updated = ? WHERE id = ?').bind(para(b.note, 600), now, id).run(); break;
    case 'invoiceSave': {
      const inv = cleanInvoice(b.invoice); if (!inv.items.length) return { error: 'Add at least one line with an amount.' };
      const j = await db.prepare('SELECT inv_token FROM jobs WHERE id = ?').bind(id).first(); if (!j) return { error: 'That job is gone.' };
      if (!inv.number) inv.number = `DT-${String(id).padStart(4, '0')}`;
      await db.prepare('UPDATE jobs SET invoice = ?, inv_token = ? WHERE id = ?').bind(JSON.stringify(inv), j.inv_token || newToken(), id).run();
      break;
    }
    case 'invoiceOff': await db.prepare('UPDATE jobs SET inv_token = NULL WHERE id = ?').bind(id).run(); break;
    case 'invoiceNewLink': await db.prepare('UPDATE jobs SET inv_token = ? WHERE id = ? AND invoice IS NOT NULL').bind(newToken(), id).run(); break;
    case 'payAdd': {
      const c = cents(b.amount); if (!c) return { error: 'Enter an amount, like 150 or 150.00.' };
      const day = /^\d{4}-\d{2}-\d{2}$/.test(b.day || '') ? b.day : new Date().toISOString().slice(0, 10);
      const n = (await db.prepare('SELECT COUNT(*) AS n FROM payments').first())?.n || 0; if (n >= 2000) return { error: 'That\u2019s 2,000 payments. Download your income file and delete old ones first.' };
      await db.prepare('INSERT INTO payments (day, job_id, amount_cents, method, note) VALUES (?, ?, ?, ?, ?)').bind(day, Number(b.job_id) || null, c, METHODS.includes(b.method) ? b.method : 'Other', line(b.note, 120)).run();
      break;
    }
    case 'payDelete': await db.prepare('DELETE FROM payments WHERE id = ?').bind(id).run(); break;
    case 'agreementSave': {
      const a = cleanAgreement(b.agreement); if (!a.scope) return { error: 'Write what\u2019s included first.' };
      const j = await db.prepare('SELECT agr_token, agreement FROM jobs WHERE id = ?').bind(id).first(); if (!j) return { error: 'That job is gone.' };
      const old = j.agreement ? JSON.parse(j.agreement) : null;
      // Editing a signed agreement makes a new version: the old signature is cleared and a fresh link is made
      const token = old?.signed ? newToken() : (j.agr_token || newToken());
      await db.prepare('UPDATE jobs SET agreement = ?, agr_token = ?, updated = ? WHERE id = ?').bind(JSON.stringify(a), token, now, id).run();
      break;
    }
    case 'proposalSave': {
      const pr = cleanProposal(b.proposal); if (!pr.options.length) return { error: 'Add at least one option with a name.' };
      const j = await db.prepare('SELECT proposal, prop_token FROM jobs WHERE id = ?').bind(id).first(); if (!j) return { error: 'That job is gone.' };
      if (j.proposal && JSON.parse(j.proposal).accepted && b.fresh !== true) return { error: 'This proposal was already accepted. Saving would replace it.', needFresh: true };
      await db.prepare('UPDATE jobs SET proposal = ?, prop_token = ?, updated = ? WHERE id = ?').bind(JSON.stringify(pr), j.prop_token && !(j.proposal && JSON.parse(j.proposal).accepted) ? j.prop_token : newToken(), now, id).run();
      break;
    }
    case 'jobIntake': {
      const old = readJson((await db.prepare('SELECT intake FROM jobs WHERE id = ?').bind(id).first())?.intake, {});
      await db.prepare('UPDATE jobs SET intake = ?, updated = ? WHERE id = ?').bind(JSON.stringify({ ...old, on: b.on === true }), now, id).run(); break;
    }
    case 'jobMilestones': {
      const m = parseMilestones(b.text);
      await db.prepare('UPDATE jobs SET milestones = ?, updated = ? WHERE id = ?').bind(m.length ? JSON.stringify(m) : null, now, id).run(); break;
    }
    // Care plan (monthly bills), renewals, Now booking (lib/care.js)
    case 'jobCare': {
      const { cleanCare, makeCareBills } = await import('./care.js');
      const c = cleanCare(b.care);
      if (b.care?.on === true && !c.on) return { error: 'Add the monthly amount, like 40.' };
      await db.prepare('UPDATE jobs SET care = ?, updated = ? WHERE id = ?').bind(JSON.stringify(c), now, id).run();
      if (c.on && b.billNow === true) await makeCareBills(db, now);  // this month's bill right away
      break;
    }
    case 'billPaid': case 'billUnpaid': {
      const bill = await db.prepare('SELECT id, job_id, cents, status, label FROM care_bills WHERE id = ?').bind(Number(b.billId) || 0).first();
      if (!bill) return { error: 'That bill is gone. Refresh.' };
      const paid = b.action === 'billPaid', day = /^\d{4}-\d{2}-\d{2}$/.test(b.day || '') ? b.day : new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(new Date());
      if (paid && bill.status !== 'paid') await db.prepare('INSERT INTO payments (day, job_id, amount_cents, method, note) VALUES (?, ?, ?, ?, ?)').bind(day, bill.job_id, bill.cents, METHODS.includes(b.method) ? b.method : 'Other', line(bill.label, 120)).run();
      if (!paid && bill.status === 'paid') await db.prepare('DELETE FROM payments WHERE id = (SELECT MAX(id) FROM payments WHERE job_id = ? AND amount_cents = ? AND note = ?)').bind(bill.job_id, bill.cents, line(bill.label, 120)).run();
      await db.prepare('UPDATE care_bills SET status = ?, paid_day = ? WHERE id = ?').bind(paid ? 'paid' : 'unpaid', paid ? day : null, bill.id).run();
      break;
    }
    case 'billLink': await db.prepare('UPDATE care_bills SET token = ? WHERE id = ?').bind(b.on ? newToken() : null, Number(b.billId) || 0).run(); break;
    case 'billDelete': await db.prepare('DELETE FROM care_bills WHERE id = ?').bind(Number(b.billId) || 0).run(); break;
    case 'jobRenewals': {
      const { parseRenewals } = await import('./care.js');
      const old = readJson((await db.prepare('SELECT renewals FROM jobs WHERE id = ?').bind(id).first())?.renewals, []);
      const list = parseRenewals(b.text, old);
      if (String(b.text ?? '').trim() && !list.length) return { error: 'Write each one like: Domain bluebird.com | 2027-03-03 | client | yearly' };
      await db.prepare('UPDATE jobs SET renewals = ?, updated = ? WHERE id = ?').bind(list.length ? JSON.stringify(list) : null, now, id).run();
      break;
    }
    case 'booking': { const { saveBooking } = await import('./care.js'); await saveBooking(db, b.booking); break; }
    case 'proposalOff': await db.prepare('UPDATE jobs SET prop_token = NULL WHERE id = ?').bind(id).run(); break;
    case 'proposalOn': await db.prepare('UPDATE jobs SET prop_token = ? WHERE id = ? AND proposal IS NOT NULL').bind(newToken(), id).run(); break;
    case 'agreementOff': await db.prepare('UPDATE jobs SET agr_token = NULL WHERE id = ?').bind(id).run(); break;
    case 'agreementOn': await db.prepare('UPDATE jobs SET agr_token = ? WHERE id = ? AND agreement IS NOT NULL').bind(newToken(), id).run(); break;
    case 'refOn': await db.prepare('UPDATE jobs SET ref_code = ? WHERE id = ? AND ref_code IS NULL').bind(newRef(), id).run(); break;
    case 'refOff': await db.prepare('UPDATE jobs SET ref_code = NULL WHERE id = ?').bind(id).run(); break;
    case 'expAdd': {
      const c = cents(b.amount); if (!c) return { error: 'Enter an amount, like 12.99.' };
      const n = (await db.prepare('SELECT COUNT(*) AS n FROM expenses').first())?.n || 0; if (n >= 2000) return { error: 'That\u2019s 2,000 expenses. Download the spreadsheet and delete old ones first.' };
      await db.prepare('INSERT INTO expenses (day, amount_cents, category, note) VALUES (?, ?, ?, ?)').bind(/^\d{4}-\d{2}-\d{2}$/.test(b.day || '') ? b.day : new Date().toISOString().slice(0, 10), c, CATEGORIES.includes(b.category) ? b.category : 'Other', line(b.note, 120)).run();
      break;
    }
    case 'expDelete': await db.prepare('DELETE FROM expenses WHERE id = ?').bind(id).run(); break;
    case 'audSave': {
      const project = line(b.project, 80); if (!project) return { error: 'Add the project name.' };
      const d = v => (/^\d{4}-\d{2}-\d{2}$/.test(v || '') ? v : null);
      const vals = [project, line(b.role, 80), d(b.sent), d(b.deadline), AUD_STATUS.includes(b.status) ? b.status : 'sent', payLink(b.link), para(b.notes, 1500), now];
      if (id) await db.prepare('UPDATE auditions SET project = ?, role = ?, sent = ?, deadline = ?, status = ?, link = ?, notes = ?, updated = ? WHERE id = ?').bind(...vals, id).run();
      else {
        const n = (await db.prepare('SELECT COUNT(*) AS n FROM auditions').first())?.n || 0; if (n >= 300) return { error: 'That\u2019s 300 auditions. Delete some old ones first.' };
        await db.prepare('INSERT INTO auditions (project, role, sent, deadline, status, link, notes, updated) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').bind(...vals).run();
      }
      break;
    }
    case 'audStatus': await db.prepare('UPDATE auditions SET status = ?, updated = ? WHERE id = ?').bind(AUD_STATUS.includes(b.status) ? b.status : 'sent', now, id).run(); break;
    case 'audDelete': await db.prepare('DELETE FROM auditions WHERE id = ?').bind(id).run(); break;
    default: return { error: 'Unknown action.' };
  }
  return { ok: true, ...(await clientBoard(db)) };
}
