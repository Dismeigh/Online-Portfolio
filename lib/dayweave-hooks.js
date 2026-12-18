// DayWeave "Hey Siri" shortcuts. Each of you can make keys (one per phone or watch, up to 5) in Settings → Siri &
// Shortcuts. An iPhone Shortcut sends one small request with the key in its Authorization header (never in a link), and
// gets back one sentence for Siri to say. A key can only do these few things as the person who made it: add groceries,
// running late, fed a pet, mood, made it home, and read today's summary. It can't read or change anything else, and it
// can be turned off at any time. Keys are stored only as a hash; the key itself is shown once, when it's made.
import { json } from './dayweave.js';

const MAX_KEYS = 5, PER_DAY = 300;
const clean = s => String(s ?? '').replace(/[\u0000-\u001f\u007f<>]/g, ' ').replace(/\s+/g, ' ').trim();
const sha = async s => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(s))))].map(b => b.toString(16).padStart(2, '0')).join('');
const b64u = bytes => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
export async function hookTables(db) {
  await db.prepare('CREATE TABLE IF NOT EXISTS dw_hooks (id TEXT PRIMARY KEY, h TEXT NOT NULL UNIQUE, user_id TEXT NOT NULL, name TEXT NOT NULL, created INTEGER NOT NULL, used INTEGER NOT NULL DEFAULT 0)').run();
}

// ---------- members: list, make, turn off ----------
export async function hookKeys(env, me) {
  const db = env.ARCADE; await hookTables(db);
  return json({ keys: (await db.prepare('SELECT id, name, created, used FROM dw_hooks WHERE user_id = ? ORDER BY created').bind(me.id).all()).results });
}
export async function hookKeyNew(env, me, b) {
  const db = env.ARCADE; await hookTables(db);
  const name = clean(b?.name).slice(0, 30) || 'My iPhone';
  if ((await db.prepare('SELECT COUNT(*) AS n FROM dw_hooks WHERE user_id = ?').bind(me.id).first()).n >= MAX_KEYS) return json({ error: `That’s ${MAX_KEYS} keys — turn one off first.` }, 400);
  const key = 'dwk_' + b64u(crypto.getRandomValues(new Uint8Array(24))), id = b64u(crypto.getRandomValues(new Uint8Array(9)));
  await db.prepare('INSERT INTO dw_hooks (id, h, user_id, name, created) VALUES (?, ?, ?, ?, ?)').bind(id, await sha(key), me.id, name, Date.now()).run();
  return json({ ok: true, id, name, key });
}
export async function hookKeyOff(env, me, b) {
  const db = env.ARCADE; await hookTables(db);
  await db.prepare('DELETE FROM dw_hooks WHERE id = ? AND user_id = ?').bind(String(b?.id || ''), me.id).run();
  return json({ ok: true });
}

// ---------- the shortcut's request ----------
const say = (text, status = 200) => json({ say: text }, status);
async function spend(db, keyId) {
  const k = `dw:hook:${keyId}:${new Date().toISOString().slice(0, 10)}`;
  await db.prepare("INSERT INTO site_settings (key, value) VALUES (?, '1') ON CONFLICT(key) DO UPDATE SET value = CAST(CAST(value AS INTEGER) + 1 AS TEXT)").bind(k).run();
  return Number((await db.prepare('SELECT value FROM site_settings WHERE key = ?').bind(k).first())?.value || 0) <= PER_DAY;
}
const t12 = ms => new Date(ms).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: TZ.v });
const TZ = { v: 'America/New_York' };
const MOODS = [[/stormy|storm|gentle|awful|terrible|really rough/i, 'stormy'], [/rain|rough|bad|hard|tough/i, 'rainy'], [/okay|ok|fine|meh|partly|alright/i, 'partly'], [/great|good|sunny|amazing|awesome|happy/i, 'sunny']];
const MOOD_SAY = { sunny: 'a great day ☀️', partly: 'an okay day ⛅', rainy: 'a rough day 🌧️', stormy: 'a really rough day ⛈️' };

