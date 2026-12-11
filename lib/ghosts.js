// Ghost tracker (Phasmophobia). Dismeigh logs each round from the stream remote (/dashboard/remote/): the real ghost, Dismeigh's
// guess, map, difficulty, whether Dismeigh died, money and who played. While a round's guessing window is open, chat guesses
// by typing a ghost name; the logger (signed in) reads public chat and sends those guesses in with the round, so only
// Dismeigh can add scores. The window opens when a round is saved and locks itself after a few minutes.
// Public: /ghosts/ (stats and the guessing leaderboard) and /overlay/?w=ghost (the top-left strip).
export const GHOSTS = ['Aswang', 'Banshee', 'Dayan', 'Deildegast', 'Demon', 'Deogen', 'Gallu', 'Goryo', 'Hantu', 'Jinn', 'Kormos', 'Mare', 'Moroi', 'Myling', 'Obake',
  'Obambo', 'Oni', 'Onryo', 'Phantom', 'Poltergeist', 'Raiju', 'Revenant', 'Shade', 'Spirit', 'Thaye', 'The Mimic', 'The Twins', 'Wraith', 'Yokai', 'Yurei'];
export const MAPS = ['6 Tanglewood Drive', '10 Ridgeview Court', '13 Willow Street', '42 Edgefield Road', 'Grafton Farmhouse', 'Bleasdale Farmhouse', 'Camp Woodwind',
  'Maple Lodge Campsite', 'Point Hope', 'Prison', 'Brownstone High School', 'Sunny Meadows', 'Sunny Meadows Restricted', "Nell's Diner"];
