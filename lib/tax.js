// Tax set-aside tracker (dashboard: Clients tab, Income). Not tax advice: it takes the profit you already track
// (Ko-fi money + client payments - expenses) and shows how much to put aside at the percentage you pick, split into the
// four US estimated-tax periods, with the next due date. One phone alert ("recap" kind) a week before each due date.
import { alert } from './push.js';
const DAY = 86400000;
const get = async (db, k) => (await db.prepare('SELECT value FROM site_settings WHERE key = ?').bind(k).first())?.value ?? null;
const put = (db, k, v) => db.prepare('INSERT INTO site_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').bind(k, v).run();
export const TAX_DEFAULTS = { rate: 25, remind: true };
export async function taxSettings(db) {
  try { const v = JSON.parse((await get(db, 'tax:settings')) || 'null'); if (v) return cleanTax(v); } catch {}
  return { ...TAX_DEFAULTS };
}
export const cleanTax = v => {
  const r = Math.round(Number(v?.rate) * 10) / 10;
  return { rate: Number.isFinite(r) && r >= 0 && r <= 60 ? r : TAX_DEFAULTS.rate, remind: v?.remind !== false };
};
export async function saveTax(db, v) { const s = cleanTax(v); await put(db, 'tax:settings', JSON.stringify(s)); return s; }

// US estimated-tax periods and due dates (a due date on a weekend moves to Monday)
const iso = (y, m, d) => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
function weekday(dateIso) {
  const t = new Date(`${dateIso}T12:00:00Z`), w = t.getUTCDay();
  return w === 6 ? new Date(t.getTime() + 2 * DAY).toISOString().slice(0, 10) : w === 0 ? new Date(t.getTime() + DAY).toISOString().slice(0, 10) : dateIso;
}
export function periods(year) {
  return [
    { q: 1, from: iso(year, 1, 1), to: iso(year, 3, 31), due: weekday(iso(year, 4, 15)) },
    { q: 2, from: iso(year, 4, 1), to: iso(year, 5, 31), due: weekday(iso(year, 6, 15)) },
    { q: 3, from: iso(year, 6, 1), to: iso(year, 8, 31), due: weekday(iso(year, 9, 15)) },
    { q: 4, from: iso(year, 9, 1), to: iso(year, 12, 31), due: weekday(iso(year + 1, 1, 15)) },
  ];
}
const etDay = t => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(new Date(t));
async function moneyRows(db) {
  const rows = [];
  try { for (const k of (await db.prepare("SELECT amount_cents, at FROM kofi_payments WHERE currency = 'USD'").all()).results) rows.push({ day: etDay(k.at), c: k.amount_cents }); } catch {}
  try { for (const p of (await db.prepare("SELECT day, amount_cents FROM payments WHERE method != 'Ko-fi'").all()).results) rows.push({ day: p.day, c: p.amount_cents }); } catch {}
  try { for (const e of (await db.prepare('SELECT day, amount_cents FROM expenses').all()).results) rows.push({ day: e.day, c: -e.amount_cents }); } catch {}
  return rows;
}
export async function taxBoard(db, now = Date.now()) {
  const s = await taxSettings(db), today = etDay(now), year = Number(today.slice(0, 4));
  const rows = await moneyRows(db);
  // This year's periods, plus last year's Q4 while its January due date is still ahead
  const list = [...periods(year - 1).filter(p => p.q === 4 && p.due >= today), ...periods(year)];
  const out = list.map(p => {
    const inc = rows.filter(r => r.day >= p.from && r.day <= p.to && r.c > 0).reduce((a, r) => a + r.c, 0);
    const exp = -rows.filter(r => r.day >= p.from && r.day <= p.to && r.c < 0).reduce((a, r) => a + r.c, 0);
    const profit = inc - exp;
    return { ...p, year: Number(p.from.slice(0, 4)), income: inc, expenses: exp, profit, setAside: Math.max(0, Math.round(profit * s.rate / 100)), now: p.from <= today && today <= p.to, past: p.due < today };
  });
  const next = out.find(p => !p.past && p.due >= today && p.to < today) || out.find(p => p.now) || null;
  const ytd = out.filter(p => p.year === year).reduce((a, p) => a + p.setAside, 0);
  return { settings: s, today, periods: out, next, ytdSetAside: ytd };
}
// A week before each due date: one alert
export async function maybeTaxReminder(env, now = Date.now()) {
  try {
    const db = env.ARCADE; if (!db) return;
    const s = await taxSettings(db); if (!s.remind) return;
    const today = etDay(now), year = Number(today.slice(0, 4));
    const due = [...periods(year - 1), ...periods(year)].find(p => p.due >= today && (Date.parse(`${p.due}T12:00:00Z`) - Date.parse(`${today}T12:00:00Z`)) <= 7 * DAY);
    if (!due) return;
    await db.prepare("INSERT OR IGNORE INTO site_settings (key, value) VALUES ('tax:reminded', '')").run();
    const claim = await db.prepare("UPDATE site_settings SET value = ? WHERE key = 'tax:reminded' AND value != ?").bind(due.due, due.due).run();
    if (!claim.meta?.changes) return;
    const board = await taxBoard(db, now), p = board.periods.find(x => x.due === due.due);
    const amt = p ? `$${(p.setAside / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : '';
    const when = new Date(`${due.due}T12:00:00Z`).toLocaleDateString('en-US', { timeZone: 'UTC', month: 'long', day: 'numeric' });
    await alert(env, 'recap', { title: `Estimated taxes due ${when}`, body: p && p.setAside ? `Set-aside for that period: ${amt} (at ${s.rate}%). Check with your tax person.` : 'Quarterly estimated taxes are due soon. Check with your tax person.', tab: 'clients' });
  } catch {}
}
