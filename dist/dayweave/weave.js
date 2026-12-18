// DayWeave — app shell (Phase 1): sign in, join by invite, onboarding, navigation, profile, appearance, household,
// security (password, Face ID passkeys, signed-in devices). No inline event handlers: every control carries
// data-act="name" and is handled by the delegated listeners at the bottom (the page's CSP forbids inline handlers).
'use strict';
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const b64u = buf => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64u = s => { s = String(s).replace(/-/g, '+').replace(/_/g, '/'); const bin = atob(s + '='.repeat((4 - s.length % 4) % 4)); return Uint8Array.from(bin, c => c.charCodeAt(0)); };
let ME = null, PARTNER = null, HH = null, VIEW = 'home', DAY = 0, CALM = 0, ACT = {};

// ---------- icons (outline, 24px grid) ----------
const P = {
  home: '<path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
  calendar: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
  plus: '<path d="M12 5v14M5 12h14"/>', list: '<path d="M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01"/>',
  users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/>',
  heart: '<path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/>',
  utensils: '<path d="M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2M7 2v20M21 15V2a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3Zm0 0v7"/>',
  cart: '<circle cx="8" cy="21" r="1"/><circle cx="19" cy="21" r="1"/><path d="M2 2h2l2.7 12.4a2 2 0 0 0 2 1.6h9.8a2 2 0 0 0 1.9-1.6L22 7H5.1"/>',
  paw: '<circle cx="11" cy="4" r="2"/><circle cx="18" cy="8" r="2"/><circle cx="20" cy="16" r="2"/><path d="M9 10a5 5 0 0 1 5 5v3.5a3.5 3.5 0 0 1-6.84 1.05Q6.52 17.48 4.46 16.84A3.5 3.5 0 0 1 5.5 10Z"/>',
  timer: '<path d="M10 2h4M12 14l3-3"/><circle cx="12" cy="14" r="8"/>',
  check: '<path d="M9 11l3 3L22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/>',
  gift: '<rect x="3" y="8" width="18" height="4" rx="1"/><path d="M12 8v13M19 12v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7M7.5 8a2.5 2.5 0 0 1 0-5C10 3 12 8 12 8s2-5 4.5-5a2.5 2.5 0 0 1 0 5"/>',
  lock: '<rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
  images: '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.09-3.09a2 2 0 0 0-2.82 0L6 21"/>',
  car: '<path d="M19 17h2c.6 0 1-.4 1-1v-3c0-.9-.7-1.7-1.5-1.9C18.7 10.6 16 10 16 10s-1.3-1.4-2.2-2.3c-.5-.4-1.1-.7-1.8-.7H5c-.6 0-1.1.4-1.4.9l-1.4 2.9A3.7 3.7 0 0 0 2 12v4c0 .6.4 1 1 1h2"/><circle cx="7" cy="17" r="2"/><path d="M9 17h6"/><circle cx="17" cy="17" r="2"/>',
  plane: '<path d="M17.8 19.2 16 11l3.5-3.5C21 6 21.5 4 21 3c-1-.5-3 0-4.5 1.5L13 8 4.8 6.2c-.5-.1-.9.1-1.1.5l-.3.5c-.2.5-.1 1 .3 1.3L9 12l-2 3H4l-1 1 3 2 2 3 1-1v-3l3-2 3.5 5.3c.3.4.8.5 1.3.3l.5-.2c.4-.3.6-.7.5-1.2z"/>',
  briefcase: '<rect x="2" y="7" width="20" height="14" rx="2"/><path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/>',
  shield: '<path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/>',
  palette: '<circle cx="13.5" cy="6.5" r=".5"/><circle cx="17.5" cy="10.5" r=".5"/><circle cx="8.5" cy="7.5" r=".5"/><circle cx="6.5" cy="12.5" r=".5"/><path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.93 0 1.65-.75 1.65-1.69 0-.44-.18-.84-.44-1.13-.29-.29-.44-.65-.44-1.13a1.64 1.64 0 0 1 1.67-1.67h2c3.05 0 5.55-2.5 5.55-5.55C21.96 6.01 17.46 2 12 2z"/>',
  user: '<circle cx="12" cy="8" r="5"/><path d="M20 21a8 8 0 0 0-16 0"/>',
  logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>',
  download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3"/>',
  note: '<path d="M15.5 3H5a2 2 0 0 0-2 2v14c0 1.1.9 2 2 2h14a2 2 0 0 0 2-2V8.5L15.5 3Z"/><path d="M15 3v6h6"/>',
  sparkles: '<path d="M12 3l1.9 5.8L20 11l-6.1 2.2L12 19l-1.9-5.8L4 11l6.1-2.2z"/>',
  chev: '<path d="m9 18 6-6-6-6"/>', key: '<circle cx="7.5" cy="15.5" r="5.5"/><path d="m21 2-9.6 9.6M15.5 7.5l3 3L22 7l-3-3"/>',
  home2: '<path d="M3 9.5 12 4l9 5.5M5 10v10h14V10"/>', box: '<path d="M21 8 12 3 3 8v8l9 5 9-5z"/><path d="m3 8 9 5 9-5M12 13v8"/>',
};
const ico = (n, cls = 'ico') => `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true">${P[n] || ''}</svg>`;
const LOGO = `<svg viewBox="0 0 100 100" aria-hidden="true"><defs><linearGradient id="lgA" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#6E91BE"/><stop offset="1" stop-color="#C9D6E8"/></linearGradient><linearGradient id="lgB" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#B8A5D9"/><stop offset="1" stop-color="#E8E0F6"/></linearGradient><clipPath id="lgW"><rect x="0" y="0" width="56" height="48"/></clipPath></defs>
<path d="M43 84C23 68 10 55 10 39c0-11 8-19 18-19 7 0 12 4 15 9 3-5 8-9 15-9 10 0 18 8 18 19 0 16-13 29-33 45z" fill="none" stroke="url(#lgA)" stroke-width="7" stroke-linejoin="round"/>
<path d="M57 84C37 68 24 55 24 39c0-11 8-19 18-19 7 0 12 4 15 9 3-5 8-9 15-9 10 0 18 8 18 19 0 16-13 29-33 45z" fill="none" stroke="url(#lgB)" stroke-width="7" stroke-linejoin="round"/>
<path d="M43 84C23 68 10 55 10 39c0-11 8-19 18-19 7 0 12 4 15 9 3-5 8-9 15-9 10 0 18 8 18 19" fill="none" stroke="url(#lgA)" stroke-width="7" stroke-linejoin="round" clip-path="url(#lgW)"/></svg>`;

