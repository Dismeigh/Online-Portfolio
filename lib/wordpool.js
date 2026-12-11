// Word search word pool (The Dispatch). A starter list of ship words, plus words the site learns on its own as the
// channel goes: every game streamed (from Pluto's diary), Your Choice winners, lore terms, and standout words from the
// Quote Board (common words, anything rude and anything Dismeigh removed are skipped). Dismeigh can remove any
// learned word in the dashboard (Content tab, Word search words); removed words never come back on their own.
//
// No repeats two issues in a row: every word belongs to one of two halves (by a fixed hash), and issues alternate
// halves. A word also only joins puzzles for months that start after it was learned, so past issues keep their puzzle.
import { streamDays } from './shipcat.js';
import { readContent } from './content.js';
import { totTables } from './thisorthat.js';
import { isClean } from './guestbook.js';

export const BASE_WORDS = [
  // the ship
  'PLUTO', 'CAPTAIN', 'CREW', 'SHIP', 'DISPATCH', 'HANGAR', 'ENGINE', 'BOUNTY', 'XSSY', 'STREAM', 'BRIDGE', 'COCKPIT',
  'AIRLOCK', 'CARGO', 'RADAR', 'SIGNAL', 'ANTENNA', 'COMPASS', 'STARMAP', 'THRUSTER', 'HULL', 'GALLEY', 'BUNK', 'LADDER',
  'HATCH', 'RUDDER', 'PROPELLER', 'WINDSHIELD', 'CONSOLE', 'BEACON', 'DOCKING', 'MOORING', 'DECK', 'PORTHOLE', 'RIVET',
  'TOOLBOX', 'WRENCH', 'GREASE', 'SPANNER', 'WELDER', 'HAMMER', 'BOLTS', 'GASKET', 'PISTON', 'FUEL', 'TANKS', 'EXHAUST',
  // space
  'ROCKET', 'ORBIT', 'COMET', 'GALAXY', 'NEBULA', 'ASTEROID', 'METEOR', 'ECLIPSE', 'SATELLITE', 'TELESCOPE', 'GRAVITY',
  'ROVER', 'SHUTTLE', 'CRATER', 'STARDUST', 'MOON', 'MARS', 'VENUS', 'JUPITER', 'SATURN', 'NEPTUNE', 'SUNSPOT', 'QUASAR',
  'PULSAR', 'COSMOS', 'LAUNCH', 'LANDING', 'WARP', 'SPACESUIT', 'HELMET', 'VISOR', 'OXYGEN', 'ZEROG', 'LIFTOFF', 'COUNTDOWN',
  'STARLIGHT', 'MILKYWAY', 'BLACKHOLE', 'STARSHIP', 'ALIEN', 'UFO', 'WORMHOLE', 'SOLAR', 'LUNAR',
  // jazz, music and the radio
  'JUKEBOX', 'SAXOPHONE', 'JAZZ', 'TRUMPET', 'VINYL', 'BASSLINE', 'DRUMS', 'PIANO', 'RECORD', 'RADIO', 'MIXTAPE', 'SPEAKER',
  'HEADPHONES', 'ENCORE', 'MELODY', 'RHYTHM', 'GROOVE', 'BLUES', 'TEMPO', 'CHORUS', 'SOLO', 'TUNES',
  // the cat
  'CATNIP', 'WHISKERS', 'NAPTIME', 'PAWS', 'PURR', 'MEOW', 'KITTY', 'SUNBEAM', 'TREATS', 'LITTER', 'YARN', 'ZOOMIES', 'TAIL',
  // the crew's life
  'NOODLES', 'COFFEE', 'SNACKS', 'RAMEN', 'PIZZA', 'NACHOS', 'DONUTS', 'SODA', 'POPCORN', 'BREAKFAST', 'MIDNIGHT',
  // streaming
  'LASER', 'PILOT', 'NAVIGATOR', 'MECHANIC', 'LIVE', 'CHAT', 'RAID', 'EMOTE', 'CLIP', 'FOLLOW', 'LURKER', 'HYPE',
  'OVERLAY', 'WEBCAM', 'MICROPHONE', 'CONTROLLER', 'KEYBOARD', 'SPEEDRUN', 'HIGHSCORE', 'RESPAWN', 'LOADING', 'BOSSFIGHT',
  // the car
  'TURBO', 'GEARBOX', 'CLUTCH', 'BRAKES', 'MUFFLER', 'SPOILER', 'TIRES', 'HEADLIGHT', 'DASHBOARD', 'ROADTRIP', 'HIGHWAY',
];
// Common words (and filler) that make dull puzzle words; quotes only add words that aren't in here
const COMMON = new Set(`ABOUT ABOVE AFTER AGAIN AGAINST ALREADY ALWAYS AMONG ANOTHER ANYONE ANYTHING ANYWAY AROUND ASKED AWAY
BECAUSE BEEN BEFORE BEHIND BEING BELOW BETTER BETWEEN BIGGER BRING BROUGHT CALLED CAME CANNOT CAUSE CERTAIN CHANGE COME
COMING COULD COULDNT DIDNT DOESNT DOING DONE DONT DOWN EACH EITHER ELSE ENOUGH EVEN EVER EVERY EVERYONE EVERYTHING FEEL
FIRST FOUND FROM GETTING GIVE GIVES GOING GONNA GOOD GOTTA GREAT GUESS GUYS HAPPEN HAPPENED HAVE HAVING HEARD HELLO
HERE HOLD HOLY HONESTLY INSIDE INTO ISNT ITSELF JUST KEEP KIND KNEW KNOW KNOWS LAST LATER LEAST LEAVE LIKE LITERALLY
LITTLE LONG LOOK LOOKING MADE MAKE MAKES MAKING MAYBE MEAN MIGHT MORE MOST MUCH MUST MYSELF NEED NEEDS NEVER NEXT
NOTHING OKAY ONLY OTHER OTHERS OUTSIDE OVER PEOPLE PLEASE PRETTY PROBABLY PUT QUITE RATHER REAL REALLY RIGHT SAID SAME
SAYING SEEN SHOULD SHOULDNT SINCE SOME SOMEONE SOMETHING SOMETIMES SOON SORRY STARTED STILL STUFF SUCH SURE TAKE TAKING
TELL THAN THANK THANKS THAT THATS THEIR THEM THEMSELVES THEN THERE THERES THESE THEY THEYRE THING THINGS THINK THIS
THOSE THOUGH THOUGHT THROUGH TODAY TOGETHER TOLD TOTALLY TOWARD TRYING UNDER UNTIL UPON VERY WAIT WANNA WANT WANTED
WANTS WASNT WATCH WELL WENT WERE WHAT WHATEVER WHEN WHERE WHETHER WHICH WHILE WHOLE WHY WILL WITH WITHOUT WONT WORK
WOULD WOULDNT YEAH YOURE YOURSELF ALRIGHT GIVE DEAL BUNCH SECOND THIRD MINUTE MINUTES HOUR HOURS AGAIN GETS
YOULL THEYLL WEVE YOUVE THEYVE WOULDVE COULDVE SHOULDVE SOMEBODY ANYBODY EVERYBODY NOBODY WHOSE THERELL HAVENT HASNT ARENT WERENT`.split(/\s+/));
// Words that are fine elsewhere but not for a puzzle teens play (on top of the site's blocked-word list)
const NOT_FOR_PUZZLES = new Set(['THONG', 'TIDDIES', 'TITTIES', 'BOOBS', 'BOOBIES', 'BUTT', 'BUTTS', 'NAKED', 'SEXY', 'NUDE', 'NUDES',
  'HORNY', 'KILL', 'KILLED', 'KILLING', 'DEAD', 'DEATH', 'DIED', 'DIE', 'BLOOD', 'MURDER', 'DRUNK', 'BEER', 'WEED', 'STONED', 'PEE',
  'POOP', 'TOILET', 'PANTIES', 'UNDERWEAR', 'BRA', 'PELTED', 'SUCK', 'SUCKS', 'DAMN', 'HELL', 'CRAP', 'PAPA', 'DADDY', 'MOMMY', 'LIKEY']);
