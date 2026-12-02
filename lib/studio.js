// Clip Studio (/dashboard/studio/): the dashboard's own vertical-clip editor. The video work all happens in Dismeigh's
// browser; the server only does three small jobs:
//  - keeps the saved layouts ("presets", one per game) so the phone and the computer share them
//  - turns a clip's audio into timed words for captions (Cloudflare Workers AI, Whisper)
//  - suggests short hook titles from those words (Workers AI, a small Llama model)
// Workers AI comes with a free daily allowance; on the free plan it simply stops for the day when that runs out.
export const LAYOUTS = ['split', 'half', 'basecam', 'small', 'circle', 'blurred', 'full'];
const KEY = 'studio:presets', MAX_PRESETS = 30, MAX_WAV = 12 * 1024 * 1024;
const num = v => { const n = Number(v); return Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : 0; };
const rect = r => { const x = num(r?.x), y = num(r?.y), w = Math.max(0.02, num(r?.w)), h = Math.max(0.02, num(r?.h)); return { x: Math.min(x, 1 - w), y: Math.min(y, 1 - h), w, h }; };
const text = (v, n) => String(v ?? '').replace(/[\u0000-\u001f\u007f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);

export function cleanPresets(list) {
  if (!Array.isArray(list)) return [];
  const seen = new Set(), out = [];
  for (const p of list.slice(0, MAX_PRESETS)) {
    const name = text(p?.name, 40); if (!name || seen.has(name.toLowerCase())) continue; seen.add(name.toLowerCase());
    const sp = p?.spots || {}, between = (v, lo, hi, d) => { const n = Number(v); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d; };
    out.push({ name, layout: LAYOUTS.includes(p?.layout) ? p.layout : 'split', game: rect(p?.game), cam: rect(p?.cam), style: text(p?.style, 20), capY: num(p?.capY ?? 0.62), pluto: !!p?.pluto,
      spots: { hookX: between(sp.hookX, 0, 1, 0.5), hookY: between(sp.hookY, 0, 1, 0.11), hookSize: between(sp.hookSize, 50, 150, 84), plutoX: between(sp.plutoX, 0, 1, 0.86), plutoY: between(sp.plutoY, 0, 1, 0.9), plutoSize: between(sp.plutoSize, 4, 20, 9) } });
  }
  return out;
}
export async function getPresets(db) {
  try { return cleanPresets(JSON.parse((await db.prepare('SELECT value FROM site_settings WHERE key = ?').bind(KEY).first())?.value || '[]')); } catch { return []; }
}
export async function savePresets(db, list) {
  const clean = cleanPresets(list);
  await db.prepare('INSERT INTO site_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').bind(KEY, JSON.stringify(clean)).run();
  return clean;
}

// A WAV file (16 kHz mono, made in the browser from the trimmed clip) -> [{ w, s, e }] words with times in seconds
export async function transcribe(env, bytes) {
  if (!env.AI || typeof env.AI.run !== 'function') return { error: 'Captions need Workers AI switched on for the site (see the note on the Studio page).' };
  if (!bytes?.length) return { error: 'No audio to caption.' };
  if (bytes.length > MAX_WAV) return { error: 'That part is too long to caption in one go. Trim it to under 5 minutes.' };
  const ascii = (i, s) => [...s].every((c, k) => bytes[i + k] === c.charCodeAt(0));
  if (!(ascii(0, 'RIFF') && ascii(8, 'WAVE'))) return { error: 'The audio couldn’t be read. Try again.' };
  let out;
  try { out = await env.AI.run('@cf/openai/whisper', { audio: [...bytes] }); }
  catch (e) { return { error: /limit|quota|429|neuron/i.test(String(e?.message || e)) ? 'Today’s free AI allowance is used up. It resets every evening (7 p.m. Eastern in winter, 8 p.m. in summer).' : 'The caption service didn’t answer. Try again in a minute.' }; }
  const words = (Array.isArray(out?.words) ? out.words : []).slice(0, 4000).map(x => ({ w: text(x?.word, 40), s: Math.max(0, Number(x?.start) || 0), e: Math.max(0, Number(x?.end) || 0) })).filter(x => x.w);
  return { words, text: text(out?.text, 20000) };
}

// Hook title ideas from the clip's words. Returns up to 3 short, family-friendly lines.
export async function hookIdeas(env, transcript, game) {
  if (!env.AI || typeof env.AI.run !== 'function') return { error: 'Hook ideas need Workers AI switched on for the site.' };
  const words = text(transcript, 3000); if (words.length < 8) return { error: 'Make captions first, so there’s something to work from.' };
  const prompt = [
    { role: 'system', content: 'You write hook titles for short vertical gaming clips from a Twitch streamer called Dismeigh. Rules: each title is 2 to 7 words, punchy, curiosity-driven, family friendly (no swearing, nothing sexual or violent toward real people), no hashtags, no emojis, no quotation marks. Reply with exactly 3 titles, one per line, nothing else.' },
    { role: 'user', content: `${game ? `Game: ${text(game, 60)}\n` : ''}What was said in the clip:\n${words}` },
  ];
  let out;
  try { out = await env.AI.run('@cf/meta/llama-3.1-8b-instruct', { messages: prompt, max_tokens: 80, temperature: 0.8 }); }
  catch (e) { return { error: /limit|quota|429|neuron/i.test(String(e?.message || e)) ? 'Today’s free AI allowance is used up. It resets every evening (7 p.m. Eastern in winter, 8 p.m. in summer).' : 'The AI didn’t answer. Try again in a minute.' }; }
  const ideas = String(out?.response || '').split(/\n+/).map(l => text(l.replace(/^\s*(\d+[.)]|[-*•])\s*/, '').replace(/^["“”']+|["“”']+$/g, ''), 60)).filter(l => l && l.split(' ').length <= 9).slice(0, 3);
  return ideas.length ? { ideas } : { error: 'No ideas came back. Try again.' };
}
