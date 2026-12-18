// DayWeave "Hey Siri" shortcuts. Each of you can make keys (one per phone or watch, up to 5) in Settings → Siri &
// Shortcuts. An iPhone Shortcut sends one small request with the key in its Authorization header (never in a link), and
// gets back one sentence for Siri to say. A key can only do these few things as the person who made it: add groceries,
// running late (and back on time), fed a pet, mood, made it home, and read today's summary. It can't read or change anything else, and it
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

export async function hook(env, request) {  // b is reassigned when one shortcut does everything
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
  // one shortcut for everything: "Hey Siri, DayWeave" → whatever you say is worked out here
  if (String(b.do || '').toLowerCase() === 'say') {
    const pets = (await db.prepare("SELECT data FROM dw_items WHERE kind = 'pet' AND deleted = 0").all()).results.map(r => { try { return JSON.parse(r.data).name; } catch { return ''; } }).filter(Boolean);
    const p = understand(b.text, pets) || await understandAI(env, b.text, pets);
    if (!p) return say('Sorry, I didn’t catch that. Try “add milk”, “running 15 minutes late”, “fed the pets”, “rough day”, “made it home” or “what’s today”.', 400);
    if (p.ask) return say(p.ask, 400);
    b = p;
  }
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
      const p = await partner(db, me.id); return say(p ? `Okay — ${p.name} knows you’re running ${minutes} minutes late. Say “back on time” to cancel.` : `Okay — you’re marked ${minutes} minutes late. Say “back on time” to cancel.`);
    }
    if (what === 'ontime') {
      const cur = await db.prepare("SELECT id, version, data FROM dw_items WHERE kind = 'late' AND owner = ? AND deleted = 0 ORDER BY updated DESC LIMIT 1").bind(me.id).first();
      const d = cur ? JSON.parse(cur.data) : null;
      if (!d || d.cancelled || d.until <= Date.now()) return say('You’re not marked as running late.');
      await saveIt('late', { id: cur.id, version: cur.version, minutes: d.minutes, arrive: d.arrive, message: d.message, until: Date.now() + 600000, cancelled: true });
      const p = await partner(db, me.id); return say(p ? `Done — ${p.name} knows you’re back on time.` : 'Done — you’re back on time.');
    }
    if (what === 'home') { await saveIt('status', { state: 'home', until: Date.now() + 3 * 3600000 }); const p = await partner(db, me.id); return say(p ? `Glad you’re home. ${p.name} has been told.` : 'Glad you’re home.'); }
    if (what === 'mood') {
      const w = (MOODS.find(([re]) => re.test(String(b.text || b.mood || ''))) || [])[1]; if (!w) return say('How’s your day: great, okay, rough, or really rough?', 400);
      const today = await D.hhToday(db), cur = (await db.prepare("SELECT id, version FROM dw_items WHERE kind = 'mood' AND owner = ? AND date = ? AND deleted = 0 ORDER BY updated DESC LIMIT 1").bind(me.id, today).first());
      await saveIt('mood', { date: today, weather: w, note: clean(b.note).slice(0, 80), ...(cur ? { id: cur.id, version: cur.version } : {}) });
      const p = await partner(db, me.id); return say(`Got it — ${MOOD_SAY[w]}.${['rainy', 'stormy'].includes(w) && p ? ` ${p.name} will know to go easy.` : ''}`);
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
    return say('I can add groceries, say you’re running late or back on time, mark a pet fed, set your mood, say you made it home, or tell you about today.', 400);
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

// ---------- understanding what you said ----------
const NUM = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, fifteen: 15, twenty: 20, thirty: 30, forty: 40, 'forty-five': 45, 'forty five': 45, fifty: 50, sixty: 60, 'half an hour': 30, 'an hour': 60, 'a few': 5, 'a couple': 5 };
function minutesIn(t) {
  const h = t.match(/(\d+(?:\.\d+)?)\s*(hours?|hrs?)\b/); if (h) return Math.round(Number(h[1]) * 60);
  const n = t.match(/(\d+)/); if (n) return Number(n[1]);
  for (const [w, v] of Object.entries(NUM).sort((a, b) => b[0].length - a[0].length)) if (new RegExp(`\\b${w}\\b`).test(t)) return v;
  return 0;
}
export function understand(raw, pets = []) {
  const t = clean(raw).toLowerCase().replace(/[‘’ʼ`]/g, "'").replace(/[.!?]+$/, '').replace(/^(hey |ok |okay )?(siri,? )?(dayweave,? )?/, '').trim(); if (!t) return null;
  if (/\b(what'?s|what is|whats)\b.*\b(today|tonight|the plan|happening|on)\b|^today\??$|\bmy day look\b|\bwhat do we have\b/.test(t)) return { do: 'today' };
  if (/\b(on time|not late|no longer late|not running late)\b|\b(cancel|stop|clear|undo|never ?mind|forget)\b.*\blate\b/.test(t)) return { do: 'ontime' };
  if (/\b(running|run|be|i'?m|i am|gonna be|going to be|will be|we'?re|we are)\b.*\blate\b|\blate by\b/.test(t) && !/\blate night\b/.test(t)) { const m = minutesIn(t); return m ? { do: 'late', minutes: m } : { ask: 'How many minutes late? Try “running 15 minutes late”.' }; }
  if (/\b(made it|got|i'?m|i am|just got|back)\s+(back\s+)?home\b|\bhome safe\b|\bsafe(ly)? home\b/.test(t)) return { do: 'home' };
  if (/\b(fed|feed|gave .* food)\b/.test(t)) {
    const named = pets.filter(n => t.includes(n.toLowerCase()));
    const all = /\b(all|everyone|everybody|the pets|pets|both|them)\b/.test(t);
    return { do: 'fed', pet: named.length ? named.join(' ') : all ? pets.join(' ') : pets.length === 1 ? pets[0] : '', again: /\bagain\b/.test(t) };
  }
  if (/\b(day|feeling|feel|mood)\b/.test(t) && /\b(great|good|amazing|awesome|happy|okay|ok|fine|meh|alright|rough|bad|hard|tough|awful|terrible|stormy|gentle|sunny|rainy)\b/.test(t)) return { do: 'mood', text: t };
  const g = t.match(/^(?:please\s+)?(?:add|put|we need|we're out of|we are out of|out of|get|buy|pick up|grab)\s+(.+?)(?:\s+(?:to|on|onto)\s+(?:the\s+|our\s+)?(?:grocery|groceries|shopping)?\s*(?:list|cart))?$/);
  if (g && g[1]) return { do: 'grocery', text: g[1].replace(/\s+(?:to|on)\s+(?:the|our)\s+list$/, '') };
  const g2 = t.match(/^(.+?)\s+(?:to|on)\s+(?:the\s+|our\s+)?(?:grocery|groceries|shopping)\s*(?:list)?$/); if (g2) return { do: 'grocery', text: g2[1] };
  return null;
}
// anything the simple rules miss: a small AI model picks one of the six actions (or none)
async function understandAI(env, raw, pets) {
  const text = clean(raw).slice(0, 200); if (!text || !env.AI || typeof env.AI.run !== 'function') return null;
  try {
    const r = await env.AI.run('@cf/meta/llama-3.1-8b-instruct', { messages: [
      { role: 'system', content: 'Turn what a person said to their couples planner into JSON. Actions: {"do":"grocery","text":"items, comma separated"} | {"do":"late","minutes":N} | {"do":"ontime"} (no longer late / cancel running late) | {"do":"fed","pet":"pet names or empty"} | {"do":"mood","text":"great|okay|rough|really rough"} | {"do":"home"} | {"do":"today"} | {"do":"none"}. Reply with JSON only.' },
      { role: 'user', content: `Pets: ${pets.join(', ') || 'none'}. They said: "${text}"` }], max_tokens: 80, temperature: 0 });
    const m = String(r?.response ?? '').match(/\{[\s\S]*\}/); if (!m) return null;
    const j = JSON.parse(m[0]); if (!['grocery', 'late', 'ontime', 'fed', 'mood', 'home', 'today'].includes(j.do)) return null;
    return { do: j.do, text: String(j.text || '').slice(0, 200), minutes: Number(j.minutes) || 0, pet: String(j.pet || '').slice(0, 100) };
  } catch { return null; }
}
