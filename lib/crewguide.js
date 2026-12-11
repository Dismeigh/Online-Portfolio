// Crew TV guide: the next 7 days of Dismeigh's streams and the Crew's, together. Friends' streams come from their Twitch
// schedules (needs TWITCH_CLIENT_ID + TWITCH_CLIENT_SECRET; public schedule info only) or, for friends who don't keep one,
// the "usual nights" Dismeigh sets in the dashboard (crew:usual). Twitch answers are cached for an hour (crew:guide).
import { hasHelix } from './twitch.js';
import { ownSchedule } from './streams.js';
const ET = 'America/New_York';
const get = async (db, k) => (await db.prepare('SELECT value FROM site_settings WHERE key = ?').bind(k).first())?.value ?? null;
const put = (db, k, v) => db.prepare('INSERT INTO site_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').bind(k, v).run();
const json = (v, d) => { try { return JSON.parse(v) ?? d; } catch { return d; } };
const clip = (s, n) => String(s ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
const LOGIN = /^[a-z0-9_]{3,25}$/;
const DAYS = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
const WEEK = 7 * 86400000;

async function crewList(env, origin) {
  const { readContent } = await import('./content.js');
  const d = await readContent(env, 'crew', origin || 'https://www.denizen-dismeigh.com').catch(() => ({ crew: [] }));
  return (Array.isArray(d?.crew) ? d.crew : []).map(f => ({ name: clip(f?.name, 40), login: String(f?.twitch || '').toLowerCase().trim() })).filter(f => f.name && LOGIN.test(f.login));
}

// Eastern wall-clock date + time -> moment
const etMs = (date, time) => {
  const guess = Date.parse(`${date}T${time}:00Z`);
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: ET, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' }).formatToParts(new Date(guess)).map(x => [x.type, x.value]));
  return guess - (Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute) - guess);
};
const etDay = t => new Intl.DateTimeFormat('en-CA', { timeZone: ET }).format(t);

let tok = { v: '', exp: 0 };
async function token(env) {
  if (tok.v && Date.now() < tok.exp) return tok.v;
  const r = await fetch('https://id.twitch.tv/oauth2/token', { method: 'POST', body: new URLSearchParams({ client_id: env.TWITCH_CLIENT_ID, client_secret: env.TWITCH_CLIENT_SECRET, grant_type: 'client_credentials' }), signal: AbortSignal.timeout(6000) });
  const j = await r.json(); if (!j.access_token) throw new Error('no token');
  tok = { v: j.access_token, exp: Date.now() + Math.max(60, (j.expires_in || 3600) - 300) * 1000 }; return tok.v;
}
async function helix(env, path) {
  const r = await fetch(`https://api.twitch.tv/helix/${path}`, { headers: { 'Client-Id': env.TWITCH_CLIENT_ID, Authorization: `Bearer ${await token(env)}` }, signal: AbortSignal.timeout(6000) });
  if (r.status === 404) return { data: null };  // no schedule set up
  if (!r.ok) throw new Error(`Twitch answered ${r.status}`);
  return r.json();
}
// Friends' Twitch schedules for the next week, cached an hour
async function twitchSchedules(env, crew, now) {
  if (!hasHelix(env) || !crew.length) return { list: [], ok: false };
  const db = env.ARCADE, cached = json(await get(db, 'crew:guide'), null);
  const key = crew.map(f => f.login).sort().join(',');
  if (cached && cached.key === key && now - cached.at < 3600000) return { list: cached.list, ok: true };
  const list = [];
  try {
    const users = (await helix(env, `users?${crew.map(f => `login=${encodeURIComponent(f.login)}`).join('&')}`)).data || [];
    await Promise.all(users.map(async u => {
      try {
        const s = (await helix(env, `schedule?broadcaster_id=${encodeURIComponent(u.id)}&first=20`)).data;
        for (const seg of s?.segments || []) {
          const start = Date.parse(seg.start_time); if (!Number.isFinite(start) || start > now + WEEK || start < now - 6 * 3600000 || seg.canceled_until) continue;
          const end = Date.parse(seg.end_time);
          list.push({ login: String(u.login).toLowerCase(), start: new Date(start).toISOString(), end: Number.isFinite(end) ? new Date(end).toISOString() : null, title: clip(seg.title, 100), game: clip(seg.category?.name, 60), source: 'twitch' });
        }
      } catch {}
    }));
    await put(db, 'crew:guide', JSON.stringify({ key, at: now, list }));
    return { list, ok: true };
  } catch { return { list: cached?.key === key ? cached.list : [], ok: false }; }
}

export async function usualNights(db) {
  const v = json(await get(db, 'crew:usual'), {});
  return v && typeof v === 'object' ? v : {};
}
export async function setUsual(db, b) {
  const login = String(b?.login || '').toLowerCase();
  if (!LOGIN.test(login)) return { error: 'Unknown friend.' };
  const all = await usualNights(db);
  const days = (Array.isArray(b.days) ? b.days : []).filter(d => DAYS.includes(d));
  if (!days.length) delete all[login];
  else {
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(String(b.time || ''))) return { error: 'Pick a start time.' };
    all[login] = { days: [...new Set(days)], time: b.time, minutes: Math.min(600, Math.max(30, Math.round(Number(b.minutes)) || 180)), note: clip(b.note, 60) };
  }
  await put(db, 'crew:usual', JSON.stringify(all));
  return { ok: true };
}

export async function crewGuide(env, now = Date.now(), origin) {
  const db = env.ARCADE, crew = await crewList(env, origin), byLogin = new Map(crew.map(f => [f.login, f]));
  const tw = await twitchSchedules(env, crew, now), usual = await usualNights(db);
  const items = [];
  try { for (const e of (await ownSchedule(env, { now }))?.upcoming || []) if (Date.parse(e.start) < now + WEEK) items.push({ who: 'Dismeigh', me: true, start: e.start, end: e.end || null, title: e.title, game: '', url: 'https://twitch.tv/dismeigh', source: 'mine' }); } catch {}
  const fromTwitch = new Set();
  for (const s of tw.list) { const f = byLogin.get(s.login); if (!f) continue; fromTwitch.add(s.login); items.push({ who: f.name, start: s.start, end: s.end, title: s.title, game: s.game, url: `https://twitch.tv/${s.login}`, source: 'twitch' }); }
  // Usual nights only for friends whose Twitch schedule gave nothing
  for (const [login, u] of Object.entries(usual)) {
    const f = byLogin.get(login); if (!f || fromTwitch.has(login)) continue;
    for (let i = 0; i < 8; i++) {
      const d = etDay(now + i * 86400000); if (!u.days.includes(DAYS[new Date(`${d}T12:00:00Z`).getUTCDay()])) continue;
      const start = etMs(d, u.time), end = start + u.minutes * 60000;
      if (end < now || start > now + WEEK) continue;
      items.push({ who: f.name, start: new Date(start).toISOString(), end: new Date(end).toISOString(), title: u.note || '', game: '', url: `https://twitch.tv/${login}`, source: 'usual' });
    }
  }
  items.sort((a, b) => a.start.localeCompare(b.start));
  return { items: items.slice(0, 80), crew: crew.length, twitch: tw.ok };
}
