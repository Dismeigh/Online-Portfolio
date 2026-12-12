// Support desk: clients send questions and problems from their private project page (/status/?s=...), see the reply
// time they're promised, and read Dismeigh's reply there. Promises depend on the plan:
//   care:    a monthly care plan (service mentions "care")
//   project: a project in progress, or finished within the last N days (the support window)
//   past:    an older finished project
// Each plan has a reply time in business days (Mon-Fri, Eastern) and a faster one in hours for "something's broken".
// Dismeigh gets a phone alert for each new request and one heads-up when a reply is nearly due. Closed requests are
// deleted a year after closing. Settings: site_settings 'support:promise' (backed up).
const DAY = 86400000, HOUR = 3600000;
const line = (v, n) => String(v ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
const para = (v, n) => String(v ?? '').replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '').replace(/\n{3,}/g, '\n\n').trim().slice(0, n);
export const KINDS = { broken: 'Something’s broken', question: 'A question', change: 'A small change' };
export const PLAN_NAMES = { care: 'Monthly care plan', project: 'Current project', past: 'Past project' };
export const DEFAULT_PROMISE = { care: { days: 1, urgentHours: 8 }, project: { days: 2, urgentHours: 24 }, past: { days: 5, urgentHours: 48 }, windowDays: 30 };
const KEEP_CLOSED_DAYS = 365, OPEN_MAX = 5, DAILY_MAX = 8;

let ready = false;
export async function supportTables(db) {
  if (ready) return;
  await db.prepare("CREATE TABLE IF NOT EXISTS support_tickets (id INTEGER PRIMARY KEY AUTOINCREMENT, job_id INTEGER NOT NULL, at INTEGER NOT NULL, kind TEXT NOT NULL, message TEXT NOT NULL, plan TEXT NOT NULL, due INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'open', reply TEXT, replied INTEGER, closed INTEGER, nudged INTEGER NOT NULL DEFAULT 0)").run();
  await db.prepare('CREATE INDEX IF NOT EXISTS support_job ON support_tickets (job_id, at)').run();
  ready = true;
}

const num = (v, lo, hi, d) => { const n = Math.round(Number(v)); return n >= lo && n <= hi ? n : d; };
export function cleanPromise(v) {
  const p = v && typeof v === 'object' ? v : {}, out = {};
  for (const k of ['care', 'project', 'past']) out[k] = { days: num(p[k]?.days, 1, 15, DEFAULT_PROMISE[k].days), urgentHours: num(p[k]?.urgentHours, 1, 120, DEFAULT_PROMISE[k].urgentHours) };
  out.windowDays = num(p.windowDays, 0, 365, DEFAULT_PROMISE.windowDays);
  return out;
}
export async function getPromise(db) {
  try { return cleanPromise(JSON.parse((await db.prepare("SELECT value FROM site_settings WHERE key = 'support:promise'").first())?.value || 'null')); } catch { return cleanPromise(null); }
}
export async function savePromise(db, v) {
  const p = cleanPromise(v);
  await db.prepare("INSERT INTO site_settings (key, value) VALUES ('support:promise', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").bind(JSON.stringify(p)).run();
  return p;
}