export async function hook(env, request) {
  const db = env.ARCADE; await hookTables(db);
  const m = String(request.headers.get('Authorization') || '').match(/^Bearer\s+(dwk_[A-Za-z0-9_-]{30,40})$/);
  if (!m) return say('This shortcut needs its DayWeave key. Open DayWeave → Us → Siri & Shortcuts.', 401);
  const row = await db.prepare('SELECT k.id, k.user_id, u.name FROM dw_hooks k JOIN dw_users u ON u.id = k.user_id WHERE k.h = ?').bind(await sha(m[1])).first();
  if (!row) return say('That DayWeave key was turned off. Make a new one in DayWeave → Us → Siri & Shortcuts.', 401);
  if (!(await spend(db, row.id))) return say('That’s a lot of shortcuts for one day. Try again tomorrow.', 429);
  if (Number(request.headers.get('Content-Length') || 0) > 4000) return say('That was too long.', 413);
  let b = {}; try { b = JSON.parse((await request.text()).slice(0, 4000) || '{}') || {}; } catch { return say('I didn’t understand that.', 400); }
  await db.prepare('UPDATE dw_hooks SET used = ? WHERE id = ?').bind(Date.now(), row.id).run();
  try { const r = await db.prepare("SELECT v FROM dw_household WHERE k = 'timezone'").first(); if (r?.v) { new Intl.DateTimeFormat('en-US', { timeZone: r.v }); TZ.v = r.v; } } catch {}
  const me = { id: row.user_id, name: row.name }, D = await import('./dayweave-data.js');
  const saveIt = async (kind, item) => { const r = await D.saveItem(env, me, { kind, item }); const j = await r.json(); if (r.status !== 200) throw new Error(j.error || 'That didn’t work.'); return j.item; };
  const what = String(b.do || '').toLowerCase();
  try {
    if (what === 'grocery') {
      const names = clean(b.text).split(/,|\band\b|\n/i).map(x => clean(x).slice(0, 50)).filter(Boolean).slice(0, 15);
      if (!names.length) return say('What should I add?', 400);
      const have = (await db.prepare("SELECT data FROM dw_items WHERE kind = 'gitem' AND deleted = 0").all()).results.map(r => { try { return JSON.parse(r.data); } catch { return {}; } }).filter(g => !g.done).map(g => String(g.name || '').toLowerCase());
      const added = [], already = [];
      for (const n of names) { if (have.includes(n.toLowerCase())) { already.push(n); continue; } await saveIt('gitem', { name: n }); added.push(n); have.push(n.toLowerCase()); }
      return say([added.length ? `Added ${list(added)} to groceries.` : '', already.length ? `${list(already)} ${already.length > 1 ? 'are' : 'is'} already on the list.` : ''].filter(Boolean).join(' '));
    }
    if (what === 'late') {
      const minutes = Math.round(Number(String(b.minutes ?? b.text ?? '').match(/\d+/)?.[0]));
      if (!(minutes >= 1 && minutes <= 600)) return say('How many minutes late?', 400);
      await saveIt('late', { minutes, message: clean(b.message).slice(0, 140) });
      return say(`Okay — ${partnerName(await partner(db, me.id))} knows you’re running ${minutes} minutes late.`);
    }
    if (what === 'home') { await saveIt('status', { state: 'home', until: Date.now() + 3 * 3600000 }); return say(`Glad you’re home. ${partnerName(await partner(db, me.id))} has been told.`); }
    if (what === 'mood') {
      const w = (MOODS.find(([re]) => re.test(String(b.text || b.mood || ''))) || [])[1]; if (!w) return say('How’s your day: great, okay, rough, or really rough?', 400);
      const today = await D.hhToday(db), cur = (await db.prepare("SELECT id, version FROM dw_items WHERE kind = 'mood' AND owner = ? AND date = ? AND deleted = 0 ORDER BY updated DESC LIMIT 1").bind(me.id, today).first());
      await saveIt('mood', { date: today, weather: w, note: clean(b.note).slice(0, 80), ...(cur ? { id: cur.id, version: cur.version } : {}) });
      return say(`Got it — ${MOOD_SAY[w]}.${['rainy', 'stormy'].includes(w) ? ` ${partnerName(await partner(db, me.id))} will know to go easy.` : ''}`);
    }
    if (what === 'fed') {
      const pets = (await db.prepare("SELECT id, data FROM dw_items WHERE kind = 'pet' AND deleted = 0").all()).results.map(r => { try { return { id: r.id, ...JSON.parse(r.data) }; } catch { return null; } }).filter(Boolean);
      if (!pets.length) return say('There are no pets in DayWeave yet.', 400);
      const q = clean(b.pet || b.text).toLowerCase(), pick = q ? pets.filter(p => q.includes(String(p.name).toLowerCase()) || String(p.name).toLowerCase().includes(q)) : pets.length === 1 ? pets : [];
      if (!pick.length) return say(`Which pet? ${list(pets.map(p => p.name), 'or')}.`, 400);
      const { recordFeed } = await import('./dayweave-pets.js'), out = [];
      for (const p of pick) {
        const r = await recordFeed(db, p.id, { by: me.id }, b.again === true || /\bagain\b/i.test(String(b.text || '')));
        if (r.error) { out.push(`${p.name} couldn’t be marked.`); continue; }
        if (r.already) { const who = r.already.sitter || (r.already.by === me.id ? 'you' : partnerName(await partner(db, me.id))); out.push(`${p.name} was already fed at ${t12(r.already.at)} by ${who}. Say “fed ${p.name} again” if they really need more.`); }
        else out.push(`${p.name} is marked fed.`);
      }
      return say(out.join(' '));
    }
    if (what === 'today') return say(await todaySummary(db, me, D));
    return say('I can add groceries, say you’re running late, mark a pet fed, set your mood, say you made it home, or tell you about today.', 400);
  } catch (e) { return say(String(e.message || 'That didn’t work.').slice(0, 200), 400); }
}
const list = (a, and = 'and') => a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} ${and} ${a.at(-1)}`;
async function partner(db, id) { return db.prepare('SELECT id, name FROM dw_users WHERE id != ? LIMIT 1').bind(id).first(); }
const partnerName = p => p ? p.name : 'Your partner';
async function todaySummary(db, me, D) {
  const today = await D.hhToday(db), p = await partner(db, me.id), rows = kind => db.prepare('SELECT owner, data FROM dw_items WHERE kind = ? AND deleted = 0 AND (date = ? OR date = \'\')').bind(kind, today).all().then(r => r.results.map(x => { try { return { owner: x.owner, ...JSON.parse(x.data) }; } catch { return null; } }).filter(Boolean));
  const t = hm => { const [h, mm] = hm.split(':').map(Number); return `${h % 12 || 12}${mm ? ':' + String(mm).padStart(2, '0') : ''} ${h < 12 ? 'AM' : 'PM'}`; };
  const shiftLine = (uid, who) => { return rows('shift').then(l => { const s = l.filter(x => x.owner === uid && x.date === today); if (!s.length) return ''; const w = s.find(x => x.start); return w ? `${who} work${who === 'You' ? '' : 's'} ${t(w.start)} to ${t(w.end)}.` : `${who} ${who === 'You' ? 'are' : 'is'} off today.`; }); };
  const parts = [await shiftLine(me.id, 'You'), p ? await shiftLine(p.id, p.name) : ''];
  const plans = (await rows('plan')).filter(x => x.date === today && x.status !== 'done' && x.status !== 'skipped'); if (plans.length) parts.push(`Plans: ${list(plans.slice(0, 3).map(x => x.title))}.`);
  const meals = (await rows('meal')).filter(x => x.date === today && x.slot === 'dinner'); if (meals.length) parts.push(`Dinner is ${meals[0].name}.`);
  const sur = (await db.prepare("SELECT owner, data FROM dw_items WHERE kind = 'surprise' AND deleted = 0").all()).results.map(r => { try { return { owner: r.owner, ...JSON.parse(r.data) }; } catch { return null; } }).filter(x => x && x.date === today);
  for (const s of sur) parts.push(s.owner === me.id ? `Your surprise is today at ${t(s.time)}.` : Date.now() < s.revealAt ? `${p ? p.name : 'Someone'} has a surprise for you today at ${t(s.time)}.` : `Your surprise today: ${s.title}.`);
  const groceries = (await db.prepare("SELECT data FROM dw_items WHERE kind = 'gitem' AND deleted = 0").all()).results.filter(r => { try { return !JSON.parse(r.data).done; } catch { return false; } }).length;
  if (groceries) parts.push(`${groceries} thing${groceries > 1 ? 's' : ''} on the grocery list.`);
  const { lastFeedFor, feedSlot } = await import('./dayweave-pets.js'), { localNow } = await import('./dayweave-notify.js'), L = localNow(TZ.v);
  const pets = (await db.prepare("SELECT data FROM dw_items WHERE kind = 'pet' AND deleted = 0").all()).results.map(r => { try { return JSON.parse(r.data); } catch { return null; } }).filter(Boolean);
  const unfed = pets.filter(x => (x.feedTimes || []).length && !lastFeedFor(x, feedSlot(x.feedTimes, L.iso, L.min), Date.now())).map(x => x.name);
  if (unfed.length) parts.push(`${list(unfed)} ${unfed.length > 1 ? 'haven’t' : 'hasn’t'} been fed for this meal yet.`);
  const out = parts.filter(Boolean).join(' ');
  return out || 'Nothing planned in DayWeave for today.';
}
