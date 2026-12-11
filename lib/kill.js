// Pause switches: turn off any public feature that takes visitor input, instantly, from the dashboard (Security tab).
// While paused, that feature's endpoint answers with a friendly "paused" message; nothing else changes. Reporting a
// Ship's Log entry and turning alerts off always keep working (those are safety and privacy features).
export const SWITCHES = {
  log: { label: 'Ship’s Log posting', msg: 'The Ship’s Log is paused for a bit. Try again later!' },
  ask: { label: 'Ask the Captain questions', msg: 'Questions are paused for a bit. Try again later!' },
  votes: { label: '“Me too” and clip votes', msg: 'Voting is paused for a bit.' },
  reactions: { label: 'Reactions (Ship’s Log and clips)', msg: 'Reactions are paused for a bit.' },
  gamenights: { label: 'Game night sign-ups', msg: 'Game night sign-ups are paused for a bit. Check back soon!' },
  arcade: { label: 'Arcade scoreboard posting', msg: 'The scoreboard is paused for a bit. Your best still saves on this device.' },
  suggest: { label: 'Suggestions', msg: 'Suggestions are paused for a bit.' },
  feedback: { label: 'Feedback', msg: 'Feedback is paused for a bit.' },
  letters: { label: 'Letters to the Dispatch', msg: 'The Dispatch mailbag is closed for a bit. Try again later!' },
  recs: { label: 'Game recommendations (Shelf)', msg: 'Recommendations are paused for a bit. Try again later!' },
  forms: { label: 'Quote and collab request forms', msg: 'Requests are paused for a bit. You can still reach Dismeigh on Discord.' },
};
export const cleanKill = b => Object.fromEntries(Object.keys(SWITCHES).filter(k => b?.[k] === true).map(k => [k, true]));
let cache = { at: 0, v: {} };
export async function killSwitches(db, fresh = false) {
  if (!fresh && Date.now() - cache.at < 15000) return cache.v;
  let v = {}; try { v = cleanKill(JSON.parse((await db.prepare("SELECT value FROM site_settings WHERE key = 'kill:switches'").first())?.value || '{}')); } catch {}
  cache = { at: Date.now(), v };
  return v;
}
export async function saveKill(db, b) {
  const v = cleanKill(b);
  await db.prepare("INSERT INTO site_settings (key, value) VALUES ('kill:switches', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").bind(JSON.stringify(v)).run();
  cache = { at: Date.now(), v };
  return v;
}
// In an endpoint: `const stop = await pausedResponse(env, 'log'); if (stop) return stop;`
export async function pausedResponse(env, key) {
  try {
    if (!(await killSwitches(env.ARCADE))[key]) return null;
    return new Response(JSON.stringify({ error: SWITCHES[key].msg, paused: true }), { status: 503, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'Retry-After': '600' } });
  } catch { return null; }
}
