// Collab planner: Dismeigh lists a few possible nights for a collab stream and sends each friend their own private link
// (/plan/?k=...). Friends tap yes / maybe / no for each night; the dashboard shows where everyone overlaps and can turn
// a night into a scheduled stream in one tap. Links are random and only their scrambled form is stored, so the database
// alone can't be used to open them. A plan and its answers are deleted 2 weeks after its last night.
const text = (v, n) => String(v ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
const isDate = s => /^\d{4}-\d{2}-\d{2}$/.test(String(s || '')) && Number.isFinite(Date.parse(`${s}T12:00:00Z`));
const isTime = s => /^([01]\d|2[0-3]):[0-5]\d$/.test(String(s || ''));
const json = (v, d) => { try { return JSON.parse(v) ?? d; } catch { return d; } };
const today = (now = Date.now()) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(now);
const ANSWERS = ['yes', 'maybe', 'no'];

let ready = false;
export async function planTables(db) {
  if (ready) return;
  await db.prepare("CREATE TABLE IF NOT EXISTS collab_plans (id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT NOT NULL, note TEXT NOT NULL DEFAULT '', nights TEXT NOT NULL DEFAULT '[]', minutes INTEGER NOT NULL DEFAULT 120, show_all INTEGER NOT NULL DEFAULT 1, decided TEXT NOT NULL DEFAULT '', created INTEGER NOT NULL)").run();
  await db.prepare("CREATE TABLE IF NOT EXISTS collab_people (id INTEGER PRIMARY KEY AUTOINCREMENT, plan INTEGER NOT NULL, name TEXT NOT NULL, token TEXT NOT NULL UNIQUE, answers TEXT NOT NULL DEFAULT '{}', note TEXT NOT NULL DEFAULT '', updated INTEGER)").run();
  ready = true;
}
async function sha(s) { const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(s))); return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join(''); }
const newToken = () => { const b = crypto.getRandomValues(new Uint8Array(18)); return btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };

// Old plans go away by themselves
export async function prune(db, now = Date.now()) {
  const cut = new Date(now - 14 * 86400000).toISOString().slice(0, 10);
  for (const p of (await db.prepare('SELECT id, nights, created FROM collab_plans').all()).results) {
    const last = json(p.nights, []).map(n => n.date).sort().at(-1) || '';
    if ((last && last < cut) || (!last && p.created < now - 30 * 86400000)) { await db.prepare('DELETE FROM collab_people WHERE plan = ?').bind(p.id).run(); await db.prepare('DELETE FROM collab_plans WHERE id = ?').bind(p.id).run(); }
  }
}
const planOut = p => ({ id: p.id, title: p.title, note: p.note, nights: json(p.nights, []), minutes: p.minutes, showAll: !!p.show_all, decided: p.decided ? json(p.decided, null) : null, created: p.created });

export async function collabBoard(db, now = Date.now()) {
  await prune(db, now);
  const plans = (await db.prepare('SELECT * FROM collab_plans ORDER BY created DESC LIMIT 20').all()).results.map(planOut);
  for (const p of plans) p.people = (await db.prepare('SELECT id, name, answers, note, updated FROM collab_people WHERE plan = ? ORDER BY id').bind(p.id).all()).results.map(x => ({ id: x.id, name: x.name, answers: json(x.answers, {}), note: x.note, updated: x.updated }));
  return { plans };
}

