// Terms of service (/terms/): Denizen Technologies' public terms for client work, edited in the dashboard (Clients tab).
// Each save that changes the terms makes a new numbered version; older versions stay readable at /terms/?v=N, and every
// signed agreement remembers the version the client agreed to. Stored in site_settings 'terms' (backed up):
// { version, updated: 'YYYY-MM-DD', sections: [{ h, body }], history: [{ version, updated, sections }] }.
const KEY = 'terms';
const KEEP_VERSIONS = 20;
const line = (v, n) => String(v ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
const para = (v, n) => String(v ?? '').replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '').replace(/\n{3,}/g, '\n\n').trim().slice(0, n);
const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(new Date());

// Starting point, written from what the Work page already promises. Dismeigh edits these in the dashboard.
export const DEFAULT_TERMS = [
  { h: 'Who these terms are with', body: 'These terms cover website, Discord server and voice work by Dismeigh, doing business as Denizen Technologies. Your signed agreement or accepted proposal lists what’s included for your project, the price and the timeline. If your agreement says something different from these terms, your agreement wins.' },
  { h: 'Quotes and proposals', body: 'Quotes are free. A proposal is good until the date on it. Prices can change after that date, or if the project changes.' },
  { h: 'Payment', body: 'Discord work is paid up front.\nFor websites, half is paid to start and the rest before the site goes live.\nMonthly care plans are billed at the start of each month.\nInvoices are due within 7 days unless the invoice says otherwise. If a payment is more than 14 days late, work pauses until it’s paid.' },
  { h: 'Changes and extra work', body: 'Your agreement lists how many rounds of changes are included. A round is one list of tweaks sent together. Extra rounds, new pages and bigger new features are quoted before any work starts. Nothing extra is billed without your OK.' },
  { h: 'What I need from you', body: 'Timelines depend on getting your content (text, photos, logo), answers and feedback. If a project waits on you for more than 30 days, it’s paused and the timeline moves. If it waits more than 90 days, the project can be closed and the deposit kept for work already done.' },
  { h: 'Your content', body: 'You confirm you have the right to use everything you send (text, photos, logos, music). I’m not responsible for content you supply.' },
  { h: 'Ownership', body: 'Once the project is paid in full, the site, the server and the domain are yours. I keep the right to reuse general tools, code snippets and know-how that aren’t specific to you. Unless you ask me not to, I can show the finished work in my portfolio. Anything under a confidentiality agreement (NDA) is never shown.' },
  { h: 'Other companies’ costs', body: 'Domain names, hosting, paid bots, plugins, fonts and stock photos are paid by you, at their own prices, and belong to you. I’ll tell you about any of these before you need them.' },
  { h: 'Support and reply times', body: 'Questions and problems go through your private project page, where your reply times are shown. They depend on your plan: monthly care plans get the fastest replies. Reply times count business days (Monday to Friday, Eastern Time).' },
  { h: 'Cancelling', body: 'You can cancel a project at any time. Deposits cover work already done and aren’t refunded once work has started. Payments for finished parts aren’t refunded. Monthly care plans can be cancelled at any time and stop at the end of the month that’s already paid.' },
  { h: 'Limits', body: 'I work carefully, but I can’t promise a site or server will never have a problem, or guarantee results like traffic, members or sales. Other services (Discord, hosting companies, domain sellers) have their own rules and outages I don’t control. If something goes wrong because of my work, I’ll fix it. My total responsibility is limited to what you paid for the project.' },
  { h: 'Privacy', body: 'I only use your details to do your project and keep my business records. See the privacy page for details.' },
  { h: 'Changes to these terms', body: 'These terms can be updated. Each version has a number and a date. Your project stays under the version you agreed to.' },
];

const cleanSections = list => (Array.isArray(list) ? list : []).map(s => ({ h: line(s?.h, 80), body: para(s?.body, 2500) })).filter(s => s.h && s.body).slice(0, 30);
async function read(db) {
  try { const v = JSON.parse((await db.prepare('SELECT value FROM site_settings WHERE key = ?').bind(KEY).first())?.value || 'null'); if (v?.sections?.length) return v; } catch {}
  return null;
}
// The current terms, or version v (older versions stay readable for clients who signed them)
export async function getTerms(db, v = null) {
  const t = (db && await read(db)) || { version: 1, updated: '2026-12-12', sections: DEFAULT_TERMS, history: [] };
  const latest = { version: t.version, updated: t.updated };
  if (v && Number(v) !== t.version) {
    const old = (t.history || []).find(h => h.version === Number(v));
    return old ? { version: old.version, updated: old.updated, sections: old.sections, latest, old: true } : null;
  }
  return { version: t.version, updated: t.updated, sections: t.sections, latest, old: false };
}
// Dashboard save: a change makes a new version (the old one goes to history), unless it's marked as a small fix
export async function saveTerms(db, sections, { fix = false } = {}) {
  const clean = cleanSections(sections);
  if (!clean.length) return { error: 'Add at least one section with a heading and some text.' };
  const cur = await read(db) || { version: 1, updated: '2026-12-12', sections: DEFAULT_TERMS, history: [] };
  if (JSON.stringify(clean) === JSON.stringify(cur.sections)) return { ok: true, version: cur.version, same: true };
  const next = fix
    ? { ...cur, sections: clean }
    : { version: cur.version + 1, updated: today(), sections: clean, history: [{ version: cur.version, updated: cur.updated, sections: cur.sections }, ...(cur.history || [])].slice(0, KEEP_VERSIONS) };
  await db.prepare('INSERT INTO site_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').bind(KEY, JSON.stringify(next)).run();
  return { ok: true, version: next.version };
}
// Version stamp for a signature
export async function termsStamp(db) { const t = await getTerms(db); return { version: t.version, updated: t.updated }; }
// Backups
export function cleanTermsBackup(v) {
  if (!v || !Array.isArray(v.sections)) return null;
  const sections = cleanSections(v.sections); if (!sections.length) return null;
  const n = x => Math.max(1, Math.min(9999, Math.round(Number(x)) || 1)), d = x => (/^\d{4}-\d{2}-\d{2}$/.test(x || '') ? x : '2026-12-12');
  return { version: n(v.version), updated: d(v.updated), sections, history: (Array.isArray(v.history) ? v.history : []).slice(0, KEEP_VERSIONS).map(h => ({ version: n(h?.version), updated: d(h?.updated), sections: cleanSections(h?.sections) })).filter(h => h.sections.length) };
}
