// DayWeaver daily question: one question a day for the two of you. Each answer stays hidden from the other person
// until you've both answered; then you can react to each other's answer with any emoji. No streaks, no guilt: you can
// answer an older day whenever you like. Questions are a mix: a built-in set in four styles, AI-written ones that fit
// what's coming up (plans, trips, the season — never anything sensitive), and your own questions added to a shared pool.
import { json } from './dayweave.js';

import { BUILT_IN } from './dayweave-question-set.js';
export { BUILT_IN };
export const STYLES = { sweet: 'Sweet', deep: 'Deeper', pick: 'This or that', fun: 'Just for fun', ai: 'Made for today', custom: 'From our pool' };
const ORDER = ['sweet', 'pick', 'deep', 'custom', 'fun', 'ai'];  // a mix through the week
const clean = s => String(s ?? '').replace(/[\u0000-\u001f\u007f<>]/g, ' ').replace(/\s+/g, ' ').trim();
const para = (s, n) => String(s ?? '').replace(/[\u0000-\u0008\u000b-\u001f\u007f<>]/g, '').trim().slice(0, n);
const idOf = iso => 'qa' + iso.replace(/-/g, '');
const dayNo = iso => Math.floor(Date.parse(iso + 'T12:00:00Z') / 864e5);
// one emoji (one character as you see it), from the phone's own keyboard
export function oneEmoji(s) {
  const str = String(s ?? '').trim(); if (!str || str.length > 32) return '';
  const g = [...new Intl.Segmenter('en', { granularity: 'grapheme' }).segment(str)].map(x => x.segment);
  return g.length === 1 && /\p{Extended_Pictographic}|\p{Regional_Indicator}/u.test(g[0]) ? g[0] : '';
}
async function rows(db, kind) { return (await db.prepare('SELECT id, owner, date, data, version FROM dw_items WHERE kind = ? AND deleted = 0').bind(kind).all()).results.map(r => { try { return { id: r.id, owner: r.owner, date: r.date, version: r.version, ...JSON.parse(r.data) }; } catch { return null; } }).filter(Boolean); }