const SEEN_KEY = 'wordsearch:seen', BLOCK_KEY = 'wordsearch:blocked';

export const toWord = s => {
  const parts = String(s || '').toUpperCase().normalize('NFKD').replace(/[^A-Z ]+/g, ' ').trim().split(/\s+/).filter(Boolean);
  const whole = parts.join('');
  if (whole.length >= 3 && whole.length <= 11) return whole;
  return parts.filter(p => p.length >= 4 && p.length <= 11 && !['THE', 'AND', 'EDITION'].includes(p)).sort((a, b) => b.length - a.length)[0] || '';
};
// Also any word containing one of these (catches variations like UN-, -ED, -S)
const NOT_INSIDE = /(VIRGIN|SEX|NUDE|NUDIE|BOOB|TITT|TIDD|PORN|HORNY|NAKED|THONG|PANTIE|^BUTT(?!ON|ER)|^KILL|MURDER|BLOOD|DRUNK|STONED|^POOP|^PEE(ING|D)?$|BITCH|SHIT|FUCK|DICK|COCK(?!PIT|ATIEL|ROACH)|PUSS(?!IN)|SLUT|WHORE|BASTARD|CRAP|DAMN|HELL$)/;
const okWord = w => w.length >= 3 && w.length <= 11 && /^[A-Z]+$/.test(w) && isClean(w.toLowerCase()) && !NOT_FOR_PUZZLES.has(w) && !NOT_INSIDE.test(w);
// Standout words in a quote: 5 to 11 letters, not common, clean
export const quoteWords = t => [...new Set(String(t || '').toUpperCase().replace(/[’']/g, '').replace(/[^A-Z]+/g, ' ').split(' ')
  .filter(w => w.length >= 5 && w.length <= 11 && !COMMON.has(w) && !/(ING|LY)$/.test(w) && okWord(w)))];
export const half = w => { let h = 2166136261; for (const c of w) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0; return h % 2; };

const json = (v, d) => { try { return JSON.parse(v); } catch { return d; } };
const getKey = async (db, k, d) => json((await db.prepare('SELECT value FROM site_settings WHERE key = ?').bind(k).first())?.value, d);
const putKey = (db, k, v) => db.prepare('INSERT INTO site_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').bind(k, JSON.stringify(v)).run();

// Everything the site has learned, with when it was learned and where from. Quote and lore words get their "learned"
// time the first time they're seen here (stored in wordsearch:seen); games and Your Choice winners carry their own dates.
export async function learnedWords(env, now = Date.now(), origin) {
  const db = env.ARCADE, out = new Map();
  const add = (w, since, from) => { if (!okWord(w) || BASE_WORDS.includes(w)) return; const o = out.get(w); if (!o || since < o.since) out.set(w, { word: w, since, from }); };
  try { for (const [d, x] of Object.entries(await streamDays(db))) for (const g of x.games || []) add(toWord(g), Date.parse(`${d}T12:00:00Z`), 'Game'); } catch {}
  try { await totTables(db); for (const p of (await db.prepare("SELECT winner, ended FROM tot_polls WHERE status = 'done' AND winner != ''").all()).results || []) add(toWord(p.winner), p.ended || now, 'Your Choice'); } catch {}
  let seen = {}; try { seen = await getKey(db, SEEN_KEY, {}); } catch {}
  let changed = false;
  const stamp = (w, from) => { if (!okWord(w) || BASE_WORDS.includes(w)) return; if (!seen[w]) { seen[w] = { at: now, from }; changed = true; } add(w, seen[w].at, seen[w].from); };
  try { for (const q of (await readContent(env, 'quotes', origin))?.quotes || []) for (const w of quoteWords(q.text)) stamp(w, 'Quote'); } catch {}
  try { for (const e of (await readContent(env, 'lore', origin))?.entries || []) stamp(toWord(e.term), 'Lore'); } catch {}
  for (const [w, v] of Object.entries(seen)) add(w, v.at, v.from);  // learned before, even if the quote was edited since
  if (changed && Object.keys(seen).length < 3000) { try { await putKey(db, SEEN_KEY, seen); } catch {} }
  let blocked = []; try { blocked = await getKey(db, BLOCK_KEY, []); } catch {}
  return { learned: [...out.values()].sort((a, b) => b.since - a.since), blocked: new Set(blocked) };
}

// The ship words for one issue: from this issue's half of the pool (starter words, plus words learned before the month
// began), minus anything removed and anything in `skip`; 10 picked by a shuffle seeded with the month
export function shipPicks(month, monthStart, issue, { learned, blocked }, skip = new Set()) {
  const pool = [...new Set([...BASE_WORDS, ...learned.filter(l => l.since < monthStart).map(l => l.word)])]
    .filter(w => !blocked.has(w) && !skip.has(w) && half(w) === issue % 2).sort();
  let h = 2166136261; for (const c of `pick${month}`) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
  for (let i = pool.length - 1; i > 0; i--) { h = (Math.imul(h, 1103515245) + 12345) >>> 0; const j = h % (i + 1); [pool[i], pool[j]] = [pool[j], pool[i]]; }
  return pool.slice(0, 10);
}
export function poolSize(month, monthStart, issue, info) {
  return new Set([...BASE_WORDS, ...info.learned.filter(l => l.since < monthStart).map(l => l.word)].filter(w => !info.blocked.has(w))).size;
}

export async function adminWords(env, origin) {
  const { learned, blocked } = await learnedWords(env, Date.now(), origin);
  return { base: BASE_WORDS.length, learned: learned.filter(l => !blocked.has(l.word)).slice(0, 400).map(l => ({ word: l.word, from: l.from, since: l.since })), removed: [...blocked].sort() };
}
export async function changeWord(env, b) {
  const w = String(b?.word || '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 11);
  if (w.length < 3) return { error: 'Pick a word.' };
  const set = new Set(await getKey(env.ARCADE, BLOCK_KEY, []).catch(() => []));
  if (b.action === 'remove') set.add(w); else if (b.action === 'restore') set.delete(w); else return { error: 'Unknown action.' };
  if (set.size > 2000) return { error: 'That’s a lot of removed words. Restore some first.' };
  await putKey(env.ARCADE, BLOCK_KEY, [...set]);
  return { ok: true };
}
