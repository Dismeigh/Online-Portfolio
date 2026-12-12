// Client business helpers (Clients tab):
// - Care plans: monthly invoices made automatically on the 1st for each job with a care plan turned on
//   (jobs.care: { on, cents, label, payLink, payLabel, start: 'YYYY-MM' }). Each bill has its own private link
//   (/invoice/?c=...), shows on the client's project page, and gets the same "unpaid for 5+ days" nudges.
// - Renewals: domain, hosting and paid-bot renewal dates per job (jobs.renewals), with heads-ups 30 and 7 days
//   ahead. Yearly and monthly ones roll forward on their own once the date passes.
// - Now booking: the "Now booking" line on the Work page, from how many projects are active and your limit.
// - Opened: the first time a client opens a proposal, agreement or invoice (only that time is kept).
import { newToken } from './clients.js';
const DAY = 86400000;
const line = (v, n) => String(v ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
const dayOf = (t = Date.now()) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(t);
const readJson = (v, d) => { try { const x = JSON.parse(v); return x ?? d; } catch { return d; } };
const cents = v => { const n = Math.round(Number(String(v ?? '').replace(/[$,\s]/g, '')) * 100); return Number.isFinite(n) && n > 0 && n < 1e8 ? n : 0; };
const https = v => (/^https:\/\/[^\s<>"]{3,300}$/.test(String(v ?? '').trim()) ? String(v).trim() : '');
const monthName = m => new Date(`${m}-15T12:00:00Z`).toLocaleDateString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const okCode = t => /^[A-Za-z0-9_-]{20,40}$/.test(String(t || ''));

// ---------- Care plans ----------
export function cleanCare(v) {
  const c = cents(v?.amount ?? (v?.cents / 100));
  return { on: v?.on === true && c > 0, cents: c, label: line(v?.label, 80), payLink: https(v?.payLink), payLabel: line(v?.payLabel, 40) || 'Pay now',
    start: /^\d{4}-\d{2}$/.test(v?.start || '') ? v.start : dayOf().slice(0, 7) };
}
// Make this month's bill for every care plan that doesn't have one yet. Returns the new ones (for one phone alert).
export async function makeCareBills(db, now = Date.now()) {
  const month = dayOf(now).slice(0, 7), made = [];
  const jobs = (await db.prepare("SELECT id, client, service, care FROM jobs WHERE care IS NOT NULL").all()).results || [];
  for (const j of jobs) {
    const c = readJson(j.care, null); if (!c?.on || !(c.cents > 0) || c.start > month) continue;
    if (await db.prepare('SELECT 1 FROM care_bills WHERE job_id = ? AND month = ?').bind(j.id, month).first()) continue;
    const n = (await db.prepare('SELECT COUNT(*) AS n FROM care_bills WHERE job_id = ?').bind(j.id).first())?.n || 0;
    const number = `DT-${String(j.id).padStart(4, '0')}-${month.replace('-', '')}`;
    const label = `${c.label || j.service || 'Monthly care'}: ${monthName(month)}`;
    const r = await db.prepare('INSERT OR IGNORE INTO care_bills (job_id, month, number, issued, cents, label, token, pay_link, pay_label) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
      .bind(j.id, month, number, dayOf(now), c.cents, label, newToken(), c.payLink || null, c.payLabel).run();
    if (r.meta?.changes) made.push({ client: j.client, id: j.id, cents: c.cents, n: n + 1 });
  }
  return made;
}
// A care bill as the invoice page shows it (same shape as a project invoice)
export async function careBill(db, token) {
  if (!okCode(token)) return null;
  const b = await db.prepare('SELECT b.*, j.client, j.service FROM care_bills b JOIN jobs j ON j.id = b.job_id WHERE b.token = ?').bind(token).first();
  if (!b) return null;
  return { client: b.client, service: b.service, number: b.number, issued: b.issued, items: [{ desc: b.label, cents: b.cents }], deposit: 0, payLink: b.status === 'paid' ? '' : (b.pay_link || ''), payLabel: b.pay_label || 'Pay now',
    terms: 'Monthly care is billed at the start of each month. You can cancel any time; it stops at the end of the month that’s paid.', status: b.status === 'paid' ? 'paid' : 'unpaid', care: true, month: b.month };
}
// The client's project page: their recent care bills
export async function clientBills(db, jobId) {
  const rows = (await db.prepare('SELECT month, number, cents, status, token FROM care_bills WHERE job_id = ? AND token IS NOT NULL ORDER BY month DESC LIMIT 6').bind(jobId).all()).results || [];
  return rows.map(b => ({ month: b.month, monthName: monthName(b.month), number: b.number, cents: b.cents, status: b.status, code: b.token }));
}
// Dashboard
export async function jobBills(db, jobId) {
  const rows = (await db.prepare('SELECT id, month, number, issued, cents, status, token, paid_day, opened FROM care_bills WHERE job_id = ? ORDER BY month DESC LIMIT 24').bind(jobId).all()).results || [];
  return rows.map(b => ({ id: b.id, month: b.month, monthName: monthName(b.month), number: b.number, issued: b.issued, cents: b.cents, status: b.status, token: b.token, paidDay: b.paid_day, opened: b.opened ? new Date(b.opened).toISOString() : null }));
}
// Unpaid care bills for the daily "still unpaid" nudge (5+ days, each again every 5 days)
export async function careNudges(db, now = Date.now()) {
  const rows = (await db.prepare("SELECT b.id, b.job_id, b.issued, b.cents, b.nudged, b.month, j.client FROM care_bills b JOIN jobs j ON j.id = b.job_id WHERE b.status = 'unpaid' AND b.token IS NOT NULL").all()).results || [];
  const due = [];
  for (const b of rows) {
    const days = Math.floor((now - Date.parse(`${b.issued}T12:00:00Z`)) / DAY);
    if (days < 5 || (b.nudged && now - b.nudged < 5 * DAY)) continue;
    await db.prepare('UPDATE care_bills SET nudged = ? WHERE id = ?').bind(now, b.id).run();
    due.push({ client: b.client, id: b.job_id, owed: b.cents, days, what: `${monthName(b.month)} care` });
  }
  return due;
}

// ---------- Renewals ----------
// One per line in the dashboard: "Domain bluebird.com | 2027-03-03 | client | yearly" (who pays: client or me;
// repeats: yearly, monthly or once). Stored as [{ what, date, who, repeat, warned }].
export function parseRenewals(text, old = []) {
  return String(text ?? '').split('\n').map(l => l.trim()).filter(Boolean).slice(0, 12).map(l => {
    const [what, date, who, repeat] = l.split('|').map(s => s.trim());
    if (!what || !/^\d{4}-\d{2}-\d{2}$/.test(date || '')) return null;
    const r = { what: line(what, 80), date, who: /^me|mine|dismeigh|care$/i.test(who || '') ? 'me' : 'client', repeat: /^month/i.test(repeat || '') ? 'monthly' : /^once|no/i.test(repeat || '') ? 'once' : 'yearly', warned: 0 };
    const was = old.find(o => o.what === r.what && o.date === r.date); if (was) r.warned = was.warned || 0;
    return r;
  }).filter(Boolean);
}
export const renewalsText = list => (list || []).map(r => `${r.what} | ${r.date} | ${r.who} | ${r.repeat}`).join('\n');
const addMonths = (d, n) => { const t = new Date(`${d}T12:00:00Z`); const day = t.getUTCDate(); t.setUTCDate(1); t.setUTCMonth(t.getUTCMonth() + n); const last = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() + 1, 0)).getUTCDate(); t.setUTCDate(Math.min(day, last)); return t.toISOString().slice(0, 10); };
// Daily: roll passed renewals forward, and collect the ones 30 or 7 days out (each warning once per date)
export async function renewalCheck(db, now = Date.now()) {
  const today = dayOf(now), soon = [];
  const jobs = (await db.prepare("SELECT id, client, renewals FROM jobs WHERE renewals IS NOT NULL AND renewals != '[]'").all()).results || [];
  for (const j of jobs) {
    const list = readJson(j.renewals, []); let changed = false;
    for (const r of list) {
      while (r.date < today && r.repeat !== 'once') { r.date = addMonths(r.date, r.repeat === 'monthly' ? 1 : 12); r.warned = 0; changed = true; }
      if (r.date < today) continue;
      const days = Math.round((Date.parse(`${r.date}T12:00:00Z`) - Date.parse(`${today}T12:00:00Z`)) / DAY);
      const step = days <= 7 ? 7 : days <= 30 ? 30 : 0;
      if (step && r.warned !== step && !(r.warned === 7 && step === 30)) { r.warned = step; changed = true; soon.push({ client: j.client, id: j.id, what: r.what, date: r.date, days, who: r.who }); }
    }
    if (changed) await db.prepare('UPDATE jobs SET renewals = ? WHERE id = ?').bind(JSON.stringify(list), j.id).run();
  }
  return soon;
}
// Every client's renewals in the next 60 days, soonest first (dashboard)
export async function upcomingRenewals(db, now = Date.now()) {
  const today = dayOf(now), out = [];
  const jobs = (await db.prepare("SELECT id, client, renewals FROM jobs WHERE renewals IS NOT NULL AND renewals != '[]'").all()).results || [];
  for (const j of jobs) for (const r of readJson(j.renewals, [])) {
    const days = Math.round((Date.parse(`${r.date}T12:00:00Z`) - Date.parse(`${today}T12:00:00Z`)) / DAY);
    if (days >= 0 && days <= 60) out.push({ client: j.client, id: j.id, what: r.what, date: r.date, days, who: r.who, repeat: r.repeat });
  }
  return out.sort((a, b) => a.days - b.days);
}
export const clientRenewals = (text, now = Date.now()) => { const today = dayOf(now); return readJson(text, []).filter(r => r.date >= today).map(r => ({ what: r.what, date: r.date, who: r.who, repeat: r.repeat })).sort((a, b) => a.date.localeCompare(b.date)); };

// ---------- Now booking (Work page) ----------
// site_settings 'booking': { on, capacity, showCount, note }
export function cleanBooking(v) {
  const n = Math.round(Number(v?.capacity));
  return { on: v?.on === true, capacity: n >= 1 && n <= 20 ? n : 3, showCount: v?.showCount !== false, note: line(v?.note, 120) };
}
export async function getBooking(db) { try { return cleanBooking(JSON.parse((await db.prepare("SELECT value FROM site_settings WHERE key = 'booking'").first())?.value || 'null') || { on: false }); } catch { return cleanBooking({ on: false }); } }
export async function saveBooking(db, v) {
  const b = cleanBooking(v);
  await db.prepare("INSERT INTO site_settings (key, value) VALUES ('booking', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").bind(JSON.stringify(b)).run();
  return b;
}
// What the Work page shows. Active projects: booked, deposit paid or in progress (care plans don't take a spot).
export async function bookingStatus(db, now = Date.now()) {
  const b = await getBooking(db);
  if (!b.on) return { on: false };
  const rows = (await db.prepare("SELECT due, service FROM jobs WHERE stage IN ('booked', 'deposit', 'progress')").all()).results || [];
  const active = rows.filter(r => !/care/i.test(r.service || ''));
  const left = Math.max(0, b.capacity - active.length), month = dayOf(now).slice(0, 7);
  // When full: the month after the soonest project due date (or next month if none have dates)
  const dues = active.map(r => r.due).filter(d => /^\d{4}-\d{2}-\d{2}$/.test(d || '') && d >= dayOf(now)).sort();
  const nextOpen = left ? month : (dues.length ? addMonths(`${dues[0].slice(0, 7)}-01`, 0).slice(0, 7) : addMonths(`${month}-01`, 1).slice(0, 7));
  const name = m => new Date(`${m}-15T12:00:00Z`).toLocaleDateString('en-US', { month: 'long', timeZone: 'UTC' });
  const text = left
    ? `Now booking ${name(month)}${b.showCount ? `: ${left} project spot${left === 1 ? '' : 's'} left` : ''}.`
    : `Fully booked right now. Next openings: ${name(nextOpen)}.`;
  return { on: true, open: left > 0, left: b.showCount ? left : null, month: left ? month : nextOpen, text, note: b.note };
}

// ---------- Opened (first view of a proposal, agreement or invoice) ----------
// Saves only the first time, and returns true then (for one phone alert)
export async function markOpened(db, kind, token, now = Date.now()) {
  if (!okCode(token)) return null;
  if (kind === 'c') {  // a monthly care-plan invoice
    const r = await db.prepare('UPDATE care_bills SET opened = ? WHERE token = ? AND opened IS NULL').bind(now, token).run();
    if (!r.meta?.changes) return null;
    const b = await db.prepare('SELECT j.client, j.id, b.month FROM care_bills b JOIN jobs j ON j.id = b.job_id WHERE b.token = ?').bind(token).first();
    return b ? { client: b.client, id: b.id, what: `${monthName(b.month)} care invoice` } : null;
  }
  const col = { p: ['proposal', 'prop_token', 'proposal'], a: ['agreement', 'agr_token', 'agreement'], i: ['invoice', 'inv_token', 'invoice'] }[kind];
  if (!col) return null;
  const j = await db.prepare(`SELECT id, client, ${col[0]} AS v FROM jobs WHERE ${col[1]} = ?`).bind(token).first();
  const v = readJson(j?.v, null); if (!v || v.opened) return null;
  v.opened = new Date(now).toISOString();
  await db.prepare(`UPDATE jobs SET ${col[0]} = ? WHERE id = ?`).bind(JSON.stringify(v), j.id).run();
  return { client: j.client, id: j.id, what: col[2] };
}