// Which plan a job is on right now
export function planFor(job, promise, now = Date.now()) {
  if (/care/i.test(job?.service || '')) return 'care';
  if (job?.stage !== 'done') return 'project';
  return now - Number(job?.updated || 0) <= promise.windowDays * DAY ? 'project' : 'past';
}
// Eastern Time parts for a moment
const etParts = t => Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit', weekday: 'short', hour: '2-digit', hourCycle: 'h23' }).formatToParts(t).map(p => [p.type, p.value]));
// 6 PM Eastern on a given Eastern calendar day (handles daylight saving by checking the offset that day)
function sixPmEastern(y, m, d) {
  const guess = Date.UTC(y, m - 1, d, 23, 0, 0);  // 6 PM EST = 23:00 UTC
  return Number(etParts(guess).hour) === 19 ? guess - HOUR : guess;  // in daylight time 23:00 UTC is 7 PM, so 22:00 UTC
}
// When a reply is due: "broken" counts clock hours; everything else is the end (6 PM Eastern) of the Nth business day
// after it was sent (a request sent on a weekend starts counting from Monday)
export function dueAt(kind, plan, promise, at) {
  const p = promise[plan] || promise.project;
  if (kind === 'broken') return at + p.urgentHours * HOUR;
  const s = etParts(at);
  let t = Date.UTC(Number(s.year), Number(s.month) - 1, Number(s.day), 17), left = p.days;  // midday Eastern that day
  while (left > 0) {
    t += DAY;
    const wd = etParts(t).weekday;
    if (wd !== 'Sat' && wd !== 'Sun') left--;
  }
  const e = etParts(t);
  return sixPmEastern(Number(e.year), Number(e.month), Number(e.day));
}
// Words for the client page, like "1 business day" / "8 hours"
export function promiseText(plan, promise) {
  const p = promise[plan] || promise.project;
  return { plan, name: PLAN_NAMES[plan], normal: `${p.days} business day${p.days === 1 ? '' : 's'}`, urgent: `${p.urgentHours} hour${p.urgentHours === 1 ? '' : 's'}` };
}

const show = t => ({ id: t.id, at: new Date(t.at).toISOString(), kind: t.kind, kindName: KINDS[t.kind] || t.kind, message: t.message, due: new Date(t.due).toISOString(), status: t.status, reply: t.reply || '', replied: t.replied ? new Date(t.replied).toISOString() : null });
// What the client sees on their project page
export async function clientSupport(db, job, now = Date.now()) {
  await supportTables(db);
  const promise = await getPromise(db), plan = planFor(job, promise, now);
  const rows = (await db.prepare('SELECT * FROM support_tickets WHERE job_id = ? ORDER BY at DESC LIMIT 15').bind(job.id).all()).results || [];
  return { promise: promiseText(plan, promise), kinds: KINDS, tickets: rows.map(show) };
}
// A client sends a request
export async function submitTicket(db, job, b, now = Date.now()) {
  await supportTables(db);
  const kind = Object.hasOwn(KINDS, b?.kind) ? b.kind : null; if (!kind) return { error: 'Pick what kind of help you need.', field: 'sp-kind' };
  const message = para(b?.text, 2000); if (message.length < 10) return { error: 'Tell me a bit more, so I can help (a sentence or two).', field: 'sp-text' };
  const c = await db.prepare("SELECT SUM(status != 'closed') AS open, SUM(at > ?) AS today FROM support_tickets WHERE job_id = ?").bind(now - DAY, job.id).first();
  if ((c?.open || 0) >= OPEN_MAX) return { error: `You have ${OPEN_MAX} open requests. I’ll get through those first; add anything new to one of them by email.` };
  if ((c?.today || 0) >= DAILY_MAX) return { error: 'That’s a lot for one day! Email me if it can’t wait.' };
  const promise = await getPromise(db), plan = planFor(job, promise, now), due = dueAt(kind, plan, promise, now);
  const r = await db.prepare('INSERT INTO support_tickets (job_id, at, kind, message, plan, due) VALUES (?, ?, ?, ?, ?, ?)').bind(job.id, now, kind, message, plan, due).run();
  return { ok: true, due: new Date(due).toISOString(), alert: { client: job.client, id: r.meta?.last_row_id || 0, kind: KINDS[kind], plan, due } };
}
// The client marks a request as sorted
export async function clientClose(db, job, id, now = Date.now()) {
  await supportTables(db);
  const r = await db.prepare("UPDATE support_tickets SET status = 'closed', closed = ? WHERE id = ? AND job_id = ? AND status != 'closed'").bind(now, Math.round(Number(id)) || 0, job.id).run();
  return r.meta?.changes ? { ok: true } : { error: 'That request is already closed.' };
}