export const LEVELS = ['Amateur', 'Intermediate', 'Professional', 'Nightmare', 'Insanity', 'Challenge', 'Custom'];
const get = async (db, k) => (await db.prepare('SELECT value FROM site_settings WHERE key = ?').bind(k).first())?.value ?? null;
const put = (db, k, v) => db.prepare('INSERT INTO site_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').bind(k, v).run();
const text = (v, n) => String(v ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
const json = (v, d) => { try { return JSON.parse(v) ?? d; } catch { return d; } };

let ready = false;
export async function ghostTables(db) {
  if (ready) return;
  await db.prepare("CREATE TABLE IF NOT EXISTS ghost_rounds (id INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER NOT NULL, ghost TEXT NOT NULL, guess TEXT NOT NULL DEFAULT '', map TEXT NOT NULL DEFAULT '', level TEXT NOT NULL DEFAULT '', died INTEGER NOT NULL DEFAULT 0, money INTEGER NOT NULL DEFAULT 0, crew TEXT NOT NULL DEFAULT '[]', chat_top TEXT NOT NULL DEFAULT '')").run();
  await db.prepare('CREATE TABLE IF NOT EXISTS ghost_guesses (round INTEGER NOT NULL, login TEXT NOT NULL, name TEXT NOT NULL, ghost TEXT NOT NULL, PRIMARY KEY (round, login))').run();
  ready = true;
}

// The guessing window: { state: 'open' | 'locked' | 'closed', opened, lockAt }. Locking happens by time, so nobody has to tap it.
export async function lockMins(db) { const n = Number(await get(db, 'ghost:lockmins')); return n >= 1 && n <= 30 ? n : 5; }
export async function windowState(db, now = Date.now()) {
  const w = json(await get(db, 'ghost:window'), null);
  if (!w || w.state === 'closed' || !w.opened) return { state: 'closed' };
  if (w.state === 'open' && now >= w.lockAt) return { state: 'locked', opened: w.opened, lockAt: w.lockAt };
  return { state: w.state, opened: w.opened, lockAt: w.lockAt };
}
async function openWindow(db, now) { await put(db, 'ghost:window', JSON.stringify({ state: 'open', opened: now, lockAt: now + (await lockMins(db)) * 60000 })); }

const lastRound = async db => db.prepare('SELECT id, at, ghost, guess, chat_top FROM ghost_rounds ORDER BY id DESC LIMIT 1').first();
// What the overlay and logger poll: the window and the latest result
export async function ghostLive(db, now = Date.now()) {
  const w = await windowState(db, now), r = await lastRound(db);
  let last = null;
  if (r) {
    const c = await db.prepare('SELECT COUNT(*) AS n, SUM(ghost = ?) AS right FROM ghost_guesses WHERE round = ?').bind(r.ghost, r.id).first();
    last = { id: r.id, at: r.at, ghost: r.ghost, guess: r.guess, right: !!r.guess && r.guess === r.ghost, chatTop: r.chat_top, chatN: c.n || 0, chatRight: c.right || 0 };
  }
  return { ghosts: GHOSTS, window: w, last };
}

const pct = (a, b) => (b ? Math.round(a / b * 100) : 0);
export async function ghostStats(db) {
  const rounds = (await db.prepare('SELECT * FROM ghost_rounds ORDER BY id').all()).results;
  const hidden = new Set(json(await get(db, 'ghost:hidden'), []));
  const guessed = rounds.filter(r => r.guess);
  let streak = 0, best = 0;
  for (const r of guessed) { streak = r.guess === r.ghost ? streak + 1 : 0; best = Math.max(best, streak); }
  // Ghost by ghost, and what each one gets mistaken for
  const by = new Map(), mix = new Map();
  for (const r of rounds) {
    const g = by.get(r.ghost) || { ghost: r.ghost, seen: 0, guessed: 0, right: 0 }; g.seen++;
    if (r.guess) { g.guessed++; if (r.guess === r.ghost) g.right++; else { const k = `${r.ghost}|${r.guess}`; mix.set(k, (mix.get(k) || 0) + 1); } }
    by.set(r.ghost, g);
  }
  // Dismeigh vs Chat: rounds where both guessed. Chat's guess is its most common one.
  const vs = { rounds: 0, dismeigh: 0, chat: 0 };
  for (const r of rounds) if (r.guess && r.chat_top) { vs.rounds++; if (r.guess === r.ghost) vs.dismeigh++; if (r.chat_top === r.ghost) vs.chat++; }
  const board = (await db.prepare('SELECT g.login, MAX(g.name) AS name, COUNT(*) AS total, SUM(g.ghost = r.ghost) AS right FROM ghost_guesses g JOIN ghost_rounds r ON r.id = g.round GROUP BY g.login ORDER BY right DESC, total ASC LIMIT 60').all()).results
    .filter(x => !hidden.has(x.login)).slice(0, 25).map(x => ({ name: x.name, right: x.right || 0, total: x.total, pct: pct(x.right || 0, x.total) }));
  const maps = new Map(); for (const r of rounds) if (r.map) maps.set(r.map, (maps.get(r.map) || 0) + 1);
  const crew = new Map(); for (const r of rounds) for (const n of json(r.crew, [])) crew.set(n, (crew.get(n) || 0) + 1);
  return {
    total: rounds.length, guessed: guessed.length, right: guessed.filter(r => r.guess === r.ghost).length,
    accuracy: pct(guessed.filter(r => r.guess === r.ghost).length, guessed.length), streak, best,
    deaths: rounds.filter(r => r.died).length, money: rounds.reduce((s, r) => s + (r.money || 0), 0),
    ghosts: [...by.values()].sort((a, b) => b.seen - a.seen),
    mixups: [...mix].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([k, n]) => { const [ghost, as] = k.split('|'); return { ghost, as, n }; }),
    vs, board,
    maps: [...maps].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([map, n]) => ({ map, n })),
    crew: [...crew].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([name, n]) => ({ name, n })),
    recent: rounds.slice(-15).reverse().map(r => ({ id: r.id, at: r.at, ghost: r.ghost, guess: r.guess, map: r.map, level: r.level, died: !!r.died, money: r.money, crew: json(r.crew, []), chatTop: r.chat_top })),
  };
}

