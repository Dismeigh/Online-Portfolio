// Dashboard search (Ctrl+K): one box that finds clients, jobs, requests, deals, case studies, questions and site content.
// Read-only and signed-in only. Matching is plain case-insensitive "contains"; LIKE wildcards in the query are escaped.
import { CONTENT, readContent } from './content.js';

const short = (t, n = 120) => { const s = String(t ?? '').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n - 1) + '…' : s; };
const safe = async q => { try { return (await q.all()).results || []; } catch { return []; } };
// Show the part of the text around the match, so the hit makes sense at a glance
function around(text, q, n = 110) {
  const s = String(text ?? '').replace(/\s+/g, ' ').trim(), i = s.toLowerCase().indexOf(q);
  if (i < 0 || s.length <= n) return short(s, n);
  const start = Math.max(0, i - 35);
  return (start ? '…' : '') + short(s.slice(start), n);
}
const flat = v => typeof v === 'string' ? v : Array.isArray(v) ? v.map(flat).join(' ') : v && typeof v === 'object' ? Object.values(v).map(flat).join(' ') : v == null ? '' : String(v);
export const CONTENT_NAMES = {
  pinned: 'Pinned clip', spotlight: 'Track spotlight', captions: 'Clip captions', quotes: 'Quotes', lore: 'Lore', verdicts: 'Verdicts',
  backlog: 'Game backlog', crew: 'Crew', gear: 'Captain’s Quarters', updates: 'What’s new', collabs: 'Past collabs', pricing: 'Rates', faq: 'Work FAQ', builder: 'Price builder',
  sponsors: 'Sponsor packages', casting: 'Voice casting sheet', events: 'Event', plutoqa: 'Pluto guide answers', plutoguide: 'Pluto guide settings', plutohints: 'Pluto secret hints',
};

export async function search(env, raw, origin) {
  const q = String(raw ?? '').replace(/\s+/g, ' ').trim().toLowerCase().slice(0, 80);
  if (q.length < 2) return { q, results: [] };
  const db = env.ARCADE, like = `%${q.replace(/[\\%_]/g, c => '\\' + c)}%`, out = [];
  const add = (kind, title, text, tab, focus = '', extra = {}) => out.push({ kind, title: short(title, 90), text: around(text, q), tab, focus, ...extra });
  const L = cols => cols.map(c => `LOWER(COALESCE(${c}, '')) LIKE ?1 ESCAPE '\\'`).join(' OR ');
  const hit = (row, cols) => cols.some(c => String(row[c] ?? '').toLowerCase().includes(q));
  const [jobs, reqs, collabs, deals, cases, qs] = await Promise.all([
    // client details can be encrypted (lib/fieldcrypt.js), so these two are matched in code after reading, not in SQL
    safe(db.prepare('SELECT id, client, contact, service, stage, notes, price FROM jobs ORDER BY updated DESC LIMIT 500')).then(r => r.filter(x => hit(x, ['client', 'contact', 'service', 'notes', 'price'])).slice(0, 15)),
    safe(db.prepare('SELECT id, name, contact, service, message, status, links FROM quote_requests ORDER BY at DESC LIMIT 500')).then(r => r.filter(x => hit(x, ['name', 'contact', 'service', 'message', 'links'])).slice(0, 10)),
    safe(db.prepare(`SELECT id, name, contact, kind, message FROM collab_requests WHERE ${L(['name', 'contact', 'kind', 'message', 'link'])} ORDER BY at DESC LIMIT 10`).bind(like)),
    safe(db.prepare(`SELECT id, name, package, code, note FROM sponsor_deals WHERE ${L(['name', 'package', 'code', 'note', 'link'])} ORDER BY created DESC LIMIT 10`).bind(like)),
    safe(db.prepare(`SELECT id, title, tag, summary, points FROM case_studies WHERE ${L(['title', 'tag', 'summary', 'points'])} ORDER BY at DESC LIMIT 10`).bind(like)),
    safe(db.prepare(`SELECT id, q, name, answer FROM questions WHERE ${L(['q', 'name', 'answer'])} ORDER BY at DESC LIMIT 10`).bind(like)),
  ]);
  const pick = (r, keys) => keys.map(k => r[k]).find(v => String(v ?? '').toLowerCase().includes(q)) || keys.map(k => r[k]).find(Boolean);
  for (const j of jobs) add('Job', `${j.client}${j.service ? ` · ${j.service}` : ''}`, pick(j, ['notes', 'contact', 'service']), 'clients', `job-${j.id}`);
  for (const r of reqs) add('Quote request', `${r.name}: ${r.service}`, pick(r, ['message', 'contact']), 'clients', `rq-${r.id}`);
  for (const c of collabs) add(String(c.kind).startsWith('Sponsorship') ? 'Sponsorship request' : 'Collab request', `${c.name}: ${c.kind}`, pick(c, ['message', 'contact']), 'clients', `cr-${c.id}`);
  for (const d of deals) add('Sponsor deal', d.name, pick(d, ['note', 'package', 'code']), 'clients', `sd-${d.id}`);
  for (const c of cases) add('Case study', c.title, pick(c, ['summary', 'points', 'tag']), 'clients', `cs-${c.id}`);
  for (const x of qs) add('Question', x.name ? `From ${x.name}` : 'Ask the Captain', pick(x, ['q', 'answer']), 'guestbook', `ask-${x.id}`);
  // Site content: every item in every section, matched in JavaScript (a few small JSON lists)
  const names = Object.keys(CONTENT);
  const all = await Promise.all(names.map(n => readContent(env, n, origin).catch(() => ({}))));
  names.forEach((n, i) => {
    const v = all[i]?.[CONTENT[n][0]]; if (v == null) return;
    const list = Array.isArray(v) ? v : [v];
    let hits = 0;
    list.forEach((it, idx) => {
      if (hits >= 5) return;
      const text = flat(it); if (!text.toLowerCase().includes(q)) return;
      hits++;
      const title = it?.name || it?.title || it?.term || it?.game || it?.q || it?.label || it?.text || `Item ${idx + 1}`;
      add(`Content: ${CONTENT_NAMES[n] || n}`, flat(title), text, 'content', '', { ckey: n, index: Array.isArray(v) ? idx : 0 });
    });
  });
  return { q, results: out.slice(0, 60) };
}