async function aiQuestion(env, db, today) {
  if (!env.AI || typeof env.AI.run !== 'function') return '';
  const soon = (await rows(db, 'plan')).filter(p => p.date >= today && p.date <= addDays(today, 7) && p.status !== 'skipped').map(p => p.title).slice(0, 3);
  const trips = (await rows(db, 'trip')).filter(t => (t.start || t.from || '') >= today && (t.start || t.from || '') <= addDays(today, 30)).map(t => t.name || t.title).filter(Boolean).slice(0, 2);
  const when = new Date(today + 'T12:00:00Z').toLocaleDateString('en-US', { timeZone: 'UTC', weekday: 'long', month: 'long', day: 'numeric' });
  const ctx = [`Today is ${when}.`, soon.length ? `Plans this week: ${soon.join('; ')}.` : '', trips.length ? `Trip coming up: ${trips.join('; ')}.` : ''].filter(Boolean).join(' ');
  try {
    const r = await env.AI.run('@cf/meta/llama-3.1-8b-instruct', { messages: [
      { role: 'system', content: 'You write one question a day for a happy couple to both answer in a shared app. Warm, playful or thoughtful, under 20 words, easy to answer in a sentence. Never about money, sex, health, exes, religion, politics or anything sad. Reply with only the question.' },
      { role: 'user', content: `${ctx} Write today's question. If something above fits, you can use it; otherwise use the season or the day.` }], max_tokens: 60, temperature: 0.9 });
    let q = clean(String(r?.response ?? r?.result?.response ?? '')).replace(/^["“'”]+|["“'”]+$/g, '').replace(/^(question|today'?s question)\s*:\s*/i, '');
    if (!q.endsWith('?') || q.length < 12 || q.length > 140 || /\b(sex|money|ex|died|death|religion|politic|sick)\b/i.test(q)) return '';
    return q;
  } catch { return ''; }
}
const addDays = (iso, n) => new Date(Date.parse(iso + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10);
async function pickQuestion(env, db, today, avoidStyle = '', avoid = []) {
  const past = new Set((await rows(db, 'qa')).map(q => q.text).concat(avoid));
  let style = ORDER[dayNo(today) % ORDER.length]; if (avoidStyle && style === avoidStyle) style = ORDER[(dayNo(today) + 1 + avoid.length) % ORDER.length];
  if (style === 'custom') {
    const pool = (await rows(db, 'qpool')).filter(p => !p.used && !past.has(p.text)).sort((a, b) => (a.added || 0) - (b.added || 0));
    if (pool.length) return { text: pool[0].text, style: 'custom', src: 'custom', poolId: pool[0].id, addedBy: pool[0].owner };
    style = '';
  }
  if (style === 'ai') { const q = await aiQuestion(env, db, today); if (q && !past.has(q)) return { text: q, style: 'ai', src: 'ai' }; style = ''; }
  // no pool question or no AI one today: borrow from whichever built-in style has the most left, so none runs out early
  if (!style) style = Object.keys(BUILT_IN).map(k => [k, BUILT_IN[k].filter(q => !past.has(q)).length]).sort((a, b) => b[1] - a[1])[0][0];
  let list = BUILT_IN[style].filter(q => !past.has(q)); if (!list.length) list = BUILT_IN[style];
  return { text: list[(dayNo(today) * 7 + avoid.length * 3) % list.length], style, src: 'built-in' };
}
async function markUsed(db, poolId, today) {
  if (!poolId) return; const r = await db.prepare("SELECT data FROM dw_items WHERE id = ? AND kind = 'qpool'").bind(poolId).first(); if (!r) return;
  const d = JSON.parse(r.data); d.used = today; await db.prepare('UPDATE dw_items SET data = ?, version = version + 1, updated = ? WHERE id = ?').bind(JSON.stringify(d), Date.now(), poolId).run();
}
// today's question, made the first time anyone asks for it (both of you get the same one)
export async function ensureToday(env, by) {
  const db = env.ARCADE, { hhToday, bumpKind } = await import('./dayweave-data.js'), today = await hhToday(db), id = idOf(today);
  if (await db.prepare("SELECT 1 FROM dw_items WHERE id = ? AND deleted = 0").bind(id).first()) return id;
  const q = await pickQuestion(env, db, today), now = Date.now();
  const r = await db.prepare("INSERT OR IGNORE INTO dw_items (id, kind, owner, date, data, version, created, updated, updated_by) VALUES (?, 'qa', ?, ?, ?, 1, ?, ?, ?)")
    .bind(id, by, today, JSON.stringify({ date: today, ...q, answers: {}, reacts: {}, swaps: 0 }), now, now, by).run();
  if (r.meta?.changes) { await markUsed(db, q.poolId, today); await bumpKind(db, 'qa'); }
  return id;
}
async function getQa(db, id) { const r = await db.prepare("SELECT * FROM dw_items WHERE id = ? AND kind = 'qa' AND deleted = 0").bind(String(id || '')).first(); return r ? { row: r, d: JSON.parse(r.data) } : null; }
async function put(db, me, q) {
  const u = await db.prepare('UPDATE dw_items SET data = ?, version = version + 1, updated = ?, updated_by = ? WHERE id = ? AND version = ?').bind(JSON.stringify(q.d), Date.now(), me.id, q.row.id, q.row.version).run();
  if (!u.meta?.changes) return false; const { bumpKind } = await import('./dayweave-data.js'); await bumpKind(db, 'qa'); return true;
}
const view = async (db, id, me) => { const r = await db.prepare('SELECT * FROM dw_items WHERE id = ?').bind(id).first(); return qaForViewer({ id: r.id, kind: 'qa', owner: r.owner, version: r.version, ...JSON.parse(r.data) }, me); };
// what each of you sees: your own answer always; the other's only once you've both answered
export function qaForViewer(rec, me) {
  const a = rec.answers || {}, both = Object.keys(a).length >= 2;
  return { ...rec, answers: both ? a : (a[me] ? { [me]: a[me] } : {}), answered: Object.keys(a), reacts: both ? (rec.reacts || {}) : {}, both };
}
async function tell(env, me, rule, m) {
  const { notify, ruleOn, prefsOf } = await import('./dayweave-notify.js');
  const other = await env.ARCADE.prepare('SELECT id, prefs FROM dw_users WHERE id != ? LIMIT 1').bind(me.id).first(); if (!other) return;
  if (rule && ruleOn && prefsOf && !ruleOn(prefsOf(other), rule)) return;
  await notify(env, other.id, { cat: 'together', act: 'openQA', ...m }).catch(() => {});
}

// ---------- members ----------
export async function qaToday(env, me) { const id = await ensureToday(env, me.id); return json({ ok: true, item: await view(env.ARCADE, id, me.id) }); }
export async function qaAnswer(env, me, b) {
  const db = env.ARCADE, text = para(b?.text, 500); if (!text) return json({ error: 'Write your answer.' }, 400);
  for (let i = 0; i < 3; i++) {
    const q = await getQa(db, b?.id || await ensureToday(env, me.id)); if (!q) return json({ error: 'That question is gone.' }, 404);
    const a = q.d.answers || {}, wasBoth = Object.keys(a).length >= 2, had = !!a[me.id];
    if (wasBoth) return json({ error: 'You’ve both answered — answers can’t change now.' }, 409);
    q.d.answers = { ...a, [me.id]: { text, at: Date.now() } };
    if (!(await put(db, me, q))) continue;
    const both = Object.keys(q.d.answers).length >= 2;
    if (both) await tell(env, me, 'qaAnswer', { title: `💬 ${me.name} answered — see both answers`, body: q.d.text, arg: q.row.id, k: `qa-both:${q.row.id}` });
    else if (!had) await tell(env, me, 'qaAnswer', { title: `💬 ${me.name} answered today’s question`, body: `Answer to see theirs: ${q.d.text}`, arg: q.row.id, k: `qa-one:${q.row.id}` });
    return json({ ok: true, item: await view(db, q.row.id, me.id) });
  }
  return json({ error: 'Try that again.' }, 409);
}
export async function qaReact(env, me, b) {
  const db = env.ARCADE, emoji = b?.emoji === '' ? '' : oneEmoji(b?.emoji); if (b?.emoji !== '' && !emoji) return json({ error: 'Pick one emoji.' }, 400);
  for (let i = 0; i < 3; i++) {
    const q = await getQa(db, b?.id); if (!q) return json({ error: 'That question is gone.' }, 404);
    if (Object.keys(q.d.answers || {}).length < 2) return json({ error: 'You can react once you’ve both answered.' }, 409);
    const r = { ...(q.d.reacts || {}) }; if (emoji) r[me.id] = emoji; else delete r[me.id]; q.d.reacts = r;
    if (!(await put(db, me, q))) continue;
    if (emoji) await tell(env, me, 'qaAnswer', { title: `${emoji} ${me.name} reacted to your answer`, body: q.d.text, arg: q.row.id, k: `qa-react:${q.row.id}:${me.id}:${emoji}` });
    return json({ ok: true, item: await view(db, q.row.id, me.id) });
  }
  return json({ error: 'Try that again.' }, 409);
}
// a different question for today, before either of you has answered (3 a day)
export async function qaSwap(env, me) {
  const db = env.ARCADE, q = await getQa(db, await ensureToday(env, me.id));
  if (Object.keys(q.d.answers || {}).length) return json({ error: 'Someone already answered this one.' }, 409);
  if ((q.d.swaps || 0) >= 3) return json({ error: 'That’s enough swaps for today.' }, 409);
  const seen = [...(q.d.seen || []), q.d.text], n = await pickQuestion(env, db, q.d.date, q.d.style, seen);
  if (q.d.poolId) { const r = await db.prepare("SELECT data FROM dw_items WHERE id = ? AND kind = 'qpool'").bind(q.d.poolId).first(); if (r) { const d = JSON.parse(r.data); d.used = ''; await db.prepare('UPDATE dw_items SET data = ? WHERE id = ?').bind(JSON.stringify(d), q.d.poolId).run(); } }
  q.d = { ...q.d, text: n.text, style: n.style, src: n.src, poolId: n.poolId || '', addedBy: n.addedBy || '', swaps: (q.d.swaps || 0) + 1, seen: seen.slice(-10) };
  if (!(await put(db, me, q))) return json({ error: 'Try that again.' }, 409);
  await markUsed(db, n.poolId, q.d.date);
  return json({ ok: true, item: await view(db, q.row.id, me.id) });
}