// ---------- helpers ----------
async function api(path, body) {
  const r = await fetch('/api/dw/' + path, { method: body ? 'POST' : 'GET', credentials: 'same-origin', headers: body ? { 'Content-Type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined });
  let j = {}; try { j = await r.json(); } catch {}
  if (r.status === 401 && j.signedOut && ME) { ME = null; showGate('signin'); throw new Error('You were signed out.'); }
  if (!r.ok) throw Object.assign(new Error(j.error || 'Something went wrong. Try again.'), { status: r.status });
  return j;
}
function toast(t) { const el = $('#toast'); el.textContent = t; el.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => el.classList.remove('on'), 2400); }
const TZ = () => (HH && HH.timezone) || Intl.DateTimeFormat().resolvedOptions().timeZone;
const dayParts = (d = new Date()) => { const f = new Intl.DateTimeFormat('en-CA', { timeZone: TZ(), year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hour12: false }).formatToParts(d); const g = t => f.find(x => x.type === t).value; return { iso: `${g('year')}-${g('month')}-${g('day')}`, hour: Number(g('hour')) % 24 }; };
const isoAdd = (iso, n) => { const d = new Date(iso + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const longDate = iso => new Date(iso + 'T12:00:00Z').toLocaleDateString(undefined, { timeZone: 'UTC', weekday: 'long', month: 'long', day: 'numeric' });
const shortDay = iso => new Date(iso + 'T12:00:00Z').toLocaleDateString(undefined, { timeZone: 'UTC', weekday: 'long' });
function applyLook(prefs) {
  const p = prefs || (ME && ME.prefs) || {}; const h = document.documentElement;
  h.dataset.theme = p.theme || 'slate';
  const mode = p.mode === 'auto' ? (matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark') : (p.mode || 'dark');
  h.dataset.mode = mode; h.classList.toggle('calm', !!p.reduceMotion);
  const m = document.querySelector('meta[name=theme-color]'); if (m) m.content = getComputedStyle(h).getPropertyValue('--bg').trim() || '#0F1B2D';
}
matchMedia('(prefers-color-scheme: light)').addEventListener?.('change', () => applyLook());

// ---------- sheets ----------
let lockY = null;
function openSheet(html) {
  $('#sheetBody').innerHTML = html; $('#scrim').classList.add('on'); const s = $('#sheet'); s.classList.add('on'); s.style.transform = ''; s.scrollTop = 0;
  if (lockY === null) { lockY = scrollY; Object.assign(document.body.style, { position: 'fixed', top: -lockY + 'px', left: '0', right: '0' }); }
  setTimeout(() => { const f = s.querySelector('h2'); if (f) { f.id = 'sheetTitle'; } }, 0);
}
function closeSheet() {
  $('#scrim').classList.remove('on'); $('#sheet').classList.remove('on');
  if (lockY !== null) { Object.assign(document.body.style, { position: '', top: '', left: '', right: '' }); scrollTo(0, lockY); lockY = null; }
}
// swipe the bar down to close
(() => { const bar = () => $('#sheetBar'); let y0 = null, dy = 0;
  document.addEventListener('touchstart', e => { if (!e.target.closest('#sheetBar') || e.target.closest('.x')) return; y0 = e.touches[0].clientY; dy = 0; $('#sheet').style.transition = 'none'; }, { passive: true });
  document.addEventListener('touchmove', e => { if (y0 === null) return; dy = Math.max(0, e.touches[0].clientY - y0); $('#sheet').style.transform = `translateY(${dy}px)`; }, { passive: true });
  document.addEventListener('touchend', () => { if (y0 === null) return; y0 = null; $('#sheet').style.transition = ''; if (dy > 90) closeSheet(); else $('#sheet').style.transform = ''; }, { passive: true });
  void bar; })();

// ---------- signed out ----------
let LINK = null;  // { kind: 'invite'|'reset', token }
function readLink() {
  const m = location.hash.match(/^#(invite|reset)=([A-Za-z0-9_-]{30,60})$/);
  if (m) { LINK = { kind: m[1], token: m[2] }; history.replaceState(null, '', location.pathname); }  // keep the token out of history
}
function showGate(which) {
  document.body.classList.add('gated'); $('#dock').hidden = true; closeSheet();
  const head = `<img class="logo" src="/dayweave/icons/icon-192.png" alt=""><h1>DayWeave</h1><p class="tagline">Your days, connected.</p>`;
  let html = '';
  if (which === 'join') html = `${head}<form data-act="join" class="glass card"><h2 style="font-size:20px;margin-bottom:6px">Welcome in</h2><p class="dim small" style="margin:0 0 14px">You were invited to DayWeave. Make your account.</p>
    <div class="field"><label for="jn">Your name</label><input id="jn" autocomplete="given-name" maxlength="40" required></div>
    <div class="field"><label for="je">Email (to sign in)</label><input id="je" type="email" autocomplete="username" required></div>
    <div class="field"><label for="jp">Password (10+ characters)</label><input id="jp" type="password" autocomplete="new-password" minlength="10" required></div>
    <div class="field"><label for="jp2">Password again</label><input id="jp2" type="password" autocomplete="new-password" minlength="10" required></div>
    <p class="msg" id="gmsg" role="alert"></p><button class="btn">Create my account</button></form>`;
  else if (which === 'reset') html = `${head}<form data-act="reset" class="glass card"><h2 style="font-size:20px;margin-bottom:14px">Set a new password</h2>
    <div class="field"><label for="rp">New password (10+ characters)</label><input id="rp" type="password" autocomplete="new-password" minlength="10" required></div>
    <div class="field"><label for="rp2">Again</label><input id="rp2" type="password" autocomplete="new-password" minlength="10" required></div>
    <p class="msg" id="gmsg" role="alert"></p><button class="btn">Save and sign in</button><p class="dim tiny" style="margin:12px 2px 0">This signs you out on every other device.</p></form>`;
  else if (which === 'dead') html = `${head}<div class="glass card"><h2 style="font-size:20px">That link didn’t work</h2><p class="dim">It may have expired or already been used. Ask for a new one.</p><button class="btn ghost" data-act="gate" data-arg="signin">Sign in instead</button></div>`;
  else html = `${head}<form data-act="signin" class="glass card">
    <div class="field"><label for="se">Email</label><input id="se" type="email" autocomplete="username webauthn" required></div>
    <div class="field"><label for="sp">Password</label><input id="sp" type="password" autocomplete="current-password" required></div>
    <p class="msg" id="gmsg" role="alert"></p><button class="btn">Sign in</button>
    ${window.PublicKeyCredential ? `<button type="button" class="btn ghost" style="margin-top:10px" data-act="passkeySignin">Sign in with Face ID</button>` : ''}</form>
    <p class="dim tiny" style="text-align:center;margin-top:16px">Private and invite-only. Forgot your password? Ask for a reset link.</p>`;
  $('#root').innerHTML = `<div class="gate fade">${html}</div>`;
}
const gmsg = (t, ok) => { const m = $('#gmsg'); if (m) { m.textContent = t; m.classList.toggle('ok', !!ok); } };
ACT.gate = (el) => showGate(el.dataset.arg);
ACT.signin = async (el, e) => { e.preventDefault(); const b = el.querySelector('button'); b.disabled = true; gmsg('');
  try { await api('signin', { email: $('#se').value, password: $('#sp').value }); await boot(); } catch (x) { gmsg(x.message); } finally { b.disabled = false; } };
ACT.join = async (el, e) => { e.preventDefault(); if ($('#jp').value !== $('#jp2').value) return gmsg('The passwords don’t match.'); const b = el.querySelector('button'); b.disabled = true; gmsg('');
  try { await api('join', { token: LINK.token, name: $('#jn').value, email: $('#je').value, password: $('#jp').value }); LINK = null; await boot(); } catch (x) { gmsg(x.message); } finally { b.disabled = false; } };
ACT.reset = async (el, e) => { e.preventDefault(); if ($('#rp').value !== $('#rp2').value) return gmsg('The passwords don’t match.'); const b = el.querySelector('button'); b.disabled = true;
  try { await api('reset', { token: LINK.token, password: $('#rp').value }); LINK = null; await boot(); toast('Password saved'); } catch (x) { gmsg(x.message); } finally { b.disabled = false; } };
ACT.passkeySignin = async () => {
  try {
    const o = await api('passkey-options', {});
    const c = await navigator.credentials.get({ publicKey: { challenge: unb64u(o.challenge), rpId: o.rpId, timeout: o.timeout, userVerification: 'required' } });
    await api('passkey-signin', { id: b64u(c.rawId), clientDataJSON: b64u(c.response.clientDataJSON), authenticatorData: b64u(c.response.authenticatorData), signature: b64u(c.response.signature) });
    await boot();
  } catch (x) { gmsg(x && x.name === 'NotAllowedError' ? 'Face ID was cancelled.' : (x.message || 'That didn’t work.')); }
};

// ---------- boot ----------
async function boot() {
  readLink();
  if (LINK) {
    try { await api('check', { token: LINK.token, kind: LINK.kind === 'reset' ? 'reset' : 'join' }); showGate(LINK.kind === 'reset' ? 'reset' : 'join'); }
    catch { LINK = null; showGate('dead'); }
    return;
  }
  let d; try { d = await api('me'); } catch (x) { if (x.status === 401) return showGate('signin'); $('#root').innerHTML = `<div class="gate"><div class="glass card"><h2>Can’t reach DayWeave</h2><p class="dim">${esc(x.message)}</p><button class="btn" data-act="retry">Try again</button></div></div>`; return; }
  ME = d.me; PARTNER = d.partner; HH = d.household; applyLook();
  document.body.classList.remove('gated');
  if (!ME.prefs.onboarded) return onboarding(1);
  $('#dock').hidden = false; drawDock(); show(VIEW);
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('/dayweave/sw.js', { scope: '/dayweave/' }).catch(() => {});
}
ACT.retry = () => boot();

// ---------- onboarding ----------
const WORK_COLORS = ['#5F7FA6', '#B8A5D9', '#4F8E8B', '#C98B91', '#E0A458', '#7FB2E5', '#8FBF7F', '#D98BB8'];
let OB = {};
function swatches(cur, act) { return `<div class="swatches" role="radiogroup">${WORK_COLORS.map(c => `<button type="button" class="swatch ${c.toUpperCase() === String(cur).toUpperCase() ? 'on' : ''}" style="background:${c}" role="radio" aria-checked="${c.toUpperCase() === String(cur).toUpperCase()}" aria-label="Color ${c}" data-act="${act}" data-arg="${c}"></button>`).join('')}</div>
  <div class="row"><input type="color" value="${esc(cur)}" data-act="${act}Pick" aria-label="Custom color" style="width:60px;height:46px;padding:4px"><input id="hexIn" value="${esc(cur)}" maxlength="7" aria-label="Color as HEX" data-act="${act}Hex" style="font-family:ui-monospace,monospace"></div>`; }
function onboarding(step) {
  OB = OB.step ? OB : { name: ME.name, workColor: ME.prefs.workColor || '#5F7FA6', theme: ME.prefs.theme || 'slate', mode: ME.prefs.mode || 'dark' };
  OB.step = step; document.body.classList.add('gated'); $('#dock').hidden = true;
  const dots = `<div class="row" style="justify-content:center;gap:6px;margin-bottom:18px">${[1, 2, 3, 4].map(i => `<span class="dot" style="background:${i <= step ? 'var(--accent)' : 'var(--surface2)'}"></span>`).join('')}</div>`;
  let body = '';
  if (step === 1) body = `<h1 style="font-size:26px">Hi ${esc(ME.name)} 👋</h1><p class="dim">Let’s set up your side of DayWeave. It takes a minute.</p>
    <div class="field"><label for="obN">What should DayWeave call you?</label><input id="obN" value="${esc(OB.name)}" maxlength="40"></div>
    <div class="field"><label>Your work schedule color</label><p class="dim tiny" style="margin:-2px 2px 4px">Your shifts will show in this color for both of you. Changing themes never changes it.</p>${swatches(OB.workColor, 'obColor')}</div>
    <button class="btn" data-act="obNext" data-arg="2">Next</button>`;
  else if (step === 2) body = `<h1 style="font-size:26px">Pick your look</h1><p class="dim">Just for you — your partner picks their own.</p>${themePicker(OB.theme, OB.mode, 'obTheme', 'obMode')}
    <div class="btns"><button class="btn ghost" data-act="obNext" data-arg="1">Back</button><button class="btn" data-act="obNext" data-arg="3">Next</button></div>`;
  else if (step === 3) body = `<h1 style="font-size:26px">Your household</h1><p class="dim">Shared by both of you. You can change it later in Us → Settings.</p>
    <div class="field"><label for="hhN">Household name (optional)</label><input id="hhN" value="${esc(HH.name)}" maxlength="60" placeholder="e.g. Our place"></div>
    <div class="field"><label for="hhA">Anniversary (optional)</label><input id="hhA" type="date" value="${esc(HH.anniversary)}" max="${dayParts().iso}"></div>
    <div class="field"><label for="hhZ">Time zone</label>${tzSelect(HH.timezone)}</div>
    <div class="btns"><button class="btn ghost" data-act="obNext" data-arg="2">Back</button><button class="btn" data-act="obNext" data-arg="4">Next</button></div>`;
  else body = `<h1 style="font-size:26px">Sign in faster</h1><p class="dim">Use Face ID instead of typing your password on this phone. You can do it later in Security.</p>
    ${window.PublicKeyCredential ? `<button class="btn" data-act="obPasskey">Use Face ID on this phone</button>` : `<p class="dim small">This browser doesn’t support passkeys.</p>`}
    <button class="btn ghost" style="margin-top:10px" data-act="obDone">${window.PublicKeyCredential ? 'Not now' : 'Finish'}</button>
    <p class="dim tiny" style="margin-top:16px">Tip: add DayWeave to your Home Screen — in Safari tap Share → Add to Home Screen.</p>`;
  $('#root').innerHTML = `<div class="gate fade">${dots}<div class="glass card">${body}</div></div>`;
}
function themePicker(theme, mode, actT, actM) {
  const T = [['slate', 'Modern Slate', ['#0F1B2D', '#5F7FA6', '#C9D6E8', '#B8A5D9']], ['woven', 'Woven Home', ['#2F3F46', '#4F8E8B', '#A8BBA3', '#C98B91']], ['evening', 'Soft Evening', ['#3A1438', '#7A5167', '#C8A197', '#F3D6D5']]];
  return `<div class="themes" role="radiogroup" aria-label="Theme">${T.map(([id, n, c]) => `<button type="button" class="theme glass ${id === theme ? 'on' : ''}" role="radio" aria-checked="${id === theme}" data-act="${actT}" data-arg="${id}"><div class="sw">${c.map(x => `<i style="background:${x}"></i>`).join('')}</div><div class="small" style="font-weight:700">${n}</div></button>`).join('')}</div>
  <div class="seg" role="radiogroup" aria-label="Appearance">${[['dark', 'Dark'], ['light', 'Light'], ['auto', 'Automatic']].map(([id, n]) => `<button type="button" class="${id === mode ? 'on' : ''}" role="radio" aria-checked="${id === mode}" data-act="${actM}" data-arg="${id}">${n}</button>`).join('')}</div>`;
}
function tzSelect(cur) {
  let zones = []; try { zones = Intl.supportedValuesOf('timeZone'); } catch { zones = ['America/New_York', 'America/Chicago', 'America/Denver', 'America/Los_Angeles']; }
  if (!zones.includes(cur)) zones.unshift(cur);
  return `<select id="hhZ">${zones.map(z => `<option ${z === cur ? 'selected' : ''}>${esc(z)}</option>`).join('')}</select>`;
}
const setColorUI = c => { document.querySelectorAll('.swatch').forEach(s => { const on = s.dataset.arg.toUpperCase() === c.toUpperCase(); s.classList.toggle('on', on); s.setAttribute('aria-checked', on); }); const h = $('#hexIn'); if (h && h.value.toUpperCase() !== c.toUpperCase()) h.value = c; };
ACT.obColor = el => { OB.workColor = el.dataset.arg; setColorUI(OB.workColor); };
ACT.obColorPick = el => { OB.workColor = el.value.toUpperCase(); setColorUI(OB.workColor); };
ACT.obColorHex = el => { if (/^#[0-9a-f]{6}$/i.test(el.value)) { OB.workColor = el.value.toUpperCase(); setColorUI(OB.workColor); } };
ACT.obTheme = el => { OB.theme = el.dataset.arg; applyLook({ ...ME.prefs, theme: OB.theme, mode: OB.mode }); onboarding(2); };
ACT.obMode = el => { OB.mode = el.dataset.arg; applyLook({ ...ME.prefs, theme: OB.theme, mode: OB.mode }); onboarding(2); };
ACT.obNext = async el => {
  const to = Number(el.dataset.arg);
  try {
    if (OB.step === 1 && to === 2) { OB.name = $('#obN').value.trim(); if (!OB.name) return toast('Add your name'); await api('profile', { name: OB.name, workColor: OB.workColor }); ME.name = OB.name; ME.prefs.workColor = OB.workColor; }
    if (OB.step === 2 && to === 3) { const r = await api('profile', { theme: OB.theme, mode: OB.mode }); ME.prefs = r.prefs; }
    if (OB.step === 3 && to === 4) { const r = await api('household', { name: $('#hhN').value, anniversary: $('#hhA').value, timezone: $('#hhZ').value }); HH = r.household; }
    onboarding(to);
  } catch (x) { toast(x.message); }
};
ACT.obPasskey = async () => { if (await addPasskey()) ACT.obDone(); };
ACT.obDone = async () => { try { const r = await api('profile', { onboarded: true }); ME.prefs = r.prefs; OB = {}; boot(); } catch (x) { toast(x.message); } };

// ---------- navigation ----------
const NAV = [['home', 'Home', 'home'], ['calendar', 'Calendar', 'calendar'], ['create', 'Create', 'plus'], ['lists', 'Lists', 'list'], ['us', 'Us', 'users']];
function drawDock() {
  $('#dock').innerHTML = NAV.map(([id, n, i]) => id === 'create'
    ? `<button type="button" class="create" data-act="create" aria-label="Create"><span class="plus">${ico('plus', '')}</span><span>${n}</span></button>`
    : `<button type="button" data-act="go" data-arg="${id}" ${VIEW === id ? 'aria-current="page"' : ''}>${ico(i, '')}<span>${n}</span></button>`).join('');
}
ACT.go = el => { show(el.dataset.arg); scrollTo(0, 0); };
function show(v) { VIEW = v; drawDock(); const f = { home: viewHome, calendar: viewCalendar, lists: viewLists, us: viewUs }[v] || viewHome; $('#root').innerHTML = `<div class="wrap fade">${f()}</div>`; }
const topBar = title => `<div class="top"><div class="brand">${LOGO}<span>${esc(title)}</span></div></div>`;

// ---------- Home: Daily Weave ----------
function scene(title, sub) {
  const h = dayParts().hour, night = h < 6 || h >= 19;
  const stars = night ? `<div class="stars">${[[12, 18], [30, 10], [52, 22], [70, 8], [84, 30], [44, 36]].map(([x, y]) => `<i style="left:${x}%;top:${y}%"></i>`).join('')}</div>` : '';
  return `<div class="scene">${stars}<div class="orb" aria-hidden="true"></div><h1>${esc(title)}</h1><p>${esc(sub)}</p>
  <svg class="hills" viewBox="0 0 400 120" preserveAspectRatio="none" aria-hidden="true"><path d="M0 70 70 30 140 75 230 20 310 65 400 35V120H0Z" fill="var(--hill1)" opacity=".75"/><path d="M0 95 90 60 190 100 300 62 400 90V120H0Z" fill="var(--hill2)"/></svg></div>`;
}
const ord = n => n + ((n % 100 >= 11 && n % 100 <= 13) ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' }[n % 10] || 'th'));
function greeting() { const h = dayParts().hour; return h < 5 ? 'Up late' : h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'; }
function annivInfo() {
  if (!HH || !HH.anniversary) return null;
  const today = dayParts().iso, [y, m, d] = HH.anniversary.split('-').map(Number), [ty] = today.split('-').map(Number);
  let next = `${ty}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`; if (next < today) next = `${ty + 1}-${next.slice(5)}`;
  const days = Math.round((Date.parse(next + 'T12:00:00Z') - Date.parse(today + 'T12:00:00Z')) / 864e5);
  const start = Date.parse(HH.anniversary + 'T12:00:00Z'), now = Date.parse(today + 'T12:00:00Z');
  let months = (ty - y) * 12 + (Number(today.slice(5, 7)) - m); if (Number(today.slice(8)) < d) months--;
  const yrs = Math.floor(months / 12), mo = months % 12, total = Math.round((now - start) / 864e5);
  const together = yrs ? `${yrs} year${yrs > 1 ? 's' : ''}${mo ? `, ${mo} month${mo > 1 ? 's' : ''}` : ''}` : months > 0 ? `${months} month${months > 1 ? 's' : ''}` : `${total} day${total === 1 ? '' : 's'}`;
  return { days, next, together, nth: ty + (next.slice(0, 4) > String(ty) ? 1 : 0) - y };
}
function person(p, mine) { return `<div class="row" style="padding:6px 0"><span class="dot" style="background:${esc(p.workColor)}" aria-hidden="true"></span><span class="grow">${esc(p.name)}${mine ? ' <span class="dim small">(you)</span>' : ''}</span><span class="tag">No shift added</span></div>`; }
function viewHome() {
  const today = dayParts().iso, sel = isoAdd(today, DAY), a = annivInfo();
  const days = [0, 1, 2].map(i => `<button type="button" class="chip ${DAY === i ? 'on' : ''}" data-act="day" data-arg="${i}" aria-pressed="${DAY === i}">${i === 0 ? 'Today' : i === 1 ? 'Tomorrow' : esc(shortDay(isoAdd(today, i)))}</button>`).join('');
  const meP = { name: ME.name, workColor: ME.prefs.workColor || '#5F7FA6' };
  return `${topBar('DayWeave')}${scene(`${greeting()}, ${ME.name}.`, HH.name ? HH.name : 'Your days, connected.')}
  <div class="chips" style="margin-bottom:8px">${days}</div><p class="dim small" style="margin:0 2px 12px">${esc(longDate(sel))}</p>
  <section class="glass card" aria-labelledby="hWork"><h3 id="hWork">${ico('briefcase')}Work schedules</h3>${person(meP, true)}${PARTNER ? person(PARTNER) : `<p class="dim small" style="margin:8px 0 0">Your partner hasn’t joined yet. Once they accept their invite, their schedule shows here.</p>`}
    <p class="dim tiny" style="margin:10px 0 0">Adding shifts comes in the next update.</p></section>
  <section class="glass card" aria-labelledby="hOur"><h3 id="hOur">${ico('heart')}Our time</h3><p class="head" style="font-size:20px;margin:8px 0 4px">Unknown for now</p><p class="dim small" style="margin:0">DayWeave only shows shared free time once both schedules are confirmed for the day — it never guesses.</p></section>
  ${a ? `<section class="glass card" aria-labelledby="hAnn"><h3 id="hAnn">${ico('timer')}Anniversary</h3><div class="spread" style="margin-top:8px"><div><p class="head" style="font-size:24px;margin:0">${a.days === 0 ? 'Today! 🎉' : `${a.days} day${a.days === 1 ? '' : 's'}`}</p><p class="dim small" style="margin:2px 0 0">${a.days === 0 ? `Happy ${ord(a.nth)} anniversary` : `until ${esc(longDate(a.next))}`}</p></div><div style="text-align:right"><p class="dim tiny" style="margin:0">Together</p><p class="small" style="margin:2px 0 0;font-weight:700">${esc(a.together)}</p></div></div></section>`
    : `<button type="button" class="glass card" style="width:100%;text-align:left" data-act="sheet" data-arg="household"><h3>${ico('timer')}Anniversary</h3><p class="dim small" style="margin:6px 0 0">Add your anniversary date to see the countdown here.</p></button>`}
  <div class="tiles">${['Meal plan|utensils|Breakfast, lunch and dinner', 'Groceries|cart|Shared list that syncs live', 'Pet care|paw|Feeding, litter and vet visits', 'Date night|heart|Ideas and plans together'].map(s => { const [t, i, d] = s.split('|'); return `<div class="tile glass soon" aria-label="${t}, coming soon">${ico(i)}<div><div class="t">${t}</div><div class="s">${d}</div></div><span class="tag" style="align-self:flex-start;margin-top:8px">Coming soon</span></div>`; }).join('')}</div>`;
}
ACT.day = el => { DAY = Number(el.dataset.arg); show('home'); };

// ---------- Calendar ----------
let CALM_M = null;
function viewCalendar() {
  const today = dayParts().iso; CALM_M = CALM_M || today.slice(0, 7);
  const [y, m] = CALM_M.split('-').map(Number), first = new Date(Date.UTC(y, m - 1, 1)), lead = first.getUTCDay(), n = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const cells = []; for (let i = 0; i < lead; i++) cells.push('<span aria-hidden="true"></span>');
  for (let d = 1; d <= n; d++) { const iso = `${CALM_M}-${String(d).padStart(2, '0')}`; cells.push(`<button type="button" class="${iso === today ? 'today' : ''}" aria-label="${esc(longDate(iso))}${iso === today ? ', today' : ''}">${d}</button>`); }
  const label = first.toLocaleDateString(undefined, { timeZone: 'UTC', month: 'long', year: 'numeric' });
  const legend = `<div class="row" style="gap:16px;margin:4px 0 12px"><span class="row small" style="gap:6px"><span class="dot" style="background:${esc(ME.prefs.workColor)}"></span>${esc(ME.name)}</span>${PARTNER ? `<span class="row small" style="gap:6px"><span class="dot" style="background:${esc(PARTNER.workColor)}"></span>${esc(PARTNER.name)}</span>` : ''}</div>`;
  return `${topBar('Calendar')}<section class="glass card"><div class="spread"><button type="button" class="iconbtn" data-act="calMove" data-arg="-1" aria-label="Previous month"><svg viewBox="0 0 24 24"><path d="m15 18-6-6 6-6"/></svg></button><h2 style="font-size:19px">${esc(label)}</h2><button type="button" class="iconbtn" data-act="calMove" data-arg="1" aria-label="Next month">${ico('chev', '')}</button></div>
  ${legend}<div class="cal">${['S', 'M', 'T', 'W', 'T', 'F', 'S'].map(d => `<span class="dow" aria-hidden="true">${d}</span>`).join('')}${cells.join('')}</div>
  ${CALM_M !== today.slice(0, 7) ? `<button type="button" class="btn ghost" style="margin-top:12px" data-act="calToday">Today</button>` : ''}</section>
  <p class="dim small" style="margin:0 4px">Work shifts (each one on its own date — never repeating), events and shared availability arrive in the next update.</p>`;
}
ACT.calMove = el => { const [y, m] = CALM_M.split('-').map(Number); const d = new Date(Date.UTC(y, m - 1 + Number(el.dataset.arg), 1)); CALM_M = d.toISOString().slice(0, 7); show('calendar'); };
ACT.calToday = () => { CALM_M = null; show('calendar'); };

// ---------- Lists ----------
function viewLists() {
  return `${topBar('Lists')}<div class="tiles">${['Meal planning|utensils|Plan every meal of the day', 'Recipes|note|Your shared recipe library', 'Groceries|cart|Shopping mode that syncs live', 'Chores|check|Shared, fair, never a score', 'Routines|sparkles|Morning, evening, pet care', 'Pantry|box|What’s in the kitchen', 'Household|home2|Supplies and storage', 'Notes|note|Shared, private and surprise'].map(s => { const [t, i, d] = s.split('|'); return `<div class="tile glass soon">${ico(i)}<div><div class="t">${t}</div><div class="s">${d}</div></div><span class="tag" style="align-self:flex-start;margin-top:8px">Coming soon</span></div>`; }).join('')}</div>`;
}

// ---------- Us ----------
function viewUs() {
  const a = annivInfo();
  return `${topBar('Us')}${scene('Our Story', 'Every day is part of our story.')}
  <section class="glass card" style="text-align:center">${ico('heart')}<h3 style="justify-content:center;font-size:20px;margin-top:6px">${a ? `Together ${esc(a.together)}` : 'Our anniversary'}</h3><p class="dim small" style="margin:6px 0 0">${a ? (a.days === 0 ? 'It’s your anniversary today 🎉' : `Next anniversary in ${a.days} day${a.days === 1 ? '' : 's'}`) : 'Add your anniversary in Household settings.'}</p></section>
  <div class="tiles">${['Date nights|heart|Make plans together', 'Memories|images|Our favorite moments', 'Bucket list|check|Things to experience', 'Wishlists|gift|Ideas for each other', 'Countdowns|timer|Something to look forward to', 'Surprise mode|lock|Just for your eyes', 'Pets|paw|Care and vet visits', 'Garage|car|Maintenance reminders', 'Travel|plane|Trips and packing'].map(s => { const [t, i, d] = s.split('|'); return `<div class="tile glass soon">${ico(i)}<div><div class="t">${t}</div><div class="s">${d}</div></div><span class="tag" style="align-self:flex-start;margin-top:8px">Coming soon</span></div>`; }).join('')}</div>
  <h2 style="font-size:19px;margin:18px 4px 10px">Settings</h2>
  <div class="glass card list" style="padding:4px 14px">${[['profile', 'user', 'Profile', 'Name and work schedule color'], ['appearance', 'palette', 'Appearance', 'Theme, light or dark, motion'], ['household', 'home2', 'Household', 'Name, anniversary, time zone'], ['security', 'shield', 'Security', 'Password, Face ID, devices'], ['install', 'download', 'Add to Home Screen', 'Use DayWeave like an app']].map(([k, i, t, d]) => `<button type="button" data-act="sheet" data-arg="${k}">${ico(i)}<span class="grow"><span style="display:block;font-weight:600">${t}</span><span class="dim small">${d}</span></span>${ico('chev')}</button>`).join('')}
  <button type="button" data-act="signout">${ico('logout')}<span class="grow" style="font-weight:600">Sign out</span></button></div>`;
}

// ---------- Create (+) ----------
ACT.create = () => openSheet(`<h2>Create</h2><p class="dim small" style="margin:-8px 0 12px">These open up as each part of DayWeave is built.</p><div class="list">${['Work shift|briefcase', 'Calendar event|calendar', 'Meal|utensils', 'Recipe|note', 'Grocery item|cart', 'Chore|check', 'Note|note', 'Date night|heart', 'Memory|images', 'Countdown|timer', 'Wishlist item|gift', 'Bucket list item|sparkles', 'Inventory item|box', 'Pet-care task|paw', 'Vehicle maintenance|car', 'Trip|plane'].map(s => { const [t, i] = s.split('|'); return `<div class="li soon">${ico(i)}<span class="grow">${t}</span><span class="tag">Soon</span></div>`; }).join('')}</div>`);

// ---------- settings sheets ----------
const SHEETS = {
  profile: () => `<h2>Profile</h2><div class="field"><label for="pfN">Display name</label><input id="pfN" value="${esc(ME.name)}" maxlength="40"></div>
    <div class="field"><label>Work schedule color</label><p class="dim tiny" style="margin:-2px 2px 4px">Both of you see your shifts in this color.</p>${swatches(ME.prefs.workColor || '#5F7FA6', 'pfColor')}</div>
    <p class="dim small">Sign-in email: ${esc(ME.email)}</p><button class="btn" data-act="pfSave">Save</button>`,
  appearance: () => `<h2>Appearance</h2>${themePicker(ME.prefs.theme || 'slate', ME.prefs.mode || 'dark', 'apTheme', 'apMode')}
    <label class="row glass" style="padding:14px;border-radius:16px"><span class="grow"><span style="display:block;font-weight:600">Reduce motion</span><span class="dim small">Turns off animations</span></span><input type="checkbox" style="width:24px;height:24px" ${ME.prefs.reduceMotion ? 'checked' : ''} data-act="apCalm"></label>`,
  household: () => `<h2>Household</h2><p class="dim small" style="margin:-8px 0 14px">Shared by both of you.</p><div class="field"><label for="hhN">Household name</label><input id="hhN" value="${esc(HH.name)}" maxlength="60" placeholder="e.g. Our place"></div>
    <div class="field"><label for="hhA">Anniversary</label><input id="hhA" type="date" value="${esc(HH.anniversary)}" max="${dayParts().iso}"></div>
    <div class="field"><label for="hhZ">Time zone</label>${tzSelect(HH.timezone)}</div><button class="btn" data-act="hhSave">Save</button>`,
  security: () => `<h2>Security</h2>${ME.resetNote ? `<div class="glass card" style="border-color:var(--warn)"><p style="margin:0"><b>Your password was reset</b> with a reset link on ${esc(new Date(ME.resetNote).toLocaleString())}. If that wasn’t you, change your password now.</p><button class="btn ghost" style="margin-top:10px" data-act="ackReset">Got it</button></div>` : ''}
    <h3 style="font-size:17px;margin:4px 0 10px">Face ID</h3><div id="pkList" class="glass card list" style="padding:4px 14px"><div class="li dim">Loading…</div></div>
    ${window.PublicKeyCredential ? `<button class="btn ghost" data-act="pkAdd">Add Face ID on this device</button>` : ''}
    <h3 style="font-size:17px;margin:20px 0 10px">Signed-in devices</h3><div id="sessList" class="glass card list" style="padding:4px 14px"><div class="li dim">Loading…</div></div>
    <button class="btn ghost" data-act="endAll">Sign out all other devices</button>
    <h3 style="font-size:17px;margin:20px 0 10px">Change password</h3><form data-act="pwSave"><div class="field"><label for="pwC">Current password</label><input id="pwC" type="password" autocomplete="current-password" required></div>
    <div class="field"><label for="pwN">New password (10+ characters)</label><input id="pwN" type="password" autocomplete="new-password" minlength="10" required></div><p class="msg" id="pwMsg" role="alert"></p><button class="btn">Change password</button></form>`,
  install: () => `<h2>Add to Home Screen</h2><div class="glass card"><p style="margin:0 0 8px"><b>iPhone</b></p><ol class="small" style="margin:0;padding-left:20px"><li>Open DayWeave in Safari.</li><li>Tap the Share button.</li><li>Tap <b>Add to Home Screen</b>, then <b>Add</b>.</li></ol></div>
    <div class="glass card"><p style="margin:0 0 8px"><b>Android</b></p><ol class="small" style="margin:0;padding-left:20px"><li>Open DayWeave in Chrome.</li><li>Tap ⋮ then <b>Add to Home screen</b> or <b>Install app</b>.</li></ol></div>
    <p class="dim small">Notifications (coming later) only work from the Home Screen app on iPhone.</p>`,
};
ACT.sheet = el => { openSheet(SHEETS[el.dataset.arg]()); if (el.dataset.arg === 'security') loadSecurity(); };
ACT.pfColor = el => { ME._c = el.dataset.arg; setColorUI(ME._c); };
ACT.pfColorPick = el => { ME._c = el.value.toUpperCase(); setColorUI(ME._c); };
ACT.pfColorHex = el => { if (/^#[0-9a-f]{6}$/i.test(el.value)) { ME._c = el.value.toUpperCase(); setColorUI(ME._c); } };
ACT.pfSave = async () => { try { const r = await api('profile', { name: $('#pfN').value, ...(ME._c ? { workColor: ME._c } : {}) }); ME.prefs = r.prefs; ME.name = r.name; delete ME._c; closeSheet(); show(VIEW); toast('Saved'); } catch (x) { toast(x.message); } };
ACT.apTheme = async el => { await savePrefs({ theme: el.dataset.arg }); openSheet(SHEETS.appearance()); };
ACT.apMode = async el => { await savePrefs({ mode: el.dataset.arg }); openSheet(SHEETS.appearance()); };
ACT.apCalm = async el => { await savePrefs({ reduceMotion: el.checked }); };
async function savePrefs(p) { try { const r = await api('profile', p); ME.prefs = r.prefs; applyLook(); show(VIEW); } catch (x) { toast(x.message); } }
ACT.hhSave = async () => { try { const r = await api('household', { name: $('#hhN').value, anniversary: $('#hhA').value, timezone: $('#hhZ').value }); HH = r.household; closeSheet(); show(VIEW); toast('Saved'); } catch (x) { toast(x.message); } };
ACT.ackReset = async () => { try { await api('profile', { clearResetNote: true }); ME.resetNote = 0; openSheet(SHEETS.security()); loadSecurity(); } catch (x) { toast(x.message); } };
async function loadSecurity() {
  try {
    const [pk, ss] = await Promise.all([api('passkeys'), api('sessions')]);
    const pkEl = $('#pkList'); if (pkEl) pkEl.innerHTML = pk.passkeys.length ? pk.passkeys.map(k => `<div class="li">${ico('key')}<span class="grow"><span style="display:block;font-weight:600">${esc(k.name)}</span><span class="dim tiny">Added ${esc(new Date(k.created).toLocaleDateString())}${k.last ? ' · last used ' + esc(new Date(k.last).toLocaleDateString()) : ''}</span></span><button type="button" class="tag" data-act="pkRemove" data-arg="${esc(k.id)}" aria-label="Remove ${esc(k.name)}">Remove</button></div>`).join('') : '<div class="li dim small">No Face ID yet.</div>';
    const sEl = $('#sessList'); if (sEl) sEl.innerHTML = ss.sessions.map(s => `<div class="li">${ico('shield')}<span class="grow"><span style="display:block;font-weight:600">${esc(s.label || 'Device')}${s.current ? ' <span class="tag">This one</span>' : ''}</span><span class="dim tiny">Last active ${esc(new Date(s.seen).toLocaleString())}</span></span>${s.current ? '' : `<button type="button" class="tag" data-act="endOne" data-arg="${esc(s.id)}">Sign out</button>`}</div>`).join('');
  } catch (x) { toast(x.message); }
}
ACT.pkRemove = async el => { try { await api('passkey-remove', { id: el.dataset.arg }); ME.passkeys = Math.max(0, (ME.passkeys || 1) - 1); loadSecurity(); toast('Removed'); } catch (x) { toast(x.message); } };
ACT.pkAdd = async () => { if (await addPasskey()) loadSecurity(); };
ACT.endOne = async el => { try { await api('end-session', { id: el.dataset.arg }); loadSecurity(); } catch (x) { toast(x.message); } };
ACT.endAll = async () => { try { await api('end-session', { all: true }); loadSecurity(); toast('Other devices signed out'); } catch (x) { toast(x.message); } };
ACT.pwSave = async (el, e) => { e.preventDefault(); const m = $('#pwMsg'); m.textContent = ''; try { await api('password', { current: $('#pwC').value, password: $('#pwN').value }); m.textContent = 'Password changed. Other devices were signed out.'; m.classList.add('ok'); el.reset(); loadSecurity(); } catch (x) { m.classList.remove('ok'); m.textContent = x.message; } };
async function addPasskey() {
  try {
    const o = await api('passkey-new', {});
    const c = await navigator.credentials.create({ publicKey: { ...o, challenge: unb64u(o.challenge), user: { ...o.user, id: unb64u(o.user.id) }, excludeCredentials: o.excludeCredentials.map(x => ({ type: 'public-key', id: unb64u(x.id) })) } });
    const r = c.response;
    await api('passkey-add', { id: b64u(c.rawId), clientDataJSON: b64u(r.clientDataJSON), authenticatorData: b64u(r.getAuthenticatorData()), publicKey: b64u(r.getPublicKey()), alg: r.getPublicKeyAlgorithm() });
    toast('Face ID is on for this device'); return true;
  } catch (x) { toast(x && x.name === 'NotAllowedError' ? 'Face ID was cancelled' : (x.message || 'Couldn’t add Face ID')); return false; }
}
ACT.signout = async () => { try { await api('signout', {}); } catch {} ME = null; showGate('signin'); };

// ---------- delegated events ----------
function fire(e, kind) {
  const el = e.target.closest('[data-act]'); if (!el) return;
  const isForm = el.tagName === 'FORM';
  if (kind === 'submit' ? !isForm : isForm) return;
  if (kind === 'click' && /^(INPUT|SELECT)$/.test(el.tagName)) return;
  if ((kind === 'input' || kind === 'change') && !/^(INPUT|SELECT)$/.test(el.tagName)) return;
  if (kind === 'input' && el.type === 'checkbox') return;
  if (kind === 'change' && el.type !== 'checkbox' && el.type !== 'color') return;
  const f = ACT[el.dataset.act]; if (f) f(el, e);
}
document.addEventListener('click', e => fire(e, 'click'));
document.addEventListener('submit', e => fire(e, 'submit'));
document.addEventListener('input', e => fire(e, 'input'));
document.addEventListener('change', e => fire(e, 'change'));
$('#scrim').addEventListener('click', closeSheet); $('#sheetX').addEventListener('click', closeSheet);
addEventListener('keydown', e => { if (e.key === 'Escape') closeSheet(); });
addEventListener('hashchange', () => { if (/^#(invite|reset)=/.test(location.hash)) boot(); });
boot();
