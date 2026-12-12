// Key ages (dashboard, Security tab): how long each secret in Cloudflare has been in place, so old ones get changed.
// The site can't read when a secret was set, so it keeps a tiny fingerprint of each one (the first 4 hex characters of
// a SHA-256 hash: 16 bits, far too little to guess a key or password from) and notes the day the fingerprint first
// changes. Secrets themselves are never stored, shown or logged.
const KEY = 'secrets:age';
const DAY = 86400000;
const dayOf = (t = Date.now()) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(t);
// every: days before it's due (0 = no schedule). where: where to make a new one.
export const SECRETS = [
  { name: 'DASHBOARD_PASSWORD', label: 'Dashboard password', every: 0, why: 'No schedule needed while you use passkeys or the 6-digit code. Change it right away if it might have leaked (it signs everyone out and removes passkeys).', where: 'Make a long new one in your password manager, then put it in Cloudflare.' },
  { name: 'KOFI_VERIFICATION_TOKEN', label: 'Ko-fi webhook token', every: 365, why: 'Proves Ko-fi payment alerts are really from Ko-fi.', where: 'Ko-fi: Settings, API, then Reset the verification token.' },
  { name: 'TWITCH_CLIENT_SECRET', label: 'Twitch app secret', every: 365, why: 'Lets the site ask Twitch about your stream.', where: 'dev.twitch.tv: Your Console, Applications, your app, New Secret.' },
  { name: 'PAGESPEED_KEY', label: 'Google PageSpeed key', every: 365, why: 'Runs the free website check-ups.', where: 'Google Cloud console: APIs & Services, Credentials. Also limit the key to the PageSpeed API there.' },
  { name: 'CLIENT_DATA_KEY', label: 'Client data encryption key', every: 730, why: 'Encrypts client names, contact details and notes in the database. Keep a copy somewhere safe: without it, encrypted records can\u2019t be read.', where: 'Dashboard, Security, Client data encryption: Make a new key. Put the current one in CLIENT_DATA_KEY_OLD and the new one in CLIENT_DATA_KEY, tap Encrypt existing records, then remove the old one.' },
  { name: 'DISCORD_WEBHOOK_URL', label: 'Discord webhook (automations)', every: 365, why: 'Lets automations post in one Discord channel. Anyone with it could post there as the webhook.', where: 'Discord: Server settings, Integrations, Webhooks, your webhook, Delete it and make a new one, then Copy Webhook URL.' },
  { name: 'BACKUP_EXPORT_TOKEN', label: 'Off-site backup token', every: 365, why: 'Lets the weekly GitHub job download your backup. Anyone with it could download one too.', where: 'Make a new long random one, then put it in both Cloudflare and GitHub (Actions secrets).' },
  { name: 'CALENDAR_FEED_URL', label: 'Private calendar link', every: 365, why: 'Anyone with this link can read your calendar.', where: 'Calendar.online: make a new private feed link and turn the old one off.' },
];
const fp = async (name, value) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`dismeigh-key-age|${name}|${value}`)))].slice(0, 2).map(b => b.toString(16).padStart(2, '0')).join('');
async function read(db) { try { const v = JSON.parse((await db.prepare('SELECT value FROM site_settings WHERE key = ?').bind(KEY).first())?.value || '{}'); return v && typeof v === 'object' ? v : {}; } catch { return {}; } }
const save = (db, v) => db.prepare('INSERT INTO site_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').bind(KEY, JSON.stringify(v)).run();

// Each secret: set or not, since when (known: the site saw it change; otherwise "at least since" the first check)
export async function keyAges(env, now = Date.now()) {
  const db = env.ARCADE, seen = await read(db), today = dayOf(now);
  let changed = false;
  const list = [];
  for (const s of SECRETS) {
    const v = env[s.name], set = typeof v === 'string' && v.length > 0;
    let rec = seen[s.name];
    if (set) {
      const f = await fp(s.name, v);
      if (!rec || !rec.fp) { rec = { fp: f, since: today, known: false }; changed = true; }
      else if (rec.fp !== f) { rec = { fp: f, since: today, known: true }; changed = true; }  // a new secret: the clock restarts
      seen[s.name] = rec;
    }
    const age = set ? Math.max(0, Math.round((Date.parse(`${today}T12:00:00Z`) - Date.parse(`${rec.since}T12:00:00Z`)) / DAY)) : null;
    const due = set && s.every ? new Date(Date.parse(`${rec.since}T12:00:00Z`) + s.every * DAY).toISOString().slice(0, 10) : null;
    list.push({ name: s.name, label: s.label, why: s.why, where: s.where, every: s.every, set, since: set ? rec.since : null, known: set ? !!rec.known : false, age, due, overdue: !!(due && due <= today) });
  }
  if (changed) await save(db, seen);
  return { keys: list, overdue: list.filter(k => k.overdue).length };
}
// "I changed it" (for a secret changed before the site started tracking): restart its clock today
export async function markChanged(env, name, now = Date.now()) {
  const s = SECRETS.find(x => x.name === name), v = s && env[name];
  if (!s || typeof v !== 'string' || !v) return { error: 'That key isn’t set in Cloudflare.' };
  const seen = await read(env.ARCADE);
  seen[name] = { fp: await fp(name, v), since: dayOf(now), known: true };
  await save(env.ARCADE, seen);
  return { ok: true };
}
