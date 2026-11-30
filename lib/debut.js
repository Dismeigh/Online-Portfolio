// VTuber debut kit. One setting (site:debut). The /debut/ page stays hidden (404) until it's switched on.
// Before the reveal, the public only gets the date and title: the model image, credits and VOD are held back on the
// server, so nothing can be spoiled by viewing the page source. The reveal happens at the debut time, or right away
// if Dismeigh presses "Reveal now".
const line = (v, max) => String(v ?? '').replace(/[\u0000-\u001f\u007f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
const httpsUrl = v => { try { const u = new URL(String(v || '').trim()); return u.protocol === 'https:' ? u.toString().slice(0, 300) : ''; } catch { return ''; } };
const image = v => { v = String(v || '').trim(); return /^\/[a-z0-9/_.-]{1,120}\.(png|jpe?g|webp|gif)$/i.test(v) ? v : httpsUrl(v); };
const getS = async (db, k) => (await db.prepare('SELECT value FROM site_settings WHERE key = ?').bind(k).first())?.value ?? null;
const putS = (db, k, v) => db.prepare('INSERT INTO site_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').bind(k, v).run();
const tables = db => db.prepare('CREATE TABLE IF NOT EXISTS site_settings (key TEXT PRIMARY KEY, value TEXT NOT NULL)').run();
export const DEBUT_DEFAULT = { on: false, at: 0, title: 'The debut', tagline: '', revealNow: false, image: '', imageAlt: '', credits: [], vod: '' };
export function cleanDebut(b) {
  const at = Number(b?.at);
  return {
    on: b?.on === true, at: at > 0 && at < Date.now() + 400 * 86400000 ? Math.round(at) : 0,
    title: line(b?.title, 60) || 'The debut', tagline: line(b?.tagline, 160), revealNow: b?.revealNow === true,
    image: image(b?.image), imageAlt: line(b?.imageAlt, 160), vod: httpsUrl(b?.vod),
    credits: (Array.isArray(b?.credits) ? b.credits : []).slice(0, 8).map(c => ({ role: line(c?.role, 40), name: line(c?.name, 60), url: httpsUrl(c?.url) })).filter(c => c.name)
  };
}
export async function debutSettings(db) {
  await tables(db);
  try { return { ...DEBUT_DEFAULT, ...cleanDebut(JSON.parse(await getS(db, 'site:debut') || '{}')) }; } catch { return { ...DEBUT_DEFAULT }; }
}
export async function saveDebut(db, b) { await tables(db); const v = cleanDebut(b); await putS(db, 'site:debut', JSON.stringify(v)); return v; }
export const isRevealed = (d, now = Date.now()) => d.revealNow || (d.at > 0 && now >= d.at);
// What the public page gets
export function publicDebut(d, now = Date.now()) {
  if (!d.on) return null;
  const revealed = isRevealed(d, now);
  const out = { at: d.at, title: d.title, tagline: d.tagline, revealed, now };
  if (revealed) Object.assign(out, { image: d.image, imageAlt: d.imageAlt, credits: d.credits, vod: d.vod });
  return out;
}
export async function debutOn(db) { try { return (await debutSettings(db)).on; } catch { return false; } }