const cleanLogin = v => (/^[a-z0-9_]{1,25}$/.test(String(v || '').toLowerCase()) ? String(v).toLowerCase() : '');
export async function changeGhosts(db, b, now = Date.now()) {
  const act = b?.action;
  if (act === 'open') { await openWindow(db, now); return { ok: true }; }
  if (act === 'lock') { const w = await windowState(db, now); if (w.state === 'open') await put(db, 'ghost:window', JSON.stringify({ state: 'open', opened: w.opened, lockAt: now })); return { ok: true }; }
  if (act === 'stop') { await put(db, 'ghost:window', JSON.stringify({ state: 'closed' })); return { ok: true }; }
  if (act === 'lockmins') { const n = Math.round(Number(b.minutes)); if (!(n >= 1 && n <= 30)) return { error: 'Pick 1 to 30 minutes.' }; await put(db, 'ghost:lockmins', String(n)); return { ok: true }; }
  if (act === 'hide' || act === 'unhide') {
    const login = cleanLogin(b.login); if (!login) return { error: 'Unknown name.' };
    const set = new Set(json(await get(db, 'ghost:hidden'), [])); if (act === 'hide') set.add(login); else set.delete(login);
    await put(db, 'ghost:hidden', JSON.stringify([...set].slice(-500))); return { ok: true };
  }
  if (act === 'delete') {
    const id = Math.round(Number(b.id)) || 0;
    await db.prepare('DELETE FROM ghost_guesses WHERE round = ?').bind(id).run();
    await db.prepare('DELETE FROM ghost_rounds WHERE id = ?').bind(id).run();
    return { ok: true };
  }
  if (act === 'log') {
    if (!GHOSTS.includes(b.ghost)) return { error: 'Pick the ghost it really was.' };
    const guess = GHOSTS.includes(b.guess) ? b.guess : '';
    const crew = [...new Set((Array.isArray(b.crew) ? b.crew : []).map(n => text(n, 30)).filter(Boolean))].slice(0, 6);
    // Chat guesses the logger collected while the window was open: { login: { name, ghost } }
    const w = await windowState(db, now);
    const list = [];
    if (w.state !== 'closed' && b.guesses && typeof b.guesses === 'object') {
      for (const [login, g] of Object.entries(b.guesses).slice(0, 1000)) {
        const l = cleanLogin(login); if (!l || !GHOSTS.includes(g?.ghost)) continue;
        list.push({ login: l, name: text(g.name, 25) || l, ghost: g.ghost });
      }
    }
    const tally = new Map(); for (const g of list) tally.set(g.ghost, (tally.get(g.ghost) || 0) + 1);
    const chatTop = [...tally].sort((a, c) => c[1] - a[1])[0]?.[0] || '';
    const r = await db.prepare('INSERT INTO ghost_rounds (at, ghost, guess, map, level, died, money, crew, chat_top) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
      .bind(now, b.ghost, guess, text(b.map, 40), LEVELS.includes(b.level) ? b.level : '', b.died === true ? 1 : 0, Math.max(0, Math.min(1e6, Math.round(Number(b.money) || 0))), JSON.stringify(crew), chatTop).run();
    const id = Number(r.meta?.last_row_id);
    for (const g of list) await db.prepare('INSERT OR REPLACE INTO ghost_guesses (round, login, name, ghost) VALUES (?, ?, ?, ?)').bind(id, g.login, g.name, g.ghost).run();
    if (b.next === false) await put(db, 'ghost:window', JSON.stringify({ state: 'closed' })); else await openWindow(db, now);
    return { ok: true, id, chatN: list.length, chatRight: list.filter(g => g.ghost === b.ghost).length };
  }
  return { error: 'Unknown action.' };
}
export async function ghostBoard(db, now = Date.now()) {
  const hidden = json(await get(db, 'ghost:hidden'), []);
  const names = (await db.prepare('SELECT login, MAX(name) AS name, COUNT(*) AS total FROM ghost_guesses GROUP BY login ORDER BY total DESC LIMIT 200').all()).results;
  return { ...(await ghostLive(db, now)), maps: MAPS, levels: LEVELS, lockMins: await lockMins(db), stats: await ghostStats(db), guessers: names.map(x => ({ ...x, hidden: hidden.includes(x.login) })) };
}