// Dashboard
export async function supportBoard(db, now = Date.now()) {
  await supportTables(db);
  await db.prepare("DELETE FROM support_tickets WHERE status = 'closed' AND closed < ?").bind(now - KEEP_CLOSED_DAYS * DAY).run();
  const rows = (await db.prepare("SELECT t.*, j.client, j.service FROM support_tickets t LEFT JOIN jobs j ON j.id = t.job_id WHERE t.status != 'closed' OR t.closed > ? ORDER BY CASE WHEN t.status = 'open' THEN 0 WHEN t.status = 'answered' THEN 1 ELSE 2 END, t.due").bind(now - 30 * DAY).all()).results || [];
  const list = rows.map(t => ({ ...show(t), jobId: t.job_id, client: t.client || '(deleted job)', plan: t.plan, planName: PLAN_NAMES[t.plan] || t.plan, overdue: t.status === 'open' && t.due < now, left: t.due - now }));
  const open = list.filter(t => t.status === 'open');
  return { tickets: list, open: open.length, overdue: open.filter(t => t.overdue).length, promise: await getPromise(db) };
}
export async function changeSupport(db, b, now = Date.now()) {
  await supportTables(db);
  const id = Math.round(Number(b?.id)) || 0;
  switch (b?.action) {
    case 'reply': {
      const text = para(b.text, 3000); if (text.length < 2) return { error: 'Write a reply first.' };
      const r = await db.prepare("UPDATE support_tickets SET reply = ?, replied = ?, status = ?, closed = ? WHERE id = ?").bind(text, now, b.close ? 'closed' : 'answered', b.close ? now : null, id).run();
      return r.meta?.changes ? { ok: true } : { error: 'That request is gone.' };
    }
    case 'close': await db.prepare("UPDATE support_tickets SET status = 'closed', closed = ? WHERE id = ?").bind(now, id).run(); return { ok: true };
    case 'reopen': await db.prepare("UPDATE support_tickets SET status = 'open', closed = NULL WHERE id = ?").bind(id).run(); return { ok: true };
    case 'delete': await db.prepare('DELETE FROM support_tickets WHERE id = ?').bind(id).run(); return { ok: true };
    case 'promise': return { ok: true, promise: await savePromise(db, b.promise) };
    default: return { error: 'Unknown action.' };
  }
}
// Heads-up for replies due within 2 hours (or already late): each request gets one. Returns the ones to alert about.
export async function supportNudges(db, now = Date.now()) {
  await supportTables(db);
  const rows = (await db.prepare("SELECT t.id, t.due, t.kind, j.client FROM support_tickets t LEFT JOIN jobs j ON j.id = t.job_id WHERE t.status = 'open' AND t.nudged = 0 AND t.due < ?").bind(now + 2 * HOUR).all()).results || [];
  for (const r of rows) await db.prepare('UPDATE support_tickets SET nudged = 1 WHERE id = ?').bind(r.id).run();
  return rows.map(r => ({ id: r.id, client: r.client || 'A client', kind: KINDS[r.kind] || r.kind, late: r.due < now }));
}
// Backups: requests go with their job (matched by client name and start time, like payments)
export function cleanTicketBackup(t) {
  const n = (v, lo, hi) => { const x = Math.round(Number(v)); return x >= lo && x <= hi ? x : null; };
  const at = n(t?.at, 1e12, 4e12), due = n(t?.due, 1e12, 4e12);
  if (!at || !due || !Object.hasOwn(KINDS, t?.kind)) return null;
  return { at, due, kind: t.kind, message: para(t.message, 2000), plan: ['care', 'project', 'past'].includes(t.plan) ? t.plan : 'project', status: ['open', 'answered', 'closed'].includes(t.status) ? t.status : 'closed', reply: t.reply ? para(t.reply, 3000) : null, replied: n(t?.replied, 1e12, 4e12), closed: n(t?.closed, 1e12, 4e12) };
}