export async function changeCollab(db, b, now = Date.now()) {
  const id = Math.round(Number(b?.id)) || 0;
  if (b?.action === 'create') {
    const title = text(b.title, 60) || 'Collab stream';
    const nights = [...new Map((Array.isArray(b.nights) ? b.nights : []).filter(n => isDate(n?.date) && isTime(n?.time) && n.date >= today(now)).map(n => [`${n.date} ${n.time}`, { date: n.date, time: n.time }])).values()]
      .sort((x, y) => `${x.date}${x.time}`.localeCompare(`${y.date}${y.time}`)).slice(0, 14);
    if (nights.length < 1) return { error: 'Add at least one night (today or later).' };
    const names = [...new Set((Array.isArray(b.people) ? b.people : []).map(n => text(n, 30)).filter(Boolean))].slice(0, 12);
    if (!names.length) return { error: 'Add at least one friend.' };
    const minutes = Math.min(600, Math.max(30, Math.round(Number(b.minutes)) || 120));
    if ((await db.prepare('SELECT COUNT(*) AS n FROM collab_plans').first()).n >= 20) return { error: 'You have 20 plans already. Delete an old one first.' };
    const r = await db.prepare('INSERT INTO collab_plans (title, note, nights, minutes, show_all, created) VALUES (?, ?, ?, ?, ?, ?)').bind(title, text(b.note, 300), JSON.stringify(nights), minutes, b.showAll === false ? 0 : 1, now).run();
    const plan = Number(r.meta?.last_row_id), links = [];
    for (const name of names) { const t = newToken(); await db.prepare('INSERT INTO collab_people (plan, name, token) VALUES (?, ?, ?)').bind(plan, name, await sha(t)).run(); links.push({ name, token: t }); }
    return { ok: true, plan, links };  // the only time the links can be seen: the dashboard keeps them in this browser
  }
  if (b?.action === 'relink') {  // a friend lost their link: make a new one (the old one stops working)
    const pid = Math.round(Number(b.person)) || 0, t = newToken();
    const r = await db.prepare('UPDATE collab_people SET token = ? WHERE id = ?').bind(await sha(t), pid).run();
    if (!r.meta?.changes) return { error: 'That friend isn’t on the plan anymore.' };
    const p = await db.prepare('SELECT name, plan FROM collab_people WHERE id = ?').bind(pid).first();
    return { ok: true, plan: p.plan, links: [{ name: p.name, token: t }] };
  }
  if (b?.action === 'decide') {
    const p = await db.prepare('SELECT * FROM collab_plans WHERE id = ?').bind(id).first(); if (!p) return { error: 'That plan isn’t there anymore.' };
    const n = json(p.nights, []).find(x => x.date === b.date && x.time === b.time); if (!n) return { error: 'Pick one of the plan’s nights.' };
    await db.prepare('UPDATE collab_plans SET decided = ? WHERE id = ?').bind(JSON.stringify(n), id).run();
    return { ok: true, decided: n, plan: planOut({ ...p, decided: JSON.stringify(n) }) };
  }
  if (b?.action === 'undecide') { await db.prepare("UPDATE collab_plans SET decided = '' WHERE id = ?").bind(id).run(); return { ok: true }; }
  if (b?.action === 'delete') { await db.prepare('DELETE FROM collab_people WHERE plan = ?').bind(id).run(); await db.prepare('DELETE FROM collab_plans WHERE id = ?').bind(id).run(); return { ok: true }; }
  return { error: 'Unknown action.' };
}

// The friend's page: their plan, their answers, and (if the plan allows) everyone else's
export async function forFriend(db, token, now = Date.now()) {
  if (!/^[A-Za-z0-9_-]{20,40}$/.test(String(token || ''))) return null;
  await prune(db, now);
  const me = await db.prepare('SELECT * FROM collab_people WHERE token = ?').bind(await sha(token)).first(); if (!me) return null;
  const p = planOut(await db.prepare('SELECT * FROM collab_plans WHERE id = ?').bind(me.plan).first());
  const others = p.showAll ? (await db.prepare('SELECT name, answers FROM collab_people WHERE plan = ? AND id != ? ORDER BY id').bind(me.plan, me.id).all()).results.map(x => ({ name: x.name, answers: json(x.answers, {}) })) : [];
  return { me: { id: me.id, name: me.name, answers: json(me.answers, {}), note: me.note }, plan: { title: p.title, note: p.note, nights: p.nights, minutes: p.minutes, decided: p.decided }, others };
}
export async function saveAnswers(db, token, b, now = Date.now()) {
  const f = await forFriend(db, token, now); if (!f) return { error: 'This link doesn’t work anymore. Ask Dismeigh for a new one.' };
  const keys = new Set(f.plan.nights.map(n => `${n.date} ${n.time}`)), answers = {};
  for (const [k, v] of Object.entries(b?.answers || {})) if (keys.has(k) && ANSWERS.includes(v)) answers[k] = v;
  const before = await db.prepare('SELECT updated FROM collab_people WHERE id = ?').bind(f.me.id).first();
  await db.prepare('UPDATE collab_people SET answers = ?, note = ?, updated = ? WHERE id = ?').bind(JSON.stringify(answers), text(b?.note, 200), now, f.me.id).run();
  // A phone alert for Dismeigh: the first answer, or a change after 10 quiet minutes (so tapping around doesn't spam)
  const left = (await db.prepare('SELECT COUNT(*) AS n FROM collab_people WHERE plan = (SELECT plan FROM collab_people WHERE id = ?) AND updated IS NULL').bind(f.me.id).first())?.n || 0;
  const yes = Object.values(answers).filter(v => v === 'yes').length, maybe = Object.values(answers).filter(v => v === 'maybe').length;
  const notify = !before?.updated || now - before.updated > 10 * 60000
    ? { title: left ? 'Collab planner answer' : 'Everyone answered your collab plan', body: `${f.me.name} answered \u201c${f.plan.title}\u201d: ${yes} yes, ${maybe} maybe.${left ? ` Waiting on ${left} more.` : ' Time to pick a night!'}`, tab: 'streams' } : null;
  return { ok: true, notify, ...(await forFriend(db, token, now)) };
}
