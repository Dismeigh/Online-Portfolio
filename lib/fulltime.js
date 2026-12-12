// Path to full-time (dashboard, Clients tab): how far the money is from a monthly take-home target, and what would
// close the gap fastest. Built from what the site already records (Ko-fi, client payments, expenses, care plans, the tax
// set-aside) plus three numbers only Dismeigh knows: the target, active Twitch subs, and other monthly income (sponsors,
// Twitch ads). Settings: site_settings 'fulltime:settings' (backed up). Nothing here is public.
import { income } from './clients.js';
import { taxSettings } from './tax.js';
import { cleanCare } from './care.js';
const KEY = 'fulltime:settings';
const dayOf = t => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(t);
const money = (v, max) => { const n = Math.round(Number(v) * 100); return Number.isFinite(n) && n >= 0 ? Math.min(n, max) : 0; };
export const DEFAULTS = { target: 0, subs: 0, subValue: 250, other: 0, months: 3 };
export function cleanFulltime(v) {
  return {
    target: money(v?.target, 100000000), subs: Math.max(0, Math.min(100000, Math.round(Number(v?.subs)) || 0)),
    subValue: money(v?.subValue ?? 2.5, 10000) || 250, other: money(v?.other, 100000000), months: [1, 3, 6, 12].includes(Number(v?.months)) ? Number(v.months) : 3,
  };
}
export async function getFulltime(db) {
  try { const v = JSON.parse((await db.prepare('SELECT value FROM site_settings WHERE key = ?').bind(KEY).first())?.value || 'null'); if (v) return cleanFulltime({ ...v, target: v.target / 100, subValue: v.subValue / 100, other: v.other / 100 }); } catch {}
  return { ...DEFAULTS };
}
export async function saveFulltime(db, v) {
  const s = cleanFulltime(v);
  await db.prepare('INSERT INTO site_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').bind(KEY, JSON.stringify(s)).run();
  return s;
}
const lastMonths = (n, now) => {  // the n full months before this one, newest first: ['2026-11', '2026-10', ...]
  const out = []; let [y, m] = dayOf(now).slice(0, 7).split('-').map(Number);
  for (let i = 0; i < n; i++) { m--; if (!m) { m = 12; y--; } out.push(`${y}-${String(m).padStart(2, '0')}`); }
  return out;
};
// Straight-line trend through monthly take-home (cents per month, per month)
const slope = ys => { const n = ys.length; if (n < 3) return 0; const mx = (n - 1) / 2, my = ys.reduce((a, b) => a + b, 0) / n; let num = 0, den = 0; ys.forEach((y, x) => { num += (x - mx) * (y - my); den += (x - mx) ** 2; }); return den ? num / den : 0; };

export async function fulltimeBoard(db, now = Date.now()) {
  const s = await getFulltime(db), tax = (await taxSettings(db)).rate, keep = 1 - tax / 100;
  const all = await income(db).catch(() => []), by = Object.fromEntries(all.map(m => [m.month, m]));
  const zero = { tips: 0, memberships: 0, kofiSales: 0, clients: 0, expenses: 0 };
  const window = lastMonths(s.months, now).map(k => ({ month: k, ...zero, ...(by[k] || {}) }));
  const avg = k => Math.round(window.reduce((a, m) => a + (m[k] || 0), 0) / window.length);
  const twitch = s.subs * s.subValue;
  const parts = { tips: avg('tips'), memberships: avg('memberships'), kofiSales: avg('kofiSales'), clients: avg('clients'), twitch, other: s.other };
  const gross = Object.values(parts).reduce((a, b) => a + b, 0), costs = avg('expenses'), profit = gross - costs;
  const takeHome = profit > 0 ? Math.round(profit * keep) : profit;
  const gap = s.target ? Math.max(0, s.target - takeHome) : null, need = gap ? Math.ceil(gap / keep) : 0;  // before tax
  // What one more of each is worth a month, from real history where there is some
  const care = ((await db.prepare("SELECT care FROM jobs WHERE care IS NOT NULL AND stage != 'archived'").all().catch(() => ({ results: [] }))).results || [])
    .map(r => { try { return cleanCare(JSON.parse(r.care)); } catch { return null; } }).filter(c => c?.on);
  const carePlan = care.length ? Math.round(care.reduce((a, c) => a + c.cents, 0) / care.length) : null;
  const since = dayOf(now - 365 * 86400000);
  const proj = await db.prepare("SELECT COUNT(DISTINCT job_id) AS jobs, SUM(amount_cents) AS cents FROM payments WHERE method != 'Ko-fi' AND job_id IS NOT NULL AND day >= ?").bind(since).first().catch(() => null);
  const project = proj?.jobs ? Math.round(proj.cents / proj.jobs) : null;
  const mem = await db.prepare("SELECT COUNT(*) AS n, SUM(amount_cents) AS cents FROM kofi_payments WHERE type = 'Subscription' AND currency = 'USD' AND at >= ?").bind(now - 365 * 86400000).first().catch(() => null);
  const member = mem?.n ? Math.round(mem.cents / mem.n) : null;
  const levers = need ? [
    carePlan && { what: 'care-plan clients', one: 'care-plan client', each: carePlan, count: Math.ceil(need / carePlan), note: 'at your average care plan' },
    project && { what: 'website or Discord projects a month', one: 'website or Discord project a month', each: project, count: Math.ceil(need / project), note: 'at your average paid job (last 12 months)' },
    { what: 'Twitch subs', one: 'Twitch sub', each: s.subValue, count: Math.ceil(need / s.subValue), note: 'at what you get per sub' },
    member && { what: 'Ko-fi members', one: 'Ko-fi member', each: member, count: Math.ceil(need / member), note: 'at your average membership' },
  ].filter(Boolean).sort((a, b) => a.count - b.count) : [];
  // Trend over the last 6 full months (take-home, same tax rate), and when it would reach the target at that pace
  const six = lastMonths(6, now).reverse().map(k => { const m = { ...zero, ...(by[k] || {}) }, p = m.tips + m.memberships + m.kofiSales + m.clients + twitch + s.other - m.expenses; return { month: k, takeHome: p > 0 ? Math.round(p * keep) : p }; });
  const pace = Math.round(slope(six.map(m => m.takeHome)));
  const monthsToGo = gap && pace > 0 ? Math.ceil(gap / pace) : null;
  return { settings: { ...s, target: s.target / 100, subValue: s.subValue / 100, other: s.other / 100 }, tax, window: window.map(m => m.month), parts, gross, costs, profit, takeHome,
    target: s.target, gap, pct: s.target ? Math.max(0, Math.min(100, Math.round(takeHome / s.target * 100))) : null, levers, trend: six, pace, monthsToGo, carePlans: care.length };
}
