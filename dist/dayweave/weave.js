// DayWeaver — app shell (Phase 1): sign in, join by invite, onboarding, navigation, profile, appearance, household,
// security (password, passkeys, signed-in devices). No inline event handlers: every control carries
// data-act="name" and is handled by the delegated listeners at the bottom (the page's CSP forbids inline handlers).
'use strict';
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const b64u = buf => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64u = s => { s = String(s).replace(/-/g, '+').replace(/_/g, '/'); const bin = atob(s + '='.repeat((4 - s.length % 4) % 4)); return Uint8Array.from(bin, c => c.charCodeAt(0)); };
let ME = null, PARTNER = null, HH = null, VIEW = 'home', DAY = 0, CALM = 0, ACT = {};

// ---------- icons (outline, 24px grid) ----------
const P = {
  map: '<path d="M9 4 3 6v14l6-2 6 2 6-2V4l-6 2-6-2z"/><path d="M9 4v14M15 6v14"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  bell: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/>',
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
  const queueable = body && typeof QUEUEABLE !== 'undefined' && QUEUEABLE.has(path) && !(path === 'save' && ['secret', 'vault', 'late', 'status'].includes(body.kind));
  if(queueable&&path==='save'&&body.item?.id?.startsWith?.('waiting-'))throw Error('Sync this import before editing it.');
  if(queueable&&path==='remove'&&body.id?.startsWith?.('waiting-'))throw Error('Sync this import before removing it.');
  if(queueable&&ME&&OUT.length){const queued={...body,op:body.op||newOp()};await enqueue(path,queued);if(navigator.onLine&&!SYNCING)setTimeout(flushOut,100);return {ok:true,queued:true}}
  if (queueable && !body.op) body = { ...body, op: newOp() };
  let r;
  try { r = await fetch('/api/dw/' + path, { method: body ? 'POST' : 'GET', credentials: 'same-origin', headers: body ? { 'Content-Type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined }); }
  catch { if (typeof OFFLINE !== 'undefined') { OFFLINE = true; drawSync(); } if (queueable && ME) { await enqueue(path, body); return { ok: true, queued: true }; } throw Object.assign(new Error('You’re offline. This needs a connection.'), { offline: true }); }
  if (r.status >= 200 && r.status < 500 && typeof OFFLINE !== 'undefined' && OFFLINE) { OFFLINE = false; drawSync(); }
  let j = {}; try { j = await r.json(); } catch {}
  if (r.status === 401 && j.signedOut && ME) { ME = null; showGate('signin'); throw new Error('You were signed out.'); }
  if (!r.ok) throw Object.assign(new Error(j.error || 'Something went wrong. Try again.'), { status: r.status, data: j });
  Refine.sent(path,body,j); return j;
}
function toast(t) { const el = $('#toast'); el.textContent = t; el.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => el.classList.remove('on'), 2400); }
const TZ = () => (HH && HH.timezone) || Intl.DateTimeFormat().resolvedOptions().timeZone;
const dayParts = (d = new Date()) => { const f = new Intl.DateTimeFormat('en-CA', { timeZone: TZ(), year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hour12: false }).formatToParts(d); const g = t => f.find(x => x.type === t).value; return { iso: `${g('year')}-${g('month')}-${g('day')}`, hour: Number(g('hour')) % 24 }; };
const isoAdd = (iso, n) => { const d = new Date(iso + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const longDate = iso => new Date(iso + 'T12:00:00Z').toLocaleDateString(undefined, { timeZone: 'UTC', weekday: 'long', month: 'long', day: 'numeric' });
const shortDay = iso => new Date(iso + 'T12:00:00Z').toLocaleDateString(undefined, { timeZone: 'UTC', weekday: 'long' });
function applyLook(prefs) {
  const p = prefs || DWLook.draft || (ME ? Together.look(ME.prefs) : {}); const h = document.documentElement;
  h.dataset.theme = p.theme || 'slate';
  const mode = p.mode === 'auto' ? (matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark') : (p.mode || 'dark');
  h.dataset.mode = mode; h.classList.toggle('calm', !!p.reduceMotion);
  DWPlus.light(p); DWLook.apply(p); Refine.style(p);
  if(!prefs && ME && !DWLook.editing) DWLook.remember(p);
  const m = document.querySelector('meta[name=theme-color]'); if (m) m.content = getComputedStyle(h).getPropertyValue('--bg').trim() || '#0F1B2D';
}
matchMedia('(prefers-color-scheme: light)').addEventListener?.('change', () => applyLook());

// ---------- sheets ----------
let lockY = null;
function openSheet(html) {
  Refine.open();
  $('#sheetBody').innerHTML = html; if($("#dwCompare"))DWPlus.compare(true); DWLook.saved(); $('#scrim').classList.add('on'); const s = $('#sheet'); s.classList.add('on'); s.style.transform = ''; s.scrollTop = 0;
  if (lockY === null) { lockY = scrollY; Object.assign(document.body.style, { position: 'fixed', top: -lockY + 'px', left: '0', right: '0' }); }
  setTimeout(() => { const f = s.querySelector('h2'); if (f) { f.id = 'sheetTitle'; } }, 0);
}
function closeSheet() {
  const resetLight=!!$('#dwSeason');Refine.close(); ThemeGallery.close();
  if(DWLook.editing&&!DWLook.previewing)DWLook.cancel();
  NEWKEY = null; $('#scrim').classList.remove('on'); $('#sheet').classList.remove('on'); if(resetLight)DWPlus.light();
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
  Moments.exit(); Living.stop();
  stopDashboard();
  DWLook.cancel();
  document.body.classList.add('gated'); $('#dock').hidden = true; closeSheet();
  const head = `<img class="logo" src="/dayweave/icons/icon-192.png" alt=""><h1>DayWeaver</h1><p class="tagline">Your days, connected.</p>`;
  let html = '';
  if (which === 'join') html = `${head}<form data-act="join" class="glass card"><h2 style="font-size:20px;margin-bottom:6px">Welcome in</h2><p class="dim small" style="margin:0 0 14px">You were invited to DayWeaver. Make your account.</p>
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
    ${window.PublicKeyCredential ? `<button type="button" class="btn ghost" style="margin-top:10px" data-act="passkeySignin">Sign in with a passkey</button>` : ''}</form>
    <p class="dim tiny" style="text-align:center;margin-top:16px">Private and invite-only. Forgot your password? Ask for a reset link.</p><p class="release-login dim tiny">${Refine.label} · ${Refine.channel}</p>`;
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
  } catch (x) { gmsg(x && x.name === 'NotAllowedError' ? 'Passkey was cancelled.' : (x.message || 'That didn’t work.')); }
};

// ---------- boot ----------
async function boot() {
  if(Refine.locked())return showGate("signin");
  readLink();
  if (LINK) {
    try { await api('check', { token: LINK.token, kind: LINK.kind === 'reset' ? 'reset' : 'join' }); showGate(LINK.kind === 'reset' ? 'reset' : 'join'); }
    catch { LINK = null; showGate('dead'); }
    return;
  }
  let d; try { d = await api('me'); } catch (x) {
    if (x.status === 401) return showGate('signin');
    const snap = x.offline && await loadSnap();
    if (snap) { ME = snap.ME; PARTNER = snap.PARTNER; HH = snap.HH; Object.assign(D, snap.D); applyLook(); document.body.classList.remove('gated'); $('#dock').hidden = false; drawDock(); await loadOut(); DWPlus.overlay(); OFFLINE = true; drawSync(); show(VIEW); toast(`Offline — showing what this phone saw ${new Date(snap.at).toLocaleString(undefined, { weekday: 'short', hour: 'numeric', minute: '2-digit' })}`); pollSync(); return; }
    $('#root').innerHTML = `<div class="gate"><div class="glass card"><h2>Can’t reach DayWeaver</h2><p class="dim">${esc(x.message)}</p><button class="btn" data-act="retry">Try again</button></div></div>`; return; }
  ME = d.me; PARTNER = d.partner; HH = d.household; applyLook();
  document.body.classList.remove('gated');
  if (!ME.prefs.onboarded) return onboarding(1);
  $('#dock').hidden = false; drawDock();
  $('#root').innerHTML = DWLook.loading();
  await loadOut();
  try { await loadData(); } catch (x) { toast(x.message); }
  show(VIEW); Together.visit(); checkPhone(); Living.beat(); pollSync(); flushOut(); startupReveals(); openNotifHash();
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
  if (step === 1) body = `<h1 style="font-size:26px">Hi ${esc(ME.name)} 👋</h1><p class="dim">Let’s set up your side of DayWeaver. It takes a minute.</p>
    <div class="field"><label for="obN">What should DayWeaver call you?</label><input id="obN" value="${esc(OB.name)}" maxlength="40"></div>
    <div class="field"><label>Your work schedule color</label><p class="dim tiny" style="margin:-2px 2px 4px">Your shifts will show in this color for both of you. Changing themes never changes it.</p>${swatches(OB.workColor, 'obColor')}</div>
    <button class="btn" data-act="obNext" data-arg="2">Next</button>`;
  else if (step === 2) body = `<h1 style="font-size:26px">Pick your look</h1><p class="dim">Just for you — your partner picks their own.</p>${themePicker(OB.theme, OB.mode, 'obTheme', 'obMode')}
    <div class="btns"><button class="btn ghost" data-act="obNext" data-arg="1">Back</button><button class="btn" data-act="obNext" data-arg="3">Next</button></div>`;
  else if (step === 3) body = `<h1 style="font-size:26px">Your household</h1><p class="dim">Shared by both of you. You can change it later in Us → Settings.</p>
    <div class="field"><label for="hhN">Household name (optional)</label><input id="hhN" value="${esc(HH.name)}" maxlength="60" placeholder="e.g. Our place"></div>
    <div class="field"><label for="hhA">Anniversary (optional)</label><input id="hhA" type="date" value="${esc(HH.anniversary)}" max="${dayParts().iso}"></div>
    <div class="field"><label for="hhZ">Time zone</label>${tzSelect(HH.timezone)}</div>
    <div class="btns"><button class="btn ghost" data-act="obNext" data-arg="2">Back</button><button class="btn" data-act="obNext" data-arg="4">Next</button></div>`;
  else body = `<h1 style="font-size:26px">Sign in faster</h1><p class="dim">Use a passkey instead of typing your password on this phone. You can do it later in Security.</p>
    ${window.PublicKeyCredential ? `<button class="btn" data-act="obPasskey">Use a passkey on this phone</button>` : `<p class="dim small">This browser doesn’t support passkeys.</p>`}
    <button class="btn ghost" style="margin-top:10px" data-act="obDone">${window.PublicKeyCredential ? 'Not now' : 'Finish'}</button>
    <p class="dim tiny" style="margin-top:16px">On Android use Chrome → ⋮ → Add to Home screen. On iPhone use Safari → Share → Add to Home Screen.</p>`;
  $('#root').innerHTML = `<div class="gate fade">${dots}<div class="glass card">${body}</div></div>`;
}
function themePicker(theme, mode, actT, actM) {
  const T = [...[["shrine", "Rainy Japanese Shrine", ["#161a2a", "#41485a", "#ff9980", "#fff3eb"]], ["reef", "Underwater Sanctuary", ["#031e30", "#115269", "#65f4e2", "#ebfbff"]], ["autumn", "Autumn Forest", ["#261513", "#67402b", "#ffad5d", "#fff5df"]], ["hawaii", "Hawaiian Paradise", ["#162335", "#3a525c", "#ffae98", "#fff6eb"]], ["rooftop", "Cyberpunk Rooftop", ["#100e25", "#392e63", "#cf95ff", "#f7f1ff"]], ["meadow", "Cozy Countryside", ["#142521", "#425a44", "#d3eb96", "#f9ffeb"]], ["library", "Enchanted Library", ["#231727", "#5a3d48", "#f4ce85", "#fff6df"]], ["train", "Midnight Train Ride", ["#0c132a", "#324363", "#aacaff", "#f2f6ff"]]],...[["coast", "Midnight Coast", ["#081b33", "#234b68", "#7adbec", "#edf8fc"]], ["sakura", "Sakura", ["#29192e", "#674058", "#f9b6cf", "#fff3f7"]], ["aurora", "Northern Lights", ["#081c24", "#205054", "#7eebc0", "#ecfaf6"]], ["cabin", "Cozy Cabin", ["#241911", "#604537", "#f7c181", "#fff6e8"]], ["tokyo", "Tokyo Nights", ["#100f2b", "#42346b", "#fb97d3", "#f7f1ff"]], ["starfall", "Starfall", ["#16102e", "#49356c", "#c6afff", "#f6f3ff"]]], ['slate', 'Modern Slate', ['#0F1B2D', '#5F7FA6', '#C9D6E8', '#B8A5D9']], ['woven', 'Woven Home', ['#2F3F46', '#4F8E8B', '#A8BBA3', '#C98B91']], ['evening', 'Soft Evening', ['#3A1438', '#7A5167', '#C8A197', '#F3D6D5']]];
  return `<div class="themes" role="radiogroup" aria-label="Theme">${T.map(([id, n, c]) => `<button type="button" class="theme glass ${id === theme ? 'on' : ''}" role="radio" aria-checked="${id === theme}" data-act="${actT}" data-arg="${id}">${DWLook.art(id)?`<img class="dw-sample" loading="lazy" alt="" src="/dayweave/scenes/${id}.webp">`:''}<div class="sw">${c.map(x => `<i style="background:${x}"></i>`).join('')}</div><div class="small" style="font-weight:700">${n}</div></button>`).join('')}</div>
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
ACT.go = el => { Refine.nav(el.dataset.arg); show(el.dataset.arg); scrollTo(0, 0); };
function show(v) { VIEW = v; drawDock(); const f = { home: viewHome, calendar: viewCalendar, lists: viewLists, us: viewUs, settings: viewSettings, about: Refine.about }[v] || viewHome; $('#root').innerHTML = `<div class="wrap fade">${f().replace(/<h3\b/g, '<h2 class="h3"').replace(/<\/h3>/g, '</h2>')}</div>`; dashboardMounted(v); Refine.mounted(); }  // cards are level-2 headings on a page (level 3 inside sheets)
const topBar = title => `<div class="top" style="display:flex;justify-content:space-between;align-items:center"><div class="brand">${LOGO}<span>${esc(title)}</span></div>${typeof topTools === 'function' && ME ? topTools() : ''}</div>`;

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
// ---------- Phase 2 data: loaded once, kept in step with the other phone by polling /api/dw/sync ----------
const D = { energy: [], favor: [], love: [], shift: [], event: [], meal: [], recipe: [], idea: [], gitem: [], task: [], routine: [], inv: [], note: [], pet: [], vehicle: [], trip: [], dateidea: [], memory: [], album: [], photo: [], bucket: [], wish: [], countdown: [], travel: [], late: [], status: [], weekplan: [], handoff: [], audio: [], raincheck: [], mood: [], eatround: [], leftover: [], plan: [], sitter: [], surprise: [], qa: [], qpool: [], inbound: [] };
let SEQ = 0, RANGE = null, SYNC_T = null, DIRTY = false;
const ALL_KINDS = Object.keys(D);
function wantRange(iso) { const t = dayParts().iso; return { from: isoAdd(iso && iso < isoAdd(t, -45) ? iso : t, -45), to: isoAdd(iso && iso > isoAdd(t, 75) ? iso : t, 75) }; }
async function loadData(kinds = ALL_KINDS, around) {
  if (kinds.some(k => ['shift', 'event', 'plan', 'surprise'].includes(k)) && typeof CLASH !== 'undefined') CLASH.at = 0;  // re-check schedule clashes
  if (around || !RANGE) RANGE = wantRange(around);
  let r; try { r = await api(`data?kinds=${kinds.join(',')}&from=${RANGE.from}&to=${RANGE.to}`); } catch (x) { if (x.offline) return; throw x; }
  for (const k of kinds) if (r[k]) D[k] = r[k];
  DWPlus.overlay();if(kinds===ALL_KINDS)SEQ = Math.max(SEQ, r.seq || 0); saveSnap();
}
async function ensureRange(iso) { if (!RANGE || iso < RANGE.from || iso > RANGE.to) { await loadData(['shift', 'event', 'meal'], iso); } }
async function pollSync() {
  clearTimeout(SYNC_T);
  if(Refine.syncing)return; Refine.syncing=true;
  if (ME && document.visibilityState === 'visible') {
    try {
      if (OUT.length) await flushOut();
      const s = await api(`sync?since=${SEQ}`);
      if(s.kinds?.includes('sleep')&&sleepSaving)throw Error('Wait for save');
      if (ME && s.kinds?.includes('sleep') && !sleepSaving) {
        const owner=ME, before=ME.prefs.sleep;
        const {me, partner}=await api('me');
        if(owner===ME && me.id===ME.id && !sleepSaving && before===ME.prefs.sleep) {
          const changed=JSON.stringify([before,PARTNER?.sleep])!==JSON.stringify([me.prefs.sleep,partner?.sleep]);
          if(changed||JSON.stringify([ME.prefs.buffers,PARTNER?.buffers])!==JSON.stringify([me.prefs.buffers,partner?.buffers])){ ME.prefs.buffers=me.prefs.buffers; ME.prefs.sleep=me.prefs.sleep; PARTNER=partner; saveSnap(); refresh(); }
        }
      }
      if(s.kinds?.includes('suggestion')&&$('#sheet.on #dwIdeaList'))ACT.dwIdeas();
      if(s.kinds?.includes('decision'))Together.refreshRoom();
      const kinds=(s.kinds||[]).filter(k=>ALL_KINDS.includes(k));
      if (kinds.length) { await loadData(kinds); if(OFFLINE)throw Error('Retry when online'); refresh(); }
      if (typeof s.unread === 'number' && s.unread !== UNREAD) { const more = s.unread > UNREAD; setBadge(s.unread); if (more) { checkPulse().then(()=>Refine.sound()); } }
      SEQ = Math.max(SEQ, s.seq || 0);
    } catch {}
  }
  Refine.syncing=false; SYNC_T = setTimeout(pollSync, Refine.interval());
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && ME) pollSync(); });
// Re-draw the open screen and any list sheet that shows live data
function refresh() { if (!ME || document.body.classList.contains('gated')) return; show(VIEW, true); if (SHEET_LIVE) SHEET_LIVE(); }
let SHEET_LIVE = null;
const live = f => { SHEET_LIVE = f; f(); };
const _close = closeSheet; closeSheet = function () { SHEET_LIVE = null; _close(); };
async function save(kind, item) {
  if(kind==='event' && !restEventConfirm(item))return null;
  try {
    if (!item.id && !['secret', 'vault'].includes(kind)) item = { ...item, id: newId() };  // made here, so a change sent twice is still one record
    const r = await Refine.persist(kind,item);
    if (r.queued || r.replay) { const old = D[kind] && D[kind].find(x => x.id === item.id); const local = { ...(old || {}), ...item, kind, owner: old ? old.owner : kind==='shift'&&item.scheduleFor?item.scheduleFor:ME.id, version: (item.version || 0) + 1, updated: Date.now(), pending: !!r.queued }; if (D[kind]) upsert(kind, local); saveSnap(); return local; }
    upsert(kind, r.item); saveSnap(); return r.item;
  }
  catch (x) {
    if (x.status === 409) { toast(x.message); await loadData([kind]); refresh(); return null; }
    toast(x.message); return null;
  }
}
function upsert(kind, it) { const a = D[kind]; const i = a.findIndex(x => x.id === it.id); if (i >= 0) a[i] = it; else a.push(it); }
async function remove(kind, id) { try { await api('remove', { id,kind,expectedVersion:D[kind].find(x=>x.id===id)?.version }); D[kind] = D[kind].filter(x => x.id !== id);saveSnap(); return true; } catch (x) { toast(x.message); return false; } }
const people = () => [{ id: ME.id, name: ME.name, color: ME.prefs.workColor || '#5F7FA6', me: true }, ...(PARTNER ? [{ id: PARTNER.id, name: PARTNER.name, color: PARTNER.workColor }] : [])];
const nameOf = id => id === ME.id ? ME.name : (PARTNER && id === PARTNER.id ? PARTNER.name : '');
const colorOf = id => id === ME.id ? (ME.prefs.workColor || '#5F7FA6') : (PARTNER ? PARTNER.workColor : '#888');
const tmin = s => { const [h, m] = String(s || '0:0').split(':').map(Number); return h * 60 + (m || 0); };
const tfmt = m => { if(ME?.prefs.studio?.clock===24)return DWRest.hh((m%1440+1440)%1440); m = ((m % 1440) + 1440) % 1440; const h = Math.floor(m / 60), mm = m % 60, ap = h < 12 ? 'AM' : 'PM', hh = h % 12 || 12; return mm ? `${hh}:${String(mm).padStart(2, '0')} ${ap}` : `${hh} ${ap}`; };
const STATUS = { scheduled: 'Scheduled', completed: 'Completed', cancelled: 'Cancelled', off: 'Day off', pto: 'PTO', sick: 'Sick day', vacation: 'Vacation' };
const WORKS = ['scheduled', 'completed', 'cancelled'];
const shiftsOn = (iso, uid) => D.shift.filter(s => s.date === iso && (!uid || s.owner === uid)).sort((a, b) => (a.start || '').localeCompare(b.start || ''));
const eventsOn = iso => D.event.filter(e => e.date === iso).sort((a, b) => (a.allDay ? '' : a.start || '').localeCompare(b.allDay ? '' : b.start || ''));
const mealsOn = iso => D.meal.filter(m => m.date === iso);
const shiftText = s => WORKS.includes(s.status) ? `${tfmt(tmin(s.start))} – ${tfmt(tmin(s.end))}${s.overnight ? ' (next day)' : ''}` : STATUS[s.status];

// ---------- Our time: only from confirmed days, never guessed ----------
function busyFor(iso, uid) {
  return workBusy(iso,uid).concat(restOn(iso,uid).map(w=>[w.from,w.to]));
}
function workBusy(iso,uid) {
  return Refine.buffered(iso).filter(r=>r.busy&&r.who.includes(uid)).map(r=>[r.a,r.b]);
}
const confirmed = (iso, uid) => D.shift.some(s => s.owner === uid && s.date === iso && s.status!=='cancelled');
function ourTime(iso) {
  if (!PARTNER) return { kind: 'solo' };
  const missing = people().filter(p => !confirmed(iso, p.id));
  if (missing.length) return { kind: 'unknown', missing };
  const W0 = 7 * 60, W1 = 23 * 60, busy = [...busyFor(iso, ME.id), ...busyFor(iso, PARTNER.id)].sort((a, b) => a[0] - b[0]);
  const free = []; let t = W0;
  for (const [a, b] of busy) { if (a > t) free.push([t, Math.min(a, W1)]); t = Math.max(t, b); if (t >= W1) break; }
  if (t < W1) free.push([t, W1]);
  const real = free.filter(([a, b]) => b - a >= 60);
  if (!busy.length) return { kind: 'allday' };
  if (!real.length) return { kind: 'none' };
  return { kind: 'free', windows: real };
}
function ourTimeText(o) {
  if (o.kind === 'solo') return ['Waiting for your partner', 'Once they join, DayWeaver works out time you’re both free.'];
  if (o.kind === 'unknown') return ['Unknown for now', `${o.missing.map(p => p.me ? 'Your' : `${p.name}’s`).join(' and ')} schedule isn’t confirmed for this day. Add a shift or mark it as a day off.`];
  if (o.kind === 'allday') return ['Both off all day', 'Includes shifts, sleep, events, timed meals and chores.'];
  if (o.kind === 'none') return ['No shared free time', 'No hour-long opening between 7 AM and 11 PM.'];
  const w = o.windows, last = w[w.length - 1];
  const head = w.length === 1 && last[1] === 23 * 60 ? `Available after ${tfmt(last[0])}` : w.map(([a, b]) => `${tfmt(a)} – ${tfmt(b)}`).slice(0, 2).join(', ');
  return [head, 'Includes shifts, sleep, events, timed meals and chores.'];
}

// ---------- Home: Daily Weave ----------
function personDay(p, iso) {
  const sh = shiftsOn(iso, p.id);
  const right = sh.length ? sh.map(s => `<span class="small" style="color:color-mix(in srgb, ${esc(p.color)} 55%, var(--text));font-weight:700">${esc(shiftText(s))}</span>`).join('<br>') : `<span class="tag">Not confirmed</span>`;
  return `<div class="row" style="padding:7px 0;align-items:flex-start"><span class="dot" style="background:${esc(p.color)};margin-top:6px" aria-hidden="true"></span><span class="grow">${esc(p.name)}${p.me ? ' <span class="dim small">(you)</span>' : ''}${sh.some(s => s.workplace) ? `<span class="dim tiny" style="display:block">${esc(sh.map(s => s.workplace).filter(Boolean).join(' · '))}</span>` : ''}</span><span style="text-align:right">${right}</span></div>`;
}
function viewHome() {
  const today = dayParts().iso, sel = isoAdd(today, DAY), a = annivInfo(), [oh, os] = ourTimeText(ourTime(sel));
  const days = [0, 1, 2].map(i => `<button type="button" class="chip ${DAY === i ? 'on' : ''}" data-act="day" data-arg="${i}" aria-pressed="${DAY === i}">${i === 0 ? 'Today' : i === 1 ? 'Tomorrow' : esc(shortDay(isoAdd(today, i)))}</button>`).join('');
  const meals = mealsOn(sel), slot = s => meals.filter(m => m.slot === s);
  const left = D.gitem.filter(g => !g.done).length, evs = eventsOn(sel);
  const mealRow = (s, i, l) => { const m = slot(s); return `<button type="button" class="row" style="width:100%;padding:7px 0;text-align:left" data-act="mealSlot" data-arg="${sel}|${s}">${ico(i)}<span class="grow">${l}</span><span class="${m.length ? '' : 'dim'}" style="text-align:right">${m.length ? m.map(x => esc(x.name)).join(', ') : 'Not planned'}</span></button>`; };
  const current = sel === today;
  const cards = {
    surprises: current && surpriseCard(), dining: current && eatHomeCard(), leftovers: current && leftHomeCard(),
    year: current && yearBanner(), notes: current && handoffCard(), now: nowCard(), question: current && qaCard(),
    radar: current && radarCard(), dayOff: current && dayOffCard(),
    work: `<section class="glass card" aria-labelledby="hWork"><div class="spread"><h3 id="hWork">${ico('briefcase')}Work schedules</h3><span class="row" style="gap:6px"><button type="button" class="tag" data-act="importShots" aria-label="Add shifts from a screenshot">📷</button><button type="button" class="tag" data-act="shiftNew" data-arg="${sel}">+ Shift</button></span></div>${people().map(p => personDay(p, sel)).join('')}
    ${PARTNER ? '' : `<p class="dim small" style="margin:6px 0 0">Your partner hasn’t joined yet.</p>`}</section>`,
    time: ourPanel(sel), sleep: sleepCard(sel),
    plans: loosePlansCard(sel), reminders: current && staleCard(),
    meals: `<section class="glass card" aria-labelledby="hMeal"><div class="spread"><h3 id="hMeal">${ico('utensils')}Meal plan</h3><button type="button" class="tag" data-act="openMeals" data-arg="${sel}">Week</button></div>
    ${mealRow('breakfast', 'utensils', 'Breakfast')}${mealRow('lunch', 'utensils', 'Lunch')}${mealRow('dinner', 'utensils', 'Dinner')}</section>`,
    events: `${evs.length ? `<section class="glass card"><h3>${ico('calendar')}On the calendar</h3>${evs.map(eventRow).join('')}</section>` : ''}`,
    ...current && homeUs(), ...homeHousehold(sel),
    anniversary: `${a ? `<section class="glass card" aria-labelledby="hAnn"><h3 id="hAnn">${ico('timer')}Anniversary</h3><div class="spread" style="margin-top:8px"><div><p class="head" style="font-size:24px;margin:0">${a.days === 0 ? 'Today! 🎉' : `${a.days} day${a.days === 1 ? '' : 's'}`}</p><p class="dim small" style="margin:2px 0 0">${a.days === 0 ? `Happy ${ord(a.nth)} anniversary` : `until ${esc(longDate(a.next))}`}</p></div><div style="text-align:right"><p class="dim tiny" style="margin:0">Together</p><p class="small" style="margin:2px 0 0;font-weight:700">${esc(a.together)}</p></div></div></section>` : ''}`,
    shortcuts: `<div class="tiles"><button type="button" class="tile glass" data-act="openGroceries">${ico('cart')}<div><div class="t">Groceries</div><div class="s">${left ? `${left} item${left === 1 ? '' : 's'} to get` : 'All set'}</div></div></button>
  <button type="button" class="tile glass" data-act="openRecipes">${ico('note')}<div><div class="t">Recipes</div><div class="s">${D.recipe.length} saved</div></div></button>
  <button type="button" class="tile glass" data-act="openNotes">${ico('note')}<div><div class="t">Notes</div><div class="s">${D.note.filter(n => !n.archived).length} notes</div></div></button>
  <button type="button" class="tile glass" data-act="openDates">${ico('heart')}<div><div class="t">Date night</div><div class="s">${esc(freeEvenings(7)[0] ? `Both free ${whenLabel(freeEvenings(7)[0].iso).toLowerCase()}` : 'Ideas and plans')}</div></div></button></div>`
  };
  const picker = `<div class="chips" style="margin-bottom:8px">${days}</div>`;
  return `${topBar('DayWeaver')}${dashboardSky()}${Together.summary()}${Living.strip()}${quickRow()}
    ${current ? Moments.incoming()+inboundCard() + clashCard() : ''}
    ${renderDashboard(cards, picker)}`;
}
ACT.day = el => { DAY = Number(el.dataset.arg); show('home'); };
function eventRow(e) {
  const mine = e.owner === ME.id, when = e.allDay ? 'All day' : `${tfmt(tmin(e.start))} – ${tfmt(tmin(e.end))}`;
  if (e.busy) return `<div class="row" style="padding:7px 0"><span class="dot" style="background:${esc(colorOf(e.owner))}"></span><span class="grow">${esc(nameOf(e.owner))} is busy <span class="dim small">(private)</span></span><span class="dim small">${when}</span></div>`;
  return `<button type="button" class="row" style="width:100%;padding:7px 0;text-align:left" data-act="eventOpen" data-arg="${esc(e.id)}"><span class="dot" style="background:${esc(colorOf(e.owner))}"></span><span class="grow">${esc(e.title)}${e.visibility === 'private' ? ' 🔒' : ''}${e.location ? `<span class="dim tiny" style="display:block">${esc(e.location)}</span>` : ''}</span><span class="dim small">${when}</span></button>${mine ? '' : ''}`;
}

// ---------- Calendar ----------
let CALM_M = null, CALV = 'month', CALF = { me: true, partner: true, events: true, meals: true };

function viewCalendar() {
  const today = dayParts().iso; CALM_M = CALM_M || today.slice(0, 7);
  const seg = Refine.calendar()+`<div class="seg calendar-seg" role="tablist">${[['month', 'Month'], ['week', 'Week'], ['agenda', 'Agenda'], ['timeline', 'Timeline']].map(([k, n]) => `<button type="button" role="tab" aria-selected="${CALV === k}" class="${CALV === k ? 'on' : ''}" data-act="calView" data-arg="${k}">${n}</button>`).join('')}</div>`;
  if(CALV==="timeline")return topBar("Calendar")+seg+Daily.view();
  const filt = `<div class="chips" style="margin-bottom:10px">${[['me', ME.name, colorOf(ME.id)], ...(PARTNER ? [['partner', PARTNER.name, colorOf(PARTNER.id)]] : []), ['events', 'Events', ''], ['meals', 'Meals', '']].map(([k, n, c]) => `<button type="button" class="chip ${CALF[k] ? 'on' : ''}" aria-pressed="${CALF[k]}" data-act="calFilter" data-arg="${k}">${c ? `<span class="dot" style="background:${esc(c)}"></span>` : ''}${esc(n)}</button>`).join('')}</div>`;
  const actions = `<div class="btns" style="margin:0 0 12px"><button type="button" class="btn ghost" data-act="shiftNew" data-arg="${today}">+ Shift</button><button type="button" class="btn ghost" data-act="bulkOpen">Bulk add</button><button type="button" class="btn ghost" data-act="eventNew" data-arg="${today}">+ Event</button></div>`;
  let body = '';
  if (CALV === 'month') {
    const [y, m] = CALM_M.split('-').map(Number), first = new Date(Date.UTC(y, m - 1, 1)), lead = first.getUTCDay(), n = new Date(Date.UTC(y, m, 0)).getUTCDate();
    const cells = []; for (let i = 0; i < lead; i++) cells.push('<span aria-hidden="true"></span>');
    for (let d = 1; d <= n; d++) { const iso = `${CALM_M}-${String(d).padStart(2, '0')}`; cells.push(`<button type="button" class="${iso === today ? 'today' : ''}" data-act="dayOpen" data-arg="${iso}" aria-label="${esc(longDate(iso))}${iso === today ? ', today' : ''}"><span>${d}</span>${calendarMarks(iso)}</button>`); }
    const label = first.toLocaleDateString(undefined, { timeZone: 'UTC', month: 'long', year: 'numeric' });
    body = `<section class="glass card"><div class="spread"><button type="button" class="iconbtn" data-act="calMove" data-arg="-1" aria-label="Previous month"><svg viewBox="0 0 24 24"><path d="m15 18-6-6 6-6"/></svg></button><h2 style="font-size:19px">${esc(label)}</h2><button type="button" class="iconbtn" data-act="calMove" data-arg="1" aria-label="Next month">${ico('chev', '')}</button></div>
      <div class="cal" style="margin-top:12px">${['S', 'M', 'T', 'W', 'T', 'F', 'S'].map(d => `<span class="dow" aria-hidden="true">${d}</span>`).join('')}${cells.join('')}</div>${calendarKey()}
      ${CALM_M !== today.slice(0, 7) ? `<button type="button" class="btn ghost" style="margin-top:12px" data-act="calToday">Today</button>` : ''}</section>`;
  } else {
    const start = CALV === 'week' ? isoAdd(today, -((new Date(today + 'T12:00:00Z').getUTCDay() + 6) % 7) + WEEK * 7) : today, n = CALV === 'week' ? 7 : 21;
    const rows = [];
    for (let i = 0; i < n; i++) {
      const iso = isoAdd(start, i), items = [];
      for (const p of people()) if ((p.me ? CALF.me : CALF.partner)) for (const s of shiftsOn(iso, p.id)) items.push(`<button type="button" class="row" style="width:100%;padding:5px 0;text-align:left" data-act="shiftOpen" data-arg="${esc(s.id)}"><span class="dot" style="background:${esc(p.color)}"></span><span class="grow">${esc(p.name)} · ${esc(s.workplace || STATUS[s.status] || 'Work')}</span><span class="small">${esc(shiftText(s))}</span></button>`);
      if (CALF.events) for (const e of eventsOn(iso)) items.push(eventRow(e));
      if (CALF.events) for (const pl of plansOn(iso)) items.push(planRow(pl));
      if (CALF.meals) for (const m of mealsOn(iso)) items.push(`<button type="button" class="row" style="width:100%;padding:5px 0;text-align:left" data-act="mealOpen" data-arg="${esc(m.id)}">${ico('utensils')}<span class="grow">${esc(m.name)}</span><span class="dim small">${esc(m.slot)}</span></button>`);
      const sleepLines=restRows(iso,true); if(sleepLines)items.push(sleepLines);
      if (CALV === 'agenda' && !items.length) continue;
      rows.push(`<section class="glass card" style="padding:14px"><button type="button" class="spread" style="width:100%" data-act="dayOpen" data-arg="${iso}"><b class="${iso === today ? '' : ''}">${esc(longDate(iso))}${iso === today ? ' · Today' : ''}</b>${ico('chev')}</button>${items.join('') || '<p class="dim small" style="margin:6px 0 0">Nothing yet</p>'}</section>`);
    }
    body = (CALV === 'week' ? `<div class="spread" style="margin-bottom:10px"><button type="button" class="iconbtn" data-act="weekMove" data-arg="-1" aria-label="Previous week"><svg viewBox="0 0 24 24"><path d="m15 18-6-6 6-6"/></svg></button><b>${WEEK === 0 ? 'This week' : WEEK === 1 ? 'Next week' : WEEK === -1 ? 'Last week' : esc(longDate(start))}</b><button type="button" class="iconbtn" data-act="weekMove" data-arg="1" aria-label="Next week">${ico('chev', '')}</button></div>` : '') + (rows.join('') || '<p class="dim">Nothing in the next three weeks yet.</p>');
  }
  return `${topBar('Calendar')}${seg}${filt}${actions}${body}`;
}
let WEEK = 0;
ACT.calView = el => { CALV = el.dataset.arg; show('calendar'); };
ACT.calFilter = el => { CALF[el.dataset.arg] = !CALF[el.dataset.arg]; show('calendar'); };
ACT.weekMove = async el => { WEEK += Number(el.dataset.arg); await ensureRange(isoAdd(dayParts().iso, WEEK * 7)); show('calendar'); };
ACT.calMove = async el => { const [y, m] = CALM_M.split('-').map(Number); const d = new Date(Date.UTC(y, m - 1 + Number(el.dataset.arg), 1)); CALM_M = d.toISOString().slice(0, 7); await ensureRange(CALM_M + '-15'); show('calendar'); };
ACT.calToday = () => { CALM_M = null; show('calendar'); };

// ---------- one day ----------
function daySheet(iso) {
  const o = ourTime(iso), [oh, os] = ourTimeText(o);
  return `<h2>${esc(longDate(iso))}</h2><button class="chip" style="margin-bottom:12px" data-act="tlDate" data-arg="${iso}">View timeline</button>
  <div class="glass card"><h3>${ico('briefcase')}Work</h3>${people().map(p => { const sh = shiftsOn(iso, p.id); return `<div style="padding:6px 0"><div class="row"><span class="dot" style="background:${esc(p.color)}"></span><b class="grow">${esc(p.name)}</b>${sh.length ? '' : '<span class="tag">Not confirmed</span>'}</div>${sh.map(s => `<button type="button" class="row" style="width:100%;padding:6px 0 6px 24px;text-align:left" data-act="shiftOpen" data-arg="${esc(s.id)}"><span class="grow">${esc(shiftText(s))}${s.workplace ? ` · ${esc(s.workplace)}` : ''}${s.notes ? `<span class="dim tiny" style="display:block">${esc(s.notes)}</span>` : ''}</span>${p.me||ME.scheduleAdmin ? ico('chev') : ''}</button>`).join('')}</div>`; }).join('')}
    <div class="btns"><button type="button" class="btn ghost" data-act="shiftNew" data-arg="${iso}">${ME.scheduleAdmin?'+ Add shift':'+ My shift'}</button><button type="button" class="btn ghost" data-act="shiftOff" data-arg="${iso}">I’m off</button></div></div>
  ${ourPanel(iso,true)}
  <div class="glass card"><div class="spread"><h3>☾ Sleep</h3><button class="chip" data-act="sleepEdit" data-arg="${iso}">My plan</button></div>
  ${restRows(iso)}${restOverlap(iso)}<button class="tag" data-act="sleepNap" data-arg="${iso}">+ Nap</button></div>
  ${tripsOn(iso).map(t => `<button type="button" class="glass card row" style="width:100%;text-align:left" data-act="tripOpen" data-arg="${esc(t.id)}">${ico('plane')}<span class="grow"><b>${esc(t.name)}</b><span class="dim tiny" style="display:block">Day ${tripDays(t).indexOf(iso) + 1} of ${tripDays(t).length}${t.destination ? ' · ' + esc(t.destination) : ''}</span></span>${ico('chev')}</button>`).join('')}
  ${loosePlansCard(iso)}
  <div class="glass card"><div class="spread"><h3>${ico('calendar')}Events</h3><button type="button" class="tag" data-act="eventNew" data-arg="${iso}">+ Event</button></div>${eventsOn(iso).map(eventRow).join('') || '<p class="dim small" style="margin:6px 0 0">Nothing planned.</p>'}</div>
  <div class="glass card"><h3>${ico('utensils')}Meals</h3>${['breakfast', 'lunch', 'dinner'].map(s => { const m = mealsOn(iso).filter(x => x.slot === s); return `<button type="button" class="row" style="width:100%;padding:7px 0;text-align:left" data-act="mealSlot" data-arg="${iso}|${s}"><span class="grow" style="text-transform:capitalize">${s}</span><span class="${m.length ? '' : 'dim'}">${m.length ? m.map(x => esc(x.name)).join(', ') : '+ Add'}</span></button>`; }).join('')}</div>`;
}
ACT.dayOpen = el => { const iso = el.dataset.arg; live(() => openSheet(daySheet(iso))); };

// ---------- shifts ----------
const scheduleMember=()=>$('#scheduleFor')?.value||ME.id;
function schedulePicker(id=ME.id,action=''){
  if(!ME.scheduleAdmin||!PARTNER)return '';
  return `<div class="field"><label for="scheduleFor">Work schedule for</label><select id="scheduleFor" ${action?'data-act="'+action+'"':''}>${[ME,PARTNER].map(p=>`<option value="${esc(p.id)}" ${id===p.id?'selected':''}>${esc(p.name)}${p===ME?' (me)':''}</option>`).join('')}</select></div>`;
}
function presets(uid=ME.id) { const seen = new Map(); for (const s of D.shift.filter(s => s.owner === uid && WORKS.includes(s.status)).sort((a, b) => b.updated - a.updated)) { const k = `${s.start}|${s.end}|${s.workplace}`; if (!seen.has(k)) seen.set(k, s); if (seen.size >= 4) break; } return [...seen.values()]; }
function shiftForm(s, iso) {
  const st = s ? s.status : 'scheduled', isWork = WORKS.includes(st), pr = presets();
  return `<h2>${s ? 'Edit shift' : 'Add a shift'}</h2><form data-act="shiftSave" data-arg="${s ? esc(s.id) : ''}">
  ${s?`<p class="small">Schedule for <b>${esc(nameOf(s.owner||ME.id))}</b></p>`:schedulePicker()}<div class="field"><label for="shD">Date</label><input id="shD" type="date" value="${esc(s ? s.date : iso)}" required></div>
  <div class="field"><label for="shS">Status</label><select id="shS" data-act="shiftStatus">${Object.entries(STATUS).map(([k, v]) => `<option value="${k}" ${k === st ? 'selected' : ''}>${v}</option>`).join('')}</select></div>
  <div id="shTimes" ${isWork ? '' : 'hidden'}>${pr.length && !s ? `<div class="chips" style="margin-bottom:10px">${pr.map(p => `<button type="button" class="chip" data-act="shiftPreset" data-arg="${esc(p.start)}|${esc(p.end)}|${esc(p.workplace)}">${esc(p.workplace || 'Shift')} ${esc(tfmt(tmin(p.start)))}–${esc(tfmt(tmin(p.end)))}</button>`).join('')}</div>` : ''}
    <div class="two" style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px"><div class="field"><label for="shA">Starts</label><input id="shA" type="time" value="${esc(s ? s.start : '08:00')}"></div><div class="field"><label for="shB">Ends</label><input id="shB" type="time" value="${esc(s ? s.end : '16:00')}"></div></div>
    <p class="dim tiny" style="margin:-6px 2px 12px">If it ends earlier than it starts, it counts as an overnight shift.</p>
    <div class="field"><label for="shW">Workplace or role (optional)</label><input id="shW" maxlength="40" value="${esc(s ? s.workplace : '')}" placeholder="e.g. Patrol"></div></div>
  <div class="field"><label for="shN">Notes (optional)</label><input id="shN" maxlength="200" value="${esc(s ? s.notes : '')}"></div>
  <button class="btn">${s ? 'Save' : 'Add shift'}</button></form>
  ${s ? `<div class="btns"><button type="button" class="btn bad" data-act="shiftDelete" data-arg="${esc(s.id)}">Delete</button></div>` : ''}
  <p class="dim tiny" style="margin:12px 2px 0">Shifts never repeat — each date is its own. Use Bulk add to fill a whole week at once.</p>`;
}
ACT.shiftNew = el => openSheet(shiftForm(null, el.dataset.arg));
ACT.shiftOpen = el => { const s = D.shift.find(x => x.id === el.dataset.arg); if (!s) return; if (s.owner !== ME.id && !ME.scheduleAdmin) { toast(`Only ${nameOf(s.owner)} can change their shifts`); return; } openSheet(shiftForm(s)); };
ACT.shiftStatus = el => { $('#shTimes').hidden = !WORKS.includes(el.value); };
ACT.shiftPreset = el => { const [a, b, w] = el.dataset.arg.split('|'); $('#shA').value = a; $('#shB').value = b; $('#shW').value = w; };
ACT.shiftSave = async (el, e) => {
  e.preventDefault(); const id = el.dataset.arg, old = id && D.shift.find(x => x.id === id), status = $('#shS').value;
  const item = { scheduleFor:old?.owner||scheduleMember(), date: $('#shD').value, status, notes: $('#shN').value, ...(WORKS.includes(status) ? { start: $('#shA').value, end: $('#shB').value, workplace: $('#shW').value } : {}) };
  if (old) Object.assign(item, { id, version: old.version });
  if (await save('shift', item)) { closeSheet(); refresh(); toast(old ? 'Shift saved' : 'Shift added'); }
};
ACT.shiftOff = async el => { if (await save('shift', { date: el.dataset.arg, status: 'off' })) { toast('Marked as a day off'); refresh(); } };
ACT.shiftDelete = async el => { if (await remove('shift', el.dataset.arg)) { closeSheet(); refresh(); toast('Shift deleted'); } };

// bulk entry: one row per day of a week, each saved as its own dated shift
let BW = 0;
function bulkSheet(uid=ME.id) {
  const today = dayParts().iso, mon = isoAdd(today, -((new Date(today + 'T12:00:00Z').getUTCDay() + 6) % 7) + BW * 7), pr = presets(uid);
  return `<h2>Bulk add shifts</h2>${schedulePicker(uid,'bulkOwner')}<button type="button" class="btn ghost" style="margin-bottom:12px" data-act="importShots">📷 Or add them from screenshots</button><div class="spread" style="margin-bottom:10px"><button type="button" class="iconbtn" data-act="bulkWeek" data-arg="-1" aria-label="Previous week"><svg viewBox="0 0 24 24"><path d="m15 18-6-6 6-6"/></svg></button><b>Week of ${esc(new Date(mon + 'T12:00:00Z').toLocaleDateString(undefined, { timeZone: 'UTC', month: 'short', day: 'numeric' }))}</b><button type="button" class="iconbtn" data-act="bulkWeek" data-arg="1" aria-label="Next week">${ico('chev', '')}</button></div>
  ${pr.length ? `<p class="dim tiny" style="margin:0 2px 6px">Fill every day set to “Work” with:</p><div class="chips" style="margin-bottom:10px">${pr.map(p => `<button type="button" class="chip" data-act="bulkPreset" data-arg="${esc(p.start)}|${esc(p.end)}|${esc(p.workplace)}">${esc(p.workplace || 'Shift')} ${esc(tfmt(tmin(p.start)))}–${esc(tfmt(tmin(p.end)))}</button>`).join('')}</div>` : ''}
  <form data-act="bulkSave">${[0, 1, 2, 3, 4, 5, 6].map(i => { const iso = isoAdd(mon, i), has = shiftsOn(iso, uid); return `<div class="glass" style="padding:10px 12px;border-radius:14px;margin-bottom:8px" data-day="${iso}"><div class="spread"><b class="small">${esc(new Date(iso + 'T12:00:00Z').toLocaleDateString(undefined, { timeZone: 'UTC', weekday: 'short', month: 'short', day: 'numeric' }))}</b>${has.length ? `<span class="tag">Has ${has.length}</span>` : ''}</div>
    <select aria-label="Status" data-k="st" style="margin-top:6px"><option value="">— Not set</option><option value="scheduled">Work</option><option value="off">Day off</option><option value="pto">PTO</option><option value="sick">Sick</option><option value="vacation">Vacation</option></select><div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px;margin-top:6px"><input type="time" aria-label="Starts" data-k="a" value="08:00"><input type="time" aria-label="Ends" data-k="b" value="16:00"></div><input data-k="w" aria-label="Workplace" placeholder="Workplace (optional)" maxlength="40" style="margin-top:6px"></div>`; }).join('')}
  <button class="btn">Save these days</button></form><p class="dim tiny" style="margin:10px 2px 0">Each day is saved as its own shift. Nothing repeats, and days you leave on “—” aren’t touched.</p>`;
}
ACT.bulkOpen = () => { BW = 0; openSheet(bulkSheet()); };
ACT.bulkOwner=el=>openSheet(bulkSheet(el.value));
ACT.bulkWeek = el => { BW += Number(el.dataset.arg); openSheet(bulkSheet(scheduleMember())); };
ACT.bulkPreset = el => { const [a, b, w] = el.dataset.arg.split('|'); document.querySelectorAll('[data-day]').forEach(r => { if (r.querySelector('[data-k=st]').value === 'scheduled') { r.querySelector('[data-k=a]').value = a; r.querySelector('[data-k=b]').value = b; r.querySelector('[data-k=w]').value = w; } }); };
ACT.bulkSave = async (el, e) => {
  e.preventDefault(); const shifts = [];
  document.querySelectorAll('[data-day]').forEach(r => { const st = r.querySelector('[data-k=st]').value; if (!st) return; shifts.push(st === 'scheduled' ? { date: r.dataset.day, status: st, start: r.querySelector('[data-k=a]').value, end: r.querySelector('[data-k=b]').value, workplace: r.querySelector('[data-k=w]').value } : { date: r.dataset.day, status: st }); });
  if (!shifts.length) return toast('Set at least one day to Work or Off');
  try { const r = await api('bulk-shifts', { shifts, scheduleFor:scheduleMember() }); if(r.queued){DWPlus.overlay();saveSnap();closeSheet();refresh();return toast('Shifts waiting to sync')} await loadData(['shift']); closeSheet(); refresh(); toast(`${r.added} day${r.added === 1 ? '' : 's'} added${r.skipped ? ` · ${r.skipped} already there` : ''}`); } catch (x) { toast(x.message); }
};

// ---------- events ----------
function eventForm(ev, iso) {
  return `<h2>${ev ? 'Edit event' : 'New event'}</h2><form data-act="eventSave" data-arg="${ev ? esc(ev.id) : ''}">
  <div class="field"><label for="evT">Title</label><input id="evT" maxlength="80" value="${esc(ev ? ev.title : '')}" required></div>
  <div class="field"><label for="evD">Date</label><input id="evD" type="date" value="${esc(ev ? ev.date : iso)}" required></div>
  <label class="row" style="margin-bottom:12px"><input id="evAll" type="checkbox" style="width:22px;height:22px" ${ev && ev.allDay ? 'checked' : ''}><span>All day</span></label>
  <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px"><div class="field"><label for="evA">Starts</label><input id="evA" type="time" value="${esc(ev && ev.start || '18:00')}"></div><div class="field"><label for="evB">Ends</label><input id="evB" type="time" value="${esc(ev && ev.end || '19:00')}"></div></div>
  <div class="field"><label for="evC">Type</label><select id="evC">${[['personal', 'Personal'], ['shared', 'Together'], ['date', 'Date night'], ['appointment', 'Appointment'], ['birthday', 'Birthday'], ['anniversary', 'Anniversary'], ['custom', 'Other']].map(([k, n]) => `<option value="${k}" ${ev && ev.category === k ? 'selected' : ''}>${n}</option>`).join('')}</select></div>
  <div class="field"><label for="evL">Location (optional)</label><input id="evL" maxlength="80" value="${esc(ev ? ev.location : '')}"></div>
  <div class="field"><label for="evN">Notes (optional)</label><input id="evN" maxlength="300" value="${esc(ev ? ev.notes : '')}"></div>
  <div class="field"><label for="evV">Who can see it</label><select id="evV"><option value="shared">Both of us</option><option value="private" ${ev && ev.visibility === 'private' ? 'selected' : ''}>Just me (shows as “busy”)</option></select></div>
  <label class="row" style="margin-bottom:14px"><input id="evBlk" type="checkbox" style="width:22px;height:22px" ${!ev || ev.blocks !== false ? 'checked' : ''}><span>Counts as busy for Our time</span></label>
  <button class="btn">${ev ? 'Save' : 'Add event'}</button></form>${ev ? `<div class="btns"><button type="button" class="btn bad" data-act="eventDelete" data-arg="${esc(ev.id)}">Delete</button></div>` : ''}`;
}
ACT.eventNew = el => openSheet(eventForm(null, el.dataset.arg));
ACT.eventOpen = el => { const ev = D.event.find(x => x.id === el.dataset.arg); if (!ev || ev.busy) return; if (ev.owner !== ME.id) { openSheet(`<h2>${esc(ev.title)}</h2><p>${esc(longDate(ev.date))} · ${ev.allDay ? 'All day' : `${esc(tfmt(tmin(ev.start)))} – ${esc(tfmt(tmin(ev.end)))}`}</p>${ev.location ? `<p class="dim">${esc(ev.location)}</p>` : ''}${ev.notes ? `<p>${esc(ev.notes)}</p>` : ''}<p class="dim small">Added by ${esc(nameOf(ev.owner))}. Only they can change it${ev.category === 'date' ? ' or rain-check it' : ''}.</p>`); return; } openSheet(eventForm(ev) + (ev.category === 'date' ? `<button type="button" class="btn ghost" style="margin-top:10px" data-act="rainCheck" data-arg="${esc(ev.id)}">☔ Can’t make it — save as a rain check</button>` : '')); };
ACT.eventSave = async (el, e) => {
  e.preventDefault(); const id = el.dataset.arg, old = id && D.event.find(x => x.id === id);
  const item = { title: $('#evT').value, date: $('#evD').value, allDay: $('#evAll').checked, start: $('#evA').value, end: $('#evB').value, category: $('#evC').value, location: $('#evL').value, notes: $('#evN').value, visibility: $('#evV').value, blocks: $('#evBlk').checked, ideaId: old ? old.ideaId || '' : '' };
  if (old) Object.assign(item, { id, version: old.version });
  if (await save('event', item)) { closeSheet(); refresh(); toast('Saved'); }
};
ACT.eventDelete = async el => { if (await remove('event', el.dataset.arg)) { closeSheet(); refresh(); toast('Deleted'); } };

// ---------- Lists ----------
function viewLists() {
  const left = D.gitem.filter(g => !g.done).length;
  const live = [['openMeals', 'utensils', 'Meal planning', 'Breakfast, lunch and dinner'], ['openRecipes', 'note', 'Recipes', `${D.recipe.length} saved`], ['openGroceries', 'cart', 'Groceries', left ? `${left} to get` : 'All set'], ['openRandom', 'sparkles', 'What should we eat?', 'Pick from your recipes'], ['duelOpen', 'utensils', 'Dinner duel', 'Cook at home or go out?'], ['openLeftovers', 'box', 'Leftovers', leftLabel()], ['openScan', 'images', 'Fridge scan', 'Photo → pantry']];
  return `${topBar('Lists')}<div class="tiles">${live.map(([a, i, t, d]) => `<button type="button" class="tile glass" data-act="${a}">${ico(i)}<div><div class="t">${t}</div><div class="s">${esc(d)}</div></div></button>`).join('')}
  ${[['openShop', '', 'cart', 'Shopping mode', 'Big checkboxes for the store'], ['openChores', '', 'check', 'Chores', `${openTasks(t => t.due && t.due <= todayIso()).length} due today`], ['openRoutines', '', 'sparkles', 'Routines', `${D.routine.length} saved`], ['openInv', 'pantry', 'box', 'Pantry', `${D.inv.filter(i => i.area === 'pantry').length} items`], ['openInv', 'home', 'home2', 'Household', 'Supplies and storage'], ['openNotes', '', 'note', 'Notes', 'Shared, private and surprise']].map(([a, arg, i, t, d]) => `<button type="button" class="tile glass" data-act="${a}" data-arg="${arg}">${ico(i)}<div><div class="t">${t}</div><div class="s">${esc(d)}</div></div></button>`).join('')}</div>`;
}

// ---------- meal planning ----------
let MW = 0;
const weekStart = (off = 0) => { const t = dayParts().iso; return isoAdd(t, -((new Date(t + 'T12:00:00Z').getUTCDay() + 6) % 7) + off * 7); };
function mealsSheet() {
  const mon = weekStart(MW), ideas = D.idea.filter(i => i.week === mon && i.status !== 'scheduled');
  const myVote = i => (i.votes || {})[ME.id] || 0, count = (i, v) => Object.values(i.votes || {}).filter(x => x === v).length;
  return `<h2>Meal planning</h2><div class="spread" style="margin-bottom:10px"><button type="button" class="iconbtn" data-act="mealWeek" data-arg="-1" aria-label="Previous week"><svg viewBox="0 0 24 24"><path d="m15 18-6-6 6-6"/></svg></button><b>${MW === 0 ? 'This week' : MW === 1 ? 'Next week' : 'Week of ' + esc(new Date(mon + 'T12:00:00Z').toLocaleDateString(undefined, { timeZone: 'UTC', month: 'short', day: 'numeric' }))}</b><button type="button" class="iconbtn" data-act="mealWeek" data-arg="1" aria-label="Next week">${ico('chev', '')}</button></div>
  <button type="button" class="btn ghost" style="margin-bottom:12px" data-act="openRandom">✨ What should we eat?</button>
  ${[0, 1, 2, 3, 4, 5, 6].map(i => { const iso = isoAdd(mon, i); return `<div class="glass" style="padding:10px 14px;border-radius:16px;margin-bottom:8px"><b class="small">${esc(new Date(iso + 'T12:00:00Z').toLocaleDateString(undefined, { timeZone: 'UTC', weekday: 'long', month: 'short', day: 'numeric' }))}</b>${['breakfast', 'lunch', 'dinner'].map(s => { const m = mealsOn(iso).filter(x => x.slot === s); return `<button type="button" class="row" style="width:100%;padding:6px 0;text-align:left" data-act="mealSlot" data-arg="${iso}|${s}"><span class="dim small" style="width:78px;text-transform:capitalize">${s}</span><span class="grow ${m.length ? '' : 'dim'}">${m.length ? m.map(x => `${x.done ? '✓ ' : ''}${esc(x.name)}`).join(', ') : '+'}</span></button>`; }).join('')}</div>`; }).join('')}
  <h3 style="font-size:17px;margin:18px 0 8px">Suggestions & votes</h3>
  ${ideas.map(i => `<div class="glass" style="padding:10px 14px;border-radius:16px;margin-bottom:8px"><div class="spread"><b>${esc(i.name)}</b><span class="dim small" style="text-transform:capitalize">${esc(i.slot)}</span></div><div class="row" style="margin-top:8px;gap:8px">
    <button type="button" class="chip ${myVote(i) === 1 ? 'on' : ''}" data-act="ideaVote" data-arg="${esc(i.id)}|1" aria-pressed="${myVote(i) === 1}">👍 ${count(i, 1)}</button><button type="button" class="chip ${myVote(i) === -1 ? 'on' : ''}" data-act="ideaVote" data-arg="${esc(i.id)}|-1" aria-pressed="${myVote(i) === -1}">👎 ${count(i, -1)}</button>
    <span class="grow"></span><button type="button" class="tag" data-act="ideaPlan" data-arg="${esc(i.id)}">Plan it</button><button type="button" class="tag" data-act="ideaDrop" data-arg="${esc(i.id)}" aria-label="Remove suggestion">✕</button></div></div>`).join('') || '<p class="dim small">No suggestions for this week yet.</p>'}
  <form data-act="ideaAdd" class="row" style="gap:8px;margin-top:8px"><input id="idN" placeholder="Suggest a meal" maxlength="60" class="grow"><select id="idS" style="width:auto"><option value="dinner">Dinner</option><option value="lunch">Lunch</option><option value="breakfast">Breakfast</option></select><button class="btn" style="width:auto;padding:12px 16px">Add</button></form>`;
}
ACT.openMeals = el => { MW = 0; if (el && el.dataset.arg) { const d = el.dataset.arg, diff = Math.floor((Date.parse(d + 'T12:00:00Z') - Date.parse(weekStart() + 'T12:00:00Z')) / 864e5 / 7); MW = diff; } live(() => openSheet(mealsSheet())); };
ACT.mealWeek = async el => { MW += Number(el.dataset.arg); await ensureRange(weekStart(MW)); live(() => openSheet(mealsSheet())); };
ACT.ideaAdd = async (el, e) => { e.preventDefault(); const n = $('#idN').value.trim(); if (!n) return; if (await save('idea', { name: n, slot: $('#idS').value, week: weekStart(MW) })) { live(() => openSheet(mealsSheet())); } };
ACT.ideaVote = async el => { const [id, v] = el.dataset.arg.split('|'); const i = D.idea.find(x => x.id === id); const cur = (i.votes || {})[ME.id] || 0; try { await api('vote', { id, vote: cur === Number(v) ? 0 : Number(v) }); await loadData(['idea']); live(() => openSheet(mealsSheet())); } catch (x) { toast(x.message); } };
ACT.ideaDrop = async el => { if (await remove('idea', el.dataset.arg)) live(() => openSheet(mealsSheet())); };
ACT.ideaPlan = el => { const i = D.idea.find(x => x.id === el.dataset.arg); if (!i) return; SHEET_LIVE = null; openSheet(mealForm(null, weekStart(MW), i.slot, { name: i.name, recipeId: i.recipeId, ideaId: i.id })); };

const MEAL_KINDS = [['homemade', 'Homemade'], ['quick', 'Quick meal'], ['leftovers', 'Leftovers'], ['takeout', 'Takeout'], ['out', 'Eating out'], ['custom', 'Other']];
function mealForm(m, iso, slot, pre = {}) {
  const ps = people(), who = m ? m.who : ps.map(p => p.id), recs = D.recipe.slice().sort((a, b) => a.name.localeCompare(b.name));
  return `<h2>${m ? 'Edit meal' : 'Plan a meal'}</h2><form data-act="mealSave" data-arg="${m ? esc(m.id) : ''}" data-idea="${esc(pre.ideaId || '')}">
  <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px"><div class="field"><label for="mlD">Date</label><input id="mlD" type="date" value="${esc(m ? m.date : iso)}"></div><div class="field"><label for="mlS">Meal</label><select id="mlS">${['breakfast', 'lunch', 'dinner'].map(s => `<option value="${s}" ${(m ? m.slot : slot) === s ? 'selected' : ''} style="text-transform:capitalize">${s[0].toUpperCase() + s.slice(1)}</option>`).join('')}</select></div></div>
  ${recs.length ? `<div class="field"><label for="mlR">From a recipe (optional)</label><select id="mlR" data-act="mealRecipe"><option value="">—</option>${recs.map(r => `<option value="${esc(r.id)}" ${(m ? m.recipeId : pre.recipeId) === r.id ? 'selected' : ''}>${esc(r.name)}</option>`).join('')}</select></div>` : ''}
  <div class="field"><label for="mlN">What are you having?</label><input id="mlN" maxlength="60" value="${esc(m ? m.name : (pre.name || ''))}" required></div>
  ${Daily.fields(m,"ml")}
  <div class="field"><label for="mlK">Kind</label><select id="mlK">${MEAL_KINDS.map(([k, n]) => `<option value="${k}" ${m && m.kind === k ? 'selected' : ''}>${n}</option>`).join('')}</select></div>
  <div class="field"><label>Who’s eating</label><div class="row" style="gap:14px">${ps.map(p => `<label class="row" style="gap:6px"><input type="checkbox" data-who="${esc(p.id)}" style="width:22px;height:22px" ${who.includes(p.id) ? 'checked' : ''}>${esc(p.name)}</label>`).join('')}</div></div>
  <div class="field"><label for="mlC">Who’s cooking (optional)</label><select id="mlC"><option value="">—</option>${ps.map(p => `<option value="${esc(p.id)}" ${m && m.cook === p.id ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select></div>
  <div class="field"><label for="mlNo">Notes (optional)</label><input id="mlNo" maxlength="300" value="${esc(m ? m.notes : '')}"></div>
  ${m ? `<label class="row" style="margin-bottom:12px"><input id="mlDone" type="checkbox" style="width:22px;height:22px" ${m.done ? 'checked' : ''}><span>We had it</span></label>` : ''}
  <button class="btn">${m ? 'Save' : 'Add to the plan'}</button></form>
  ${m && m.recipeId && !m.done ? `<button type="button" class="btn ghost" style="margin-top:10px" data-act="mealCooked" data-arg="${esc(m.id)}">We made it — update the pantry</button>` : ''}
  ${m ? `<div class="field" style="margin-top:14px"><label for="mlTo">Copy or move to another day</label><input id="mlTo" type="date"></div><div class="btns"><button type="button" class="btn ghost" data-act="mealCopy" data-arg="${esc(m.id)}">Copy</button><button type="button" class="btn ghost" data-act="mealMove" data-arg="${esc(m.id)}">Move</button><button type="button" class="btn bad" data-act="mealDelete" data-arg="${esc(m.id)}">Delete</button></div>` : ''}`;
}
ACT.mealSlot = el => { const [iso, slot] = el.dataset.arg.split('|'); const m = mealsOn(iso).find(x => x.slot === slot); SHEET_LIVE = null; openSheet(mealForm(m || null, iso, slot)); };
ACT.mealOpen = el => { const m = D.meal.find(x => x.id === el.dataset.arg); if (m) { SHEET_LIVE = null; openSheet(mealForm(m)); } };
ACT.mealRecipe = el => { const r = D.recipe.find(x => x.id === el.value); if (r && !$('#mlN').value) $('#mlN').value = r.name; else if (r) $('#mlN').value = r.name; };
const mealFromForm = () => ({ time:$('#mlTm').value, duration:+$('#mlDuration').value||30, date: $('#mlD').value, slot: $('#mlS').value, recipeId: $('#mlR') ? $('#mlR').value : '', name: $('#mlN').value, kind: $('#mlK').value, who: [...document.querySelectorAll('[data-who]')].filter(x => x.checked).map(x => x.dataset.who), cook: $('#mlC').value, notes: $('#mlNo').value, done: $('#mlDone') ? $('#mlDone').checked : false });
ACT.mealSave = async (el, e) => {
  e.preventDefault(); const id = el.dataset.arg, old = id && D.meal.find(x => x.id === id), item = mealFromForm();
  if (old) Object.assign(item, { id, version: old.version });
  if (await save('meal', item)) { if (el.dataset.idea) { try { await api('vote', { id: el.dataset.idea, vote: (D.idea.find(x => x.id === el.dataset.idea)?.votes || {})[ME.id] || 0, scheduled: true }); await loadData(['idea']); } catch {} } closeSheet(); refresh(); toast('Meal saved'); }
};
ACT.mealCopy = async el => { const m = D.meal.find(x => x.id === el.dataset.arg), to = $('#mlTo').value; if (!to) return toast('Pick a day'); const { id, version, kind, owner, updated, updatedBy, ...rest } = m; if (await save('meal', { ...rest, kind: m.kind, date: to, done: false })) { closeSheet(); refresh(); toast('Copied'); } };
ACT.mealMove = async el => { const m = D.meal.find(x => x.id === el.dataset.arg), to = $('#mlTo').value; if (!to) return toast('Pick a day'); const { kind, owner, updated, updatedBy, ...rest } = m; if (await save('meal', { ...rest, kind: m.kind, date: to })) { closeSheet(); refresh(); toast('Moved'); } };
ACT.mealDelete = async el => { if (await remove('meal', el.dataset.arg)) { closeSheet(); refresh(); toast('Removed from the plan'); } };

// ---------- What should we eat? ----------
let RND = { slot: 'dinner', max: 0, fav: false, fresh: true, pick: null };
function candidates() {
  const recent = new Set(D.meal.filter(m => m.date >= isoAdd(dayParts().iso, -7) && m.date <= dayParts().iso).map(m => m.recipeId || m.name.toLowerCase()));
  return D.recipe.filter(r => (!r.slots || !r.slots.length || r.slots.includes(RND.slot)) && (!RND.max || ((r.prep || 0) + (r.cook || 0)) <= RND.max) && (!RND.fav || (r.favs || []).length) && (!RND.fresh || !(recent.has(r.id) || recent.has(r.name.toLowerCase()))));
}
function randomSheet() {
  const c = candidates(), p = RND.pick && c.find(r => r.id === RND.pick);
  return `<h2>What should we eat?</h2>
  <div class="seg">${['breakfast', 'lunch', 'dinner'].map(s => `<button type="button" class="${RND.slot === s ? 'on' : ''}" data-act="rndSet" data-arg="slot|${s}" style="text-transform:capitalize">${s}</button>`).join('')}</div>
  <div class="chips" style="margin-bottom:12px"><button type="button" class="chip ${RND.max === 30 ? 'on' : ''}" data-act="rndSet" data-arg="max|30">Under 30 min</button><button type="button" class="chip ${RND.fav ? 'on' : ''}" data-act="rndSet" data-arg="fav">Favorites</button><button type="button" class="chip ${RND.fresh ? 'on' : ''}" data-act="rndSet" data-arg="fresh">Not eaten this week</button></div>
  <div class="glass card" style="text-align:center;min-height:130px">${p ? `<p class="dim small" style="margin:0">How about…</p><p class="head" style="font-size:26px;margin:6px 0">${esc(p.name)}</p><p class="dim small" style="margin:0">${[p.cuisine, (p.prep || p.cook) ? `${(p.prep || 0) + (p.cook || 0)} min` : '', (p.favs || []).length ? '★ favorite' : ''].filter(Boolean).map(esc).join(' · ')}</p>` : `<p class="dim" style="margin-top:30px">${D.recipe.length ? (c.length ? 'Tap “Pick one”.' : 'No recipes match those filters.') : 'Save a few recipes first, then DayWeaver can pick for you.'}</p>`}</div>
  <div class="btns"><button type="button" class="btn ghost" data-act="rndRoll" ${c.length ? '' : 'disabled'}>${p ? 'Reroll' : 'Pick one'}</button>${p ? `<button type="button" class="btn" data-act="rndAdd" data-arg="${esc(p.id)}">Add to plan</button>` : ''}</div>
  ${p ? `<div class="field" style="margin-top:12px"><label for="rnD">For</label><input id="rnD" type="date" value="${esc(dayParts().iso)}"></div>` : ''}`;
}
ACT.openRandom = () => { RND.pick = null; SHEET_LIVE = null; openSheet(randomSheet()); };
ACT.rndSet = el => { const [k, v] = el.dataset.arg.split('|'); if (k === 'slot') RND.slot = v; else if (k === 'max') RND.max = RND.max ? 0 : 30; else RND[k] = !RND[k]; RND.pick = null; openSheet(randomSheet()); };
ACT.rndRoll = () => { const c = candidates().filter(r => r.id !== RND.pick); const pool = c.length ? c : candidates(); if (!pool.length) return; RND.pick = pool[Math.floor(Math.random() * pool.length)].id; openSheet(randomSheet()); };
ACT.rndAdd = async el => { const r = D.recipe.find(x => x.id === el.dataset.arg); if (await save('meal', { date: $('#rnD').value, slot: RND.slot, name: r.name, recipeId: r.id, kind: 'homemade' })) { closeSheet(); refresh(); toast(`${r.name} is on the plan`); } };

// ---------- recipes ----------
let RQ = '';
const parseIng = line => { const m = String(line).trim().match(/^(\d+(?:[.,]\d+)?|\d+\/\d+|\d+ \d+\/\d+)?\s*(cups?|tbsp|tsp|oz|lbs?|g|kg|ml|l|cloves?|cans?|pkg|packages?|slices?|pinch|bunch|pieces?)?\.?\s+(.*)$/i); if (!m || !m[3]) return { qty: null, unit: '', name: String(line).trim() }; let q = m[1] || ''; if (/ /.test(q)) { const [w, f] = q.split(' '); const [a, b] = f.split('/'); q = Number(w) + a / b; } else if (/\//.test(q)) { const [a, b] = q.split('/'); q = a / b; } return { qty: q === '' ? null : Number(String(q).replace(',', '.')), unit: (m[2] || '').toLowerCase().replace(/s$/, '').replace(/^lb$/, 'lb'), name: m[3].trim() }; };
const ingText = i => `${i.qty != null ? (+i.qty.toFixed(2)) + ' ' : ''}${i.unit ? i.unit + ' ' : ''}${i.name}`;
function recipesSheet() {
  const q = RQ.toLowerCase(), list = D.recipe.filter(r => !q || r.name.toLowerCase().includes(q) || (r.tags || []).some(t => t.includes(q)) || (r.cuisine || '').toLowerCase().includes(q)).sort((a, b) => ((b.favs || []).includes(ME.id) - (a.favs || []).includes(ME.id)) || a.name.localeCompare(b.name));
  return `<h2>Recipes</h2><div class="row" style="gap:8px;margin-bottom:12px"><input id="rcQ" placeholder="Search recipes" value="${esc(RQ)}" data-act="recipeSearch" class="grow" aria-label="Search recipes"><button type="button" class="btn" style="width:auto;padding:12px 16px" data-act="recipeNew">+ New</button><button type="button" class="btn ghost" style="width:auto;padding:12px 14px" data-act="recipeSnap" aria-label="Recipe from a link or screenshot">📸 Snap</button></div>
  <div class="glass card list" style="padding:4px 14px">${list.map(r => `<button type="button" data-act="recipeOpen" data-arg="${esc(r.id)}">${(r.favs || []).includes(ME.id) ? '<span aria-label="Favorite">★</span>' : ico('note')}<span class="grow"><span style="display:block;font-weight:600">${esc(r.name)}</span><span class="dim tiny">${[r.cuisine, (r.prep || r.cook) ? `${(r.prep || 0) + (r.cook || 0)} min` : '', `${(r.ingredients || []).length} ingredients`].filter(Boolean).map(esc).join(' · ')}</span></span>${ico('chev')}</button>`).join('') || `<div class="li dim small">${D.recipe.length ? 'No matches.' : 'No recipes yet. Add your go-to meals and they’ll show up in the planner and “What should we eat?”.'}</div>`}</div>`;
}
ACT.openRecipes = () => { RQ = ''; live(() => openSheet(recipesSheet())); };
ACT.recipeSearch = el => { RQ = el.value; const pos = el.selectionStart; openSheet(recipesSheet()); const i = $('#rcQ'); i.focus(); i.setSelectionRange(pos, pos); };
function recipeView(r) {
  const fav = (r.favs || []).includes(ME.id);
  return `<div class="spread"><h2 style="margin:0">${esc(r.name)}</h2><button type="button" class="iconbtn" data-act="recipeFav" data-arg="${esc(r.id)}" aria-pressed="${fav}" aria-label="${fav ? 'Remove from favorites' : 'Add to favorites'}"><span style="font-size:20px;color:var(--accent)">${fav ? '★' : '☆'}</span></button></div>
  <p class="dim small">${[r.cuisine, r.servings ? `Serves ${r.servings}` : '', r.prep ? `Prep ${r.prep} min` : '', r.cook ? `Cook ${r.cook} min` : ''].filter(Boolean).map(esc).join(' · ')}</p>${r.description ? `<p>${esc(r.description)}</p>` : ''}
  ${(r.ingredients || []).length ? `<h3 style="font-size:17px;margin:14px 0 6px">Ingredients</h3><ul style="margin:0;padding-left:20px">${r.ingredients.map(i => `<li>${esc(ingText(i))}</li>`).join('')}</ul>` : ''}
  ${(r.steps || []).length ? `<h3 style="font-size:17px;margin:14px 0 6px">Steps</h3><ol style="margin:0;padding-left:20px">${r.steps.map(s => `<li style="margin-bottom:6px">${esc(s)}</li>`).join('')}</ol>` : ''}
  ${r.notes ? `<p class="dim small">${esc(r.notes)}</p>` : ''}${r.sourceUrl ? `<p class="small"><a href="${esc(r.sourceUrl)}" target="_blank" rel="noopener noreferrer">Original recipe ↗</a></p>` : ''}
  ${(r.steps || []).length ? `<button type="button" class="btn" style="margin-top:14px;min-height:54px;font-size:18px" data-act="cookStart" data-arg="${esc(r.id)}">👩‍🍳 Cook along</button>` : ''}
  <div class="btns"><button type="button" class="btn" data-act="recipePlan" data-arg="${esc(r.id)}">Add to meal plan</button><button type="button" class="btn ghost" data-act="recipeGroceries" data-arg="${esc(r.id)}">Ingredients → groceries</button></div>
  <div class="btns"><button type="button" class="btn ghost" data-act="recipeEdit" data-arg="${esc(r.id)}">Edit</button><button type="button" class="btn bad" data-act="recipeDelete" data-arg="${esc(r.id)}">Delete</button></div>`;
}
function recipeForm(r) {
  const edit = !!(r && r.id);
  return `<h2>${edit ? 'Edit recipe' : 'New recipe'}</h2>${r && r._via ? `<p class="small glass card" style="padding:10px 14px;margin:-4px 0 12px">✨ Filled in from ${r._via === 'page' ? 'the recipe page' : 'your link or picture by AI'} — check it over, then save.</p>` : ''}<form data-act="recipeSave" data-arg="${edit ? esc(r.id) : ''}">
  <div class="field"><label for="rcN">Name</label><input id="rcN" maxlength="60" value="${esc(r ? r.name : '')}" required></div>
  <div class="field"><label for="rcDs">Short description (optional)</label><input id="rcDs" maxlength="300" value="${esc(r ? r.description : '')}"></div>
  <div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px"><div class="field"><label for="rcSv">Serves</label><input id="rcSv" inputmode="numeric" value="${esc(r && r.servings || '')}"></div><div class="field"><label for="rcP">Prep min</label><input id="rcP" inputmode="numeric" value="${esc(r && r.prep || '')}"></div><div class="field"><label for="rcCk">Cook min</label><input id="rcCk" inputmode="numeric" value="${esc(r && r.cook || '')}"></div></div>
  <div class="field"><label>Good for</label><div class="row" style="gap:14px">${['breakfast', 'lunch', 'dinner'].map(s => `<label class="row" style="gap:6px;text-transform:capitalize"><input type="checkbox" data-slot="${s}" style="width:22px;height:22px" ${r && (r.slots || []).includes(s) ? 'checked' : ''}>${s}</label>`).join('')}</div></div>
  <div class="field"><label for="rcI">Ingredients — one per line, like “2 cup heavy cream”</label><textarea id="rcI" rows="7" style="width:100%;background:var(--surface2);border:1px solid var(--line);border-radius:14px;padding:12px;color:var(--text);font:inherit">${esc(r ? (r.ingredients || []).map(ingText).join('\n') : '')}</textarea></div>
  <div class="field"><label for="rcSt">Steps — one per line</label><textarea id="rcSt" rows="6" style="width:100%;background:var(--surface2);border:1px solid var(--line);border-radius:14px;padding:12px;color:var(--text);font:inherit">${esc(r ? (r.steps || []).join('\n') : '')}</textarea></div>
  <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px"><div class="field"><label for="rcCu">Cuisine</label><input id="rcCu" maxlength="30" value="${esc(r ? r.cuisine : '')}"></div><div class="field"><label for="rcT">Tags (commas)</label><input id="rcT" maxlength="120" value="${esc(r ? (r.tags || []).join(', ') : '')}"></div></div>
  <div class="field"><label for="rcU">Link to the original (optional)</label><input id="rcU" type="url" inputmode="url" value="${esc(r ? r.sourceUrl : '')}" placeholder="https://"></div>
  <div class="field"><label for="rcNo">Notes (optional)</label><input id="rcNo" maxlength="500" value="${esc(r ? r.notes : '')}"></div>
  <button class="btn">${edit ? 'Save' : 'Save recipe'}</button></form>`;
}
ACT.recipeNew = () => { SHEET_LIVE = null; openSheet(recipeForm(null)); };
ACT.recipeOpen = el => { const id = el.dataset.arg; live(() => { const r = D.recipe.find(x => x.id === id); if (r) openSheet(recipeView(r)); else closeSheet(); }); };
ACT.recipeEdit = el => { SHEET_LIVE = null; openSheet(recipeForm(D.recipe.find(x => x.id === el.dataset.arg))); };
ACT.recipeSave = async (el, e) => {
  e.preventDefault(); const id = el.dataset.arg, old = id && D.recipe.find(x => x.id === id);
  const item = { name: $('#rcN').value, description: $('#rcDs').value, servings: $('#rcSv').value || null, prep: $('#rcP').value || null, cook: $('#rcCk').value || null, slots: [...document.querySelectorAll('[data-slot]')].filter(x => x.checked).map(x => x.dataset.slot),
    ingredients: $('#rcI').value.split('\n').map(s => s.trim()).filter(Boolean).map(parseIng), steps: $('#rcSt').value.split('\n').map(s => s.trim()).filter(Boolean), cuisine: $('#rcCu').value, tags: $('#rcT').value.split(',').map(s => s.trim()).filter(Boolean), sourceUrl: $('#rcU').value, notes: $('#rcNo').value };
  if (old) Object.assign(item, { id, version: old.version });
  const r = await save('recipe', item); if (r) { toast('Recipe saved'); live(() => { const x = D.recipe.find(y => y.id === r.id); if (x) openSheet(recipeView(x)); }); }
};
ACT.recipeFav = async el => { const r = D.recipe.find(x => x.id === el.dataset.arg); try { await api('fav', { id: r.id, on: !(r.favs || []).includes(ME.id) }); await loadData(['recipe']); if (SHEET_LIVE) SHEET_LIVE(); } catch (x) { toast(x.message); } };
ACT.recipeDelete = async el => { if (await remove('recipe', el.dataset.arg)) { live(() => openSheet(recipesSheet())); toast('Recipe deleted'); } };
ACT.recipePlan = el => { const r = D.recipe.find(x => x.id === el.dataset.arg); SHEET_LIVE = null; openSheet(mealForm(null, dayParts().iso, (r.slots || [])[0] || 'dinner', { name: r.name, recipeId: r.id })); };
ACT.recipeGroceries = async el => { const r = D.recipe.find(x => x.id === el.dataset.arg); const n = await addIngredients([{ recipe: r, ref: '' }]); toast(n ? `${n} item${n === 1 ? '' : 's'} added to groceries` : 'Everything’s already on the list'); };

// ---------- groceries ----------
const CATS = [['produce', 'Produce'], ['meat', 'Meat & seafood'], ['dairy', 'Dairy'], ['frozen', 'Frozen'], ['bakery', 'Bakery'], ['pantry', 'Pantry'], ['beverages', 'Beverages'], ['household', 'Household'], ['pet', 'Pet supplies'], ['personal', 'Personal care'], ['other', 'Other']];
const CAT_KW = [['produce', /\b(apple|banana|lettuce|tomato|onion|garlic|potato|pepper|carrot|spinach|lemon|lime|avocado|fruit|berries|herb|cilantro|parsley|broccoli|cucumber|mushroom)/], ['meat', /\b(chicken|beef|pork|turkey|bacon|sausage|steak|fish|salmon|shrimp|ham|ground)/], ['dairy', /\b(milk|cheese|butter|yogurt|cream|egg|parmesan|mozzarella|cheddar|sour cream)/], ['frozen', /\b(frozen|ice cream|pizza rolls)/], ['bakery', /\b(bread|bun|bagel|tortilla|roll)/], ['beverages', /\b(juice|soda|coffee|tea|water|drink)/], ['household', /\b(paper towel|toilet|detergent|soap|trash bag|sponge|foil|wrap)/], ['pet', /\b(cat|litter|dog|pet|treats)/], ['personal', /\b(shampoo|toothpaste|deodorant|lotion|razor)/], ['pantry', /\b(pasta|fettuccine|spaghetti|penne|noodle|rice|flour|sugar|oil|sauce|beans|cereal|spice|salt|pepper flakes|broth|can|seasoning)/]];
const guessCat = n => { const s = n.toLowerCase(); for (const [c, re] of CAT_KW) if (re.test(s)) return c; return 'other'; };
let HIDE_DONE = false;
function groceriesSheet() {
  const items = D.gitem, left = items.filter(i => !i.done), done = items.length - left.length, pct = items.length ? Math.round(done / items.length * 100) : 0;
  const groups = CATS.map(([k, n]) => [n, items.filter(i => i.category === k && (!HIDE_DONE || !i.done)).sort((a, b) => a.done - b.done || (b.priority === 'high') - (a.priority === 'high') || a.name.localeCompare(b.name))]).filter(g => g[1].length);
  return `<div class="spread"><h2 style="margin:0">Groceries</h2><span class="dim small">${left.length} left</span></div>
  <div class="meter" style="height:8px;background:var(--surface2);border-radius:9px;margin:10px 0 14px;overflow:hidden" role="progressbar" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100" aria-label="Shopping progress"><i style="display:block;height:100%;width:${pct}%;background:var(--accent)"></i></div>
  <form data-act="gAdd" class="row" style="gap:8px;margin-bottom:12px"><input id="gN" placeholder="Add an item, like “2 lb chicken”" maxlength="60" class="grow" autocomplete="off" enterkeyhint="done" aria-label="Add an item"><button class="btn" style="width:auto;padding:12px 16px">Add</button></form>
  ${PARTNER?`<button type="button" class="chip" style="margin-bottom:10px" data-act="requestGrocery">Request item from ${esc(PARTNER.name)}</button>`:''}
  ${groups.map(([n, list]) => `<div class="glass card" style="padding:10px 14px"><p class="small" style="margin:2px 0 4px;color:var(--accent);font-weight:700">${esc(n)}</p>${list.map(i => `<div class="row" style="padding:6px 0;min-height:48px"><button type="button" data-act="gTick" data-arg="${esc(i.id)}" aria-pressed="${i.done}" aria-label="${i.done ? 'Mark not bought' : 'Mark bought'}: ${esc(i.name)}" style="width:32px;height:32px;border-radius:50%;border:2px solid ${i.done ? 'var(--accent)' : 'var(--dim)'};background:${i.done ? 'var(--accent)' : 'transparent'};color:var(--accent-ink);flex:none">${i.done ? '✓' : ''}</button>
    <button type="button" class="grow" style="text-align:left" data-act="gEdit" data-arg="${esc(i.id)}"><span style="${i.done ? 'text-decoration:line-through;opacity:.55' : ''}">${i.priority === 'high' ? '❗ ' : ''}${esc(i.name)}${i.qty != null ? ` <span class="dim small">${esc(+i.qty)}${i.unit ? ' ' + esc(i.unit) : ''}</span>` : ''}</span>${i.source === 'recipe' ? `<span class="dim tiny" style="display:block">for ${esc(i.refs.map(r => D.meal.find(m => m.id === r)?.name).filter(Boolean).slice(0, 2).join(', ') || 'a recipe')}</span>` : ''}${i.assigned ? `<span class="dim tiny" style="display:block">${esc(nameOf(i.assigned))} is getting it</span>` : ''}</button></div>`).join('')}</div>`).join('') || '<div class="glass card"><p class="dim" style="margin:0">The list is empty. Add items above, or pull them from your meal plan.</p></div>'}
  <button type="button" class="btn" style="margin-bottom:10px" data-act="openShop">🛒 Start shopping mode</button>
  <button type="button" class="btn ghost" data-act="gFromPlan">Add what the next 7 days of meals need</button>
  <div class="btns"><button type="button" class="btn ghost" data-act="gHide">${HIDE_DONE ? 'Show checked' : 'Hide checked'}</button>${done ? `<button type="button" class="btn ghost" data-act="gClear">Clear ${done} checked</button>` : ''}</div>`;
}
ACT.openGroceries = () => live(() => openSheet(groceriesSheet()));
const reGroceries = () => { if (SHEET_LIVE) SHEET_LIVE(); };
ACT.gAdd = async (el, e) => { e.preventDefault(); const raw = $('#gN').value.trim(); if (!raw) return; const p = parseIng(raw); const it = await save('gitem', { name: p.name, qty: p.qty, unit: p.unit, category: guessCat(p.name) }); if (it) { reGroceries(); const i = $('#gN'); if (i) i.focus(); } };
ACT.gTick = async el => { const i = D.gitem.find(x => x.id === el.dataset.arg); if (!i) return; i.done = !i.done; reGroceries(); try { const r=await api('tick', { id: i.id, done: i.done }); if(!r?.queued && i.done && D.gitem.every(g=>g.done)) DWLook.finish(); } catch (x) { i.done = !i.done; reGroceries(); toast(x.message); } };
ACT.gHide = () => { HIDE_DONE = !HIDE_DONE; reGroceries(); };
ACT.gClear = async () => { const done = D.gitem.filter(i => i.done); for (const i of done) await api('remove', { id: i.id }).catch(() => {}); await loadData(['gitem']); reGroceries(); toast('Cleared'); };
ACT.gEdit = el => { const i = D.gitem.find(x => x.id === el.dataset.arg); if (!i) return; SHEET_LIVE = null; openSheet(`<h2>Edit item</h2><form data-act="gSave" data-arg="${esc(i.id)}"><div class="field"><label for="giN">Item</label><input id="giN" maxlength="50" value="${esc(i.name)}" required></div>
  <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px"><div class="field"><label for="giQ">Quantity</label><input id="giQ" inputmode="decimal" value="${esc(i.qty ?? '')}"></div><div class="field"><label for="giU">Unit</label><input id="giU" maxlength="14" value="${esc(i.unit)}"></div></div>
  <div class="field"><label for="giC">Aisle</label><select id="giC">${CATS.map(([k, n]) => `<option value="${k}" ${i.category === k ? 'selected' : ''}>${n}</option>`).join('')}</select></div>
  <div class="field"><label for="giA">Who’s getting it</label><select id="giA"><option value="">Either of us</option>${people().map(p => `<option value="${esc(p.id)}" ${i.assigned === p.id ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select></div>
  <div class="field"><label for="giS">Store (optional)</label><input id="giS" maxlength="30" value="${esc(i.store)}"></div><div class="field"><label for="giNo">Notes (optional)</label><input id="giNo" maxlength="200" value="${esc(i.notes)}"></div>
  <label class="row" style="margin-bottom:12px"><input id="giP" type="checkbox" style="width:22px;height:22px" ${i.priority === 'high' ? 'checked' : ''}><span>Important</span></label>
  <button class="btn">Save</button></form><div class="btns"><button type="button" class="btn bad" data-act="gDelete" data-arg="${esc(i.id)}">Delete</button></div>`); };
ACT.gSave = async (el, e) => { e.preventDefault(); const i = D.gitem.find(x => x.id === el.dataset.arg); if (!i) return; const it = await save('gitem', { id: i.id, version: i.version, name: $('#giN').value, qty: $('#giQ').value === '' ? null : $('#giQ').value, unit: $('#giU').value, category: $('#giC').value, assigned: $('#giA').value, store: $('#giS').value, notes: $('#giNo').value, priority: $('#giP').checked ? 'high' : 'normal', done: i.done, source: i.source, refs: i.refs }); if (it) ACT.openGroceries(); };
ACT.gDelete = async el => { if (await remove('gitem', el.dataset.arg)) ACT.openGroceries(); };
// Meal plan -> groceries: combine the same ingredient (same unit), skip what's already on the list, never touch manual items
async function addIngredients(sources) {
  const need = new Map();
  for (const { recipe, ref } of sources) for (const ing of recipe.ingredients || []) {
    const key = `${ing.name.toLowerCase()}|${ing.unit}`; const cur = need.get(key) || { name: ing.name, unit: ing.unit, qty: null, refs: [] };
    if (ing.qty != null) cur.qty = (cur.qty || 0) + ing.qty; if (ref && !cur.refs.includes(ref)) cur.refs.push(ref); need.set(key, cur);
  }
  const onList = new Set(D.gitem.filter(i => !i.done).map(i => i.name.toLowerCase()));
  const items = [...need.values()].filter(n => !onList.has(n.name.toLowerCase())).map(n => ({ name: n.name, qty: n.qty, unit: n.unit, category: guessCat(n.name), source: 'recipe', refs: n.refs }));
  if (!items.length) return 0;
  try { const r = await api('bulk-groceries', { items: items.slice(0, 100) }); await loadData(['gitem']); reGroceries(); return r.added; } catch (x) { toast(x.message); return 0; }
}
ACT.gFromPlan = async () => {
  const t = dayParts().iso, end = isoAdd(t, 6);
  const src = D.meal.filter(m => m.date >= t && m.date <= end && m.recipeId).map(m => ({ recipe: D.recipe.find(r => r.id === m.recipeId), ref: m.id })).filter(s => s.recipe);
  if (!src.length) return toast('No meals with recipes in the next 7 days');
  const n = await addIngredients(src); toast(n ? `${n} item${n === 1 ? '' : 's'} added` : 'Everything they need is already on the list');
};

// ---------- Phase 3: household ----------
const todayIso = () => dayParts().iso;
const daysTo = iso => Math.round((Date.parse(iso + 'T12:00:00Z') - Date.parse(todayIso() + 'T12:00:00Z')) / 864e5);
const whenLabel = iso => { if (!iso) return 'No date'; const n = daysTo(iso); return n < 0 ? `Overdue ${-n}d` : n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : n < 7 ? new Date(iso + 'T12:00:00Z').toLocaleDateString(undefined, { timeZone: 'UTC', weekday: 'long' }) : new Date(iso + 'T12:00:00Z').toLocaleDateString(undefined, { timeZone: 'UTC', month: 'short', day: 'numeric' }); };
const ta = (id, val, rows = 5) => `<textarea id="${id}" rows="${rows}" style="width:100%;background:var(--surface2);border:1px solid var(--line);border-radius:14px;padding:12px;color:var(--text);font:inherit">${esc(val || '')}</textarea>`;
const grid2 = inner => `<div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px">${inner}</div>`;
function snack(msg, undo) {
  let el = $('#snack'); if (!el) { el = document.createElement('div'); el.id = 'snack'; el.className = 'toast'; el.setAttribute('role', 'status'); document.body.appendChild(el); }
  el.innerHTML = `${esc(msg)}${undo ? ` <button type="button" data-act="snackUndo" style="margin-left:10px;font-weight:800;color:var(--accent);text-decoration:underline">Undo</button>` : ''}`; SNACK_UNDO = undo || null;
  el.classList.add('on'); clearTimeout(snack.t); snack.t = setTimeout(() => { el.classList.remove('on'); SNACK_UNDO = null; }, 5000);
}
let SNACK_UNDO = null; ACT.snackUndo = async () => { const f = SNACK_UNDO; SNACK_UNDO = null; $('#snack').classList.remove('on'); if (f) await f(); };

// ---------- chores ----------
const assignText = t => t.assign === 'both' ? 'Both of you' : t.assign === 'either' ? 'Either of you' : t.assign === 'rotate' ? `${nameOf(t.who) || '—'}’s turn` : (nameOf(t.who) || 'Either of you');
const ruleText = r => !r || r.freq === 'none' ? '' : r.freq === 'daily' ? (r.every > 1 ? `Every ${r.every} days` : 'Daily') : r.freq === 'monthly' ? (r.every > 1 ? `Every ${r.every} months` : 'Monthly') : `${r.every > 1 ? `Every ${r.every} weeks` : 'Weekly'}${r.days && r.days.length ? ' · ' + r.days.map(d => ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][d]).join(', ') : ''}`;
const openTasks = (filter = () => true) => D.task.filter(t => !t.done && !t._hold && filter(t)).sort((a, b) => (a.due || '9999').localeCompare(b.due || '9999') || (b.priority === 'high') - (a.priority === 'high'));
function taskRow(t) {
  const late = t.due && daysTo(t.due) < 0, sub = (t.subtasks || []).length ? ` · ${t.subtasks.filter(s => s.done).length}/${t.subtasks.length}` : '';
  return `<div class="row" style="padding:7px 0;min-height:52px"><button type="button" data-act="taskDone" data-arg="${esc(t.id)}" aria-label="Mark done: ${esc(t.title)}" style="width:30px;height:30px;border-radius:50%;border:2px solid ${late ? 'var(--bad)' : 'var(--dim)'};flex:none"></button>
  <button type="button" class="grow" style="text-align:left" data-act="taskOpen" data-arg="${esc(t.id)}"><span style="display:block;font-weight:600">${t.priority === 'high' ? '❗ ' : ''}${esc(t.title)}</span><span class="dim tiny">${esc([whenLabel(t.due), assignText(t), ruleText(t.rule)].filter(Boolean).join(' · '))}${esc(sub)}</span></button></div>`;
}
let CHV = 'due';
function choresSheet() {
  const t = todayIso(), wk = isoAdd(t, 7);
  const list = CHV === 'due' ? openTasks(x => !x.due || x.due <= wk) : CHV === 'all' ? openTasks() : [];
  const hist = CHV === 'done' ? D.task.flatMap(x => (x.history || []).map(h => ({ ...h, title: x.title, id: x.id }))).concat(D.task.filter(x => x.done).map(x => ({ by: (x.history || []).at(-1)?.by, at: x.doneAt, title: x.title, id: x.id }))).sort((a, b) => b.at - a.at).slice(0, 40) : [];
  return `<div class="spread"><h2 style="margin:0">Chores</h2><button type="button" class="btn" style="width:auto;padding:10px 16px" data-act="taskNew">+ Add</button></div>
  <div class="seg" style="margin-top:12px">${[['due', 'This week'], ['all', 'All'], ['done', 'History']].map(([k, n]) => `<button type="button" class="${CHV === k ? 'on' : ''}" data-act="chView" data-arg="${k}">${n}</button>`).join('')}</div>
  ${CHV === 'done' ? `<div class="glass card list" style="padding:4px 14px">${hist.map(h => `<div class="li"><span class="grow"><span style="display:block">${esc(h.title)}</span><span class="dim tiny">${esc(nameOf(h.by) || 'Someone')} · ${esc(new Date(h.at).toLocaleString())}</span></span></div>`).join('') || '<div class="li dim small">Nothing finished yet.</div>'}</div>`
    : `<div class="glass card" style="padding:6px 14px">${list.map(taskRow).join('') || `<p class="dim small" style="padding:8px 0;margin:0">${CHV === 'due' ? 'Nothing due this week. 🎉' : 'No chores yet.'}</p>`}</div>`}
  <p class="dim tiny" style="margin:6px 2px 0">No scores or rankings — just what needs doing and whose turn it is.</p>`;
}
ACT.openChores = () => { CHV = 'due'; live(() => openSheet(choresSheet())); };
ACT.chView = el => { CHV = el.dataset.arg; live(() => openSheet(choresSheet())); };
function taskForm(t, pre = {}) {
  const x = t || { title: '', category: pre.category || 'home', assign: 'either', who: '', due: pre.due || todayIso(), time: '', rule: { freq: 'none', every: 1, days: [] }, subtasks: [], notes: '', priority: 'normal', petId: pre.petId || '', vehicleId: pre.vehicleId || '' };
  const asg = x.assign === 'person' ? (x.who === ME.id ? 'me' : 'partner') : x.assign;
  return `<h2>${t ? 'Edit task' : 'New task'}</h2><form data-act="taskSave" data-arg="${t ? esc(t.id) : ''}">
  <div class="field"><label for="tkT">What needs doing</label><input id="tkT" maxlength="80" value="${esc(x.title)}" required></div>
  ${grid2(`<div class="field"><label for="tkC">Category</label><select id="tkC">${[['home', 'Home'], ['kitchen', 'Kitchen'], ['laundry', 'Laundry'], ['outdoor', 'Outdoor'], ['errand', 'Errand'], ['pet', 'Pet care'], ['vehicle', 'Vehicle'], ['other', 'Other']].map(([k, n]) => `<option value="${k}" ${x.category === k ? 'selected' : ''}>${n}</option>`).join('')}</select></div>
  <div class="field"><label for="tkA">Who</label><select id="tkA"><option value="either" ${asg === 'either' ? 'selected' : ''}>Either of us</option><option value="me" ${asg === 'me' ? 'selected' : ''}>Me</option>${PARTNER ? `<option value="partner" ${asg === 'partner' ? 'selected' : ''}>${esc(PARTNER.name)}</option><option value="both" ${asg === 'both' ? 'selected' : ''}>Both of us</option><option value="rotate" ${asg === 'rotate' ? 'selected' : ''}>Take turns</option>` : ''}</select></div>`)}
  ${D.pet.length ? `<div class="field"><label for="tkP">Pet (optional)</label><select id="tkP"><option value="">—</option>${D.pet.map(p => `<option value="${esc(p.id)}" ${x.petId === p.id ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select></div>` : ''}
  ${grid2(`<div class="field"><label for="tkD">Due</label><input id="tkD" type="date" value="${esc(x.due)}"></div><div class="field"><label for="tkTm">Time (optional)</label><input id="tkTm" type="time" value="${esc(x.time)}"></div>`)}
  ${Daily.fields(x,"tk")}
  ${grid2(`<div class="field"><label for="tkR">Repeats</label><select id="tkR" data-act="tkRule"><option value="none">Doesn’t repeat</option>${[['daily', 'Daily'], ['weekly', 'Weekly'], ['monthly', 'Monthly']].map(([k, n]) => `<option value="${k}" ${x.rule.freq === k ? 'selected' : ''}>${n}</option>`).join('')}</select></div><div class="field"><label for="tkE">Every</label><input id="tkE" inputmode="numeric" value="${esc(x.rule.every || 1)}"></div>`)}
  <div id="tkDays" class="chips" style="margin:-4px 0 12px" ${x.rule.freq === 'weekly' ? '' : 'hidden'}>${['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d, i) => `<label class="chip"><input type="checkbox" data-wd="${i}" ${x.rule.days.includes(i) ? 'checked' : ''} style="width:auto">${d}</label>`).join('')}</div>
  <div class="field"><label for="tkS">Checklist (one per line, optional)</label>${ta('tkS', x.subtasks.map(s => s.t).join('\n'), 3)}</div>
  <div class="field"><label for="tkN">Notes (optional)</label><input id="tkN" maxlength="400" value="${esc(x.notes)}"></div>
  <label class="row" style="margin-bottom:12px"><input id="tkH" type="checkbox" style="width:22px;height:22px" ${x.priority === 'high' ? 'checked' : ''}><span>Important</span></label>
  <button class="btn">${t ? 'Save' : 'Add task'}</button></form>
  ${t ? `${(t.subtasks || []).length ? `<h3 style="font-size:16px;margin:16px 0 6px">Checklist</h3>${t.subtasks.map(s => `<label class="row" style="padding:6px 0"><input type="checkbox" data-act="subTick" data-arg="${esc(t.id)}|${esc(s.id)}" ${s.done ? 'checked' : ''} style="width:22px;height:22px"><span>${esc(s.t)}</span></label>`).join('')}` : ''}
  <div class="btns">${(t.history || []).length ? `<button type="button" class="btn ghost" data-act="taskUndo" data-arg="${esc(t.id)}">Undo last “done”</button>` : ''}<button type="button" class="btn bad" data-act="taskDelete" data-arg="${esc(t.id)}">Delete</button></div>` : ''}`;
}
ACT.tkRule = el => { $('#tkDays').hidden = el.value !== 'weekly'; };
ACT.taskNew = el => { SHEET_LIVE = null; openSheet(taskForm(null, el && el.dataset.arg ? JSON.parse(el.dataset.arg) : {})); };
ACT.taskOpen = el => { const t = D.task.find(x => x.id === el.dataset.arg); if (t) { SHEET_LIVE = null; openSheet(taskForm(t)); } };
ACT.taskSave = async (el, e) => {
  e.preventDefault(); const id = el.dataset.arg, old = id && D.task.find(x => x.id === id), asg = $('#tkA').value;
  const subs = $('#tkS').value.split('\n').map(s => s.trim()).filter(Boolean).map(s => { const o = old && old.subtasks.find(x => x.t === s); return o || { t: s, done: false }; });
  const item = { title: $('#tkT').value, category: $('#tkC').value, assign: asg === 'me' || asg === 'partner' ? asg : asg, who: asg === 'me' ? ME.id : asg === 'partner' && PARTNER ? PARTNER.id : (old && asg === 'rotate' ? old.who : ''), due: $('#tkD').value, time: $('#tkTm').value, duration:+$('#tkDuration').value||30,
    rule: { freq: $('#tkR').value, every: Number($('#tkE').value) || 1, days: [...document.querySelectorAll('[data-wd]')].filter(x => x.checked).map(x => Number(x.dataset.wd)) }, subtasks: subs, notes: $('#tkN').value, priority: $('#tkH').checked ? 'high' : 'normal', petId: $('#tkP') ? $('#tkP').value : '' };
  if (old) Object.assign(item, { id, version: old.version });
  if (await save('task', item)) { closeSheet(); refresh(); toast('Saved'); }
};
ACT.taskDone = async el => {
  const id = el.dataset.arg, t = D.task.find(x => x.id === id);
  try { const r = await api('task-done', { id }); if (r.queued) { t._hold = true; refresh(); return snack(`“${t.title}” done — will sync when you’re online`); } await loadData(['task']); refresh(); DWLook.finish(); snack(r.due && t.rule.freq !== 'none' ? `Done — next ${whenLabel(r.due).toLowerCase()}${t.assign === 'rotate' ? `, ${nameOf(r.who)}’s turn` : ''}` : `“${t.title}” done`, async () => { await api('task-undo', { id }); await loadData(['task']); refresh(); }); } catch (x) { toast(x.message); }
};
ACT.taskUndo = async el => { try { await api('task-undo', { id: el.dataset.arg }); await loadData(['task']); closeSheet(); refresh(); toast('Undone'); } catch (x) { toast(x.message); } };
ACT.subTick = async el => { const [id, sub] = el.dataset.arg.split('|'); try { await api('subtask', { id, sub, done: el.checked }); await loadData(['task']); } catch (x) { toast(x.message); } };
ACT.taskDelete = async el => { if (await remove('task', el.dataset.arg)) { closeSheet(); refresh(); toast('Deleted'); } };

// ---------- routines ----------
const appliesToday = r => !r.rule || r.rule.freq === 'none' || r.rule.freq === 'daily' || (r.rule.freq === 'weekly' && (!r.rule.days.length || r.rule.days.includes(new Date(todayIso() + 'T12:00:00Z').getUTCDay()))) || r.rule.freq === 'monthly';
const doneToday = r => ((r.progress || {})[todayIso()] || []);
function routinesSheet() {
  return `<div class="spread"><h2 style="margin:0">Routines</h2><button type="button" class="btn" style="width:auto;padding:10px 16px" data-act="routineNew">+ Add</button></div>
  <div style="margin-top:12px">${D.routine.map(r => { const d = doneToday(r).length, n = r.steps.length, on = appliesToday(r); return `<button type="button" class="glass card" style="width:100%;text-align:left" data-act="routineOpen" data-arg="${esc(r.id)}"><div class="spread"><b>${esc(r.name)}</b><span class="dim small">${on ? `${d}/${n}` : 'Not today'}</span></div><div style="height:6px;background:var(--surface2);border-radius:6px;margin-top:8px;overflow:hidden"><i style="display:block;height:100%;width:${n ? d / n * 100 : 0}%;background:var(--accent)"></i></div><span class="dim tiny">${esc([ruleText(r.rule), r.time ? tfmt(tmin(r.time)) : '', r.who ? nameOf(r.who) : 'Both'].filter(Boolean).join(' · '))}</span></button>`; }).join('') || '<div class="glass card"><p class="dim" style="margin:0">Make a morning, evening, cleaning or trip-prep checklist you can run through together.</p></div>'}</div>`;
}
ACT.openRoutines = () => live(() => openSheet(routinesSheet()));
function routineView(r) {
  const done = new Set(doneToday(r));
  return `<div class="spread"><h2 style="margin:0">${esc(r.name)}</h2><button type="button" class="tag" data-act="routineEdit" data-arg="${esc(r.id)}">Edit</button></div>${r.description ? `<p class="dim">${esc(r.description)}</p>` : ''}
  <p class="dim small">${esc(appliesToday(r) ? `Today · ${done.size} of ${r.steps.length} done` : 'Not scheduled today — you can still check things off.')}</p>
  <div class="glass card" style="padding:6px 14px">${r.steps.map(s => `<label class="row" style="padding:10px 0;min-height:48px"><input type="checkbox" data-act="routineTick" data-arg="${esc(r.id)}|${esc(s.id)}" ${done.has(s.id) ? 'checked' : ''} style="width:26px;height:26px"><span style="${done.has(s.id) ? 'text-decoration:line-through;opacity:.6' : ''}">${esc(s.t)}</span></label>`).join('')}</div>`;
}
ACT.routineOpen = el => { const id = el.dataset.arg; live(() => { const r = D.routine.find(x => x.id === id); if (r) openSheet(routineView(r)); }); };
ACT.routineTick = async el => { const [id, step] = el.dataset.arg.split('|'); try { await api('routine-step', { id, step, done: el.checked, date: todayIso() }); await loadData(['routine']); if (SHEET_LIVE) SHEET_LIVE(); } catch (x) { toast(x.message); } };
function routineForm(r) {
  const x = r || { name: '', description: '', steps: [], who: '', rule: { freq: 'daily', every: 1, days: [] }, time: '' };
  return `<h2>${r ? 'Edit routine' : 'New routine'}</h2><form data-act="routineSave" data-arg="${r ? esc(r.id) : ''}">
  <div class="field"><label for="rtN">Name</label><input id="rtN" maxlength="60" value="${esc(x.name)}" placeholder="e.g. Evening reset" required></div>
  <div class="field"><label for="rtD">Description (optional)</label><input id="rtD" maxlength="300" value="${esc(x.description)}"></div>
  <div class="field"><label for="rtS">Steps, in order (one per line)</label>${ta('rtS', x.steps.map(s => s.t).join('\n'), 6)}</div>
  ${grid2(`<div class="field"><label for="rtR">When</label><select id="rtR">${[['daily', 'Every day'], ['weekly', 'Weekly'], ['monthly', 'Monthly'], ['none', 'Whenever']].map(([k, n]) => `<option value="${k}" ${x.rule.freq === k ? 'selected' : ''}>${n}</option>`).join('')}</select></div><div class="field"><label for="rtT">Reminder time</label><input id="rtT" type="time" value="${esc(x.time)}"></div>`)}
  <div class="field"><label for="rtW">Whose</label><select id="rtW"><option value="">Both of us</option>${people().map(p => `<option value="${esc(p.id)}" ${x.who === p.id ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select></div>
  <button class="btn">${r ? 'Save' : 'Add routine'}</button></form>${r ? `<div class="btns"><button type="button" class="btn bad" data-act="routineDelete" data-arg="${esc(r.id)}">Delete</button></div>` : ''}<p class="dim tiny" style="margin-top:10px">Reminders arrive with notifications in a later update.</p>`;
}
ACT.routineNew = () => { SHEET_LIVE = null; openSheet(routineForm(null)); };
ACT.routineEdit = el => { SHEET_LIVE = null; openSheet(routineForm(D.routine.find(x => x.id === el.dataset.arg))); };
ACT.routineSave = async (el, e) => { e.preventDefault(); const id = el.dataset.arg, old = id && D.routine.find(x => x.id === id); const item = { name: $('#rtN').value, description: $('#rtD').value, steps: $('#rtS').value.split('\n').map(s => s.trim()).filter(Boolean).map(t => (old && old.steps.find(s => s.t === t)) || { t }), rule: { freq: $('#rtR').value }, time: $('#rtT').value, who: $('#rtW').value }; if (old) Object.assign(item, { id, version: old.version }); if (await save('routine', item)) { ACT.openRoutines(); toast('Saved'); } };
ACT.routineDelete = async el => { if (await remove('routine', el.dataset.arg)) { ACT.openRoutines(); toast('Deleted'); } };

// ---------- pantry & household inventory ----------
const LOC = { pantry: ['Pantry', 'Refrigerator', 'Freezer'], home: ['Bathroom', 'Cleaning supplies', 'Pet supplies', 'Household storage'] };
const isLow = i => i.min != null && i.min > 0 && i.qty <= i.min;
const expSoon = i => i.expires && daysTo(i.expires) <= 3;
let INV = { area: 'pantry', q: '' };
function invSheet() {
  const q = INV.q.toLowerCase(), items = D.inv.filter(i => i.area === INV.area && (!q || i.name.toLowerCase().includes(q)));
  const locs = [...new Set([...LOC[INV.area], ...items.map(i => i.location)])];
  const low = D.inv.filter(i => i.area === INV.area && isLow(i));
  return `<div class="spread"><h2 style="margin:0">${INV.area === 'pantry' ? 'Pantry' : 'Household'}</h2><button type="button" class="btn" style="width:auto;padding:10px 16px" data-act="invNew">+ Add</button></div>
  <div class="seg" style="margin-top:12px"><button type="button" class="${INV.area === 'pantry' ? 'on' : ''}" data-act="invArea" data-arg="pantry">Kitchen</button><button type="button" class="${INV.area === 'home' ? 'on' : ''}" data-act="invArea" data-arg="home">Household</button></div>
  <input id="ivQ" placeholder="Search" value="${esc(INV.q)}" data-act="invSearch" aria-label="Search inventory" style="margin-bottom:12px">
  ${low.length ? `<button type="button" class="btn ghost" style="margin-bottom:12px" data-act="invLowToList">Add ${low.length} running-low item${low.length === 1 ? '' : 's'} to groceries</button>` : ''}
  ${locs.map(l => { const li = items.filter(i => i.location === l).sort((a, b) => a.name.localeCompare(b.name)); if (!li.length) return ''; return `<div class="glass card" style="padding:10px 14px"><p class="small" style="margin:2px 0 4px;color:var(--accent);font-weight:700">${esc(l)}</p>${li.map(i => `<div class="row" style="padding:6px 0;min-height:48px"><button type="button" class="grow" style="text-align:left" data-act="invOpen" data-arg="${esc(i.id)}"><span style="font-weight:600">${esc(i.name)}</span>${isLow(i) ? ' <span class="tag" style="color:var(--warn)">Low</span>' : ''}${i.expires ? ` <span class="tag" style="${expSoon(i) ? 'color:var(--bad)' : ''}">${daysTo(i.expires) < 0 ? 'Expired' : 'Use by ' + esc(whenLabel(i.expires))}</span>` : ''}</button>
    <button type="button" class="iconbtn" style="width:36px;height:36px" data-act="invStep" data-arg="${esc(i.id)}|-1" aria-label="One less ${esc(i.name)}">−</button><span class="small" style="min-width:58px;text-align:center">${esc(+i.qty)}${i.unit ? ' ' + esc(i.unit) : ''}</span><button type="button" class="iconbtn" style="width:36px;height:36px" data-act="invStep" data-arg="${esc(i.id)}|1" aria-label="One more ${esc(i.name)}">+</button></div>`).join('')}</div>`; }).join('') || `<div class="glass card"><p class="dim" style="margin:0">${D.inv.some(i => i.area === INV.area) ? 'No matches.' : 'Nothing here yet. Add what you keep on hand, with a “running low” number if you like.'}</p></div>`}`;
}
ACT.openInv = el => { INV = { area: el && el.dataset.arg === 'home' ? 'home' : 'pantry', q: '' }; live(() => openSheet(invSheet())); };
ACT.invArea = el => { INV.area = el.dataset.arg; live(() => openSheet(invSheet())); };
ACT.invSearch = el => { INV.q = el.value; const p = el.selectionStart; openSheet(invSheet()); const i = $('#ivQ'); i.focus(); i.setSelectionRange(p, p); };
ACT.invStep = async el => { const [id, d] = el.dataset.arg.split('|'); const i = D.inv.find(x => x.id === id); i.qty = Math.max(0, (i.qty || 0) + Number(d)); if (SHEET_LIVE) SHEET_LIVE(); try { await api('inv-adjust', { changes: [{ id, delta: Number(d) }] }); await loadData(['inv']); if (SHEET_LIVE) SHEET_LIVE(); } catch (x) { toast(x.message); } };
ACT.invLowToList = async () => { const have = new Set(D.gitem.filter(g => !g.done).map(g => g.name.toLowerCase())); const items = D.inv.filter(i => i.area === INV.area && isLow(i) && !have.has(i.name.toLowerCase())).map(i => ({ name: i.name, unit: i.unit, category: i.location === 'Pet supplies' ? 'pet' : i.location === 'Bathroom' ? 'personal' : i.area === 'home' ? 'household' : guessCat(i.name) })); if (!items.length) return toast('They’re already on the list'); try { const r = await api('bulk-groceries', { items }); await loadData(['gitem']); toast(`${r.added} added to groceries`); } catch (x) { toast(x.message); } };
function invForm(i) {
  const x = i || { name: '', qty: 1, unit: '', area: INV.area, location: LOC[INV.area][0], expires: '', min: null, category: '', notes: '' };
  const locs = [...new Set([...LOC.pantry, ...LOC.home, ...D.inv.map(v => v.location), x.location])];
  return `<h2>${i ? 'Edit item' : 'Add to inventory'}</h2><form data-act="invSave" data-arg="${i ? esc(i.id) : ''}">
  <div class="field"><label for="ivN">Item</label><input id="ivN" maxlength="50" value="${esc(x.name)}" required></div>
  ${grid2(`<div class="field"><label for="ivQn">How many</label><input id="ivQn" inputmode="decimal" value="${esc(x.qty)}"></div><div class="field"><label for="ivU">Unit</label><input id="ivU" maxlength="14" value="${esc(x.unit)}" placeholder="e.g. lb, cans"></div>`)}
  <div class="field"><label for="ivL">Where it’s kept</label><select id="ivL">${locs.map(l => `<option ${l === x.location ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></div>
  ${grid2(`<div class="field"><label for="ivE">Use by (optional)</label><input id="ivE" type="date" value="${esc(x.expires)}"></div><div class="field"><label for="ivM">Running low at</label><input id="ivM" inputmode="decimal" value="${esc(x.min ?? '')}" placeholder="e.g. 2"></div>`)}
  <div class="field"><label for="ivNo">Notes (optional)</label><input id="ivNo" maxlength="200" value="${esc(x.notes)}"></div>
  <button class="btn">${i ? 'Save' : 'Add'}</button></form>
  ${i ? `${(i.history || []).length ? `<h3 style="font-size:16px;margin:16px 0 6px">Recent changes</h3><div class="glass card list" style="padding:2px 14px">${i.history.slice().reverse().slice(0, 8).map(h => `<div class="li small"><span class="grow">${h.from == null ? 'Added' : `${esc(+h.from)} → ${esc(+h.to)}`}${h.why ? ` · ${esc(h.why)}` : ''}</span><span class="dim tiny">${esc(nameOf(h.by))} · ${esc(new Date(h.at).toLocaleDateString())}</span></div>`).join('')}</div>` : ''}<div class="btns"><button type="button" class="btn bad" data-act="invDelete" data-arg="${esc(i.id)}">Remove</button></div>` : ''}`;
}
ACT.invNew = () => { SHEET_LIVE = null; openSheet(invForm(null)); };
ACT.invOpen = el => { SHEET_LIVE = null; openSheet(invForm(D.inv.find(x => x.id === el.dataset.arg))); };
ACT.invSave = async (el, e) => { e.preventDefault(); const id = el.dataset.arg, old = id && D.inv.find(x => x.id === id), loc = $('#ivL').value; const item = { name: $('#ivN').value, qty: $('#ivQn').value || 0, unit: $('#ivU').value, location: loc, area: LOC.home.includes(loc) ? 'home' : LOC.pantry.includes(loc) ? 'pantry' : (old ? old.area : INV.area), expires: $('#ivE').value, min: $('#ivM').value, notes: $('#ivNo').value }; if (old) Object.assign(item, { id, version: old.version }); if (await save('inv', item)) { INV.area = item.area; ACT.openInv({ dataset: { arg: item.area } }); } };
ACT.invDelete = async el => { if (await remove('inv', el.dataset.arg)) ACT.openInv({ dataset: { arg: INV.area } }); };
const LOC_FOR = { dairy: 'Refrigerator', meat: 'Refrigerator', produce: 'Refrigerator', frozen: 'Freezer', household: 'Household storage', pet: 'Pet supplies', personal: 'Bathroom' };
const findInv = name => { const n = name.toLowerCase(); return D.inv.find(i => i.name.toLowerCase() === n) || D.inv.find(i => n.includes(i.name.toLowerCase()) || i.name.toLowerCase().includes(n)); };

// ---------- shopping mode ----------
function shopSheet() {
  const items = D.gitem, left = items.filter(i => !i.done), pct = items.length ? Math.round((items.length - left.length) / items.length * 100) : 0;
  const groups = CATS.map(([k, n]) => [n, items.filter(i => i.category === k && (!HIDE_DONE || !i.done)).sort((a, b) => a.done - b.done || a.name.localeCompare(b.name))]).filter(g => g[1].length);
  return `<div class="spread"><h2 style="margin:0">🛒 Shopping</h2><span class="head" style="font-size:20px">${pct}%</span></div><p class="dim small" style="margin:4px 0 8px">${left.length} of ${items.length} left</p>
  <div style="height:10px;background:var(--surface2);border-radius:9px;margin-bottom:12px;overflow:hidden"><i style="display:block;height:100%;width:${pct}%;background:var(--accent)"></i></div>
  <form data-act="gAdd" class="row" style="gap:8px;margin-bottom:12px"><input id="gN" placeholder="Forgot something?" maxlength="60" class="grow" autocomplete="off" aria-label="Add an item"><button class="btn" style="width:auto;padding:12px 16px">Add</button></form>
  ${groups.map(([n, list]) => `<p class="small" style="margin:14px 2px 6px;color:var(--accent);font-weight:700">${esc(n)}</p>${list.map(i => `<button type="button" class="glass row" style="width:100%;padding:14px;border-radius:16px;margin-bottom:8px;min-height:64px;text-align:left" data-act="gTick" data-arg="${esc(i.id)}" aria-pressed="${i.done}"><span style="width:34px;height:34px;border-radius:50%;border:2px solid ${i.done ? 'var(--accent)' : 'var(--dim)'};background:${i.done ? 'var(--accent)' : 'transparent'};color:var(--accent-ink);display:grid;place-items:center;flex:none;font-weight:800">${i.done ? '✓' : ''}</span><span class="grow" style="font-size:18px;${i.done ? 'text-decoration:line-through;opacity:.5' : ''}">${esc(i.name)}${i.qty != null ? ` <span class="dim small">${esc(+i.qty)}${i.unit ? ' ' + esc(i.unit) : ''}</span>` : ''}</span></button>`).join('')}`).join('') || '<p class="dim">Nothing on the list.</p>'}
  <div class="btns"><button type="button" class="btn ghost" data-act="gHide">${HIDE_DONE ? 'Show checked' : 'Hide checked'}</button><button type="button" class="btn" data-act="shopDone">Done shopping</button></div>`;
}
ACT.openShop = () => { HIDE_DONE = false; live(() => openSheet(shopSheet())); };
ACT.shopDone = () => {
  const got = D.gitem.filter(i => i.done); if (!got.length) return toast('Check off what you bought first');
  SHEET_LIVE = null;
  openSheet(`<h2>Put it away</h2><p class="dim small" style="margin:-6px 0 12px">Update the pantry with what you bought? Uncheck anything you don’t keep track of.</p>
  <div class="glass card" style="padding:6px 14px">${got.map(i => { const m = findInv(i.name); return `<label class="row" style="padding:8px 0"><input type="checkbox" data-put="${esc(i.id)}" data-inv="${m ? esc(m.id) : ''}" ${['household', 'personal', 'other'].includes(i.category) && !m ? '' : 'checked'} style="width:24px;height:24px"><span class="grow">${esc(i.name)}<span class="dim tiny" style="display:block">${m ? `+${esc(i.qty || 1)} to ${esc(m.name)} (${esc(m.location)})` : `New in ${esc(LOC_FOR[i.category] || 'Pantry')}`}</span></span></label>`; }).join('')}</div>
  <button type="button" class="btn" data-act="putAway">Update pantry & clear the list</button><button type="button" class="btn ghost" style="margin-top:10px" data-act="putSkip">Just clear the checked items</button>`);
};
async function finishTrip() { const got = D.gitem.filter(i => i.done); await save('trip', { date: todayIso(), items: got.map(i => i.name) }); for (const i of got) await api('remove', { id: i.id }).catch(() => {}); await loadData(['gitem', 'inv']); }
ACT.putAway = async () => {
  const changes = [], fresh = [];
  document.querySelectorAll('[data-put]').forEach(c => { if (!c.checked) return; const g = D.gitem.find(x => x.id === c.dataset.put); if (!g) return; if (c.dataset.inv) changes.push({ id: c.dataset.inv, delta: g.qty || 1, why: 'bought' }); else fresh.push(g); });
  try {
    if (changes.length) await api('inv-adjust', { changes });
    for (const g of fresh) { const loc = LOC_FOR[g.category] || 'Pantry'; await api('save', { kind: 'inv', item: { name: g.name, qty: g.qty || 1, unit: g.unit, location: loc, area: LOC.home.includes(loc) ? 'home' : 'pantry' } }); }
    await finishTrip(); closeSheet(); refresh(); toast('Pantry updated 🧺');
  } catch (x) { toast(x.message); }
};
ACT.putSkip = async () => { await finishTrip(); closeSheet(); refresh(); toast('List cleared'); };

// ---------- cooked it: take ingredients out of the pantry (reviewed first, never automatic) ----------
ACT.mealCooked = el => {
  const m = D.meal.find(x => x.id === el.dataset.arg), r = m && D.recipe.find(x => x.id === m.recipeId); if (!r) return;
  const rows = (r.ingredients || []).map((g, k) => { const i = findInv(g.name); const sameUnit = i && (i.unit || '') === (g.unit || ''); return { k, g, i, amt: sameUnit && g.qty != null ? g.qty : 1, on: !!i && sameUnit }; });
  SHEET_LIVE = null;
  openSheet(`<h2>We made ${esc(r.name)}</h2><p class="dim small" style="margin:-6px 0 12px">Take these out of the pantry? Only checked lines change. Different units aren’t converted, so check those yourself.</p>
  <div class="glass card" style="padding:6px 14px">${rows.map(x => `<div class="row" style="padding:8px 0"><input type="checkbox" data-ded="${x.i ? esc(x.i.id) : ''}" ${x.on ? 'checked' : ''} ${x.i ? '' : 'disabled'} style="width:24px;height:24px" aria-label="${esc(x.g.name)}"><span class="grow">${esc(ingText(x.g))}<span class="dim tiny" style="display:block">${x.i ? `${esc(x.i.name)}: ${esc(+x.i.qty)} ${esc(x.i.unit || '')} on hand` : 'Not in the pantry'}</span></span>${x.i ? `<input data-amt="${esc(x.i.id)}" inputmode="decimal" value="${esc(+x.amt)}" aria-label="Amount used" style="width:70px">` : ''}</div>`).join('') || '<p class="dim">This recipe has no ingredients listed.</p>'}</div>
  <button type="button" class="btn" data-act="mealCookedSave" data-arg="${esc(m.id)}">Update pantry</button><button type="button" class="btn ghost" style="margin-top:10px" data-act="mealCookedSkip" data-arg="${esc(m.id)}">Just mark it as made</button>`);
};
async function markMade(id) { const m = D.meal.find(x => x.id === id); if (m && !m.done) { const { kind, owner, updated, updatedBy, ...rest } = m; await save('meal', { ...rest, kind: m.kind, done: true }); } }
ACT.mealCookedSave = async el => { const changes = []; document.querySelectorAll('[data-ded]').forEach(c => { if (c.checked && c.dataset.ded) { const a = Number(document.querySelector(`[data-amt="${c.dataset.ded}"]`).value) || 0; if (a > 0) changes.push({ id: c.dataset.ded, delta: -a, why: 'cooked' }); } }); try { if (changes.length) await api('inv-adjust', { changes }); await loadData(['inv']); await markMade(el.dataset.arg); closeSheet(); refresh(); toast('Pantry updated'); } catch (x) { toast(x.message); } };
ACT.mealCookedSkip = async el => { await markMade(el.dataset.arg); closeSheet(); refresh(); };

// ---------- notes ----------
let NV = { f: 'all', q: '' };
const NOTE_COLORS = { default: 'var(--surface)', blue: '#2C4566', lavender: '#43386A', sage: '#33493F', rose: '#5A3540', sand: '#54493A' };
const noteBg = c => document.documentElement.dataset.mode === 'light' ? { default: 'var(--surface)', blue: '#DCE6F3', lavender: '#E7E0F4', sage: '#DFE9DC', rose: '#F3DEE1', sand: '#F1E8D8' }[c] : NOTE_COLORS[c];
function notesSheet() {
  const q = NV.q.toLowerCase();
  const list = D.note.filter(n => (NV.f === 'archived' ? n.archived : !n.archived) && (NV.f === 'all' || NV.f === 'archived' || n.visibility === NV.f) && (!q || (n.title + ' ' + n.body + ' ' + n.checklist.map(c => c.t).join(' ')).toLowerCase().includes(q)))
    .sort((a, b) => ((b.pins || []).includes(ME.id) - (a.pins || []).includes(ME.id)) || b.updated - a.updated);
  return `<div class="spread"><h2 style="margin:0">Notes</h2><button type="button" class="btn" style="width:auto;padding:10px 16px" data-act="noteNew">+ New</button></div>
  <div class="chips" style="margin:12px 0">${[['all', 'All'], ['shared', 'Shared'], ['private', 'Just me'], ['surprise', 'Surprises'], ['archived', 'Archived']].map(([k, n]) => `<button type="button" class="chip ${NV.f === k ? 'on' : ''}" data-act="noteFilter" data-arg="${k}">${n}</button>`).join('')}</div>
  <input id="ntQ" placeholder="Search notes" value="${esc(NV.q)}" data-act="noteSearch" aria-label="Search notes" style="margin-bottom:12px">
  <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px">${list.map(n => `<button type="button" style="text-align:left;background:${noteBg(n.color)};border:1px solid var(--line);border-radius:16px;padding:12px;min-height:96px" data-act="noteOpen" data-arg="${esc(n.id)}"><div class="spread"><b class="small">${esc(n.title || 'Untitled')}</b><span class="tiny">${(n.pins || []).includes(ME.id) ? '📌' : ''}${n.visibility === 'private' ? '🔒' : n.visibility === 'surprise' ? (n.revealed ? '🎁' : '🤫') : ''}</span></div><p class="dim tiny" style="margin:6px 0 0;display:-webkit-box;-webkit-line-clamp:4;-webkit-box-orient:vertical;overflow:hidden">${esc(n.body || n.checklist.map(c => (c.done ? '☑ ' : '☐ ') + c.t).join('\n'))}</p></button>`).join('')}</div>
  ${list.length ? '' : '<p class="dim">No notes here.</p>'}`;
}
ACT.openNotes = () => { NV = { f: 'all', q: '' }; live(() => openSheet(notesSheet())); };
ACT.noteFilter = el => { NV.f = el.dataset.arg; live(() => openSheet(notesSheet())); };
ACT.noteSearch = el => { NV.q = el.value; const p = el.selectionStart; openSheet(notesSheet()); const i = $('#ntQ'); i.focus(); i.setSelectionRange(p, p); };
function noteView(n) {
  const mine = n.owner === ME.id, pinned = (n.pins || []).includes(ME.id);
  return `<div class="spread"><h2 style="margin:0">${esc(n.title || 'Untitled')}</h2><button type="button" class="iconbtn" data-act="notePin" data-arg="${esc(n.id)}" aria-pressed="${pinned}" aria-label="${pinned ? 'Unpin' : 'Pin'}">📌</button></div>
  <p class="dim tiny">${n.visibility === 'shared' ? 'Shared' : n.visibility === 'private' ? '🔒 Only you can see this' : n.revealed ? '🎁 Surprise — revealed' : `🤫 Surprise — hidden from ${esc(PARTNER ? PARTNER.name : 'your partner')}${n.autoReveal ? ` until ${esc(longDate(n.revealOn))}` : ' until you reveal it'}`}${mine ? '' : ` · by ${esc(nameOf(n.owner))}`}</p>
  ${n.body ? `<div class="glass card" style="white-space:pre-wrap">${esc(n.body)}</div>` : ''}
  ${n.checklist.length ? `<div class="glass card" style="padding:6px 14px">${n.checklist.map(c => `<label class="row" style="padding:8px 0"><input type="checkbox" data-act="noteCheck" data-arg="${esc(n.id)}|${esc(c.id)}" ${c.done ? 'checked' : ''} style="width:22px;height:22px"><span style="${c.done ? 'text-decoration:line-through;opacity:.6' : ''}">${esc(c.t)}</span></label>`).join('')}</div>` : ''}
  <div class="btns">${mine || n.visibility === 'shared' ? `<button type="button" class="btn ghost" data-act="noteEdit" data-arg="${esc(n.id)}">Edit</button>` : ''}${mine && n.visibility === 'surprise' && !n.revealed ? `<button type="button" class="btn" data-act="noteReveal" data-arg="${esc(n.id)}">Reveal now</button>` : ''}</div>
  <div class="btns">${mine || n.visibility === 'shared' ? `<button type="button" class="btn ghost" data-act="noteArchive" data-arg="${esc(n.id)}">${n.archived ? 'Unarchive' : 'Archive'}</button><button type="button" class="btn bad" data-act="noteDelete" data-arg="${esc(n.id)}">Delete</button>` : ''}</div>`;
}
function noteForm(n) {
  const x = n || { title: '', body: '', checklist: [], color: 'default', visibility: 'shared', revealOn: '', autoReveal: false, category: '' };
  return `<h2>${n ? 'Edit note' : 'New note'}</h2><form data-act="noteSave" data-arg="${n ? esc(n.id) : ''}">
  <div class="field"><label for="nfT">Title</label><input id="nfT" maxlength="80" value="${esc(x.title)}"></div>
  <div class="field"><label for="nfB">Note</label>${ta('nfB', x.body, 6)}</div>
  <div class="field"><label for="nfC">Checklist (one per line, optional)</label>${ta('nfC', x.checklist.map(c => c.t).join('\n'), 3)}</div>
  <div class="field"><label>Color</label><div class="swatches">${Object.keys(NOTE_COLORS).map(c => `<label class="swatch ${x.color === c ? 'on' : ''}" style="background:${noteBg(c)};display:grid;place-items:center"><input type="radio" name="nfCol" value="${c}" ${x.color === c ? 'checked' : ''} class="sr" aria-label="${c}"></label>`).join('')}</div></div>
  ${n && n.owner === ME.id && n.visibility !== 'shared' ? `<div class="field"><label for="nfV">Who can see it</label><select id="nfV" data-act="nfVis"><option value="shared">Both of us</option><option value="private" ${x.visibility === 'private' ? 'selected' : ''}>Just me</option><option value="surprise" ${x.visibility === 'surprise' ? 'selected' : ''}>Surprise (hidden until I reveal it)</option></select></div>
  <div id="nfS" ${x.visibility === 'surprise' ? '' : 'hidden'}>${grid2(`<div class="field"><label for="nfR">Reveal on (optional)</label><input id="nfR" type="date" value="${esc(x.revealOn)}"></div><label class="row" style="margin-top:28px"><input id="nfA" type="checkbox" ${x.autoReveal ? 'checked' : ''} style="width:22px;height:22px"><span class="small">Reveal automatically that day</span></label>`)}</div>
  <p class="dim tiny" style="margin:-4px 2px 12px">This older note is hidden from your partner by the server. Surprise Mode can encrypt it on your phone instead.</p>` : `<p class="dim tiny" style="margin:-4px 2px 12px">Shared with both of you. For something private or a surprise, <button type="button" data-act="openSurprise" style="text-decoration:underline;color:var(--accent)">use Surprise Mode</button> — it’s encrypted on your phone.</p>`}
  <button class="btn">Save</button></form>`;
}
ACT.nfVis = el => { $('#nfS').hidden = el.value !== 'surprise'; };
ACT.noteNew = () => { SHEET_LIVE = null; openSheet(noteForm(null)); };
ACT.noteOpen = el => { const id = el.dataset.arg; live(() => { const n = D.note.find(x => x.id === id); if (n) openSheet(noteView(n)); else closeSheet(); }); };
ACT.noteEdit = el => { SHEET_LIVE = null; openSheet(noteForm(D.note.find(x => x.id === el.dataset.arg))); };
const noteItem = (n, over = {}) => ({ id: n.id, version: n.version, title: n.title, body: n.body, checklist: n.checklist, category: n.category, color: n.color, visibility: n.visibility, revealOn: n.revealOn, autoReveal: n.autoReveal, revealed: n.revealed, archived: n.archived, ...over });
ACT.noteSave = async (el, e) => {
  e.preventDefault(); const id = el.dataset.arg, old = id && D.note.find(x => x.id === id);
  const lines = $('#nfC').value.split('\n').map(s => s.trim()).filter(Boolean).map(t => (old && old.checklist.find(c => c.t === t)) || { t, done: false });
  const col = (document.querySelector('[name=nfCol]:checked') || {}).value || 'default';
  const item = { title: $('#nfT').value, body: $('#nfB').value, checklist: lines, color: col, visibility: $('#nfV') ? $('#nfV').value : (old ? old.visibility : 'shared'), revealOn: $('#nfR') ? $('#nfR').value : '', autoReveal: $('#nfA') ? $('#nfA').checked : false, revealed: old ? old.revealed : false, archived: old ? old.archived : false, category: old ? old.category : '' };
  if (old) Object.assign(item, { id, version: old.version });
  const r = await save('note', item); if (r) { ACT.noteOpen({ dataset: { arg: r.id } }); toast('Saved'); }
};
ACT.noteCheck = async el => { const [id, cid] = el.dataset.arg.split('|'); const n = D.note.find(x => x.id === id); await save('note', noteItem(n, { checklist: n.checklist.map(c => c.id === cid ? { ...c, done: el.checked } : c) })); if (SHEET_LIVE) SHEET_LIVE(); };
ACT.notePin = async el => { const n = D.note.find(x => x.id === el.dataset.arg); try { await api('note-pin', { id: n.id, on: !(n.pins || []).includes(ME.id) }); await loadData(['note']); if (SHEET_LIVE) SHEET_LIVE(); } catch (x) { toast(x.message); } };
ACT.noteReveal = async el => { try { await api('note-reveal', { id: el.dataset.arg }); await loadData(['note']); if (SHEET_LIVE) SHEET_LIVE(); toast('Revealed 🎁'); } catch (x) { toast(x.message); } };
ACT.noteArchive = async el => { const n = D.note.find(x => x.id === el.dataset.arg); if (await save('note', noteItem(n, { archived: !n.archived }))) ACT.openNotes(); };
ACT.noteDelete = async el => { if (await remove('note', el.dataset.arg)) { ACT.openNotes(); toast('Deleted'); } };

// ---------- pets ----------
const ageText = iso => { if (!iso) return ''; const d = daysTo(iso) * -1, y = Math.floor(d / 365.25), m = Math.floor((d % 365.25) / 30.4); return y ? `${y} yr${y > 1 ? 's' : ''}${m ? ` ${m} mo` : ''}` : `${m} mo`; };
function petsSheet() {
  const act = activeSitter();
  return `<div class="spread"><h2 style="margin:0">Pets</h2><button type="button" class="btn" style="width:auto;padding:10px 16px" data-act="petNew">+ Add</button></div>
  ${D.pet.length ? `<button type="button" class="glass card row" style="width:100%;text-align:left;margin:12px 0 0" data-act="openSitter">🧳<span class="grow"><b>Pet sitter link</b><span class="dim tiny" style="display:block">${act ? `On until ${esc(fmtDate(act.to, { weekday: 'short', month: 'short', day: 'numeric' }))}${(act.log || []).length ? ` · ${act.log.length} update${act.log.length === 1 ? '' : 's'}` : ''}` : 'Going away? Send a sitter just what they need'}</span></span>${ico('chev')}</button>` : ''}
  ${D.pet.length ? feedScheduleCard() : ''}
  <div style="margin-top:12px">${D.pet.map(p => { const due = openTasks(t => t.petId === p.id && t.due && t.due <= todayIso()).length; return `<div class="glass card" style="padding:12px 14px"><button type="button" class="row" style="width:100%;text-align:left;gap:12px" data-act="petOpen" data-arg="${esc(p.id)}">${petAvatar(p, 52)}<span class="grow" style="min-width:0"><span class="spread"><b style="font-size:18px">${esc(p.name)}</b>${due ? `<span class="tag" style="color:var(--warn)">${due} due</span>` : ''}</span><span class="dim small" style="display:block">${esc([p.species, p.breed, ageText(p.birthday)].filter(Boolean).join(' · '))}</span></span></button>${fedStrip(p)}</div>`; }).join('') || '<div class="glass card"><p class="dim" style="margin:0">Add your pets to share feeding, litter, grooming and vet reminders.</p></div>'}</div>`;
}
ACT.openPets = () => live(() => openSheet(petsSheet()));
function petView(p) {
  const tasks = openTasks(t => t.petId === p.id), w = (p.weights || []).slice().sort((a, b) => a.date.localeCompare(b.date)), last = w.at(-1);
  const hist = D.task.filter(t => t.petId === p.id).flatMap(t => (t.history || []).map(h => ({ ...h, title: t.title }))).sort((a, b) => b.at - a.at).slice(0, 8);
  return `<div class="row" style="gap:14px;margin-bottom:6px"><button type="button" data-act="petPhotoPick" data-arg="${esc(p.id)}" aria-label="${p.photo ? 'Change' : 'Add'} ${esc(p.name)}’s photo" style="flex:none">${petAvatar(p, 76)}</button><div class="grow" style="min-width:0"><div class="spread"><h2 style="margin:0">${esc(p.name)}</h2><button type="button" class="tag" data-act="petEdit" data-arg="${esc(p.id)}">Edit</button></div><p class="dim small">${esc([p.species, p.breed, p.birthday ? `${ageText(p.birthday)} old` : '', last ? `${last.lbs} lb (${whenLabel(last.date)})` : ''].filter(Boolean).join(' · '))}</p></div></div>${p.notes ? `<p class="small">${esc(p.notes)}</p>` : ''}${petProfile(p)}${fedCard(p)}
  <div class="glass card" style="padding:8px 14px"><div class="spread"><h3>${ico('check')}Care</h3><button type="button" class="tag" data-act="taskNew" data-arg='${esc(JSON.stringify({ category: 'pet', petId: p.id }))}'>+ Task</button></div>${tasks.map(taskRow).join('') || '<p class="dim small">Add feeding, water, litter, grooming, medicine or vaccine reminders.</p>'}</div>
  ${hist.length ? `<div class="glass card list" style="padding:2px 14px"><p class="small" style="margin:8px 0 2px;font-weight:700">Recent care</p>${hist.map(h => `<div class="li small"><span class="grow">${esc(h.title)}</span><span class="dim tiny">${esc(nameOf(h.by))} · ${esc(new Date(h.at).toLocaleDateString())}</span></div>`).join('')}</div>` : ''}
  <div class="glass card" style="padding:8px 14px"><h3>${ico('calendar')}Vet visits</h3>${(p.vet || []).slice().sort((a, b) => b.date.localeCompare(a.date)).map(v => `<div class="row" style="padding:6px 0"><span class="grow">${esc(v.what)}${v.notes ? `<span class="dim tiny" style="display:block">${esc(v.notes)}</span>` : ''}</span><span class="dim small">${esc(whenLabel(v.date))}</span></div>`).join('') || '<p class="dim small">None yet.</p>'}
    <form data-act="petVet" data-arg="${esc(p.id)}" style="margin-top:8px">${grid2(`<input id="pvD" type="date" aria-label="Visit date" value="${esc(todayIso())}"><input id="pvW" maxlength="80" placeholder="Checkup, shots…" aria-label="What for">`)}<button class="btn ghost" style="margin-top:8px">Add visit</button></form></div>
  <div class="glass card" style="padding:8px 14px"><h3>Weight</h3>${w.slice(-5).reverse().map(x => `<div class="row small" style="padding:4px 0"><span class="grow">${esc(whenLabel(x.date))}</span><b>${esc(x.lbs)} lb</b></div>`).join('') || '<p class="dim small">No weigh-ins yet.</p>'}
    <form data-act="petWeight" data-arg="${esc(p.id)}" class="row" style="gap:8px;margin-top:8px"><input id="pwL" inputmode="decimal" placeholder="lb" aria-label="Weight in pounds" style="width:90px"><button class="btn ghost" style="width:auto;padding:12px 16px">Log weight</button></form></div>
  <button type="button" class="btn ghost" data-act="openInv" data-arg="home">Pet supplies in Household →</button><button type="button" class="btn ghost" style="margin-top:8px" data-act="petPoster" data-arg="${esc(p.id)}">📣 Lost pet poster</button>
  <p class="dim tiny" style="margin-top:10px">DayWeaver keeps records and reminders. It doesn’t give medical advice or medicine doses — that’s for your vet.</p>`;
}
ACT.petOpen = el => { const id = el.dataset.arg; live(() => { const p = D.pet.find(x => x.id === id); if (p) openSheet(petView(p)); }); };
function petForm(p) {
  const x = p || { name: '', species: '', breed: '', birthday: '', notes: '', feedTimes: hhFeed() };
  return `<h2>${p ? 'Edit pet' : 'Add a pet'}</h2><form data-act="petSave" data-arg="${p ? esc(p.id) : ''}"><div class="field"><label for="ptN">Name</label><input id="ptN" maxlength="40" value="${esc(x.name)}" required></div>
  ${grid2(`<div class="field"><label for="ptS">Species</label><input id="ptS" maxlength="30" value="${esc(x.species)}" placeholder="Cat"></div><div class="field"><label for="ptB">Breed</label><input id="ptB" maxlength="40" value="${esc(x.breed)}"></div>`)}
  <div class="field"><label for="ptD">Birthday or adoption day</label><input id="ptD" type="date" value="${esc(x.birthday)}"></div>
  <div class="field"><label for="ptL">Looks</label><input id="ptL" maxlength="80" value="${esc(x.looks || '')}" placeholder="e.g. Gray and white, white paws"></div>
  <div class="field"><label for="ptF">Food</label><input id="ptF" maxlength="120" value="${esc(x.food || '')}" placeholder="What they eat, as your vet or the bag says"></div>
  <fieldset class="field" style="border:0;padding:0;margin:0 0 12px"><legend style="font-weight:600;margin-bottom:4px">Feeding times</legend><p class="dim tiny" style="margin:0 2px 8px">Used for “Fed already?” — leave empty if they graze.</p><div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px">${[0, 1, 2, 3].map(i => `<input class="ptFT" type="time" value="${esc((x.feedTimes || [])[i] || '')}" aria-label="Feeding time ${i + 1}">`).join('')}</div></fieldset>
  ${grid2(`<div class="field"><label for="ptVN">Vet</label><input id="ptVN" maxlength="60" value="${esc(x.vetName || '')}"></div><div class="field"><label for="ptVP">Vet phone</label><input id="ptVP" type="tel" maxlength="30" value="${esc(x.vetPhone || '')}"></div>`)}
  <label class="row" style="gap:10px;margin:0 0 12px"><input id="ptC" type="checkbox" ${x.chipped ? 'checked' : ''}><span class="small">Microchipped</span></label>
  <div class="field"><label for="ptNo">Care notes</label>${ta('ptNo', x.notes, 3)}</div><button class="btn">Save</button></form>${p ? `<div class="btns"><button type="button" class="btn bad" data-act="petDelete" data-arg="${esc(p.id)}">Remove</button></div>` : ''}`;
}
const petItem = (p, over = {}) => ({ id: p.id, version: p.version, name: p.name, species: p.species, breed: p.breed, birthday: p.birthday, notes: p.notes, weights: p.weights, vet: p.vet, photo: p.photo || '', looks: p.looks || '', food: p.food || '', feedTimes: p.feedTimes || [], chipped: !!p.chipped, vetName: p.vetName || '', vetPhone: p.vetPhone || '', ...over });
ACT.petNew = () => { SHEET_LIVE = null; openSheet(petForm(null)); };
ACT.petEdit = el => { SHEET_LIVE = null; openSheet(petForm(D.pet.find(x => x.id === el.dataset.arg))); };
ACT.petSave = async (el, e) => { e.preventDefault(); const id = el.dataset.arg, old = id && D.pet.find(x => x.id === id); const base = { name: $('#ptN').value, species: $('#ptS').value, breed: $('#ptB').value, birthday: $('#ptD').value, notes: $('#ptNo').value, looks: $('#ptL').value, food: $('#ptF').value, feedTimes: [...document.querySelectorAll('.ptFT')].map(i => i.value).filter(Boolean), chipped: $('#ptC').checked, vetName: $('#ptVN').value, vetPhone: $('#ptVP').value }; const r = await save('pet', old ? petItem(old, base) : base); if (r) ACT.petOpen({ dataset: { arg: r.id } }); };
ACT.petVet = async (el, e) => { e.preventDefault(); const p = D.pet.find(x => x.id === el.dataset.arg); const what = $('#pvW').value.trim(); if (!what) return toast('Say what the visit was for'); if (await save('pet', petItem(p, { vet: [...(p.vet || []), { date: $('#pvD').value, what }] }))) if (SHEET_LIVE) SHEET_LIVE(); };
ACT.petWeight = async (el, e) => { e.preventDefault(); const p = D.pet.find(x => x.id === el.dataset.arg); const lbs = Number($('#pwL').value); if (!(lbs > 0)) return toast('Enter a weight'); if (await save('pet', petItem(p, { weights: [...(p.weights || []), { date: todayIso(), lbs }] }))) if (SHEET_LIVE) SHEET_LIVE(); };
ACT.petDelete = async el => { if (await remove('pet', el.dataset.arg)) ACT.openPets(); };


// ---------- pet hub: photo, profile, "Fed already?", lost pet poster ----------
const PET_EM = [[/cat|kitten/i, '🐱'], [/dog|puppy/i, '🐶'], [/bird|parrot|parakeet|budgie|cockatiel/i, '🐦'], [/fish|betta|goldfish/i, '🐠'], [/rabbit|bunny/i, '🐰'], [/hamster|gerbil|mouse|rat|guinea/i, '🐹'], [/turtle|tortoise/i, '🐢'], [/snake|lizard|gecko|reptile/i, '🦎'], [/horse|pony/i, '🐴']];
const petEm = p => (PET_EM.find(([re]) => re.test(`${p.species} ${p.breed}`)) || [])[1] || '🐾';
const petAvatar = (p, n) => havePhoto(p.photo) ? `<img src="${photoSrc(p.photo, true)}" alt="" style="width:${n}px;height:${n}px;border-radius:50%;object-fit:cover;display:block;background:var(--surface2)">` : `<span style="width:${n}px;height:${n}px;border-radius:50%;display:grid;place-items:center;font-size:${Math.round(n * 0.5)}px;background:color-mix(in srgb,var(--accent) 16%,transparent)" aria-hidden="true">${petEm(p)}</span>`;
const fedWho = f => f.sitter ? `${f.sitter} (sitter)` : f.by === ME.id ? 'you' : nameOf(f.by);
const clock = ms => { const d = new Date(ms); return tfmt(d.getHours() * 60 + d.getMinutes()); };
const hm2m = t => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
function mealsToday(p) { const t = (p.feedTimes || []).slice().sort(), iso = todayIso(); return t.map(time => ({ time, fed: (p.fed || []).filter(f => f.slot === `${iso}@${time}`).at(-1) || null })); }
function slotNow(p) { const t = (p.feedTimes || []).slice().sort(); if (!t.length) return null; const now = new Date(), min = dayParts(now).hour * 60 + now.getMinutes(); let i = -1; t.forEach((x, j) => { if (min >= hm2m(x) - 120) i = j; }); return i < 0 ? { key: `${isoAdd(todayIso(), -1)}@${t.at(-1)}`, time: t.at(-1) } : { key: `${todayIso()}@${t[i]}`, time: t[i] }; }
function fedNow(p) { const sl = slotNow(p), fed = p.fed || []; return sl ? fed.filter(f => f.slot === sl.key).at(-1) || null : fed.filter(f => Date.now() - f.at < 4 * 3600000).at(-1) || null; }
function fedStrip(p) {
  const meals = mealsToday(p), done = fedNow(p);
  const chips = meals.length ? meals.map(m => `<span class="tag" style="${m.fed ? 'color:var(--accent)' : ''}">${m.fed ? '✓' : '○'} ${esc(tfmt(hm2m(m.time)))}${m.fed ? ` · ${esc(fedWho(m.fed))}` : ''}</span>`).join(' ') : `<span class="dim small">${done ? `Fed ${esc(clock(done.at))} by ${esc(fedWho(done))}` : 'Not fed in the last 4 hours'}</span>`;
  return `<div class="row" style="gap:8px;margin-top:10px;flex-wrap:wrap;align-items:center"><span class="grow" style="display:flex;gap:6px;flex-wrap:wrap">${chips}</span><button type="button" class="tag" data-act="petFed" data-arg="${esc(p.id)}" aria-label="${done ? `${esc(p.name)} already fed` : `Mark ${esc(p.name)} fed`}">${done ? '✓ Fed' : '🍽️ Fed'}</button></div>`;
}
function fedCard(p) {
  const meals = mealsToday(p), done = fedNow(p), sl = slotNow(p);
  return `<div class="glass card" style="padding:12px 14px"><div class="spread"><h3 style="margin:0">🍽️ Fed already?</h3></div>
  <p style="margin:8px 0;font-size:18px;font-weight:700">${done ? `Yes — ${esc(clock(done.at))} by ${esc(fedWho(done))}` : sl ? `Not yet for ${esc(tfmt(hm2m(sl.time)))}` : 'Not in the last 4 hours'}</p>
  ${meals.length ? `<div class="list">${meals.map(m => `<div class="li small"><span class="grow">${esc(tfmt(hm2m(m.time)))}</span>${m.fed ? `<span>✓ ${esc(clock(m.fed.at))} · ${esc(fedWho(m.fed))}</span>` : '<span class="dim">—</span>'}</div>`).join('')}</div>` : '<p class="dim tiny" style="margin:0 0 8px">Add feeding times (Edit) to track each meal.</p>'}
  <button type="button" class="btn" style="margin-top:8px" data-act="petFed" data-arg="${esc(p.id)}">${done ? 'Fed again' : `Fed ${esc(p.name)}`}</button>
  ${done && done.by === ME.id && !done.sitter && Date.now() - done.at < 3600000 ? `<button type="button" class="btn ghost" style="margin-top:8px" data-act="petUnfed" data-arg="${esc(p.id)}|${done.at}">Undo — tapped by mistake</button>` : ''}</div>`;
}
function petProfile(p) {
  const rows = [['👀', 'Looks', p.looks], ['🥣', 'Food', p.food], ['🩺', 'Vet', [p.vetName, p.vetPhone].filter(Boolean).join(' · ')], ['📟', 'Microchip', p.chipped ? 'Yes' : '']].filter(r => r[2]);
  if (!rows.length) return '';
  return `<div class="glass card list" style="padding:2px 14px">${rows.map(([em, k, v]) => `<div class="li small" style="gap:10px"><span aria-hidden="true">${em}</span><span class="dim" style="width:76px;flex:none">${k}</span><span class="grow">${k === 'Vet' && p.vetPhone ? esc(v).replace(esc(p.vetPhone), `<a href="tel:${esc(p.vetPhone.replace(/[^\d+]/g, ''))}">${esc(p.vetPhone)}</a>`) : esc(v)}</span></div>`).join('')}</div>`;
}
ACT.petFed = async el => {
  const p = D.pet.find(x => x.id === el.dataset.arg); if (!p) return; el.disabled = true;
  if(fedNow(p)?.pending){el.disabled=false;return toast('Feeding already waiting to sync')}
  const go = async force => { try { const r = await api('pet-fed', { id:p.id,force,fedAt:Date.now(),slot:slotNow(p)?.key||'' }); if(r.queued){DWPlus.overlay();saveSnap();toast('Feeding saved on this phone · waiting to sync');return true} if(r.item)upsert('pet', r.item); saveSnap(); toast(`${p.name} fed 🍽️`); return true; } catch (x) {
    if (x.status === 409 && x.data && x.data.already) { const a = x.data.already, who = a.sitter ? `${a.sitter} (sitter)` : a.by === ME.id ? 'you' : nameOf(a.by); if (confirm(`${p.name} was already fed at ${clock(a.at)} by ${who}${x.data.time ? ` (for ${tfmt(hm2m(x.data.time))})` : ''}. Feed again anyway?`)) return go(true); await loadData(['pet']).catch(() => {}); return false; }
    toast(x.message); return false; } };
  await go(false); el.disabled = false; if (SHEET_LIVE) SHEET_LIVE(); else refresh();
};
ACT.petUnfed = async el => { const [id, at] = el.dataset.arg.split('|'); try { await api('pet-unfed', { id, at: Number(at) }); await loadData(['pet']); toast('Undone'); if (SHEET_LIVE) SHEET_LIVE(); } catch (x) { toast(x.message); } };
ACT.petPhotoPick = el => { const p = D.pet.find(x => x.id === el.dataset.arg); SHEET_LIVE = null;
  openSheet(`<h2>${esc(p.name)}’s photo</h2>${fileBtn('petPhotoUp', 'Upload a photo', p.id)}<p class="dim small" style="margin:12px 2px 8px">Or pick one you’ve already added:</p><div style="display:grid;grid-template-columns:repeat(4,1fr);gap:6px">${D.photo.slice().sort((a, b) => (b.created || 0) - (a.created || 0)).slice(0, 24).map(ph => `<button type="button" data-act="petPhotoSet" data-arg="${esc(p.id)}|${esc(ph.id)}" style="aspect-ratio:1;border-radius:10px;overflow:hidden;${ph.id === p.photo ? 'outline:3px solid var(--accent)' : ''}" aria-label="Use this photo"><img src="${photoSrc(ph.id, true)}" alt="" style="width:100%;height:100%;object-fit:cover" loading="lazy"></button>`).join('') || '<p class="dim small">No photos yet.</p>'}</div>${p.photo ? `<button type="button" class="btn ghost" style="margin-top:12px" data-act="petPhotoSet" data-arg="${esc(p.id)}|">Remove photo</button>` : ''}`); };
ACT.petPhotoSet = async el => { const [id, ph] = el.dataset.arg.split('|'), p = D.pet.find(x => x.id === id); if (await save('pet', petItem(p, { photo: ph }))) live(() => { const n = D.pet.find(x => x.id === id); if (n) openSheet(petView(n)); }); };
ACT.petPhotoUp = async el => { const id = el.dataset.arg, got = await uploadFiles([...el.files].slice(0, 1)); if (got[0]) ACT.petPhotoSet({ dataset: { arg: `${id}|${got[0]}` } }); };
ACT.petPoster = el => { const p = D.pet.find(x => x.id === el.dataset.arg); SHEET_LIVE = null;
  openSheet(`<h2>📣 Lost pet poster</h2><p class="dim small" style="margin:-6px 2px 12px">Made on your phone from ${esc(p.name)}’s profile. Nothing is saved or posted unless you share it.</p>
  <form data-act="posterMake" data-arg="${esc(p.id)}"><div class="field"><label for="poS">Last seen</label><input id="poS" maxlength="80" placeholder="e.g. Near Red Wing Park, Dec 18 evening"></div>
  <div class="field"><label for="poC">Call or text</label><input id="poC" type="tel" maxlength="30" required placeholder="Your phone number"></div>
  <div class="field"><label for="poN">Anything else (optional)</label><input id="poN" maxlength="80" placeholder="e.g. Shy — please don’t chase"></div>
  <button class="btn">Make the poster</button></form><div id="poOut"></div>`); };
async function drawPoster(p, seen, phone, extra) {
  const W = 1080, H = 1350, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'), F = 'system-ui,-apple-system,Segoe UI,Roboto,sans-serif';
  g.fillStyle = '#FFFFFF'; g.fillRect(0, 0, W, H); g.fillStyle = '#C62828'; g.fillRect(0, 0, W, 190);
  const kind = (p.species || 'pet').trim().toUpperCase().slice(0, 14);
  g.fillStyle = '#FFFFFF'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `900 112px ${F}`; g.fillText(`LOST ${kind}`, W / 2, 98, W - 80);
  const box = 640, bx = (W - box) / 2, by = 230;
  if (havePhoto(p.photo)) { const img = new Image(); img.src = photoSrc(p.photo); await img.decode().catch(() => {}); if (img.naturalWidth) { const k = Math.max(box / img.naturalWidth, box / img.naturalHeight), sw = box / k, sh = box / k; g.save(); g.beginPath(); g.roundRect ? g.roundRect(bx, by, box, box, 32) : g.rect(bx, by, box, box); g.clip(); g.drawImage(img, (img.naturalWidth - sw) / 2, (img.naturalHeight - sh) / 2, sw, sh, bx, by, box, box); g.restore(); } }
  else { g.fillStyle = '#F2F2F2'; g.fillRect(bx, by, box, box); g.font = `320px ${F}`; g.fillStyle = '#000'; g.fillText(petEm(p), W / 2, by + box / 2); }
  let y = by + box + 80; g.fillStyle = '#111111'; g.font = `800 88px ${F}`; g.fillText(p.name, W / 2, y, W - 80); y += 70;
  const line = (t, size, color = '#333333', weight = 500) => { if (!t) return; g.font = `${weight} ${size}px ${F}`; g.fillStyle = color; g.fillText(t, W / 2, y, W - 100); y += size * 1.3; };
  line([p.breed, p.looks].filter(Boolean).join(' · '), 40); if (p.chipped) line('Microchipped', 36, '#555555');
  line(seen ? `Last seen: ${seen}` : '', 40, '#111111', 700); line(extra, 36, '#555555');
  g.fillStyle = '#111111'; g.fillRect(0, H - 170, W, 170); g.fillStyle = '#FFFFFF'; g.font = `800 76px ${F}`; g.fillText(`CALL ${phone}`, W / 2, H - 85, W - 80);
  return new Promise(r => c.toBlob(r, 'image/png'));
}
ACT.posterMake = async (el, e) => { e.preventDefault(); const p = D.pet.find(x => x.id === el.dataset.arg), phone = $('#poC').value.trim(); if (!phone) return toast('Add a phone number');
  try { const blob = await drawPoster(p, $('#poS').value.trim(), phone, $('#poN').value.trim()); const url = URL.createObjectURL(blob); POSTER = new File([blob], `lost-${p.name.replace(/[^\w-]+/g, '-').toLowerCase()}.png`, { type: 'image/png' });
    $('#poOut').innerHTML = `<img src="${url}" alt="Lost pet poster for ${esc(p.name)}" style="width:100%;border-radius:12px;margin:14px 0 10px;border:1px solid var(--line)">${navigator.canShare && navigator.canShare({ files: [POSTER] }) ? '<button type="button" class="btn" data-act="posterShare">Share or save</button>' : ''}<a class="btn ghost" style="margin-top:8px" href="${url}" download="${esc(POSTER.name)}">Download</a>`;
  } catch { toast('The poster couldn’t be made on this phone.'); } };
let POSTER = null;
ACT.posterShare = async () => { try { await navigator.share({ files: [POSTER], title: 'Lost pet' }); } catch {} };


// household feeding schedule: one set of times for every pet (new pets start with it)
const hhFeed = () => { try { const v = JSON.parse((HH && HH.feedTimes) || '[]'); return Array.isArray(v) ? v : []; } catch { return []; } };
function feedScheduleCard() {
  const t = hhFeed();
  return `<button type="button" class="glass card row" style="width:100%;text-align:left;gap:12px;margin:12px 0 0" data-act="feedSched"><span style="font-size:24px" aria-hidden="true">🕘</span><span class="grow"><b>Feeding schedule</b><span class="dim tiny" style="display:block">${t.length ? `Everyone at ${esc(t.map(x => tfmt(hm2m(x))).join(' and '))} · a reminder if no one’s tapped Fed 30 min later` : 'Set when you feed everyone — reminders if a meal gets missed'}</span></span>${ico('chev')}</button>`;
}
ACT.feedSched = () => { SHEET_LIVE = null; const t = hhFeed();
  openSheet(`<h2>🕘 Feeding schedule</h2><p class="dim small" style="margin:-6px 2px 12px">The times you feed your pets. It applies to every pet (and new ones), drives “Fed already?”, and you’ll both get a note if a meal isn’t marked fed 30 minutes later. One pet on its own times? Change it in that pet’s Edit.</p>
  <form data-act="feedSchedSave"><div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px">${[0, 1, 2, 3].map(i => `<input class="fsT" type="time" value="${esc(t[i] || '')}" aria-label="Feeding time ${i + 1}">`).join('')}</div>
  <button class="btn" style="margin-top:12px">Save for all ${D.pet.length} pet${D.pet.length === 1 ? '' : 's'}</button></form>
  <p class="dim tiny" style="margin-top:10px">Turn the reminder off in Notifications → Pet care. DayWeaver doesn’t say how much to feed — that’s for the food label or your vet.</p>`); };
ACT.feedSchedSave = async (el, e) => { e.preventDefault(); const times = [...document.querySelectorAll('.fsT')].map(i => i.value).filter(Boolean);
  try { const r = await api('pet-times', { times }); HH = { ...HH, feedTimes: JSON.stringify(r.times) }; await loadData(['pet']); toast(r.times.length ? `Feeding at ${r.times.map(x => tfmt(hm2m(x))).join(' and ')}` : 'Feeding schedule cleared'); ACT.openPets(); } catch (x) { toast(x.message); } };

// ---------- garage ----------
function vehDue(v) {
  const out = [], miles = v.mileage || 0;
  for (const r of v.rules || []) {
    let left = null, days = null;
    if (r.miles && r.lastMiles != null) left = r.lastMiles + r.miles - miles;
    if (r.months && r.lastDate) { const d = new Date(r.lastDate + 'T12:00:00Z'); d.setUTCMonth(d.getUTCMonth() + r.months); days = daysTo(d.toISOString().slice(0, 10)); }
    const st = (left != null && left <= 0) || (days != null && days < 0) ? 'overdue' : (left != null && left <= 500) || (days != null && days <= 30) ? 'soon' : 'ok';
    out.push({ name: r.name, left, days, st, rule: r, never: r.lastMiles == null && !r.lastDate });
  }
  for (const [k, n] of [['inspection', 'Inspection'], ['registration', 'Registration'], ['insurance', 'Insurance renewal']]) if (v[k]) { const days = daysTo(v[k]); out.push({ name: n, days, st: days < 0 ? 'overdue' : days <= 30 ? 'soon' : 'ok', renewal: true }); }
  return out;
}
const dueText = x => [x.left != null ? (x.left <= 0 ? `${Math.abs(Math.round(x.left))} mi overdue` : `in ${Math.round(x.left).toLocaleString()} mi`) : '', x.days != null ? (x.days < 0 ? `${-x.days} days overdue` : x.days === 0 ? 'today' : `in ${x.days} days`) : ''].filter(Boolean).join(' or ') || (x.never ? 'No service logged yet' : '');
const vName = v => v.nickname || [v.year, v.make, v.model].filter(Boolean).join(' ');
function garageSheet() {
  return `<div class="spread"><h2 style="margin:0">Garage</h2><button type="button" class="btn" style="width:auto;padding:10px 16px" data-act="vehNew">+ Add</button></div>
  <div style="margin-top:12px">${D.vehicle.map(v => { const d = vehDue(v).filter(x => x.st !== 'ok'); return `<button type="button" class="glass card" style="width:100%;text-align:left" data-act="vehOpen" data-arg="${esc(v.id)}"><div class="spread"><b style="font-size:18px">${ico('car')} ${esc(vName(v))}</b>${d.length ? `<span class="tag" style="color:${d.some(x => x.st === 'overdue') ? 'var(--bad)' : 'var(--warn)'}">${d.length} due</span>` : ''}</div><span class="dim small">${esc([[v.year, v.make, v.model, v.trim].filter(Boolean).join(' '), v.mileage ? `${v.mileage.toLocaleString()} mi` : '', v.owner ? nameOf(v.owner) : ''].filter(Boolean).join(' · '))}</span></button>`; }).join('') || '<div class="glass card"><p class="dim" style="margin:0">Add your cars for oil changes, maintenance, inspection and registration reminders.</p></div>'}</div>`;
}
ACT.openGarage = () => live(() => openSheet(garageSheet()));
function vehView(v) {
  const due = vehDue(v);
  return `<div class="spread"><h2 style="margin:0">${esc(vName(v))}</h2><button type="button" class="tag" data-act="vehEdit" data-arg="${esc(v.id)}">Edit</button></div><p class="dim small">${esc([[v.year, v.make, v.model, v.trim].filter(Boolean).join(' '), v.owner ? nameOf(v.owner) + '’s' : ''].filter(Boolean).join(' · '))}</p>
  <form data-act="vehMiles" data-arg="${esc(v.id)}" class="glass card row" style="gap:10px"><span class="grow"><span class="dim tiny" style="display:block">Mileage${v.mileageAt ? ` · updated ${esc(whenLabel(v.mileageAt).toLowerCase())}` : ''}</span><input id="vmM" inputmode="numeric" value="${esc(v.mileage ?? '')}" aria-label="Current mileage" style="margin-top:4px"></span><button class="btn" style="width:auto;padding:12px 16px;align-self:flex-end">Update</button></form>
  <div class="glass card" style="padding:8px 14px"><h3>${ico('timer')}Coming up</h3>${due.sort((a, b) => ({ overdue: 0, soon: 1, ok: 2 })[a.st] - ({ overdue: 0, soon: 1, ok: 2 })[b.st]).map(x => `<div class="row" style="padding:7px 0"><span class="dot" style="background:${x.st === 'overdue' ? 'var(--bad)' : x.st === 'soon' ? 'var(--warn)' : 'var(--ok)'}"></span><span class="grow">${esc(x.name)}<span class="dim tiny" style="display:block">${esc(dueText(x))}</span></span><span class="tag">${x.st === 'overdue' ? 'Overdue' : x.st === 'soon' ? 'Soon' : 'OK'}</span></div>`).join('') || '<p class="dim small">Add maintenance like “Oil change every 5,000 mi or 6 months” in Edit.</p>'}</div>
  <div class="glass card" style="padding:8px 14px"><h3>${ico('note')}Log service, repair or mod</h3><form data-act="vehLog" data-arg="${esc(v.id)}">${grid2(`<div class="field"><label for="vlD">Date</label><input id="vlD" type="date" value="${esc(todayIso())}"></div><div class="field"><label for="vlM">Mileage</label><input id="vlM" inputmode="numeric" value="${esc(v.mileage ?? '')}"></div>`)}
    ${grid2(`<div class="field"><label for="vlT">Type</label><select id="vlT"><option value="service">Service</option><option value="repair">Repair</option><option value="mod">Modification</option><option value="inspection">Inspection</option></select></div><div class="field"><label for="vlR">Counts as</label><select id="vlR"><option value="">—</option>${(v.rules || []).map(r => `<option value="${esc(r.id)}">${esc(r.name)}</option>`).join('')}</select></div>`)}
    <div class="field"><label for="vlW">What was done</label><input id="vlW" maxlength="80" placeholder="e.g. Oil and filter" required></div><div class="field"><label for="vlN">Notes (optional)</label><input id="vlN" maxlength="400"></div><button class="btn ghost">Add to history</button></form></div>
  <div class="glass card list" style="padding:2px 14px"><p class="small" style="margin:8px 0 2px;font-weight:700">History</p>${(v.records || []).slice().sort((a, b) => b.date.localeCompare(a.date)).map(r => `<div class="li"><span class="grow"><span style="display:block">${esc(r.title)} <span class="tag">${esc({ service: 'Service', repair: 'Repair', mod: 'Mod', inspection: 'Inspection' }[r.type])}</span></span><span class="dim tiny">${esc(new Date(r.date + 'T12:00:00Z').toLocaleDateString(undefined, { timeZone: 'UTC' }))}${r.miles ? ` · ${r.miles.toLocaleString()} mi` : ''}${r.notes ? ` · ${esc(r.notes)}` : ''}</span></span></div>`).join('') || '<div class="li dim small">Nothing logged yet.</div>'}</div>`;
}
ACT.vehOpen = el => { const id = el.dataset.arg; live(() => { const v = D.vehicle.find(x => x.id === id); if (v) openSheet(vehView(v)); }); };
const vehItem = (v, over = {}) => ({ id: v.id, version: v.version, year: v.year, make: v.make, model: v.model, trim: v.trim, nickname: v.nickname, owner: v.owner, mileage: v.mileage, mileageAt: v.mileageAt, notes: v.notes, inspection: v.inspection, registration: v.registration, insurance: v.insurance, rules: v.rules, records: v.records, ...over });
function vehForm(v) {
  const x = v || { year: null, make: '', model: '', trim: '', nickname: '', owner: ME.id, notes: '', inspection: '', registration: '', insurance: '', rules: [{ name: 'Oil change', miles: 5000, months: 6 }, { name: 'Tire rotation', miles: 7500, months: 0 }] };
  return `<h2>${v ? 'Edit vehicle' : 'Add a vehicle'}</h2><form data-act="vehSave" data-arg="${v ? esc(v.id) : ''}"><div class="field"><label for="vfN">Nickname</label><input id="vfN" maxlength="40" value="${esc(x.nickname)}"></div>
  <div style="display:grid;grid-template-columns:80px minmax(0,1fr) minmax(0,1fr);gap:8px"><div class="field"><label for="vfY">Year</label><input id="vfY" inputmode="numeric" value="${esc(x.year ?? '')}"></div><div class="field"><label for="vfMk">Make</label><input id="vfMk" maxlength="30" value="${esc(x.make)}"></div><div class="field"><label for="vfMo">Model</label><input id="vfMo" maxlength="30" value="${esc(x.model)}"></div></div>
  ${grid2(`<div class="field"><label for="vfT">Trim</label><input id="vfT" maxlength="30" value="${esc(x.trim)}"></div><div class="field"><label for="vfO">Whose</label><select id="vfO"><option value="">Shared</option>${people().map(p => `<option value="${esc(p.id)}" ${x.owner === p.id ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select></div>`)}
  <div class="field"><label for="vfR">Maintenance — one per line: name | miles | months</label>${ta('vfR', (x.rules || []).map(r => `${r.name} | ${r.miles || ''} | ${r.months || ''}`).join('\n'), 4)}<p class="dim tiny" style="margin:4px 2px 0">Example: Oil change | 5000 | 6. Log a service with “Counts as” to restart its countdown.</p></div>
  <div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px"><div class="field"><label for="vfI">Inspection due</label><input id="vfI" type="date" value="${esc(x.inspection)}"></div><div class="field"><label for="vfG">Registration due</label><input id="vfG" type="date" value="${esc(x.registration)}"></div><div class="field"><label for="vfS">Insurance renews</label><input id="vfS" type="date" value="${esc(x.insurance)}"></div></div>
  <div class="field"><label for="vfNo">Notes</label>${ta('vfNo', x.notes, 3)}</div><button class="btn">Save</button></form>${v ? `<div class="btns"><button type="button" class="btn bad" data-act="vehDelete" data-arg="${esc(v.id)}">Remove</button></div>` : ''}<p class="dim tiny" style="margin-top:10px">No costs here — DayWeaver keeps money out on purpose.</p>`;
}
ACT.vehNew = () => { SHEET_LIVE = null; openSheet(vehForm(null)); };
ACT.vehEdit = el => { SHEET_LIVE = null; openSheet(vehForm(D.vehicle.find(x => x.id === el.dataset.arg))); };
ACT.vehSave = async (el, e) => {
  e.preventDefault(); const id = el.dataset.arg, old = id && D.vehicle.find(x => x.id === id);
  const rules = $('#vfR').value.split('\n').map(l => l.split('|').map(s => s.trim())).filter(p => p[0]).map(([name, mi, mo]) => { const o = old && old.rules.find(r => r.name === name); return { ...(o || {}), name, miles: Number(mi) || 0, months: Number(mo) || 0 }; });
  const base = { nickname: $('#vfN').value, year: $('#vfY').value || null, make: $('#vfMk').value, model: $('#vfMo').value, trim: $('#vfT').value, owner: $('#vfO').value, rules, inspection: $('#vfI').value, registration: $('#vfG').value, insurance: $('#vfS').value, notes: $('#vfNo').value };
  const r = await save('vehicle', old ? vehItem(old, base) : { ...base, records: [] }); if (r) ACT.vehOpen({ dataset: { arg: r.id } });
};
ACT.vehMiles = async (el, e) => { e.preventDefault(); const v = D.vehicle.find(x => x.id === el.dataset.arg), m = Number($('#vmM').value); if (!(m >= 0)) return toast('Enter the mileage'); if (await save('vehicle', vehItem(v, { mileage: m, mileageAt: todayIso() }))) { if (SHEET_LIVE) SHEET_LIVE(); toast('Mileage updated — reminders recalculated'); } };
ACT.vehLog = async (el, e) => {
  e.preventDefault(); const v = D.vehicle.find(x => x.id === el.dataset.arg), miles = Number($('#vlM').value) || null, date = $('#vlD').value, rid = $('#vlR').value;
  const rec = { date, miles, type: $('#vlT').value, title: $('#vlW').value, notes: $('#vlN').value };
  const rules = (v.rules || []).map(r => r.id === rid ? { ...r, lastMiles: miles ?? r.lastMiles, lastDate: date } : r);
  if (await save('vehicle', vehItem(v, { records: [...(v.records || []), rec], rules, mileage: Math.max(v.mileage || 0, miles || 0), mileageAt: miles && miles >= (v.mileage || 0) ? date : v.mileageAt }))) { if (SHEET_LIVE) SHEET_LIVE(); toast('Logged'); }
};
ACT.vehDelete = async el => { if (await remove('vehicle', el.dataset.arg)) ACT.openGarage(); };
ACT.logService = () => { if (!D.vehicle.length) return ACT.vehNew(); if (D.vehicle.length === 1) return ACT.vehOpen({ dataset: { arg: D.vehicle[0].id } }); ACT.openGarage(); };

// ---------- Home: what needs doing ----------
function homeHousehold(sel) {
  const t = todayIso(), dueTasks = openTasks(x => x.due && x.due <= sel && (x.due >= t || sel === t)), pets = dueTasks.filter(x => x.petId), chores = dueTasks.filter(x => !x.petId);
  const exp = D.inv.filter(i => i.expires && daysTo(i.expires) <= 3), low = D.inv.filter(isLow);
  const veh = D.vehicle.flatMap(v => vehDue(v).filter(x => x.st !== 'ok').map(x => ({ ...x, v })));
  const routines = D.routine.filter(appliesToday).filter(r => doneToday(r).length < r.steps.length);
  const out = {};
  out.chores = `<section class="glass card"><div class="spread"><h3>${ico('check')}Responsibilities</h3><button type="button" class="tag" data-act="openChores">All</button></div>${chores.map(taskRow).join('') || `<p class="dim small" style="margin:6px 0 0">${D.task.length ? 'Nothing due. 🎉' : 'Add chores and they’ll show up here on the day.'}</p>`}
    ${sel === t && routines.length ? routines.map(r => `<button type="button" class="row" style="width:100%;padding:7px 0;text-align:left" data-act="routineOpen" data-arg="${esc(r.id)}">${ico('sparkles')}<span class="grow">${esc(r.name)}</span><span class="dim small">${doneToday(r).length}/${r.steps.length}</span></button>`).join('') : ''}</section>`;
  if (D.pet.length) out.pets = `<section class="glass card"><div class="spread"><h3>${ico('paw')}Pet care</h3><button type="button" class="tag" data-act="openPets">Pets</button></div>${pets.map(taskRow).join('') || '<p class="dim small" style="margin:6px 0 0">All caught up.</p>'}</section>`;
  if (sel === t && (veh.length || exp.length || low.length)) out.alerts = `<section class="glass card"><h3>${ico('timer')}Heads up</h3>
    ${veh.map(x => `<button type="button" class="row" style="width:100%;padding:6px 0;text-align:left" data-act="vehOpen" data-arg="${esc(x.v.id)}">${ico('car')}<span class="grow">${esc(vName(x.v))}: ${esc(x.name)}<span class="dim tiny" style="display:block">${esc(dueText(x))}</span></span></button>`).join('')}
    ${exp.length ? `<button type="button" class="row" style="width:100%;padding:6px 0;text-align:left" data-act="openInv">${ico('box')}<span class="grow">${exp.length} item${exp.length === 1 ? '' : 's'} expiring soon<span class="dim tiny" style="display:block">${esc(exp.slice(0, 3).map(i => i.name).join(', '))}</span></span></button>` : ''}
    ${low.length ? `<button type="button" class="row" style="width:100%;padding:6px 0;text-align:left" data-act="openInv">${ico('cart')}<span class="grow">${low.length} running low<span class="dim tiny" style="display:block">${esc(low.slice(0, 3).map(i => i.name).join(', '))}</span></span></button>` : ''}</section>`;
  return out;
}

// ---------- Phase 4: relationship and travel ----------
const strip = (x, over = {}) => { const { kind, owner, updated, updatedBy, ...rest } = x; return { ...rest, ...over }; };
const fmtDate = (iso, o = { month: 'short', day: 'numeric' }) => iso ? new Date(iso + 'T12:00:00Z').toLocaleDateString(undefined, { timeZone: 'UTC', ...o }) : '';
const yearOf = iso => Number(String(iso).slice(0, 4));
const sid = () => Math.random().toString(36).slice(2, 10);

// ---------- photos: shrunk and re-saved on the phone (drops location and camera data), stored privately ----------
const photoSrc = (id, thumb) => `/api/dw/photo?id=${encodeURIComponent(id)}${thumb ? '&s=t' : ''}`;
const havePhoto = id => D.photo.some(p => p.id === id);
const thumb = (id, size = 72, act = 'photoOpen') => havePhoto(id) ? `<button type="button" data-act="${act}" data-arg="${esc(id)}" style="width:${size}px;height:${size}px;border-radius:12px;overflow:hidden;flex:none;background:var(--surface2)" aria-label="Open photo"><img src="${photoSrc(id, true)}" alt="" loading="lazy" style="width:100%;height:100%;object-fit:cover;display:block"></button>` : '';
async function shrink(file, max, q) {
  const bmp = await createImageBitmap(file);
  const k = Math.min(1, max / Math.max(bmp.width, bmp.height)), w = Math.round(bmp.width * k), h = Math.round(bmp.height * k);
  const c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d').drawImage(bmp, 0, 0, w, h); bmp.close && bmp.close();
  const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', q)); return { blob, w, h };
}
async function uploadFiles(files, date) {
  const out = [];
  for (const f of [...files].slice(0, 20)) {
    try {
      toast(`Adding photo ${out.length + 1} of ${Math.min(files.length, 20)}…`);
      const full = await shrink(f, 1600, 0.85), th = await shrink(f, 480, 0.75);
      const fd = new FormData(); fd.append('full', full.blob, 'p.jpg'); fd.append('thumb', th.blob, 't.jpg'); fd.append('w', full.w); fd.append('h', full.h); if (date) fd.append('date', date);
      const r = await fetch('/api/dw/photo', { method: 'POST', credentials: 'same-origin', body: fd }); const j = await r.json().catch(() => ({}));
      if (!r.ok) { toast(j.error || 'That photo couldn’t be added.'); continue; }
      upsert('photo', j.item); out.push(j.item.id);
    } catch { toast('That photo couldn’t be read.'); }
  }
  return out;
}
const fileBtn = (act, label = 'Add photos', arg = '') => `<label class="btn ghost" style="display:flex;align-items:center;justify-content:center;gap:8px;cursor:pointer">${ico('images')}${label}<input type="file" accept="image/*" multiple data-act="${act}" data-arg="${esc(arg)}" class="sr"></label>`;
function photoSheet(id, back) {
  const p = D.photo.find(x => x.id === id); if (!p) return closeSheet();
  return `<div style="margin:-4px -4px 12px;border-radius:18px;overflow:hidden;background:#000"><img src="${photoSrc(id)}" alt="${esc(p.caption || 'Photo')}" style="width:100%;display:block;max-height:62vh;object-fit:contain"></div>
  <form data-act="photoCaption" data-arg="${esc(id)}" class="row" style="gap:8px"><input id="phC" maxlength="140" value="${esc(p.caption)}" placeholder="Add a caption" class="grow" aria-label="Caption"><button class="btn ghost" style="width:auto;padding:12px 16px">Save</button></form>
  <p class="dim tiny" style="margin:8px 2px">${esc([fmtDate(p.date, { month: 'long', day: 'numeric', year: 'numeric' }), nameOf(p.by) ? `added by ${nameOf(p.by)}` : ''].filter(Boolean).join(' · '))}</p>
  <div class="btns"><a class="btn ghost" href="${photoSrc(id)}" download="dayweave-photo.jpg">Download</a><button type="button" class="btn bad" data-act="photoDelete" data-arg="${esc(id)}">Delete photo</button></div>
  ${back ? `<button type="button" class="btn ghost" style="margin-top:10px" data-act="${back[0]}" data-arg="${esc(back[1])}">← Back</button>` : ''}`;
}
let PHOTO_BACK = null;
ACT.photoOpen = el => { SHEET_LIVE = null; openSheet(photoSheet(el.dataset.arg, PHOTO_BACK)); };
ACT.photoCaption = async (el, e) => { e.preventDefault(); const p = D.photo.find(x => x.id === el.dataset.arg); if (await save('photo', strip(p, { caption: $('#phC').value }))) toast('Saved'); };
ACT.photoDelete = async el => { if (!confirm('Delete this photo for both of you? It’s removed from every album and memory.')) return; if (await remove('photo', el.dataset.arg)) { toast('Photo deleted'); if (PHOTO_BACK) ACT[PHOTO_BACK[0]]({ dataset: { arg: PHOTO_BACK[1] } }); else closeSheet(); refresh(); } };

// ---------- date nights ----------
const DATE_CATS = [['restaurant', 'Restaurants'], ['outdoor', 'Outdoors'], ['market', 'Markets & shops'], ['home', 'At home'], ['entertainment', 'Movies & fun'], ['daytrip', 'Day trips'], ['special', 'Special occasions'], ['custom', 'Other']];
const catName = (list, k) => (list.find(c => c[0] === k) || [k, k])[1];
const dateEvents = () => D.event.filter(e => e.category === 'date' && !e.busy);
function freeEvenings(n = 14) {
  const t = todayIso(), out = [];
  for (let i = 0; i < n && out.length < 4; i++) {
    const iso = isoAdd(t, i), o = ourTime(iso);
    if (o.kind === 'allday') { out.push({ iso, a: 18 * 60, b: 23 * 60, all: true }); continue; }
    if (o.kind !== 'free') continue;
    const w = o.windows.find(([a, b]) => b >= 19 * 60 && b - Math.max(a, 16 * 60) >= 120); if (w) out.push({ iso, a: Math.max(w[0], 16 * 60), b: w[1] });
  }
  return out;
}
let DNV = 'plans', DNC = '';
function datesSheet() {
  const t = todayIso(), up = dateEvents().filter(e => e.date >= t).sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start)), past = dateEvents().filter(e => e.date < t).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 6);
  const head = `<div class="spread"><h2 style="margin:0">Date nights</h2><button type="button" class="btn" style="width:auto;padding:10px 16px" data-act="${DNV === 'ideas' ? 'ideaNew' : 'dateNew'}">+ ${DNV === 'ideas' ? 'Idea' : 'Plan'}</button></div>
  <div class="btns" style="margin-top:12px"><button type="button" class="btn" data-act="eatOpen">🍔 What should we eat?</button><button type="button" class="btn ghost" data-act="duelOpen">🥘 Dinner duel</button><button type="button" class="btn ghost" data-act="openDraft">💜 Date Night Draft</button></div>
  <button type="button" class="glass card row" style="width:100%;text-align:left;margin:12px 0 0" data-act="openRestaurants">${ico('utensils')}<span class="grow"><b>Restaurants</b><span class="dim tiny" style="display:block">${restaurants().filter(i => !i.visited).length} to try · ${restaurants().filter(i => i.visited).length} been there</span></span>${ico('chev')}</button>
  <button type="button" class="glass card row" style="width:100%;text-align:left;margin:10px 0 0" data-act="openActivities">${ico('sparkles')}<span class="grow"><b>Activities</b><span class="dim tiny" style="display:block">${activities().length} things you like to do · boardwalk walks, markets, outings</span></span>${ico('chev')}</button>
  <div class="seg" style="margin-top:12px"><button type="button" class="${DNV === 'plans' ? 'on' : ''}" data-act="dnView" data-arg="plans">Plans</button><button type="button" class="${DNV === 'ideas' ? 'on' : ''}" data-act="dnView" data-arg="ideas">Ideas (${D.dateidea.length})</button></div>`;
  if (DNV === 'ideas') {
    const list = D.dateidea.filter(i => !DNC || (DNC === 'fav' ? (i.favs || []).includes(ME.id) : i.category === DNC)).sort((a, b) => ((b.favs || []).length - (a.favs || []).length) || a.title.localeCompare(b.title));
    return `${head}<div class="chips" style="margin-bottom:10px"><button type="button" class="chip ${!DNC ? 'on' : ''}" data-act="dnCat" data-arg="">All</button><button type="button" class="chip ${DNC === 'fav' ? 'on' : ''}" data-act="dnCat" data-arg="fav">♥ Mine</button>${DATE_CATS.map(([k, n]) => `<button type="button" class="chip ${DNC === k ? 'on' : ''}" data-act="dnCat" data-arg="${k}">${n}</button>`).join('')}</div>
    ${D.dateidea.length ? `<button type="button" class="btn ghost" style="margin-bottom:12px" data-act="ideaRandom">${ico('sparkles')} Surprise us — pick one</button>` : ''}
    <div class="glass card list" style="padding:2px 14px">${list.map(i => `<div class="li"><button type="button" class="grow" style="text-align:left" data-act="ideaOpen" data-arg="${esc(i.id)}"><span style="display:block;font-weight:600">${esc(i.title)}</span><span class="dim tiny">${esc([catName(DATE_CATS, i.category), i.location].filter(Boolean).join(' · '))}</span></button><button type="button" class="iconbtn" style="width:38px;height:38px" data-act="ideaFav" data-arg="${esc(i.id)}" aria-pressed="${(i.favs || []).includes(ME.id)}" aria-label="Favorite">${(i.favs || []).includes(ME.id) ? '♥' : '♡'}</button></div>`).join('') || `<div class="li dim small">${D.dateidea.length ? 'Nothing in this group.' : 'Save restaurants, walks, movie nights and day trips you want to try together.'}</div>`}</div>`;
  }
  const free = PARTNER ? freeEvenings() : [];
  return `${head}
  ${rainCard()}
  ${looseUpcoming()}
  ${free.length ? `<div class="glass card" style="padding:8px 14px"><h3>${ico('heart')}You’re both free</h3>${activities().length ? (() => { const a = activities()[Math.floor(Date.now() / 864e5) % activities().length]; return `<button type="button" class="row" style="width:100%;padding:8px 0;text-align:left" data-act="planNew" data-arg='${esc(JSON.stringify({ date: free[0].iso, ideaId: a.id, part: free[0].all ? 'anytime' : 'evening' }))}'><span class="grow"><span class="dim tiny" style="display:block">Maybe ${esc(whenLabel(free[0].iso).toLowerCase())}?</span><span style="font-weight:600">${activityEmoji(a)} ${esc(a.title)}</span></span><span class="tag">Loose plan</span></button>`; })() : ''}${free.map(f => `<button type="button" class="row" style="width:100%;padding:8px 0;text-align:left" data-act="dateNew" data-arg="${f.iso}|${f.a}|${f.b}"><span class="grow"><span style="display:block;font-weight:600">${esc(whenLabel(f.iso))}</span><span class="dim tiny">${f.all ? 'Both off all day' : `Free ${tfmt(f.a)} – ${tfmt(f.b)}`}</span></span><span class="tag">Plan</span></button>`).join('')}<p class="dim tiny" style="margin:4px 0 0">From confirmed schedules only.</p></div>` : PARTNER ? `<div class="glass card"><p class="dim small" style="margin:0">No shared free evenings in the next two weeks yet. Add both work schedules and DayWeaver will point them out.</p></div>` : ''}
  <div class="glass card" style="padding:8px 14px"><h3>${ico('calendar')}Coming up</h3>${up.map(e => `<button type="button" class="row" style="width:100%;padding:8px 0;text-align:left" data-act="eventOpen" data-arg="${esc(e.id)}"><span class="grow"><span style="display:block;font-weight:600">${esc(e.title)}</span><span class="dim tiny">${esc([whenLabel(e.date), e.allDay ? 'All day' : tfmt(tmin(e.start)), e.location].filter(Boolean).join(' · '))}</span></span></button>`).join('') || '<p class="dim small">Nothing planned yet.</p>'}</div>
  ${past.length ? `<div class="glass card" style="padding:8px 14px"><h3>${ico('images')}Recent</h3>${past.map(e => `<div class="row" style="padding:8px 0"><span class="grow"><span style="display:block">${esc(e.title)}</span><span class="dim tiny">${esc(fmtDate(e.date, { month: 'long', day: 'numeric' }))}</span></span>${D.memory.some(m => m.eventId === e.id) ? '<span class="tag">Saved</span>' : `<button type="button" class="tag" data-act="memoryNew" data-arg='${esc(JSON.stringify({ title: e.title, date: e.date, location: e.location, category: 'date', eventId: e.id }))}'>Save as memory</button>`}</div>`).join('')}</div>` : ''}
  <p class="dim tiny" style="margin:6px 2px">Planning a surprise? Use Surprise Mode so it stays hidden.</p>`;
}
ACT.openDates = () => { DNV = 'plans'; live(() => openSheet(datesSheet())); };
ACT.dnView = el => { DNV = el.dataset.arg; live(() => openSheet(datesSheet())); };
ACT.dnCat = el => { DNC = el.dataset.arg; live(() => openSheet(datesSheet())); };
ACT.ideaFav = async el => { const i = D.dateidea.find(x => x.id === el.dataset.arg), on = !(i.favs || []).includes(ME.id); i.favs = on ? [...(i.favs || []), ME.id] : (i.favs || []).filter(x => x !== ME.id); if (SHEET_LIVE) SHEET_LIVE(); try { await api('fav', { id: i.id, on }); } catch (x) { toast(x.message); } };
ACT.ideaRandom = () => { const pool = D.dateidea.filter(i => !DNC || (DNC === 'fav' ? (i.favs || []).includes(ME.id) : i.category === DNC)); const list = pool.length ? pool : D.dateidea; const i = list[Math.floor(Math.random() * list.length)]; ACT.ideaOpen({ dataset: { arg: i.id } }); };
function ideaView(i) {
  return `<div class="spread"><h2 style="margin:0">${esc(i.title)}</h2><button type="button" class="tag" data-act="ideaEdit" data-arg="${esc(i.id)}">Edit</button></div><p class="dim small">${esc([catName(DATE_CATS, i.category), i.location].filter(Boolean).join(' · '))}</p>
  ${havePhoto(i.photo) ? `<img src="${photoSrc(i.photo)}" alt="" style="width:100%;border-radius:16px;margin-bottom:12px">` : ''}${i.description ? `<p style="white-space:pre-wrap">${esc(i.description)}</p>` : ''}${i.notes ? `<p class="dim small" style="white-space:pre-wrap">${esc(i.notes)}</p>` : ''}
  <div class="btns" style="margin-bottom:10px">${i.website ? `<a class="btn ghost" href="${esc(i.website)}" target="_blank" rel="noopener noreferrer">Website ↗</a>` : ''}<a class="btn ghost" style="text-decoration:none" href="${esc(mapsUrl(i))}" target="_blank" rel="noopener noreferrer">📍 Map</a></div>
  ${i.category === 'restaurant' ? (i.visited ? `<div class="glass card"><p class="small" style="margin:0 0 6px">Been there${i.visitedOn ? ` · ${esc(fmtDate(i.visitedOn, { month: 'long', day: 'numeric', year: 'numeric' }))}` : ''}</p><p class="small" style="margin:0">${people().map(p => `${esc(p.name)}: ${(i.ratings || {})[p.id] ? esc(RATE[i.ratings[p.id]].join(' ')) : '—'}`).join(' · ')}</p><div class="btns"><button type="button" class="btn ghost" data-act="rRateOpen" data-arg="${esc(i.id)}">Would you go back?</button><button type="button" class="btn ghost" data-act="rUnvisit" data-arg="${esc(i.id)}">Not been yet</button></div></div>` : `<button type="button" class="btn ghost" style="margin-bottom:10px" data-act="rWent" data-arg="${esc(i.id)}">🍽️ We went!</button>`) : ''}
  ${i.place && !i.place.none ? `<div class="glass card" style="padding:10px 14px">${cardMore({ addr: i.place.addr, facts: i.place.facts, web: i.website ? '' : i.place.web })}</div>` : ''}
  <button type="button" class="btn" data-act="dateNew" data-arg="idea:${esc(i.id)}">Plan ${i.visited ? 'another visit' : 'this date'}</button>
  <button type="button" class="btn ghost" style="margin-top:8px" data-act="planNew" data-arg='${esc(JSON.stringify({ ideaId: i.id }))}'>Add to a day (no set time)</button>
  <div class="btns"><button type="button" class="btn ghost" data-act="${i.category === 'restaurant' ? 'openRestaurants' : 'ideaRandom'}">${i.category === 'restaurant' ? 'All restaurants' : 'Pick another'}</button><button type="button" class="btn ghost" data-act="openDates">Date nights</button></div>`;
}
ACT.ideaOpen = el => { const id = el.dataset.arg; live(() => { const i = D.dateidea.find(x => x.id === id); if (i) openSheet(ideaView(i)); else closeSheet(); }); };
function ideaForm(i, pre = {}) {
  const x = i || { title: '', description: '', location: '', website: '', category: pre.category || 'restaurant', notes: '', photo: '' };
  return `<h2>${i ? 'Edit idea' : esc(pre.heading || 'New date idea')}</h2><form data-act="ideaSave" data-arg="${i ? esc(i.id) : ''}">
  <div class="field"><label for="diT">What</label><input id="diT" maxlength="80" value="${esc(x.title)}" required placeholder="${esc(pre.placeholder || 'e.g. Sushi at the waterfront')}"></div>
  <div class="field"><label for="diC">Kind</label><select id="diC" data-act="ideaCat">${DATE_CATS.map(([k, n]) => `<option value="${k}" ${x.category === k ? 'selected' : ''}>${n}</option>`).join('')}</select></div>
  <div class="field"><label for="diD">Description</label>${ta('diD', x.description, 3)}</div>
  <div class="field"><label for="diL">Where (optional)</label><input id="diL" maxlength="80" value="${esc(x.location)}"></div>
  <fieldset class="field" style="border:0;margin:0 0 12px;padding:0"><legend style="font-weight:600;margin-bottom:6px">Free or paid?</legend><div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px">${[['free', '🆓', 'Free'], ['paid', '💵', 'Paid'], ['', '🤷', 'Not sure']].map(([v, em, n]) => `<label class="costpick ${(x.cost || '') === v ? 'on' : ''}"><input type="radio" name="diCost" value="${v}" ${(x.cost || '') === v ? 'checked' : ''} class="sr" data-act="costPick"><span aria-hidden="true" style="font-size:20px">${em}</span><span>${n}</span></label>`).join('')}</div><p class="dim tiny" style="margin:6px 2px 0">Just free or not — no prices or budgets.</p></fieldset>
  <div class="field"><label for="diO">Indoors or outdoors?</label><select id="diO"><option value="">Either / not sure</option><option value="outdoor" ${x.setting === 'outdoor' ? 'selected' : ''}>Outdoors (weather matters)</option><option value="indoor" ${x.setting === 'indoor' ? 'selected' : ''}>Indoors</option></select></div>
  <label class="row" style="margin-bottom:12px"><input id="diS" type="checkbox" ${x.spot || x.category === 'market' ? 'checked' : ''}><span class="small">It’s a real place we go to<span class="dim tiny" style="display:block">DayWeaver looks up its address and website near home (restaurants always are)</span></span></label>
  <div class="field"><label for="diW">Website (optional)</label><input id="diW" type="url" inputmode="url" maxlength="300" value="${esc(x.website)}" placeholder="https://"></div>
  <div class="field"><label for="diN">Notes</label><input id="diN" maxlength="400" value="${esc(x.notes)}"></div>
  <button class="btn">Save</button></form>${i ? `<div class="btns"><button type="button" class="btn bad" data-act="ideaDelete" data-arg="${esc(i.id)}">Delete</button></div>` : ''}<p class="dim tiny" style="margin-top:10px">No budgets or prices — just the idea.</p>`;
}
ACT.costPick = el => { document.querySelectorAll('[name="diCost"]').forEach(r => r.closest('label').classList.toggle('on', r.checked)); };
ACT.ideaCat = el => { const box = $('#diS'); if (box && ['market', 'restaurant'].includes(el.value)) box.checked = true; };
ACT.ideaNew = () => { SHEET_LIVE = null; openSheet(ideaForm(null)); };
ACT.ideaEdit = el => { SHEET_LIVE = null; openSheet(ideaForm(D.dateidea.find(x => x.id === el.dataset.arg))); };
ACT.ideaSave = async (el, e) => { e.preventDefault(); const old = el.dataset.arg && D.dateidea.find(x => x.id === el.dataset.arg); const f = { title: $('#diT').value, category: $('#diC').value, description: $('#diD').value, location: $('#diL').value, website: $('#diW').value.trim(), notes: $('#diN').value, spot: $('#diS').checked, setting: $('#diO').value, cost: (document.querySelector('[name="diCost"]:checked') || {}).value || '' }; if (f.website && !/^https:\/\//i.test(f.website)) return toast('Websites need to start with https://'); const r = await save('dateidea', old ? strip(old, f) : f); if (r && (f.spot || f.category === 'restaurant')) setTimeout(enrichDraft, 300); if (r) ACT.ideaOpen({ dataset: { arg: r.id } }); };
ACT.ideaDelete = async el => { if (await remove('dateidea', el.dataset.arg)) { DNV = 'ideas'; live(() => openSheet(datesSheet())); } };
function planForm(pre) {
  const idea = pre.ideaId && D.dateidea.find(i => i.id === pre.ideaId);
  const st = pre.a != null ? Math.ceil(Math.max(pre.a, 18 * 60) / 30) * 30 : 19 * 60, en = pre.b != null ? Math.min(st + 180, pre.b) : st + 180;
  const hm = m => `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
  return `<h2>Plan a date</h2><form data-act="dateSave">
  <div class="field"><label for="dpI">From your ideas (optional)</label><select id="dpI" data-act="dpIdea"><option value="">—</option>${D.dateidea.map(i => `<option value="${esc(i.id)}" ${idea && idea.id === i.id ? 'selected' : ''}>${esc(i.title)}</option>`).join('')}</select></div>
  <div class="field"><label for="dpT">What</label><input id="dpT" maxlength="80" value="${esc(idea ? idea.title : pre.title || '')}" required placeholder="Date night"></div>
  <div class="field"><label for="dpD">Day</label><input id="dpD" type="date" value="${esc(pre.iso || todayIso())}" data-act="dpDay"></div>
  <p id="dpFree" class="dim tiny" style="margin:-6px 2px 10px">${esc(ourTimeText(ourTime(pre.iso || todayIso()))[0])}</p>
  ${grid2(`<div class="field"><label for="dpS">Starts</label><input id="dpS" type="time" value="${hm(st)}"></div><div class="field"><label for="dpE">Ends</label><input id="dpE" type="time" value="${hm(Math.min(en, 1439))}"></div>`)}
  <div class="field"><label for="dpL">Where (optional)</label><input id="dpL" maxlength="80" value="${esc(idea ? idea.location : pre.location || '')}"></div>
  <div class="field"><label for="dpN">Notes (optional)</label><input id="dpN" maxlength="300"></div>
  <button class="btn">Add to our calendar</button></form><p class="dim tiny" style="margin-top:10px">It shows up on the shared calendar and Home for both of you.</p>`;
}
ACT.dateNew = el => { RAIN_PENDING = ''; const a = el && el.dataset.arg || ''; let pre = {}; if (a.startsWith('idea:')) pre = { ideaId: a.slice(5) }; else if (a) { const [iso, x, y] = a.split('|'); pre = { iso, a: Number(x), b: Number(y) }; } SHEET_LIVE = null; openSheet(planForm(pre)); };
ACT.dpIdea = el => { const i = D.dateidea.find(x => x.id === el.value); if (i) { $('#dpT').value = i.title; $('#dpL').value = i.location || ''; } };
ACT.dpDay = el => { if (el.value) $('#dpFree').textContent = ourTimeText(ourTime(el.value))[0]; };
ACT.dateSave = async (el, e) => { e.preventDefault(); const r = await save('event', { date: $('#dpD').value, start: $('#dpS').value, end: $('#dpE').value, title: $('#dpT').value, location: $('#dpL').value, notes: $('#dpN').value, category: 'date', visibility: 'shared', ideaId: $('#dpI').value }); if (r) { if (RAIN_PENDING) { const rc = D.raincheck.find(x => x.id === RAIN_PENDING); RAIN_PENDING = ''; if (rc) await save('raincheck', strip(rc, { status: 'done' })); } toast('Date night added 💜'); DNV = 'plans'; live(() => openSheet(datesSheet())); refresh(); } };

// ---------- memories and timeline ----------
const MEM_CATS = [['date', 'Date'], ['trip', 'Trip'], ['milestone', 'Milestone'], ['holiday', 'Holiday'], ['everyday', 'Everyday'], ['custom', 'Other']];
let MV = { y: '', q: '', fav: false };
const onThisDay = () => { const t = todayIso(); return D.memory.filter(m => m.date.slice(5) === t.slice(5) && m.date < t); };
function memoryCard(m) {
  const ph = (m.photos || []).filter(havePhoto);
  return `<button type="button" class="glass card" style="width:100%;text-align:left;padding:12px" data-act="memoryOpen" data-arg="${esc(m.id)}">${ph.length ? `<div class="row" style="gap:6px;margin-bottom:8px">${ph.slice(0, 3).map(id => `<img src="${photoSrc(id, true)}" alt="" loading="lazy" style="width:${ph.length === 1 ? '100%' : '33%'};height:${ph.length === 1 ? 170 : 90}px;object-fit:cover;border-radius:12px">`).join('')}</div>` : ''}
  <div class="spread"><b>${esc(m.title)}</b><span class="tiny">${m.fav ? '★' : ''}${m.milestone ? ' 🏁' : ''}</span></div><span class="dim tiny">${esc([fmtDate(m.date, { month: 'long', day: 'numeric', year: 'numeric' }), m.location].filter(Boolean).join(' · '))}</span>${m.description ? `<p class="dim small" style="margin:6px 0 0;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden">${esc(m.description)}</p>` : ''}</button>`;
}
function memoriesSheet() {
  const q = MV.q.toLowerCase(), years = [...new Set(D.memory.map(m => yearOf(m.date)))].sort((a, b) => b - a);
  const list = D.memory.filter(m => (!MV.y || yearOf(m.date) === Number(MV.y)) && (!MV.fav || m.fav) && (!q || (m.title + ' ' + m.description + ' ' + m.location).toLowerCase().includes(q))).sort((a, b) => b.date.localeCompare(a.date));
  let last = '', body = '';
  for (const m of list) { const mo = fmtDate(m.date, { month: 'long', year: 'numeric' }); if (mo !== last) { body += `<p class="small" style="margin:16px 2px 8px;color:var(--accent);font-weight:700">${esc(mo)}</p>`; last = mo; } body += memoryCard(m); }
  const otd = onThisDay();
  return `<div class="spread"><h2 style="margin:0">Memories</h2><button type="button" class="btn" style="width:auto;padding:10px 16px" data-act="memoryNew">+ Add</button></div>
  <div class="btns" style="margin-top:12px"><button type="button" class="btn ghost" data-act="openAlbums">Albums & photos</button><button class="btn" data-act="scrapbook">Scrapbook</button></div>
  ${otd.length && !MV.q && !MV.y ? `<div class="glass card"><h3>${ico('sparkles')}On this day</h3>${otd.map(m => `<button type="button" class="row" style="width:100%;padding:6px 0;text-align:left" data-act="memoryOpen" data-arg="${esc(m.id)}"><span class="grow">${esc(m.title)}</span><span class="dim small">${new Date().getFullYear() - yearOf(m.date)} yr ago</span></button>`).join('')}</div>` : ''}
  <div class="chips" style="margin:10px 0"><button type="button" class="chip ${!MV.y ? 'on' : ''}" data-act="memYear" data-arg="">All years</button>${years.map(y => `<button type="button" class="chip ${String(MV.y) === String(y) ? 'on' : ''}" data-act="memYear" data-arg="${y}">${y}</button>`).join('')}<button type="button" class="chip ${MV.fav ? 'on' : ''}" data-act="memFav">★ Favorites</button></div>
  <input id="mmQ" placeholder="Search memories" value="${esc(MV.q)}" data-act="memSearch" aria-label="Search memories" style="margin-bottom:4px">
  ${body || `<div class="glass card" style="margin-top:12px"><p class="dim" style="margin:0">${D.memory.length ? 'No matches.' : 'Your first date, trips, little everyday moments — add them here and they become your timeline.'}</p></div>`}`;
}
ACT.openMemories = () => { MV = { y: '', q: '', fav: false }; PHOTO_BACK = null; live(() => openSheet(memoriesSheet())); };
ACT.memYear = el => { MV.y = el.dataset.arg; live(() => openSheet(memoriesSheet())); };
ACT.memFav = () => { MV.fav = !MV.fav; live(() => openSheet(memoriesSheet())); };
ACT.memSearch = el => { MV.q = el.value; const p = el.selectionStart; openSheet(memoriesSheet()); const i = $('#mmQ'); i.focus(); i.setSelectionRange(p, p); };
function memoryView(m) {
  const ph = (m.photos || []).filter(havePhoto), trip = m.tripId && D.travel.find(t => t.id === m.tripId);
  return `<div class="spread"><h2 style="margin:0">${esc(m.title)}</h2><button type="button" class="iconbtn" data-act="memStar" data-arg="${esc(m.id)}" aria-pressed="${m.fav}" aria-label="Favorite">${m.fav ? '★' : '☆'}</button></div>
  <p class="dim small">${esc([fmtDate(m.date, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }), m.location, catName(MEM_CATS, m.category)].filter(Boolean).join(' · '))}${m.milestone ? ' · 🏁 Milestone' : ''}</p>
  ${voicePlayer(m.voice)}
  ${m.description ? `<p style="white-space:pre-wrap">${esc(m.description)}</p>` : ''}
  ${ph.length ? `<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin:10px 0">${ph.map(id => `<button type="button" data-act="photoOpen" data-arg="${esc(id)}" style="aspect-ratio:1;border-radius:12px;overflow:hidden" aria-label="Open photo"><img src="${photoSrc(id, true)}" alt="" loading="lazy" style="width:100%;height:100%;object-fit:cover"></button>`).join('')}</div>` : ''}
  ${trip ? `<button type="button" class="row glass card" style="width:100%;text-align:left" data-act="tripOpen" data-arg="${esc(trip.id)}">${ico('plane')}<span class="grow">${esc(trip.name)}</span>${ico('chev')}</button>` : ''}
  ${fileBtn('memAddPhotos', 'Add photos', m.id)}
  <div class="btns"><button type="button" class="btn ghost" data-act="memoryEdit" data-arg="${esc(m.id)}">Edit</button><button type="button" class="btn bad" data-act="memoryDelete" data-arg="${esc(m.id)}">Delete</button></div>`;
}
ACT.memoryOpen = el => { const id = el.dataset.arg; PHOTO_BACK = ['memoryOpen', id]; live(() => { const m = D.memory.find(x => x.id === id); if (m) openSheet(memoryView(m)); else closeSheet(); }); };
ACT.memStar = async el => { const m = D.memory.find(x => x.id === el.dataset.arg); if (await save('memory', strip(m, { fav: !m.fav }))) if (SHEET_LIVE) SHEET_LIVE(); };
ACT.memAddPhotos = async el => { const m = D.memory.find(x => x.id === el.dataset.arg), got = await uploadFiles(el.files, m.date); if (got.length) { const cur = D.memory.find(x => x.id === m.id); if (await save('memory', strip(cur, { photos: [...(cur.photos || []), ...got] }))) { toast(`${got.length} photo${got.length === 1 ? '' : 's'} added`); if (SHEET_LIVE) SHEET_LIVE(); } } };
let MEM_DRAFT = [];
function memoryForm(m, pre = {}) {
  const x = m || { title: pre.title || '', date: pre.date || todayIso(), location: pre.location || '', category: pre.category || 'everyday', description: '', milestone: false, fav: false, tripId: pre.tripId || '', eventId: pre.eventId || '', bucketId: pre.bucketId || '' };
  MEM_DRAFT = m ? [...(m.photos || [])] : [];
  return `<h2>${m ? 'Edit memory' : 'New memory'}</h2><form data-act="memorySave" data-arg="${m ? esc(m.id) : ''}" data-link='${esc(JSON.stringify({ tripId: x.tripId, eventId: x.eventId, bucketId: x.bucketId }))}'>
  <div class="field"><label for="mfT">Title</label><input id="mfT" maxlength="80" value="${esc(x.title)}" required></div>
  ${grid2(`<div class="field"><label for="mfD">Date</label><input id="mfD" type="date" value="${esc(x.date)}" required></div><div class="field"><label for="mfC">Kind</label><select id="mfC">${MEM_CATS.map(([k, n]) => `<option value="${k}" ${x.category === k ? 'selected' : ''}>${n}</option>`).join('')}</select></div>`)}
  <div class="field"><label for="mfL">Where (optional)</label><input id="mfL" maxlength="80" value="${esc(x.location)}"></div>
  ${Moments.decoration(x)}
  <div class="field"><label for="mfB">What happened</label>${ta('mfB', x.description, 5)}</div>
  <label class="row" style="margin-bottom:8px"><input id="mfM" type="checkbox" ${x.milestone ? 'checked' : ''} style="width:22px;height:22px"><span>Relationship milestone</span></label>
  <label class="row" style="margin-bottom:12px"><input id="mfF" type="checkbox" ${x.fav ? 'checked' : ''} style="width:22px;height:22px"><span>Favorite</span></label>
  ${m && m.voice ? `<p class="dim tiny" style="margin:0 2px 6px">🎙️ This memory has a voice note. Record a new one to replace it.</p>` : ''}${recorderHtml()}
  <div id="mfP" class="row" style="gap:6px;flex-wrap:wrap;margin-bottom:10px">${MEM_DRAFT.map(id => thumb(id, 64, 'mfDrop')).join('')}</div>
  ${fileBtn('mfPhotos')}
  <button class="btn" style="margin-top:10px">Save memory</button></form><p class="dim tiny" style="margin-top:10px">Photos are shrunk on your phone and their location data is removed before they’re saved.</p>`;
}
const redrawDraft = () => { $('#mfP').innerHTML = MEM_DRAFT.map(id => thumb(id, 64, 'mfDrop')).join(''); };
ACT.mfPhotos = async el => { const got = await uploadFiles(el.files, $('#mfD').value); MEM_DRAFT.push(...got); redrawDraft(); if (got.length) toast(`${got.length} photo${got.length === 1 ? '' : 's'} ready`); };
ACT.mfDrop = el => { MEM_DRAFT = MEM_DRAFT.filter(x => x !== el.dataset.arg); redrawDraft(); toast('Taken off this memory (still in your photos)'); };
ACT.memoryNew = el => { SHEET_LIVE = null; recReset(); const a = el && el.dataset && el.dataset.arg; openSheet(memoryForm(null, a ? JSON.parse(a) : {})); };
ACT.memoryEdit = el => { SHEET_LIVE = null; recReset(); openSheet(memoryForm(D.memory.find(x => x.id === el.dataset.arg))); };
ACT.memorySave = async (el, e) => {
  e.preventDefault(); const old = el.dataset.arg && D.memory.find(x => x.id === el.dataset.arg), link = JSON.parse(el.dataset.link || '{}');
  let voice = old ? old.voice || '' : ''; if (REC.blob) { try { const v = await uploadVoice(); if (voice) await remove('audio', voice).catch(() => {}); voice = v; } catch (x) { return toast(x.message); } }
  const f = { caption:$('#bookCaption').value, sticker:$('#bookSticker').value, title: $('#mfT').value, date: $('#mfD').value, category: $('#mfC').value, location: $('#mfL').value, description: $('#mfB').value, milestone: $('#mfM').checked, fav: $('#mfF').checked, photos: MEM_DRAFT, voice, ...link };
  const r = await save('memory', old ? strip(old, f) : f); if (!r) return;
  if (link.bucketId && !old) { const b = D.bucket.find(x => x.id === link.bucketId); if (b) await save('bucket', strip(b, { memoryId: r.id })); }
  toast('Saved'); ACT.memoryOpen({ dataset: { arg: r.id } }); refresh();
};
ACT.memoryDelete = async el => { if (!confirm('Delete this memory? Its photos stay in your photos.')) return; const mm = D.memory.find(x => x.id === el.dataset.arg); if (await remove('memory', el.dataset.arg)) { if (mm && mm.voice && mm.owner === ME.id) await remove('audio', mm.voice).catch(() => {}); ACT.openMemories(); refresh(); } };

// ---------- albums ----------
function albumsSheet() {
  return `<div class="spread"><h2 style="margin:0">Albums</h2><button type="button" class="btn" style="width:auto;padding:10px 16px" data-act="albumNew">+ Album</button></div>
  <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;margin-top:12px">
  <button type="button" class="glass" style="border-radius:16px;overflow:hidden;text-align:left" data-act="allPhotos"><div style="aspect-ratio:1;background:var(--surface2);display:grid;place-items:center">${D.photo.length ? `<img src="${photoSrc(D.photo.slice().sort((a, b) => b.version - a.version)[0].id, true)}" alt="" style="width:100%;height:100%;object-fit:cover">` : ico('images')}</div><div style="padding:8px 10px"><b class="small">All photos</b><span class="dim tiny" style="display:block">${D.photo.length}</span></div></button>
  ${D.album.map(a => { const ph = a.photos.filter(p => havePhoto(p.id)), cover = havePhoto(a.cover) ? a.cover : ph[0] && ph[0].id; return `<button type="button" class="glass" style="border-radius:16px;overflow:hidden;text-align:left" data-act="albumOpen" data-arg="${esc(a.id)}"><div style="aspect-ratio:1;background:var(--surface2);display:grid;place-items:center">${cover ? `<img src="${photoSrc(cover, true)}" alt="" loading="lazy" style="width:100%;height:100%;object-fit:cover">` : ico('images')}</div><div style="padding:8px 10px"><b class="small">${esc(a.name)}</b><span class="dim tiny" style="display:block">${ph.length} photo${ph.length === 1 ? '' : 's'}</span></div></button>`; }).join('')}</div>
  <button type="button" class="btn ghost" style="margin-top:12px" data-act="openMemories">← Memories</button>`;
}
ACT.openAlbums = () => { PHOTO_BACK = null; live(() => openSheet(albumsSheet())); };
ACT.allPhotos = () => { PHOTO_BACK = ['allPhotos', '']; live(() => openSheet(`<h2>All photos</h2>${fileBtn('libAdd')}<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin-top:12px">${D.photo.slice().sort((a, b) => (b.date || '').localeCompare(a.date || '')).map(p => `<button type="button" data-act="photoOpen" data-arg="${esc(p.id)}" style="aspect-ratio:1;border-radius:10px;overflow:hidden" aria-label="Open photo"><img src="${photoSrc(p.id, true)}" alt="" loading="lazy" style="width:100%;height:100%;object-fit:cover"></button>`).join('')}</div>${D.photo.length ? '' : '<p class="dim">No photos yet.</p>'}<button type="button" class="btn ghost" style="margin-top:12px" data-act="openAlbums">← Albums</button>`)); };
ACT.libAdd = async el => { const got = await uploadFiles(el.files); if (got.length) { toast(`${got.length} added`); if (SHEET_LIVE) SHEET_LIVE(); } };
function albumView(a) {
  const ph = a.photos.filter(p => havePhoto(p.id));
  return `<div class="spread"><h2 style="margin:0">${esc(a.name)}</h2><button type="button" class="tag" data-act="albumEdit" data-arg="${esc(a.id)}">Edit</button></div>${a.description ? `<p class="dim small">${esc(a.description)}</p>` : ''}
  ${fileBtn('albumAdd', 'Add photos', a.id)}
  <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin-top:12px">${ph.map(p => `<button type="button" data-act="albumPhoto" data-arg="${esc(a.id)}|${esc(p.id)}" style="aspect-ratio:1;border-radius:10px;overflow:hidden;position:relative" aria-label="${esc(p.caption || 'Photo')}"><img src="${photoSrc(p.id, true)}" alt="" loading="lazy" style="width:100%;height:100%;object-fit:cover">${a.cover === p.id ? '<span class="tag" style="position:absolute;left:4px;bottom:4px;font-size:10px">Cover</span>' : ''}</button>`).join('')}</div>
  ${ph.length ? '' : '<p class="dim">No photos in this album yet.</p>'}<button type="button" class="btn ghost" style="margin-top:12px" data-act="openAlbums">← Albums</button>`;
}
ACT.albumOpen = el => { const id = el.dataset.arg; live(() => { const a = D.album.find(x => x.id === id); if (a) openSheet(albumView(a)); else ACT.openAlbums(); }); };
ACT.albumAdd = async el => { const id = el.dataset.arg, got = await uploadFiles(el.files); if (!got.length) return; const a = D.album.find(x => x.id === id); if (await save('album', strip(a, { photos: [...a.photos, ...got.map(g => ({ id: g, caption: '' }))] }))) { toast(`${got.length} added`); if (SHEET_LIVE) SHEET_LIVE(); } };
function albumPhoto(a, pid) {
  const ph = a.photos.filter(p => havePhoto(p.id)), i = ph.findIndex(p => p.id === pid), p = ph[i]; if (!p) return albumView(a);
  return `<div style="margin:-4px -4px 12px;border-radius:18px;overflow:hidden;background:#000"><img src="${photoSrc(pid)}" alt="${esc(p.caption || 'Photo')}" style="width:100%;display:block;max-height:58vh;object-fit:contain"></div>
  <form data-act="apCaption" data-arg="${esc(a.id)}|${esc(pid)}" class="row" style="gap:8px"><input id="apC" maxlength="140" value="${esc(p.caption)}" placeholder="Caption" class="grow" aria-label="Caption"><button class="btn ghost" style="width:auto;padding:12px 16px">Save</button></form>
  <div class="btns"><button type="button" class="btn ghost" data-act="apMove" data-arg="${esc(a.id)}|${esc(pid)}|-1" ${i === 0 ? 'disabled' : ''}>← Earlier</button><button type="button" class="btn ghost" data-act="apMove" data-arg="${esc(a.id)}|${esc(pid)}|1" ${i === ph.length - 1 ? 'disabled' : ''}>Later →</button></div>
  <div class="btns"><button type="button" class="btn ghost" data-act="apCover" data-arg="${esc(a.id)}|${esc(pid)}" ${a.cover === pid ? 'disabled' : ''}>${a.cover === pid ? 'This is the cover' : 'Make cover'}</button><a class="btn ghost" href="${photoSrc(pid)}" download="dayweave-photo.jpg">Download</a></div>
  <div class="btns"><button type="button" class="btn ghost" data-act="apRemove" data-arg="${esc(a.id)}|${esc(pid)}">Remove from album</button><button type="button" class="btn ghost" data-act="albumOpen" data-arg="${esc(a.id)}">← Album</button></div>`;
}
ACT.albumPhoto = el => { const [aid, pid] = el.dataset.arg.split('|'); live(() => { const a = D.album.find(x => x.id === aid); if (a) openSheet(albumPhoto(a, pid)); }); };
const albumEditPhotos = async (aid, f) => { const a = D.album.find(x => x.id === aid); return save('album', strip(a, f(a))); };
ACT.apCaption = async (el, e) => { e.preventDefault(); const [aid, pid] = el.dataset.arg.split('|'), c = $('#apC').value; if (await albumEditPhotos(aid, a => ({ photos: a.photos.map(p => p.id === pid ? { ...p, caption: c } : p) }))) toast('Saved'); };
ACT.apMove = async el => { const [aid, pid, d] = el.dataset.arg.split('|'); if (await albumEditPhotos(aid, a => { const l = a.photos.slice(), i = l.findIndex(p => p.id === pid), j = i + Number(d); if (j < 0 || j >= l.length) return {}; [l[i], l[j]] = [l[j], l[i]]; return { photos: l }; })) if (SHEET_LIVE) SHEET_LIVE(); };
ACT.apCover = async el => { const [aid, pid] = el.dataset.arg.split('|'); if (await albumEditPhotos(aid, () => ({ cover: pid }))) { toast('Cover set'); if (SHEET_LIVE) SHEET_LIVE(); } };
ACT.apRemove = async el => { const [aid, pid] = el.dataset.arg.split('|'); if (await albumEditPhotos(aid, a => ({ photos: a.photos.filter(p => p.id !== pid) }))) ACT.albumOpen({ dataset: { arg: aid } }); };
function albumForm(a) { return `<h2>${a ? 'Edit album' : 'New album'}</h2><form data-act="albumSave" data-arg="${a ? esc(a.id) : ''}"><div class="field"><label for="alN">Name</label><input id="alN" maxlength="60" value="${esc(a ? a.name : '')}" required></div><div class="field"><label for="alD">Description</label><input id="alD" maxlength="400" value="${esc(a ? a.description : '')}"></div><button class="btn">Save</button></form>${a ? `<div class="btns"><button type="button" class="btn bad" data-act="albumDelete" data-arg="${esc(a.id)}">Delete album</button></div><p class="dim tiny">Deleting an album keeps its photos.</p>` : ''}`; }
ACT.albumNew = () => { SHEET_LIVE = null; openSheet(albumForm(null)); };
ACT.albumEdit = el => { SHEET_LIVE = null; openSheet(albumForm(D.album.find(x => x.id === el.dataset.arg))); };
ACT.albumSave = async (el, e) => { e.preventDefault(); const old = el.dataset.arg && D.album.find(x => x.id === el.dataset.arg), f = { name: $('#alN').value, description: $('#alD').value }; const r = await save('album', old ? strip(old, f) : { ...f, photos: [] }); if (r) ACT.albumOpen({ dataset: { arg: r.id } }); };
ACT.albumDelete = async el => { if (await remove('album', el.dataset.arg)) ACT.openAlbums(); };

// ---------- bucket list ----------
const BUCKET_CATS = [['travel', 'Travel'], ['adventure', 'Adventure'], ['food', 'Food'], ['learn', 'Learn something'], ['home', 'Home'], ['event', 'Events'], ['custom', 'Other']];
let BKV = 'open';
function bucketSheet() {
  const list = D.bucket.filter(b => BKV === 'done' ? b.done : !b.done).sort((a, b) => BKV === 'done' ? b.doneAt.localeCompare(a.doneAt) : (({ high: 0, normal: 1, low: 2 })[a.priority] - ({ high: 0, normal: 1, low: 2 })[b.priority]) || (a.target || '9').localeCompare(b.target || '9'));
  return `<div class="spread"><h2 style="margin:0">Bucket list</h2><button type="button" class="btn" style="width:auto;padding:10px 16px" data-act="bucketNew">+ Add</button></div>
  <div class="seg" style="margin-top:12px"><button type="button" class="${BKV === 'open' ? 'on' : ''}" data-act="bkView" data-arg="open">Someday (${D.bucket.filter(b => !b.done).length})</button><button type="button" class="${BKV === 'done' ? 'on' : ''}" data-act="bkView" data-arg="done">Done (${D.bucket.filter(b => b.done).length})</button></div>
  <div class="glass card" style="padding:6px 14px">${list.map(b => `<div class="row" style="padding:8px 0;min-height:52px">${b.done ? '<span style="width:30px;text-align:center">✓</span>' : `<button type="button" data-act="bucketDone" data-arg="${esc(b.id)}" aria-label="We did it: ${esc(b.title)}" style="width:30px;height:30px;border-radius:50%;border:2px solid var(--dim);flex:none"></button>`}<button type="button" class="grow" style="text-align:left" data-act="bucketEdit" data-arg="${esc(b.id)}"><span style="display:block;font-weight:600">${b.priority === 'high' ? '★ ' : ''}${esc(b.title)}</span><span class="dim tiny">${esc([catName(BUCKET_CATS, b.category), b.location, b.done ? `Done ${fmtDate(b.doneAt, { month: 'short', day: 'numeric', year: 'numeric' })}` : b.target ? `By ${fmtDate(b.target, { month: 'short', year: 'numeric' })}` : ''].filter(Boolean).join(' · '))}</span></button>${b.memoryId && D.memory.some(m => m.id === b.memoryId) ? `<button type="button" class="tag" data-act="memoryOpen" data-arg="${esc(b.memoryId)}">Memory</button>` : ''}</div>`).join('') || `<p class="dim small" style="margin:8px 0">${BKV === 'done' ? 'Nothing crossed off yet.' : 'Places to see, things to try, experiences to share.'}</p>`}</div>`;
}
ACT.openBucket = () => { BKV = 'open'; live(() => openSheet(bucketSheet())); };
ACT.bkView = el => { BKV = el.dataset.arg; live(() => openSheet(bucketSheet())); };
ACT.bucketDone = async el => { const b = D.bucket.find(x => x.id === el.dataset.arg), r = await save('bucket', strip(b, { done: true, doneAt: todayIso() })); if (!r) return; SHEET_LIVE = null; openSheet(`<div style="text-align:center"><p style="font-size:44px;margin:8px 0">🎉</p><h2>You did it!</h2><p class="dim">“${esc(r.title)}” is crossed off. Add it to your timeline with photos?</p></div><button type="button" class="btn" data-act="memoryNew" data-arg='${esc(JSON.stringify({ title: r.title, date: todayIso(), location: r.location, category: 'milestone', bucketId: r.id }))}'>Add to our timeline</button><button type="button" class="btn ghost" style="margin-top:10px" data-act="openBucket">Not now</button>`); };
function bucketForm(b) {
  const x = b || { title: '', description: '', category: 'travel', location: '', target: '', priority: 'normal', done: false };
  return `<h2>${b ? 'Edit' : 'Add to the bucket list'}</h2><form data-act="bucketSave" data-arg="${b ? esc(b.id) : ''}"><div class="field"><label for="bkT">What</label><input id="bkT" maxlength="80" value="${esc(x.title)}" required></div>
  <div class="field"><label for="bkD">Description</label>${ta('bkD', x.description, 3)}</div>
  ${grid2(`<div class="field"><label for="bkC">Kind</label><select id="bkC">${BUCKET_CATS.map(([k, n]) => `<option value="${k}" ${x.category === k ? 'selected' : ''}>${n}</option>`).join('')}</select></div><div class="field"><label for="bkP">Priority</label><select id="bkP">${[['high', 'Can’t wait'], ['normal', 'Someday'], ['low', 'Maybe']].map(([k, n]) => `<option value="${k}" ${x.priority === k ? 'selected' : ''}>${n}</option>`).join('')}</select></div>`)}
  ${grid2(`<div class="field"><label for="bkL">Where</label><input id="bkL" maxlength="80" value="${esc(x.location)}"></div><div class="field"><label for="bkG">Hope to by</label><input id="bkG" type="date" value="${esc(x.target)}"></div>`)}
  ${b ? `<label class="row" style="margin-bottom:12px"><input id="bkX" type="checkbox" ${x.done ? 'checked' : ''} style="width:22px;height:22px"><span>We did this</span></label>` : ''}
  <button class="btn">Save</button></form>${b ? `<div class="btns"><button type="button" class="btn bad" data-act="bucketDelete" data-arg="${esc(b.id)}">Delete</button></div>` : ''}`;
}
ACT.bucketNew = () => { SHEET_LIVE = null; openSheet(bucketForm(null)); };
ACT.bucketEdit = el => { SHEET_LIVE = null; openSheet(bucketForm(D.bucket.find(x => x.id === el.dataset.arg))); };
ACT.bucketSave = async (el, e) => { e.preventDefault(); const old = el.dataset.arg && D.bucket.find(x => x.id === el.dataset.arg), f = { title: $('#bkT').value, description: $('#bkD').value, category: $('#bkC').value, priority: $('#bkP').value, location: $('#bkL').value, target: $('#bkG').value, done: $('#bkX') ? $('#bkX').checked : false }; if (await save('bucket', old ? strip(old, f) : f)) ACT.openBucket(); };
ACT.bucketDelete = async el => { if (await remove('bucket', el.dataset.arg)) ACT.openBucket(); };

// ---------- wishlist (shared; secret gift ideas go in Surprise Mode) ----------
const WISH_CATS = [['gift', 'Gift idea'], ['want', 'Something I want'], ['household', 'For the home'], ['future', 'Someday']];
let WV = 'all';
function wishSheet() {
  const list = D.wish.filter(w => WV === 'all' ? !w.acquired : WV === 'got' ? w.acquired : !w.acquired && w.forWho === (WV === 'me' ? ME.id : WV === 'us' ? 'us' : PARTNER && PARTNER.id)).sort((a, b) => (({ high: 0, normal: 1, low: 2 })[a.priority] - ({ high: 0, normal: 1, low: 2 })[b.priority]) || a.title.localeCompare(b.title));
  return `<div class="spread"><h2 style="margin:0">Wishlist</h2><button type="button" class="btn" style="width:auto;padding:10px 16px" data-act="wishNew">+ Add</button></div>
  <div class="chips" style="margin:12px 0">${[['all', 'Everything'], ['me', `${ME.name}’s`], ...(PARTNER ? [['partner', `${PARTNER.name}’s`]] : []), ['us', 'For us'], ['got', 'Got it']].map(([k, n]) => `<button type="button" class="chip ${WV === k ? 'on' : ''}" data-act="wishView" data-arg="${k}">${esc(n)}</button>`).join('')}</div>
  <div class="glass card" style="padding:6px 14px">${list.map(w => `<div class="row" style="padding:8px 0;min-height:52px">${thumb(w.photo, 44, 'photoOpen')}<button type="button" class="grow" style="text-align:left" data-act="wishEdit" data-arg="${esc(w.id)}"><span style="display:block;font-weight:600;${w.acquired ? 'text-decoration:line-through;opacity:.6' : ''}">${w.priority === 'high' ? '★ ' : ''}${esc(w.title)}</span><span class="dim tiny">${esc([w.forWho === 'us' ? 'For us' : `${nameOf(w.forWho)}’s`, catName(WISH_CATS, w.category)].join(' · '))}</span></button>${w.link ? `<a class="tag" href="${esc(w.link)}" target="_blank" rel="noopener noreferrer">Link ↗</a>` : ''}</div>`).join('') || '<p class="dim small" style="margin:8px 0">Nothing here yet.</p>'}</div>
  <p class="dim tiny" style="margin:6px 2px">Everything here is shared. Secret gift ideas go in <button type="button" data-act="openSurprise" style="text-decoration:underline;color:var(--accent)">Surprise Mode</button>.</p>`;
}
ACT.openWish = () => { WV = 'all'; live(() => openSheet(wishSheet())); };
ACT.wishView = el => { WV = el.dataset.arg; live(() => openSheet(wishSheet())); };
let WISH_PHOTO = '';
function wishForm(w) {
  const x = w || { title: '', link: '', notes: '', category: 'want', priority: 'normal', forWho: ME.id, photo: '', acquired: false }; WISH_PHOTO = x.photo;
  return `<h2>${w ? 'Edit wish' : 'Add to the wishlist'}</h2><form data-act="wishSave" data-arg="${w ? esc(w.id) : ''}"><div class="field"><label for="wsT">What</label><input id="wsT" maxlength="80" value="${esc(x.title)}" required></div>
  ${grid2(`<div class="field"><label for="wsF">Whose wish</label><select id="wsF">${people().map(p => `<option value="${esc(p.id)}" ${x.forWho === p.id ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}<option value="us" ${x.forWho === 'us' ? 'selected' : ''}>Both of us</option></select></div><div class="field"><label for="wsC">Kind</label><select id="wsC">${WISH_CATS.map(([k, n]) => `<option value="${k}" ${x.category === k ? 'selected' : ''}>${n}</option>`).join('')}</select></div>`)}
  <div class="field"><label for="wsL">Link (optional)</label><input id="wsL" type="url" inputmode="url" maxlength="300" value="${esc(x.link)}" placeholder="https://"></div>
  <div class="field"><label for="wsN">Notes (size, color…)</label><input id="wsN" maxlength="400" value="${esc(x.notes)}"></div>
  <div class="field"><label for="wsP">How much it’s wanted</label><select id="wsP">${[['high', 'Really want'], ['normal', 'Would like'], ['low', 'Nice to have']].map(([k, n]) => `<option value="${k}" ${x.priority === k ? 'selected' : ''}>${n}</option>`).join('')}</select></div>
  <div id="wsPh" style="margin-bottom:8px">${thumb(WISH_PHOTO, 80)}</div>${fileBtn('wsPhoto', WISH_PHOTO ? 'Change photo' : 'Add a photo')}
  ${w ? `<label class="row" style="margin:12px 0"><input id="wsA" type="checkbox" ${x.acquired ? 'checked' : ''} style="width:22px;height:22px"><span>Got it</span></label>` : ''}
  <button class="btn" style="margin-top:10px">Save</button></form>${w ? `<div class="btns"><button type="button" class="btn bad" data-act="wishDelete" data-arg="${esc(w.id)}">Delete</button></div>` : ''}<p class="dim tiny" style="margin-top:10px">No prices — DayWeaver keeps money out.</p>`;
}
ACT.wsPhoto = async el => { const got = await uploadFiles([el.files[0]].filter(Boolean)); if (got[0]) { WISH_PHOTO = got[0]; $('#wsPh').innerHTML = thumb(WISH_PHOTO, 80); } };
ACT.wishNew = () => { SHEET_LIVE = null; openSheet(wishForm(null)); };
ACT.wishEdit = el => { SHEET_LIVE = null; openSheet(wishForm(D.wish.find(x => x.id === el.dataset.arg))); };
ACT.wishSave = async (el, e) => { e.preventDefault(); const old = el.dataset.arg && D.wish.find(x => x.id === el.dataset.arg), f = { title: $('#wsT').value, forWho: $('#wsF').value, category: $('#wsC').value, link: $('#wsL').value.trim(), notes: $('#wsN').value, priority: $('#wsP').value, photo: WISH_PHOTO, acquired: $('#wsA') ? $('#wsA').checked : false }; if (f.link && !/^https:\/\//i.test(f.link)) return toast('Links need to start with https://'); if (await save('wish', old ? strip(old, f) : f)) ACT.openWish(); };
ACT.wishDelete = async el => { if (await remove('wish', el.dataset.arg)) ACT.openWish(); };

// ---------- countdowns ----------
const CD_CATS = [['anniversary', 'Anniversary'], ['birthday', 'Birthday'], ['vacation', 'Vacation'], ['date', 'Date night'], ['holiday', 'Holiday'], ['special', 'Special occasion'], ['custom', 'Other']];
const CD_EMOJI = { anniversary: '💞', birthday: '🎂', vacation: '🌴', date: '🌙', holiday: '🎄', special: '✨', custom: '⏳' };
function nextOcc(c) { const t = todayIso(); let d = c.date; if (c.annual) { let y = yearOf(t); d = `${y}${c.date.slice(4)}`; if (d < t) d = `${y + 1}${c.date.slice(4)}`; } return d; }
function leftText(d, time) {
  const n = daysTo(d); if (n < 0) return ['Passed', ''];
  if (n === 0) { if (time) { const now = new Date(), [h, m] = time.split(':').map(Number), mins = h * 60 + m - (dayParts().hour * 60 + now.getMinutes()); if (mins > 0) return [mins >= 60 ? `${Math.floor(mins / 60)}h ${mins % 60}m` : `${mins}m`, 'to go']; } return ['Today', '🎉']; }
  if (n < 60) return [String(n), n === 1 ? 'day' : 'days'];
  const w = Math.round(n / 7); return n < 180 ? [String(w), 'weeks'] : [String(Math.round(n / 30.4)), 'months'];
}
function allCountdowns() {
  const list = D.countdown.map(c => ({ id: c.id, title: c.title, date: nextOcc(c), time: c.time, cat: c.category, home: c.home, pinned: (c.pins || []).includes(ME.id), photo: c.photo }));
  const a = annivInfo(); if (a) list.push({ id: '', title: 'Our anniversary', date: a.next, cat: 'anniversary', home: true, auto: true });
  for (const t of D.travel) if (t.end >= todayIso()) list.push({ id: '', trip: t.id, title: t.name, date: t.start, cat: 'vacation', home: true, auto: true });
  return list.filter(c => daysTo(c.date) >= 0).sort((a, b) => (b.pinned - a.pinned) || a.date.localeCompare(b.date));
}
function cdTile(c) { const [n, u] = leftText(c.date, c.time); return `<button type="button" class="glass" style="border-radius:18px;padding:14px;text-align:left;min-height:110px;display:flex;flex-direction:column;justify-content:space-between" data-act="${c.trip ? 'tripOpen' : c.auto ? 'openCountdowns' : 'countdownEdit'}" data-arg="${esc(c.trip || c.id)}"><span class="small">${CD_EMOJI[c.cat] || '⏳'} ${c.pinned ? '📌' : ''}</span><span><span class="head" style="font-size:30px;display:block;line-height:1.1">${esc(n)} <span class="small dim" style="font-size:14px">${esc(u)}</span></span><b class="small">${esc(c.title)}</b><span class="dim tiny" style="display:block">${esc(fmtDate(c.date, { weekday: 'short', month: 'short', day: 'numeric' }))}</span></span></button>`; }
function countdownsSheet() {
  const list = allCountdowns();
  return `<div class="spread"><h2 style="margin:0">Countdowns</h2><button type="button" class="btn" style="width:auto;padding:10px 16px" data-act="countdownNew">+ Add</button></div>
  <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;margin-top:12px">${list.map(cdTile).join('')}</div>${list.length ? '' : '<p class="dim">Nothing to count down to yet.</p>'}
  <p class="dim tiny" style="margin-top:10px">Your anniversary and upcoming trips are added automatically.</p>`;
}
ACT.openCountdowns = () => live(() => openSheet(countdownsSheet()));
function countdownForm(c) {
  const x = c || { title: '', date: '', time: '', category: 'special', annual: false, home: true, remind: 0 };
  return `<h2>${c ? 'Edit countdown' : 'New countdown'}</h2><form data-act="countdownSave" data-arg="${c ? esc(c.id) : ''}"><div class="field"><label for="cdT">What</label><input id="cdT" maxlength="60" value="${esc(x.title)}" required></div>
  ${grid2(`<div class="field"><label for="cdD">Date</label><input id="cdD" type="date" value="${esc(x.date)}" required></div><div class="field"><label for="cdM">Time (optional)</label><input id="cdM" type="time" value="${esc(x.time)}"></div>`)}
  <div class="field"><label for="cdC">Kind</label><select id="cdC">${CD_CATS.map(([k, n]) => `<option value="${k}" ${x.category === k ? 'selected' : ''}>${n}</option>`).join('')}</select></div>
  <label class="row" style="margin-bottom:8px"><input id="cdA" type="checkbox" ${x.annual ? 'checked' : ''} style="width:22px;height:22px"><span>Every year</span></label>
  <label class="row" style="margin-bottom:8px"><input id="cdH" type="checkbox" ${x.home ? 'checked' : ''} style="width:22px;height:22px"><span>Show on Home</span></label>
  ${c ? `<label class="row" style="margin-bottom:12px"><input id="cdP" type="checkbox" ${(c.pins || []).includes(ME.id) ? 'checked' : ''} style="width:22px;height:22px"><span>Pin to the top for me</span></label>` : ''}
  <button class="btn">Save</button></form>${c ? `<div class="btns"><button type="button" class="btn bad" data-act="countdownDelete" data-arg="${esc(c.id)}">Delete</button></div>` : ''}<p class="dim tiny" style="margin-top:10px">Reminders arrive with notifications in a later update.</p>`;
}
ACT.countdownNew = () => { SHEET_LIVE = null; openSheet(countdownForm(null)); };
ACT.countdownEdit = el => { const c = D.countdown.find(x => x.id === el.dataset.arg); if (!c) return ACT.openCountdowns(); SHEET_LIVE = null; openSheet(countdownForm(c)); };
ACT.countdownSave = async (el, e) => { e.preventDefault(); const old = el.dataset.arg && D.countdown.find(x => x.id === el.dataset.arg), f = { title: $('#cdT').value, date: $('#cdD').value, time: $('#cdM').value, category: $('#cdC').value, annual: $('#cdA').checked, home: $('#cdH').checked }; const r = await save('countdown', old ? strip(old, f) : f); if (!r) return; const pin = $('#cdP'); if (pin && pin.checked !== (r.pins || []).includes(ME.id)) { await api('fav', { id: r.id, on: pin.checked }).catch(() => {}); await loadData(['countdown']); } ACT.openCountdowns(); refresh(); };
ACT.countdownDelete = async el => { if (await remove('countdown', el.dataset.arg)) { ACT.openCountdowns(); refresh(); } };

// ---------- travel ----------
const tripDays = t => { const out = []; for (let d = t.start; d <= t.end && out.length < 60; d = isoAdd(d, 1)) out.push(d); return out; };
const tripsOn = iso => D.travel.filter(t => t.start <= iso && t.end >= iso);
const tripState = t => { const td = todayIso(); return t.end < td ? 'past' : t.start <= td ? 'now' : 'soon'; };
const tripWhen = t => `${fmtDate(t.start, { month: 'short', day: 'numeric' })} – ${fmtDate(t.end, { month: 'short', day: 'numeric', year: 'numeric' })}`;
function tripsSheet() {
  const up = D.travel.filter(t => tripState(t) !== 'past').sort((a, b) => a.start.localeCompare(b.start)), past = D.travel.filter(t => tripState(t) === 'past').sort((a, b) => b.start.localeCompare(a.start));
  const card = t => { const s = tripState(t), n = daysTo(t.start), pk = t.packing || [], done = pk.filter(p => p.done).length; return `<button type="button" class="glass card" style="width:100%;text-align:left" data-act="tripOpen" data-arg="${esc(t.id)}">${havePhoto(t.cover) ? `<img src="${photoSrc(t.cover, true)}" alt="" style="width:100%;height:110px;object-fit:cover;border-radius:12px;margin-bottom:8px">` : ''}<div class="spread"><b style="font-size:17px">${esc(t.name)}</b><span class="tag">${s === 'now' ? 'Happening now' : s === 'past' ? 'Done' : n === 1 ? 'Tomorrow' : `${n} days`}</span></div><span class="dim small">${esc([t.destination, tripWhen(t)].filter(Boolean).join(' · '))}</span>${s !== 'past' && pk.length ? `<span class="dim tiny" style="display:block;margin-top:4px">Packed ${done}/${pk.length}</span>` : ''}</button>`; };
  return `<div class="spread"><h2 style="margin:0">Trips</h2><button type="button" class="btn" style="width:auto;padding:10px 16px" data-act="tripNew">+ Trip</button></div><div style="margin-top:12px">${up.map(card).join('') || '<div class="glass card"><p class="dim" style="margin:0">Vacations, cons, weekend getaways — plan them here with an itinerary and a shared packing list.</p></div>'}</div>
  ${past.length ? `<h3 style="margin:16px 2px 8px">Past trips</h3>${past.map(card).join('')}` : ''}<p class="dim tiny">No budgets, expenses or travel documents are stored — just the plan.</p>`;
}
ACT.openTrips = () => live(() => openSheet(tripsSheet()));
let TV = 'plan', TDAY = '';
function tripView(t) {
  const s = tripState(t), n = daysTo(t.start), pk = t.packing || [], tabs = [['plan', 'Plan'], ['places', 'Places'], ['res', 'Bookings'], ['pack', `Packing ${pk.filter(p => p.done).length}/${pk.length}`], ['prep', 'Before we go']];
  const days = tripDays(t); if (!days.includes(TDAY)) TDAY = days.includes(todayIso()) ? todayIso() : days[0];
  let body = '';
  if (TV === 'plan') body = `<div class="chips" style="margin-bottom:10px">${days.map((d, i) => `<button type="button" class="chip ${TDAY === d ? 'on' : ''}" data-act="tripDay" data-arg="${d}">Day ${i + 1} · ${esc(fmtDate(d, { weekday: 'short' }))}</button>`).join('')}</div>
    <div class="glass card" style="padding:6px 14px">${((t.days || {})[TDAY] || []).map(x => `<div class="row" style="padding:8px 0"><span class="small" style="width:70px;font-weight:700">${x.time ? esc(tfmt(tmin(x.time))) : '—'}</span><span class="grow">${esc(x.title)}${x.place ? `<span class="dim tiny" style="display:block">${esc(x.place)}</span>` : ''}</span><button type="button" class="iconbtn" style="width:32px;height:32px" data-act="tripDel" data-arg="days|${esc(x.id)}" aria-label="Remove ${esc(x.title)}">✕</button></div>`).join('') || `<p class="dim small" style="margin:8px 0">Nothing planned for ${esc(fmtDate(TDAY, { weekday: 'long' }))} yet.</p>`}</div>
    <form data-act="tripAddPlan" class="glass card">${grid2(`<input id="taT" type="time" aria-label="Time">`+`<input id="taP" maxlength="80" placeholder="Where (optional)" aria-label="Where">`)}<input id="taN" maxlength="80" placeholder="Activity" aria-label="Activity" required style="margin-top:8px"><button class="btn ghost" style="margin-top:8px">Add to ${esc(fmtDate(TDAY, { weekday: 'long' }))}</button></form>`;
  if (TV === 'places') body = `${[['attraction', 'Things to do'], ['restaurant', 'Places to eat'], ['place', 'Saved places']].map(([k, nm]) => { const l = (t.places || []).filter(p => p.kind === k); return l.length ? `<div class="glass card" style="padding:6px 14px"><p class="small" style="margin:6px 0;color:var(--accent);font-weight:700">${nm}</p>${l.map(p => `<div class="row" style="padding:7px 0"><span class="grow">${esc(p.name)}${p.notes ? `<span class="dim tiny" style="display:block">${esc(p.notes)}</span>` : ''}</span>${p.link ? `<a class="tag" href="${esc(p.link)}" target="_blank" rel="noopener noreferrer">↗</a>` : ''}<button type="button" class="iconbtn" style="width:32px;height:32px" data-act="tripDel" data-arg="places|${esc(p.id)}" aria-label="Remove ${esc(p.name)}">✕</button></div>`).join('')}</div>` : ''; }).join('') || '<p class="dim small">Save restaurants, attractions and spots you want to see.</p>'}
    <form data-act="tripAddPlace" class="glass card"><input id="tpN" maxlength="80" placeholder="Name" aria-label="Place name" required>${grid2(`<select id="tpK" aria-label="Kind"><option value="attraction">Thing to do</option><option value="restaurant">Place to eat</option><option value="place">Other place</option></select><input id="tpL" type="url" inputmode="url" placeholder="https:// (optional)" aria-label="Link">`)}<input id="tpO" maxlength="300" placeholder="Notes (optional)" aria-label="Notes" style="margin-top:8px"><button class="btn ghost" style="margin-top:8px">Save place</button></form>`;
  if (TV === 'res') body = `<div class="glass card" style="padding:6px 14px">${(t.reservations || []).slice().sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time)).map(r => `<div class="row" style="padding:8px 0"><span class="grow">${esc(r.title)}<span class="dim tiny" style="display:block">${esc([r.date ? fmtDate(r.date, { weekday: 'short', month: 'short', day: 'numeric' }) : '', r.time ? tfmt(tmin(r.time)) : '', r.ref ? `Ref ${r.ref}` : '', r.notes].filter(Boolean).join(' · '))}</span></span><button type="button" class="iconbtn" style="width:32px;height:32px" data-act="tripDel" data-arg="reservations|${esc(r.id)}" aria-label="Remove ${esc(r.title)}">✕</button></div>`).join('') || '<p class="dim small" style="margin:8px 0">Hotel, flights, dinner reservations, con badges — typed in by you.</p>'}</div>
    <form data-act="tripAddRes" class="glass card"><input id="trT" maxlength="80" placeholder="e.g. Hotel check-in" aria-label="What" required>${grid2(`<input id="trD" type="date" min="${esc(isoAdd(t.start, -2))}" value="${esc(t.start)}" aria-label="Date"><input id="trM" type="time" aria-label="Time">`)}<input id="trR" maxlength="40" placeholder="Confirmation number (optional)" aria-label="Confirmation reference" style="margin-top:8px"><input id="trN" maxlength="300" placeholder="Notes (optional)" aria-label="Notes" style="margin-top:8px"><button class="btn ghost" style="margin-top:8px">Add booking</button><p class="dim tiny" style="margin:6px 0 0">Don’t add passwords, card numbers or passport details.</p></form>`;
  if (TV === 'pack') { const whoName = w => w === 'both' ? 'Both' : nameOf(w); body = `<div style="height:8px;background:var(--surface2);border-radius:8px;overflow:hidden;margin-bottom:10px"><i style="display:block;height:100%;width:${pk.length ? pk.filter(p => p.done).length / pk.length * 100 : 0}%;background:var(--accent)"></i></div>
    ${[...people().map(p => p.id), 'both'].map(w => { const l = pk.filter(p => p.who === w); return l.length ? `<div class="glass card" style="padding:6px 14px"><p class="small" style="margin:6px 0;color:var(--accent);font-weight:700">${esc(w === 'both' ? 'Shared' : `${whoName(w)} packs`)}</p>${l.map(p => `<label class="row" style="padding:8px 0"><input type="checkbox" data-act="tripTick" data-arg="packing|${esc(p.id)}" ${p.done ? 'checked' : ''} style="width:24px;height:24px"><span class="grow" style="${p.done ? 'text-decoration:line-through;opacity:.6' : ''}">${esc(p.t)}</span><button type="button" class="iconbtn" style="width:30px;height:30px" data-act="tripDel" data-arg="packing|${esc(p.id)}" aria-label="Remove ${esc(p.t)}">✕</button></label>`).join('')}</div>` : ''; }).join('')}
    <form data-act="tripAddPack" class="glass card row" style="gap:8px"><input id="tkI" maxlength="60" placeholder="Add an item" aria-label="Packing item" class="grow" required><select id="tkW" aria-label="Who packs it" style="width:110px">${people().map(p => `<option value="${esc(p.id)}">${esc(p.name)}</option>`).join('')}<option value="both" selected>Shared</option></select><button class="btn" style="width:auto;padding:12px 14px">Add</button></form>
    ${pk.length ? '' : `<button type="button" class="btn ghost" data-act="tripBasics" data-arg="packing">Start with the basics</button>`}`; }
  if (TV === 'prep') body = `<div class="glass card" style="padding:6px 14px">${(t.prep || []).map(p => `<label class="row" style="padding:8px 0"><input type="checkbox" data-act="tripTick" data-arg="prep|${esc(p.id)}" ${p.done ? 'checked' : ''} style="width:24px;height:24px"><span class="grow" style="${p.done ? 'text-decoration:line-through;opacity:.6' : ''}">${esc(p.t)}</span><button type="button" class="iconbtn" style="width:30px;height:30px" data-act="tripDel" data-arg="prep|${esc(p.id)}" aria-label="Remove ${esc(p.t)}">✕</button></label>`).join('') || '<p class="dim small" style="margin:8px 0">Things to handle before you leave.</p>'}</div>
    <form data-act="tripAddPrep" class="glass card row" style="gap:8px"><input id="tqI" maxlength="80" placeholder="e.g. Ask someone to feed Pluto" aria-label="To do before the trip" class="grow" required><button class="btn" style="width:auto;padding:12px 14px">Add</button></form>${(t.prep || []).length ? '' : `<button type="button" class="btn ghost" data-act="tripBasics" data-arg="prep">Start with the usual</button>`}`;
  return `<div class="spread"><h2 style="margin:0">${esc(t.name)}</h2><button type="button" class="tag" data-act="tripEdit" data-arg="${esc(t.id)}">Edit</button></div>
  <p class="dim small" style="margin:4px 0 10px">${esc([t.destination, tripWhen(t), s === 'soon' ? (n === 1 ? 'tomorrow' : `in ${n} days`) : s === 'now' ? 'happening now' : ''].filter(Boolean).join(' · '))}</p>${t.description ? `<p class="small">${esc(t.description)}</p>` : ''}
  <div class="chips" style="margin-bottom:12px">${tabs.map(([k, nm]) => `<button type="button" class="chip ${TV === k ? 'on' : ''}" data-act="tripTab" data-arg="${k}">${esc(nm)}</button>`).join('')}</div>${body}
  ${t.notes ? `<div class="glass card"><h3>${ico('note')}Notes</h3><p class="small" style="white-space:pre-wrap;margin:6px 0 0">${esc(t.notes)}</p></div>` : ''}
  <div class="btns"><button type="button" class="btn ghost" data-act="memoryNew" data-arg='${esc(JSON.stringify({ title: t.name, date: s === 'soon' ? t.start : (s === 'now' ? todayIso() : t.end), location: t.destination, category: 'trip', tripId: t.id }))}'>${ico('images')} Add a memory</button><button type="button" class="btn ghost" data-act="openTrips">All trips</button></div>
  ${D.memory.filter(m => m.tripId === t.id).map(memoryCard).join('')}`;
}
let OPEN_TRIP = '';
ACT.tripOpen = el => { const id = el.dataset.arg; if (OPEN_TRIP !== id) { TV = 'plan'; TDAY = ''; } OPEN_TRIP = id; PHOTO_BACK = ['tripOpen', id]; live(() => { const t = D.travel.find(x => x.id === id); if (t) openSheet(tripView(t)); else ACT.openTrips(); }); };
ACT.tripTab = el => { TV = el.dataset.arg; if (SHEET_LIVE) SHEET_LIVE(); };
ACT.tripDay = el => { TDAY = el.dataset.arg; if (SHEET_LIVE) SHEET_LIVE(); };
const curTrip = () => D.travel.find(x => x.id === OPEN_TRIP);
async function tripPatch(f) { const t = curTrip(); if (!t) return; const r = await save('travel', strip(t, f(t))); if (r && SHEET_LIVE) SHEET_LIVE(); return r; }
ACT.tripAddPlan = async (el, e) => { e.preventDefault(); const x = { id: sid(), time: $('#taT').value, title: $('#taN').value, place: $('#taP').value }; await tripPatch(t => ({ days: { ...(t.days || {}), [TDAY]: [...((t.days || {})[TDAY] || []), x] } })); };
ACT.tripAddPlace = async (el, e) => { e.preventDefault(); const link = $('#tpL').value.trim(); if (link && !/^https:\/\//i.test(link)) return toast('Links need to start with https://'); const x = { id: sid(), name: $('#tpN').value, kind: $('#tpK').value, link, notes: $('#tpO').value }; await tripPatch(t => ({ places: [...(t.places || []), x] })); };
ACT.tripAddRes = async (el, e) => { e.preventDefault(); const x = { id: sid(), title: $('#trT').value, date: $('#trD').value, time: $('#trM').value, ref: $('#trR').value, notes: $('#trN').value }; await tripPatch(t => ({ reservations: [...(t.reservations || []), x] })); };
ACT.tripAddPack = async (el, e) => { e.preventDefault(); const x = { id: sid(), t: $('#tkI').value, who: $('#tkW').value, done: false }; await tripPatch(t => ({ packing: [...(t.packing || []), x] })); const i = $('#tkI'); if (i) i.focus(); };
ACT.tripAddPrep = async (el, e) => { e.preventDefault(); const x = { id: sid(), t: $('#tqI').value, done: false }; await tripPatch(t => ({ prep: [...(t.prep || []), x] })); };
ACT.tripTick = async el => { const [k, id] = el.dataset.arg.split('|'), on = el.checked; await tripPatch(t => ({ [k]: t[k].map(x => x.id === id ? { ...x, done: on } : x) })); };
ACT.tripDel = async el => { const [k, id] = el.dataset.arg.split('|'); await tripPatch(t => k === 'days' ? { days: Object.fromEntries(Object.entries(t.days || {}).map(([d, l]) => [d, l.filter(x => x.id !== id)])) } : { [k]: t[k].filter(x => x.id !== id) }); };
ACT.tripBasics = async el => { const k = el.dataset.arg, list = k === 'packing' ? ['Phone chargers', 'Toiletries', 'Clothes', 'Pajamas', 'Comfortable shoes', 'Sunglasses', 'Snacks for the road'] : ['Arrange pet care', 'Take out the trash', 'Adjust the thermostat', 'Charge everything', 'Download offline maps', 'Check the car']; await tripPatch(t => ({ [k]: [...(t[k] || []), ...list.map(x => k === 'packing' ? { id: sid(), t: x, who: 'both', done: false } : { id: sid(), t: x, done: false })] })); };
let TRIP_COVER = '';
function tripForm(t) {
  const x = t || { name: '', destination: '', start: '', end: '', description: '', notes: '', who: people().map(p => p.id), cover: '' }; TRIP_COVER = x.cover;
  return `<h2>${t ? 'Edit trip' : 'New trip'}</h2><form data-act="tripSave" data-arg="${t ? esc(t.id) : ''}"><div class="field"><label for="tfN">Trip name</label><input id="tfN" maxlength="60" value="${esc(x.name)}" required placeholder="e.g. Anime convention weekend"></div>
  <div class="field"><label for="tfD">Destination</label><input id="tfD" maxlength="80" value="${esc(x.destination)}"></div>
  ${grid2(`<div class="field"><label for="tfS">Leave</label><input id="tfS" type="date" value="${esc(x.start)}" required></div><div class="field"><label for="tfE">Come back</label><input id="tfE" type="date" value="${esc(x.end)}" required></div>`)}
  <div class="field"><label>Who’s going</label><div class="chips">${people().map(p => `<label class="chip"><input type="checkbox" data-tw="${esc(p.id)}" ${x.who.includes(p.id) ? 'checked' : ''} style="width:auto">${esc(p.name)}</label>`).join('')}</div></div>
  <div class="field"><label for="tfB">About the trip</label>${ta('tfB', x.description, 2)}</div><div class="field"><label for="tfO">Notes</label>${ta('tfO', x.notes, 3)}</div>
  <div id="tfC" style="margin-bottom:8px">${thumb(TRIP_COVER, 80)}</div>${fileBtn('tfCover', TRIP_COVER ? 'Change cover photo' : 'Add a cover photo')}
  <button class="btn" style="margin-top:10px">Save trip</button></form>${t ? `<div class="btns"><button type="button" class="btn bad" data-act="tripDelete" data-arg="${esc(t.id)}">Delete trip</button></div>` : ''}<p class="dim tiny" style="margin-top:10px">The trip shows on the calendar and its countdown on Home.</p>`;
}
ACT.tfCover = async el => { const got = await uploadFiles([el.files[0]].filter(Boolean)); if (got[0]) { TRIP_COVER = got[0]; $('#tfC').innerHTML = thumb(TRIP_COVER, 80); } };
ACT.tripNew = () => { SHEET_LIVE = null; openSheet(tripForm(null)); };
ACT.tripEdit = el => { SHEET_LIVE = null; openSheet(tripForm(D.travel.find(x => x.id === el.dataset.arg))); };
ACT.tripSave = async (el, e) => { e.preventDefault(); const old = el.dataset.arg && D.travel.find(x => x.id === el.dataset.arg), f = { name: $('#tfN').value, destination: $('#tfD').value, start: $('#tfS').value, end: $('#tfE').value, description: $('#tfB').value, notes: $('#tfO').value, who: [...document.querySelectorAll('[data-tw]')].filter(c => c.checked).map(c => c.dataset.tw), cover: TRIP_COVER }; const r = await save('travel', old ? strip(old, f) : f); if (r) { ACT.tripOpen({ dataset: { arg: r.id } }); refresh(); } };
ACT.tripDelete = async el => { if (!confirm('Delete this trip and its plans? Memories from it stay.')) return; if (await remove('travel', el.dataset.arg)) { ACT.openTrips(); refresh(); } };

// ---------- Surprise Mode: encrypted on this phone with a key only you can unlock ----------
const SV = { row: null, key: null, items: [], loaded: false, remember: false };
const b64 = buf => { const u = new Uint8Array(buf); let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000)); return btoa(s); };
const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
const rand = n => crypto.getRandomValues(new Uint8Array(n));
async function passKey(pass, salt, iter) { const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(pass), 'PBKDF2', false, ['deriveKey']); return crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: iter, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']); }
async function seal(obj) { const iv = rand(12); const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, SV.key, new TextEncoder().encode(JSON.stringify(obj))); return { ct: b64(ct), iv: b64(iv) }; }
async function open_(it) { return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(it.iv) }, SV.key, unb64(it.ct)))); }
// "Keep unlocked on this phone": the key is stored so it can't be read out, only used, and only on this device
const idbOpen = () => new Promise((res, rej) => { const r = indexedDB.open('dayweave', 2); r.onupgradeneeded = () => { for (const n of ['k', 'data', 'outbox']) if (!r.result.objectStoreNames.contains(n)) r.result.createObjectStore(n); }; r.onerror = () => rej(r.error); r.onsuccess = () => res(r.result); });
const idbS = (store, mode, fn) => idbOpen().then(db => new Promise((res, rej) => { const tx = db.transaction(store, mode), q = fn(tx.objectStore(store)); tx.oncomplete = () => { db.close(); res(q && q.result); }; tx.onerror = () => rej(tx.error); }));
const idb = (mode, fn) => idbS('k', mode, fn);
const keyName = () => 'vault:' + ME.id;
async function loadVault() {
  const r = await api('data?kinds=vault,secret'); SV.row = (r.vault || [])[0] || null; SV.loaded = true;
  if (SV.row && !SV.key) { try { const k = await idb('readonly', st => st.get(keyName())); if (k) { SV.key = k; SV.remember = true; } } catch {} }
  if (SV.key) await decryptAll(r.secret || []); else SV.raw = r.secret || [];
}
async function decryptAll(list) { const out = []; for (const it of list) { try { out.push({ ...it, p: await open_(it) }); } catch { out.push({ ...it, p: null }); } } SV.items = out; }
const SEC_TYPES = [['gift', '🎁', 'Gift idea'], ['date', '🌙', 'Surprise date'], ['plan', '🎂', 'Birthday or anniversary plan'], ['note', '📝', 'Private note'], ['list', '☑️', 'Private checklist']];
const secType = k => SEC_TYPES.find(x => x[0] === k) || SEC_TYPES[3];
async function surpriseSheet() {
  if (!SV.loaded) await loadVault();
  if (!SV.row) return `<h2>${ico('lock')} Surprise Mode</h2><p>A private space for gift ideas, surprise dates, birthday plans and private notes.</p>
    <div class="glass card small"><p style="margin:0 0 6px"><b>Only you can ever read it.</b> Everything is encrypted on this phone with a Surprise passcode before it’s saved. ${PARTNER ? esc(PARTNER.name) : 'Your partner'} can’t see it anywhere — not on Home, the calendar, search, or the list of changes — and neither can the server.</p><p class="dim" style="margin:0">If you forget the passcode, the surprises can’t be recovered. Make it different from your DayWeaver password.</p></div>
    <form data-act="svSetup"><div class="field"><label for="svP">Surprise passcode</label><input id="svP" type="password" minlength="6" autocomplete="new-password" required></div><div class="field"><label for="svP2">Again</label><input id="svP2" type="password" minlength="6" autocomplete="new-password" required></div><button class="btn">Set up Surprise Mode</button></form>`;
  if (!SV.key) return `<h2>${ico('lock')} Surprise Mode</h2><p class="dim">Locked. Enter your Surprise passcode.</p><form data-act="svUnlock"><div class="field"><label for="svU">Surprise passcode</label><input id="svU" type="password" autocomplete="current-password" required></div><label class="row" style="margin-bottom:12px"><input id="svR" type="checkbox" style="width:22px;height:22px"><span class="small">Keep unlocked on this phone (needed for automatic reveals)</span></label><button class="btn">Unlock</button></form><button type="button" class="btn ghost" style="margin-top:14px" data-act="svForgot">Forgot the passcode?</button>`;
  const t = todayIso(), legacy = D.note.filter(n => n.owner === ME.id && n.visibility !== 'shared' && !n.revealed);
  const items = SV.items.slice().sort((a, b) => ((a.p && a.p.date) || a.revealOn || '9').localeCompare((b.p && b.p.date) || b.revealOn || '9'));
  return `<div class="spread"><h2 style="margin:0">${ico('lock')} Surprise Mode</h2><button type="button" class="btn" style="width:auto;padding:10px 16px" data-act="svNew">+ Add</button></div>
  <p class="dim tiny" style="margin:6px 2px 12px">🔐 Encrypted on this phone. Only you can read these.</p>
  ${legacy.length ? `<div class="glass card"><p class="small" style="margin:0 0 8px">You have ${legacy.length} private or surprise note${legacy.length === 1 ? '' : 's'} from before Surprise Mode. Move ${legacy.length === 1 ? 'it' : 'them'} here so ${legacy.length === 1 ? 'it’s' : 'they’re'} encrypted too?</p><button type="button" class="btn ghost" data-act="svMigrate">Move ${legacy.length} note${legacy.length === 1 ? '' : 's'} into Surprise Mode</button></div>` : ''}
  <div class="glass card" style="padding:6px 14px">${items.map(it => { const p = it.p; if (!p) return `<div class="li dim small">This item couldn’t be opened.</div>`; const [, em, nm] = secType(p.type); return `<button type="button" class="row" style="width:100%;padding:9px 0;text-align:left" data-act="svOpen" data-arg="${esc(it.id)}"><span style="font-size:20px">${em}</span><span class="grow"><span style="display:block;font-weight:600">${esc(p.title || nm)}</span><span class="dim tiny">${esc([nm, p.date ? fmtDate(p.date, { weekday: 'short', month: 'short', day: 'numeric' }) : '', it.revealOn ? `${it.autoReveal ? 'Reveals' : 'Reveal'} ${fmtDate(it.revealOn, { month: 'short', day: 'numeric' })}${it.revealOn <= t && !it.autoReveal ? ' (ready)' : ''}` : 'Manual reveal'].filter(Boolean).join(' · '))}</span></span>${ico('chev')}</button>`; }).join('') || '<p class="dim small" style="margin:8px 0">Nothing planned yet. Your secrets are safe here.</p>'}</div>
  <div class="btns"><button type="button" class="btn ghost" data-act="svLock">Lock now</button></div>`;
}
ACT.openSurprise = async () => { SHEET_LIVE = null; openSheet('<h2>Surprise Mode</h2><p class="dim">Opening…</p>'); try { openSheet(await surpriseSheet()); await autoReveals(); } catch (x) { toast(x.message); } };
const svRedraw = async () => openSheet(await surpriseSheet());
ACT.svSetup = async (el, e) => {
  e.preventDefault(); const a = $('#svP').value, b = $('#svP2').value; if (a.length < 6) return toast('Use at least 6 characters.'); if (a !== b) return toast('The passcodes don’t match.');
  toast('Setting up…');
  const salt = rand(16), iv = rand(12), checkIv = rand(12), iter = 600000, wrapKey = await passKey(a, salt, iter);
  const data = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt']), raw = await crypto.subtle.exportKey('raw', data);
  const wrapped = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, wrapKey, raw);
  SV.key = await crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']);
  const check = await crypto.subtle.encrypt({ name: 'AES-GCM', iv: checkIv }, SV.key, new TextEncoder().encode('dayweave'));
  try { const r = await api('save', { kind: 'vault', item: { salt: b64(salt), iv: b64(iv), wrapped: b64(wrapped), check: b64(check), checkIv: b64(checkIv), iter } }); SV.row = r.item; SV.items = []; toast('Surprise Mode is ready 🔐'); await svRedraw(); } catch (x) { SV.key = null; toast(x.message); }
};
ACT.svUnlock = async (el, e) => {
  e.preventDefault(); const v = SV.row; toast('Unlocking…');
  try {
    const wk = await passKey($('#svU').value, unb64(v.salt), v.iter), raw = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(v.iv) }, wk, unb64(v.wrapped));
    SV.key = await crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']);
  } catch { return toast('That passcode isn’t right.'); }
  if ($('#svR').checked) { try { await idb('readwrite', st => st.put(SV.key, keyName())); SV.remember = true; } catch {} }
  await decryptAll(SV.raw || (await api('data?kinds=secret')).secret || []); SV.raw = null; await svRedraw(); await autoReveals();
};
ACT.svLock = async () => { SV.key = null; SV.items = []; SV.loaded = false; SV.remember = false; try { await idb('readwrite', st => st.delete(keyName())); } catch {} toast('Locked'); closeSheet(); };
ACT.svForgot = () => openSheet(`<h2>Forgot the passcode?</h2><p>Nobody can open your surprises without it — not DayWeaver, not the server. The only way forward is to start over, which <b>permanently deletes</b> everything in your Surprise Mode.</p><button type="button" class="btn bad" data-act="svReset">Delete my surprises and start over</button><button type="button" class="btn ghost" style="margin-top:10px" data-act="openSurprise">Back</button>`);
ACT.svReset = async () => { if (!confirm('Delete everything in your Surprise Mode? This can’t be undone.')) return; try { const r = await api('data?kinds=secret,vault'); for (const it of [...(r.secret || []), ...(r.vault || [])]) await api('remove', { id: it.id }); } catch (x) { return toast(x.message); } SV.row = null; SV.key = null; SV.items = []; SV.loaded = false; try { await idb('readwrite', st => st.delete(keyName())); } catch {} ACT.openSurprise(); };
// lock again after 10 minutes in the background unless "keep unlocked" is on
let SV_HIDDEN = 0; document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') SV_HIDDEN = Date.now(); else if (SV.key && !SV.remember && SV_HIDDEN && Date.now() - SV_HIDDEN > 600000) { SV.key = null; SV.items = []; SV.loaded = false; } });
function svForm(it, type) {
  const p = it ? it.p : { type: type || 'gift', title: '', body: '', checklist: [], date: '', start: '', end: '', place: '', link: '' }, ty = p.type;
  return `<h2>${it ? 'Edit' : 'New'} ${esc(secType(ty)[2].toLowerCase())}</h2>${it ? '' : `<div class="chips" style="margin-bottom:12px">${SEC_TYPES.map(([k, em, nm]) => `<button type="button" class="chip ${ty === k ? 'on' : ''}" data-act="svType" data-arg="${k}">${em} ${nm}</button>`).join('')}</div>`}
  <form data-act="svSave" data-arg="${it ? esc(it.id) : ''}" data-type="${ty}"><div class="field"><label for="sfT">Title</label><input id="sfT" maxlength="80" value="${esc(p.title)}" required></div>
  ${ty === 'date' || ty === 'plan' ? `${grid2(`<div class="field"><label for="sfD">Day</label><input id="sfD" type="date" value="${esc(p.date)}"></div><div class="field"><label for="sfL">Where</label><input id="sfL" maxlength="80" value="${esc(p.place)}"></div>`)}${ty === 'date' ? grid2(`<div class="field"><label for="sfS">Starts</label><input id="sfS" type="time" value="${esc(p.start)}"></div><div class="field"><label for="sfE">Ends</label><input id="sfE" type="time" value="${esc(p.end)}"></div>`) : ''}` : ''}
  ${ty === 'gift' ? `<div class="field"><label for="sfK">Link (optional)</label><input id="sfK" type="url" inputmode="url" maxlength="300" value="${esc(p.link)}" placeholder="https://"></div>` : ''}
  ${ty !== 'list' ? `<div class="field"><label for="sfB">${ty === 'gift' ? 'Notes (size, color, where to get it)' : 'Details'}</label>${ta('sfB', p.body, 5)}</div>` : ''}
  ${ty === 'list' || ty === 'plan' || ty === 'date' ? `<div class="field"><label for="sfC">Checklist (one per line)</label>${ta('sfC', (p.checklist || []).map(c => c.t).join('\n'), 4)}</div>` : ''}
  ${ty === 'date' ? `<label class="row" style="margin-bottom:10px"><input id="sfX" type="checkbox" ${it ? (it.busy ? 'checked' : '') : 'checked'} style="width:22px;height:22px"><span class="small">Block that time on the shared calendar — ${esc(PARTNER ? PARTNER.name : 'your partner')} only sees you as “busy”</span></label>` : ''}
  ${grid2(`<div class="field"><label for="sfR">Reveal on (optional)</label><input id="sfR" type="date" value="${esc(it ? it.revealOn : '')}"></div><label class="row" style="margin-top:28px"><input id="sfA" type="checkbox" ${it && it.autoReveal ? 'checked' : ''} style="width:22px;height:22px"><span class="small">Reveal automatically</span></label>`)}
  <p class="dim tiny" style="margin:-4px 2px 12px">Revealing is manual unless you turn on automatic. Automatic reveals happen the next time you open DayWeaver with Surprise Mode unlocked on or after that day.</p>
  <button class="btn">Save secretly</button></form>`;
}
ACT.svNew = () => openSheet(svForm(null, 'gift'));
ACT.svType = el => openSheet(svForm(null, el.dataset.arg));
ACT.svSave = async (el, e) => {
  e.preventDefault(); const old = el.dataset.arg && SV.items.find(x => x.id === el.dataset.arg), ty = el.dataset.type, v = id => { const x = $(id); return x ? x.value : ''; };
  const p = { type: ty, title: v('#sfT'), body: v('#sfB'), link: v('#sfK').trim(), date: v('#sfD'), start: v('#sfS'), end: v('#sfE'), place: v('#sfL'), checklist: v('#sfC').split('\n').map(s => s.trim()).filter(Boolean).map(t => (old && old.p.checklist || []).find(c => c.t === t) || { t, done: false }) };
  if (p.link && !/^https:\/\//i.test(p.link)) return toast('Links need to start with https://');
  const revealOn = v('#sfR'), autoReveal = $('#sfA').checked && !!revealOn;
  // the busy block: a private event that says only "Busy"; the real plan stays encrypted
  let busy = old ? old.busy : '';
  const wantBusy = ty === 'date' && $('#sfX') && $('#sfX').checked && p.date && p.start && p.end;
  if (busy) { await api('remove', { id: busy }).catch(() => {}); busy = ''; }
  if (wantBusy) { try { const r = await api('save', { kind: 'event', item: { date: p.date, start: p.start, end: p.end, title: 'Busy', visibility: 'private', category: 'personal' } }); busy = r.item.id; } catch (x) { toast(x.message); } }
  const sealed = await seal(p);
  try { const r = await api('save', { kind: 'secret', item: { ...(old ? { id: old.id, version: old.version } : {}), ...sealed, revealOn, autoReveal, busy } }); const it = { ...r.item, p }; SV.items = [...SV.items.filter(x => x.id !== it.id), it]; await loadData(['event']); toast('Saved secretly 🤫'); openSheet(svView(it)); } catch (x) { toast(x.message); }
};
function svView(it) {
  const p = it.p, [, em, nm] = secType(p.type);
  return `<div class="spread"><h2 style="margin:0">${em} ${esc(p.title || nm)}</h2><button type="button" class="tag" data-act="svEdit" data-arg="${esc(it.id)}">Edit</button></div><p class="dim small">${esc([nm, p.date ? longDate(p.date) : '', p.start ? `${tfmt(tmin(p.start))}${p.end ? ' – ' + tfmt(tmin(p.end)) : ''}` : '', p.place].filter(Boolean).join(' · '))}</p>
  ${p.body ? `<div class="glass card" style="white-space:pre-wrap">${esc(p.body)}</div>` : ''}${p.link ? `<a class="btn ghost" style="margin-bottom:10px" href="${esc(p.link)}" target="_blank" rel="noopener noreferrer">Open link ↗</a>` : ''}
  ${(p.checklist || []).length ? `<div class="glass card" style="padding:6px 14px">${p.checklist.map((c, i) => `<label class="row" style="padding:8px 0"><input type="checkbox" data-act="svCheck" data-arg="${esc(it.id)}|${i}" ${c.done ? 'checked' : ''} style="width:22px;height:22px"><span style="${c.done ? 'text-decoration:line-through;opacity:.6' : ''}">${esc(c.t)}</span></label>`).join('')}</div>` : ''}
  <p class="dim tiny">🔐 Only you can see this.${it.busy ? ` ${esc(PARTNER ? PARTNER.name : 'Your partner')} sees that time as “busy”.` : ''} ${it.revealOn ? `${it.autoReveal ? 'Reveals automatically' : 'Planned reveal'}: ${esc(longDate(it.revealOn))}.` : 'Reveal it whenever you’re ready.'}</p>
  <button type="button" class="btn" data-act="svReveal" data-arg="${esc(it.id)}">Reveal to ${esc(PARTNER ? PARTNER.name : 'your partner')} now</button>
  <div class="btns"><button type="button" class="btn ghost" data-act="openSurprise">Back</button><button type="button" class="btn bad" data-act="svDelete" data-arg="${esc(it.id)}">Delete</button></div>`;
}
ACT.svOpen = el => { const it = SV.items.find(x => x.id === el.dataset.arg); if (it && it.p) { SHEET_LIVE = null; openSheet(svView(it)); } };
ACT.svEdit = el => openSheet(svForm(SV.items.find(x => x.id === el.dataset.arg)));
ACT.svCheck = async el => { const [id, i] = el.dataset.arg.split('|'), it = SV.items.find(x => x.id === id); it.p.checklist[i].done = el.checked; try { const r = await api('save', { kind: 'secret', item: { id, version: it.version, ...(await seal(it.p)), revealOn: it.revealOn, autoReveal: it.autoReveal, busy: it.busy } }); it.version = r.item.version; } catch (x) { toast(x.message); } };
ACT.svDelete = async el => { if (!confirm('Delete this for good?')) return; const it = SV.items.find(x => x.id === el.dataset.arg); try { if (it.busy) await api('remove', { id: it.busy }).catch(() => {}); await api('remove', { id: it.id }); SV.items = SV.items.filter(x => x.id !== it.id); await loadData(['event']); ACT.openSurprise(); refresh(); } catch (x) { toast(x.message); } };
// Reveal: turn it into normal shared things (a note, and for a date a real calendar event), then delete the secret
async function revealOne(it) {
  const p = it.p, [, em, nm] = secType(p.type);
  const lines = [p.body, p.link, p.place && `Where: ${p.place}`, p.date && `When: ${longDate(p.date)}${p.start ? `, ${tfmt(tmin(p.start))}` : ''}`].filter(Boolean).join('\n');
  await api('save', { kind: 'note', item: { title: `${em} ${p.title || nm}`, body: lines, checklist: p.checklist || [], visibility: 'shared', color: 'lavender' } });
  if (p.type === 'date' && p.date) { if (it.busy) await api('remove', { id: it.busy }).catch(() => {}); await api('save', { kind: 'event', item: { date: p.date, start: p.start || '', end: p.end || '', allDay: !p.start, title: p.title || 'Date night', location: p.place, category: 'date', visibility: 'shared' } }); }
  else if (it.busy) await api('remove', { id: it.busy }).catch(() => {});
  await api('remove', { id: it.id }); SV.items = SV.items.filter(x => x.id !== it.id);
}
ACT.svReveal = async el => { const it = SV.items.find(x => x.id === el.dataset.arg); if (!confirm(`Reveal “${it.p.title}” to ${PARTNER ? PARTNER.name : 'your partner'}? It becomes a shared note${it.p.type === 'date' ? ' and a date on the calendar' : ''}.`)) return; try { await revealOne(it); await loadData(['note', 'event']); toast('Revealed 🎁'); ACT.openSurprise(); refresh(); } catch (x) { toast(x.message); } };
async function autoReveals() { if (!SV.key) return; const t = todayIso(), due = SV.items.filter(it => it.p && it.autoReveal && it.revealOn && it.revealOn <= t); for (const it of due) { try { await revealOne(it); } catch {} } if (due.length) { await loadData(['note', 'event']); toast(`${due.length} surprise${due.length === 1 ? '' : 's'} revealed 🎁`); refresh(); } }
ACT.svMigrate = async () => {
  const legacy = D.note.filter(n => n.owner === ME.id && n.visibility !== 'shared' && !n.revealed); let n = 0;
  for (const x of legacy) { try { const p = { type: x.checklist.length && !x.body ? 'list' : 'note', title: x.title, body: x.body, checklist: x.checklist }; const r = await api('save', { kind: 'secret', item: { ...(await seal(p)), revealOn: x.visibility === 'surprise' ? x.revealOn : '', autoReveal: x.visibility === 'surprise' && x.autoReveal } }); SV.items.push({ ...r.item, p }); await api('remove', { id: x.id }); n++; } catch (e) { toast(e.message); break; } }
  await loadData(['note']); toast(`${n} note${n === 1 ? '' : 's'} moved and encrypted`); await svRedraw();
};
// When "keep unlocked" is on, due automatic reveals happen as soon as DayWeaver opens
async function startupReveals() { try { const k = await idb('readonly', st => st.get(keyName())); if (!k) return; SV.key = k; SV.remember = true; await loadVault(); await autoReveals(); } catch {} }

// ---------- Us: Our Story ----------
function storyCard() {
  const a = annivInfo(), otd = onThisDay(), ms = D.memory.filter(m => m.milestone).sort((x, y) => x.date.localeCompare(y.date));
  const party = a && a.days === 0 && !document.documentElement.classList.contains('calm');
  return `<section class="glass card" style="text-align:center;position:relative;overflow:hidden">${party ? `<div class="confetti" aria-hidden="true">${Array.from({ length: 18 }, (_, i) => `<i style="left:${(i * 37) % 100}%;animation-delay:${(i % 6) * 0.25}s;background:${['#B8A5D9', '#6E91BE', '#E8B4C8', '#F2D08A'][i % 4]}"></i>`).join('')}</div>` : ''}${ico('heart')}
  <h3 style="justify-content:center;font-size:20px;margin-top:6px">${a ? `Together ${esc(a.together)}` : 'Our story'}</h3><p class="dim small" style="margin:6px 0 0">${a ? (a.days === 0 ? `Happy ${ord(a.nth)} anniversary 🎉` : `${ord(a.nth)} anniversary in ${a.days} day${a.days === 1 ? '' : 's'} · ${esc(fmtDate(a.next, { month: 'long', day: 'numeric' }))}`) : 'Add the day you got together in Household settings.'}</p>
  ${ms.length ? `<div class="row" style="gap:8px;overflow-x:auto;margin-top:12px;padding-bottom:4px">${ms.map(m => `<button type="button" class="tag" style="white-space:nowrap" data-act="memoryOpen" data-arg="${esc(m.id)}">${esc(fmtDate(m.date, { month: 'short', year: 'numeric' }))} · ${esc(m.title)}</button>`).join('')}</div>` : ''}
  ${otd.length ? `<button type="button" class="row" style="width:100%;margin-top:10px;text-align:left" data-act="memoryOpen" data-arg="${esc(otd[0].id)}">${ico('sparkles')}<span class="grow small">On this day, ${new Date().getFullYear() - yearOf(otd[0].date)} year${new Date().getFullYear() - yearOf(otd[0].date) === 1 ? '' : 's'} ago: <b>${esc(otd[0].title)}</b></span></button>` : ''}</section>`;
}
function usTiles() {
  const t = todayIso(), nextDate = dateEvents().filter(e => e.date >= t).sort((a, b) => a.date.localeCompare(b.date))[0], nextTrip = D.travel.filter(x => x.end >= t).sort((a, b) => a.start.localeCompare(b.start))[0];
  return `<div class="tiles">${[
    ['scrapbook','images','Our scrapbook','Chapters, photos & voice notes'],
    ['favors','check','Household requests','Ask, accept or check in later'],
    ['energyOpen','sparkles','Daily energy','Check in and plan together'],
    ['cinema','palette','Cinematic mode','Open your scenery'],
    ['openDates', 'heart', 'Date nights', nextDate ? `Next: ${whenLabel(nextDate.date)}` : `${D.dateidea.length} ideas saved`],
    ['eatOpen', 'utensils', 'What should we eat?', 'Swipe nearby places together'],
    ['duelOpen', 'utensils', 'Dinner duel', 'Cook at home or go out?'],
    ['openDraft', 'heart', 'Date Night Draft', `${D.dateidea.filter(isMatch).length} matches`],
    ['handoffNew', 'note', 'Note for later', PARTNER ? `For when ${PARTNER.name} gets off` : 'Unlocks at a time you pick'],
    ['openYear', 'sparkles', 'Year in Weave', `${new Date().getMonth() === 0 && new Date().getDate() <= 15 ? new Date().getFullYear() - 1 : new Date().getFullYear()} recap`],
    ['openRestaurants', 'utensils', 'Restaurants', `${restaurants().filter(i => !i.visited).length} to try`],
    ['openMemories', 'images', 'Memories', `${D.memory.length} moments · ${D.photo.length} photos`],
    ['openBucket', 'check', 'Bucket list', `${D.bucket.filter(b => b.done).length} of ${D.bucket.length} done`],
    ['openWish', 'gift', 'Wishlist', (n => `${n} wish${n === 1 ? '' : 'es'}`)(D.wish.filter(w => !w.acquired).length)],
    ['openCountdowns', 'timer', 'Countdowns', (() => { const c = allCountdowns()[0]; return c ? `${c.title}: ${leftText(c.date, c.time).join(' ')}` : 'Something to look forward to'; })()],
    ['openTrips', 'plane', 'Trips', nextTrip ? `${nextTrip.name}` : 'Plans and packing'],
    ['openSurprise', 'lock', 'Surprise Mode', 'Just for your eyes'],
  ].map(([a, i, n, s]) => `<button type="button" class="tile glass" data-act="${a}">${ico(i)}<div><div class="t">${n}</div><div class="s">${esc(s)}</div></div></button>`).join('')}</div>`;
}
// Home: what's coming up together
function homeUs() {
  const t = todayIso(), dates = dateEvents().filter(e => e.date > t && e.date <= isoAdd(t, 14)).sort((a, b) => a.date.localeCompare(b.date)).slice(0, 2);
  const cds = allCountdowns().filter(c => c.home && c.cat !== 'anniversary').slice(0, 4), otd = onThisDay();
  if(!otd.length){const m=Living.pick(Living.memories());if(m)otd.push(m);}
  const out = {};
  if (dates.length || cds.length) out.together = `<section class="glass card"><div class="spread"><h3>${ico('timer')}Coming up together</h3><button type="button" class="tag" data-act="openCountdowns">All</button></div>
    ${dates.map(e => `<button type="button" class="row" style="width:100%;padding:7px 0;text-align:left" data-act="eventOpen" data-arg="${esc(e.id)}">${ico('heart')}<span class="grow">${esc(e.title)}<span class="dim tiny" style="display:block">Date night · ${esc(whenLabel(e.date))}${e.start ? ` · ${esc(tfmt(tmin(e.start)))}` : ''}</span></span></button>`).join('')}
    ${cds.length ? `<div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin-top:8px">${cds.map(cdTile).join('')}</div>` : ''}</section>`;
  if (otd.length) out.memories = `<section class="glass card"><button type="button" class="row" style="width:100%;text-align:left" data-act="memoryOpen" data-arg="${esc(otd[0].id)}">${(otd[0].photos || []).filter(havePhoto)[0] ? `<img src="${photoSrc(otd[0].photos.filter(havePhoto)[0], true)}" alt="" style="width:56px;height:56px;border-radius:12px;object-fit:cover;flex:none">` : ico('sparkles')}<span class="grow"><span class="dim tiny" style="display:block">${otd[0].date.slice(5)===t.slice(5)?"On this day":"Remember this?"} · ${esc(longDate(otd[0].date))}</span><b>${esc(otd[0].title)}</b></span></button></section>`;
  return out;
}

// ---------- work schedule from screenshots ----------
let IMP = [];
async function shrinkShot(file) {
  const bmp = await createImageBitmap(file), k = Math.min(1, 2000 / Math.max(bmp.width, bmp.height)), w = Math.round(bmp.width * k), h = Math.round(bmp.height * k);
  const c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d').drawImage(bmp, 0, 0, w, h);
  return new Promise(r => c.toBlob(r, 'image/jpeg', 0.9));
}
function importStart(source='',uid=ME.id) {
  return `<h2>${ico('images')} Add shifts from screenshots</h2>${schedulePicker(uid)}
  <p class="dim small">Include the month, dates and shift times. Crop to your schedule if the image shows several people.</p>
  <label class="btn" style="display:flex;align-items:center;justify-content:center;gap:8px;cursor:pointer">${ico('images')} Choose screenshots<input type="file" accept="image/*" multiple data-act="impFiles" class="sr"></label>
  <div id="impMsg" class="dim small" style="margin-top:12px" role="status"></div>
  <p class="dim tiny">Read on this device. Your screenshots stay here. The first scan downloads about 6 MB. Review each date before adding it.</p>
  <details id="impDetails" ${source?'open':''}><summary>Paste or correct schedule text</summary>
  <p class="dim small">Use one shift per line. Include AM and PM on both times or use a 24-hour clock.</p>
  <textarea id="impText" aria-label="Schedule text" rows="7" placeholder="12/18/2026 3:00 AM - 11:00 AM&#10;12/19/2026 Off">${esc(source)}</textarea>
  <button class="btn ghost" type="button" data-act="impParse">Review text</button></details>`;
}
ACT.importShots = () => { const uid=$('#sheet.on')?scheduleMember():ME.id;SHEET_LIVE = null; IMP = []; openSheet(importStart('',uid)); };
async function reviewShots(source,errs=[]){
  const field=$('#impText'), owner=ME;
  if(!field||!$('#sheet.on'))return;
  field.value=source;
  const unique=new Map();
  for(const block of source.split(/\n---\n/)){
    const {days,uncertain}=ShiftReader.parse(block,todayIso());
    if(!days.length||uncertain)errs.push('Some lines were unclear. Compare each day with your screenshot or correct the text.');
    for(const d of days)unique.set([d.date,d.start,d.end].join('|'),d);
  }
  IMP=[...unique.values()].sort((a,b)=>(a.date+a.start).localeCompare(b.date+b.start));
  if(!IMP.length){
    $('#impMsg').textContent=errs[0]||'No dates found. Try a clearer crop or paste the dates and times below.';
    if($('#impDetails'))$('#impDetails').open=true;return;
  }
  try{await ensureRange(IMP[0].date);await ensureRange(IMP[IMP.length-1].date)}
  catch{if(field.isConnected)$('#impMsg').textContent='Reconnect and tap Review text to check against your calendar.';return}
  if(ME!==owner||!field.isConnected||!$('#sheet.on'))return;
  openSheet(importReview(errs)+'<details><summary>Correct the scanned text</summary><textarea id="impText" aria-label="Schedule text" rows="7"></textarea><button class="btn ghost" data-act="impParse">Review text</button><div id="impMsg" role="status"></div></details>');
  $('#impText').value=source;
}
ACT.impParse=()=>reviewShots($('#impText').value);
ACT.impFiles=async el=>{
  const files=[...el.files].slice(0,6),owner=ME,errors=[],parts=[];
  if(!files.length)return;
  if(el.files.length>6)errors.push('Only the first six screenshots were read.');
  const active=()=>ME===owner&&el.isConnected&&$('#sheet.on');
  const msg=t=>{if(active())$('#impMsg').textContent=t};
  let worker,timeout,cancelled=false;
  function timed(p){
    clearTimeout(timeout);
    return Promise.race([p,new Promise((_,fail)=>{timeout=setTimeout(()=>{cancelled=true;fail(Error())},60000)})]);
  }
  el.disabled=true;$('#impDetails').inert=true;
  msg('Loading the on-device reader…');
  try{
    worker=await timed(ShiftReader.create().then(w=>{if(cancelled)w.terminate();return w}));
    for(let i=0;i<files.length&&active();i++){
      msg('Reading screenshot '+(i+1)+' of '+files.length+'…');
      try{parts.push(await timed(ShiftReader.read(worker,files[i])))}
      catch{errors.push('Could not read screenshot '+(i+1)+'. Try a clearer crop or paste the text.');if(cancelled)break}
    }
  }catch{errors.push('The reader could not load. Reconnect and retry, or paste schedule text below.')}
  finally{
    clearTimeout(timeout);worker?.terminate();
    if(active()){el.disabled=false;el.value='';$('#impDetails').inert=false}
  }
  if(active())await reviewShots(parts.join('\n---\n'),errors);
};
function importReview(errs = [],uid=scheduleMember()) {
  const mine = iso => shiftsOn(iso, uid);
  return `<h2>Check your days</h2>${schedulePicker(uid,'impOwner')}<p class="dim small" style="margin:-4px 0 12px">Fix anything that was misread, uncheck what you don’t want, then add them.</p>
  <section class="glass card small" id="dwCompare" hidden></section>
  ${errs.length ? `<p class="small" style="color:var(--warn)">${esc(errs[0])}</p>` : ''}
  <div class="glass card" style="padding:4px 12px">${IMP.map((d, i) => { const have = mine(d.date), same = have.some(s => s.status === d.status && s.start === d.start && s.end === d.end), clash = have.length && !same; return `<div style="padding:10px 0;border-bottom:1px solid var(--line)">
    <label class="row"><input type="checkbox" data-imp="${i}" ${have.length ? '' : 'checked'} ${same ? 'disabled' : ''} style="width:24px;height:24px"><b class="grow">${esc(fmtDate(d.date, { weekday: 'short', month: 'short', day: 'numeric', year:'numeric' }))}</b><select data-ist="${i}" data-act="impStatus" aria-label="Work or day off" style="width:auto"><option value="scheduled" ${d.status !== 'off' ? 'selected' : ''}>Work</option><option value="off" ${d.status === 'off' ? 'selected' : ''}>Day off</option></select></label>
    <div id="imt${i}" ${d.status === 'off' ? 'hidden' : ''}><div class="row" style="gap:6px;margin-top:8px"><input type="time" data-isa="${i}" value="${esc(d.start)}" aria-label="Start" style="flex:1"><span class="dim">–</span><input type="time" data-isb="${i}" value="${esc(d.end)}" aria-label="End" style="flex:1"></div><input data-isw="${i}" value="${esc(d.workplace)}" maxlength="40" placeholder="Where" aria-label="Where" style="margin-top:6px"></div>
    <div id="diff${i}" class="small" style="margin-top:8px"></div></div>`; }).join('')}</div>
  <button type="button" class="btn" data-act="impSave">Apply checked days</button><button type="button" class="btn ghost" style="margin-top:10px" data-act="importShots">Start over</button>`;
}
ACT.impOwner=()=>DWPlus.compare(true);
ACT.impSave = async () => {
  const pick = [];
  document.querySelectorAll('[data-imp]').forEach(c => { if (!c.checked || c.disabled) return; const i = c.dataset.imp, st = document.querySelector(`[data-ist="${i}"]`).value, d = IMP[i];
    if (st === 'off') pick.push({ date: d.date, status: 'off' });
    else { const a = document.querySelector(`[data-isa="${i}"]`), b = document.querySelector(`[data-isb="${i}"]`), w = document.querySelector(`[data-isw="${i}"]`); pick.push({ date: d.date, status: 'scheduled', start: a ? a.value : d.start, end: b ? b.value : d.end, workplace: w ? w.value : '' }); } });
  if (!pick.length) return toast('Nothing checked');
  if (pick.some(p => p.status !== 'off' && (!p.start || !p.end))) return toast('Add start and end times for each work day');
  const btn=$('[data-act=impSave]');if(btn)btn.disabled=true;
  try{await DWPlus.apply(pick,scheduleMember())}catch(x){toast(x.message);await loadData(['shift']).catch(()=>{});DWPlus.compare(true)}finally{if(btn)btn.disabled=false}
};
// re-open the review after a day's status changes (to show or hide its times)
ACT.impStatus = el => { $('#imt' + el.dataset.ist).hidden = el.value === 'off'; };

// ---------- restaurants (date ideas in the Restaurants group) ----------
const mapsUrl = i => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent([i.title, i.location].filter(Boolean).join(' '))}`;
const RATE = { yes: ['👍', 'Definitely'], maybe: ['🤷', 'Maybe'], no: ['👎', 'Probably not'] };
let RV = 'try';
const restaurants = () => D.dateidea.filter(i => i.category === 'restaurant');
function restaurantsSheet() {
  const all = restaurants(), list = all.filter(i => RV === 'been' ? i.visited : !i.visited).sort((a, b) => RV === 'been' ? (b.visitedOn || '').localeCompare(a.visitedOn || '') : ((b.favs || []).length - (a.favs || []).length) || a.title.localeCompare(b.title));
  const ratings = i => people().map(p => (i.ratings || {})[p.id] ? `<span class="tag" title="${esc(p.name)}: ${esc(RATE[i.ratings[p.id]][1])}">${esc(p.name.slice(0, 1))} ${RATE[i.ratings[p.id]][0]}</span>` : '').join(' ');
  return `<div class="spread"><h2 style="margin:0">Restaurants</h2><button type="button" class="btn ghost" style="width:auto;padding:10px 14px" data-act="openDates">Date nights</button></div>
  <div class="seg" style="margin-top:12px"><button type="button" class="${RV === 'try' ? 'on' : ''}" data-act="rView" data-arg="try">Want to try (${all.filter(i => !i.visited).length})</button><button type="button" class="${RV === 'been' ? 'on' : ''}" data-act="rView" data-arg="been">Been there (${all.filter(i => i.visited).length})</button><button type="button" class="${RV === 'pass' ? 'on' : ''}" data-act="rView" data-arg="pass">Passport</button></div>
  ${RV === 'pass' ? passport() : `
  ${RV === 'try' && list.length ? `<button type="button" class="btn" style="margin-bottom:12px" data-act="rPick">${ico('sparkles')} Pick one for us</button>` : ''}
  <div class="glass card" style="padding:4px 14px">${list.map(i => `<div class="row" style="padding:8px 0;min-height:52px"><button type="button" class="grow" style="text-align:left" data-act="ideaOpen" data-arg="${esc(i.id)}"><span style="display:block;font-weight:600">${esc(i.title)}</span><span class="dim tiny">${esc(RV === 'been' ? [i.visitedOn ? `Went ${fmtDate(i.visitedOn, { month: 'short', day: 'numeric', year: 'numeric' })}` : 'Been there', i.location].filter(Boolean).join(' · ') : i.location || '')}</span>${RV === 'been' ? `<span style="display:block;margin-top:4px">${ratings(i)}</span>` : ''}</button>
    ${RV === 'try' ? `<button type="button" class="iconbtn" style="width:38px;height:38px" data-act="ideaFav" data-arg="${esc(i.id)}" aria-pressed="${(i.favs || []).includes(ME.id)}" aria-label="Favorite ${esc(i.title)}">${(i.favs || []).includes(ME.id) ? '♥' : '♡'}</button>` : ''}<a class="iconbtn" style="width:38px;height:38px;display:grid;place-items:center" href="${esc(mapsUrl(i))}" target="_blank" rel="noopener noreferrer" aria-label="Find ${esc(i.title)} on a map">📍</a></div>`).join('') || `<p class="dim small" style="margin:8px 0">${RV === 'been' ? 'Tap a restaurant and “We went!” after you go.' : 'Add the places you want to try.'}</p>`}</div>
  <form data-act="rAdd" class="glass card"><div class="row" style="gap:8px"><input id="rN" maxlength="80" placeholder="Add a restaurant" aria-label="Restaurant name" class="grow" autocomplete="off"><button class="btn" style="width:auto;padding:12px 16px">Add</button></div>
  <details style="margin-top:10px"><summary class="small dim">Add several at once</summary><p class="dim tiny" style="margin:6px 0">One per line — paste a list from your notes. Lines starting with ✓, [x] or ~ go in as “been there”.</p>${ta('rMany', '', 6)}<button type="button" class="btn ghost" style="margin-top:8px" data-act="rAddMany">Add the list</button></details></form>`}`;
}
ACT.openRestaurants = () => { RV = 'try'; live(() => openSheet(restaurantsSheet())); };
ACT.rView = el => { RV = el.dataset.arg; live(() => openSheet(restaurantsSheet())); };
ACT.rPick = () => { const pool = restaurants().filter(i => !i.visited), fav = pool.filter(i => (i.favs || []).length), from = fav.length && Math.random() < 0.6 ? fav : pool; const i = from[Math.floor(Math.random() * from.length)]; ACT.ideaOpen({ dataset: { arg: i.id } }); };
ACT.rAdd = async (el, e) => { e.preventDefault(); const n = $('#rN').value.trim(); if (!n) return; if (restaurants().some(i => i.title.toLowerCase() === n.toLowerCase())) return toast('That one’s already on the list'); if (await save('dateidea', { title: n, category: 'restaurant' })) { toast('Added'); if (SHEET_LIVE) SHEET_LIVE(); const i = $('#rN'); if (i) i.focus(); } };
ACT.rAddMany = async () => {
  const items = $('#rMany').value.split('\n').map(l => l.trim()).filter(Boolean).map(l => { const been = /^(✓|✔|☑|\[x\]|~)/i.test(l); return { title: l.replace(/^(✓|✔|☑|☐|\[[ x]?\]|[-*•~]|\d+[.)])\s*/i, '').trim(), category: 'restaurant', visited: been }; }).filter(x => x.title);
  if (!items.length) return toast('Paste one restaurant per line');
  try { const r = await api('bulk-ideas', { items: items.slice(0, 100) }); await loadData(['dateidea']); toast(`${r.added} added${r.skipped ? `, ${r.skipped} already there` : ''}`); if (SHEET_LIVE) SHEET_LIVE(); } catch (x) { toast(x.message); }
};
ACT.rWent = async el => { const i = D.dateidea.find(x => x.id === el.dataset.arg); const r = await save('dateidea', strip(i, { visited: true, visitedOn: todayIso() })); if (!r) return; SHEET_LIVE = null; openSheet(rateSheet(r, true)); };
function rateSheet(i, fresh) {
  const mine = (i.ratings || {})[ME.id];
  return `<div style="text-align:center">${fresh ? '<p style="font-size:40px;margin:6px 0">🍽️</p>' : ''}<h2>${esc(i.title)}</h2><p class="dim">Would you go back?</p></div>
  <div class="btns">${Object.entries(RATE).map(([k, [em, nm]]) => `<button type="button" class="btn ${mine === k ? '' : 'ghost'}" data-act="rRate" data-arg="${esc(i.id)}|${k}">${em} ${nm}</button>`).join('')}</div>
  ${PARTNER ? `<p class="dim small" style="text-align:center">${esc(PARTNER.name)}: ${(i.ratings || {})[PARTNER.id] ? esc(RATE[i.ratings[PARTNER.id]].join(' ')) : 'hasn’t said yet'}</p>` : ''}
  <button type="button" class="btn ghost" data-act="memoryNew" data-arg='${esc(JSON.stringify({ title: i.title, date: i.visitedOn || todayIso(), location: i.location, category: 'date' }))}'>${ico('images')} Save it as a memory</button>
  <button type="button" class="btn ghost" style="margin-top:10px" data-act="openRestaurants">Done</button>`;
}
ACT.rRate = async el => { const [id, v] = el.dataset.arg.split('|'); try { await api('idea-rate', { id, value: v }); await loadData(['dateidea']); openSheet(rateSheet(D.dateidea.find(x => x.id === id))); } catch (x) { toast(x.message); } };
ACT.rRateOpen = el => { SHEET_LIVE = null; openSheet(rateSheet(D.dateidea.find(x => x.id === el.dataset.arg))); };
ACT.rUnvisit = async el => { const i = D.dateidea.find(x => x.id === el.dataset.arg); if (await save('dateidea', strip(i, { visited: false }))) { toast('Moved back to “want to try”'); if (SHEET_LIVE) SHEET_LIVE(); } };

// ---------- Phase 5: notifications, status, search, history, weekly planning, Weave Assist ----------
let UNREAD = 0, INBOX = null;
const setBadge = n => { UNREAD = n; const b = $('#bellN'); if (b) { b.textContent = n > 9 ? '9+' : String(n); b.hidden = !n; } try { if (navigator.setAppBadge) n ? navigator.setAppBadge(n) : navigator.clearAppBadge(); } catch {} };
const bell = () => `<button type="button" class="iconbtn" style="position:relative" data-act="openInbox" aria-label="Notifications">${ico('bell')}<span id="bellN" class="badge" ${UNREAD ? '' : 'hidden'}>${UNREAD > 9 ? '9+' : UNREAD}</span></button>`;
const topTools = () => `<span class="row" style="gap:6px"><button type="button" class="iconbtn" data-act="openSearch" aria-label="Search">${ico('search')}</button>${bell()}${VIEW === 'home' ? '<button class="iconbtn" data-act="editDashboard" aria-label="Edit dashboard" title="Edit dashboard">' + ico('palette') + '</button>' : ''}</span>`;
const CAT_ICO = { schedule: 'briefcase', events: 'calendar', meals: 'utensils', chores: 'check', pantry: 'box', together: 'heart', occasions: 'gift', pets: 'paw', vehicles: 'car', travel: 'plane', late: 'timer', digest: 'sparkles', weekly: 'calendar', ideas: 'sparkles' };
let INF = '';
async function loadInbox() { INBOX = await api('inbox'); setBadge(INBOX.unread); return INBOX; }
function inboxSheet() {
  const b = INBOX, list = b.items.filter(i => !INF || i.cat === INF), cats = [...new Set(b.items.map(i => i.cat))];
  const ago = t => { const m = Math.round((Date.now() - t) / 60000); return m < 1 ? 'now' : m < 60 ? `${m}m` : m < 1440 ? `${Math.round(m / 60)}h` : `${Math.round(m / 1440)}d`; };
  return `<div class="spread"><h2 style="margin:0">Notifications</h2><span class="row" style="gap:6px">${b.unread ? '<button type="button" class="tag" data-act="inboxAll">Mark all read</button>' : ''}${b.items.length ? '<button type="button" class="tag" data-act="inboxClearAll">Clear all</button>' : ''}</span></div>
  ${Refine.summary(list)}${b.items.length ? '<p class="dim tiny" style="margin:8px 2px 0">Swipe a notification left or right to clear it.</p>' : ''}
  ${cats.length > 1 ? `<div class="chips" style="margin:12px 0"><button type="button" class="chip ${!INF ? 'on' : ''}" data-act="inboxCat" data-arg="">All</button>${cats.map(c => `<button type="button" class="chip ${INF === c ? 'on' : ''}" data-act="inboxCat" data-arg="${esc(c)}">${esc(b.cats[c] || c)}</button>`).join('')}</div>` : ''}
  <div class="glass card list" style="padding:2px 12px;margin-top:10px">${list.sort((a,b)=>Refine.rank(a)-Refine.rank(b)).map((i,n) => Refine.group(i,list[n-1])+`<div class="li" data-swipe="${i.id}" style="align-items:flex-start;gap:10px;touch-action:pan-y;${i.read ? 'opacity:.65' : ''}"><span style="margin-top:2px">${ico(CAT_ICO[i.cat] || 'sparkles')}</span><button type="button" class="grow" style="text-align:left" data-act="inboxOpen" data-arg="${i.id}"><span style="display:block;font-weight:${i.read ? 500 : 700}">${esc(i.title)}</span>${i.body ? `<span class="dim small" style="display:block">${esc(i.body)}</span>` : ''}<span class="dim tiny">${ago(i.at) === 'now' ? 'just now' : ago(i.at) + ' ago'}</span></button><button type="button" class="tag" data-act="inboxSnooze" data-arg="${i.id}" aria-label="Snooze">Later</button></div>${noticeButtons(i)}`).join('') || '<div class="li dim small">You’re all caught up.</div>'}</div>
  <div class="btns"><button type="button" class="btn ghost" data-act="openNotifySettings">Notification settings</button></div>`;
}
ACT.openInbox = async () => { SHEET_LIVE = null; INF = ''; openSheet('<h2>Notifications</h2><p class="dim">Loading…</p>'); try { await loadInbox(); openSheet(inboxSheet()); } catch (x) { toast(x.message); } };
ACT.inboxClearAll = async () => { if (!confirm('Clear all notifications?')) return; try { await api('inbox-act', { clearAll: true }); await loadInbox(); setBadge(0); openSheet(inboxSheet()); toast('Cleared'); } catch (x) { toast(x.message); } };
// swipe a notification sideways to clear it
async function inboxClear(id, row) {
  row.style.transition = 'transform .2s ease, opacity .2s ease'; row.style.opacity = '0';
  const i = INBOX.items.find(x => x.id === id); if (i && !i.read) setBadge(Math.max(0, UNREAD - 1));
  INBOX.items = INBOX.items.filter(x => x.id !== id); INBOX.unread = INBOX.items.filter(x => !x.read).length;
  try { await api('inbox-act', { id, remove: true }); } catch (x) { toast(x.message); await loadInbox(); }
  setTimeout(() => openSheet(inboxSheet()), 200);
}
(() => {
  let sw = null, swiped = 0;
  document.addEventListener('pointerdown', e => { const row = e.target.closest && e.target.closest('[data-swipe]'); if (!row || e.target.closest('[data-act="inboxSnooze"]')) return; sw = { row, x: e.clientX, y: e.clientY, dx: 0, on: false, id: Number(row.dataset.swipe), op: row.style.opacity }; });
  document.addEventListener('pointermove', e => { if (!sw) return; const dx = e.clientX - sw.x, dy = e.clientY - sw.y;
    if (!sw.on) { if (Math.abs(dy) > 12 && Math.abs(dy) > Math.abs(dx)) { sw = null; return; } if (Math.abs(dx) > 12) sw.on = true; else return; }
    sw.dx = dx; sw.row.style.transition = 'none'; sw.row.style.transform = `translateX(${dx}px)`; sw.row.style.opacity = String(Math.max(0.25, 1 - Math.abs(dx) / sw.row.offsetWidth)); });
  const end = () => { if (!sw) return; const s = sw; sw = null; if (!s.on) return; swiped = Date.now();
    if (Math.abs(s.dx) > s.row.offsetWidth * 0.33) { s.row.style.transition = 'transform .2s ease'; s.row.style.transform = `translateX(${s.dx > 0 ? '' : '-'}110%)`; inboxClear(s.id, s.row); }
    else { s.row.style.transition = 'transform .2s ease, opacity .2s ease'; s.row.style.transform = ''; s.row.style.opacity = s.op; } };
  document.addEventListener('pointerup', end); document.addEventListener('pointercancel', end);
  document.addEventListener('click', e => { if (Date.now() - swiped < 400 && e.target.closest && e.target.closest('[data-swipe]')) { e.stopPropagation(); e.preventDefault(); } }, true);
})();
ACT.inboxCat = el => { INF = el.dataset.arg; openSheet(inboxSheet()); };
ACT.inboxAll = async () => { await api('inbox-act', { all: true }).catch(() => {}); await loadInbox(); openSheet(inboxSheet()); };
ACT.inboxSnooze = el => openSheet(`<h2>Remind me</h2><div class="list glass card" style="padding:2px 12px">${[['In 15 minutes',900000],['In 30 minutes',1800000],['In 1 hour', 3600000], ['In 3 hours', 3 * 3600000], ['Tonight (7 PM)', 'tonight'], ['Tomorrow morning', 'tomorrow']].map(([n, v]) => `<button type="button" class="li" style="width:100%;text-align:left" data-act="inboxSnoozeGo" data-arg="${el.dataset.arg}|${v}">${n}</button>`).join('')}</div><button type="button" class="btn ghost" data-act="openInbox">Back</button>`);
ACT.inboxSnoozeGo = async el => { const [id, v] = el.dataset.arg.split('|'); const d = new Date(); let t; if (v === 'tonight') { d.setHours(19, 0, 0, 0); t = d < new Date() ? Date.now() + 3600000 : +d; } else if (v === 'tomorrow') { d.setDate(d.getDate() + 1); d.setHours(8, 0, 0, 0); t = +d; } else t = Date.now() + Number(v); try { await api('inbox-act', { id: Number(id), snooze: t }); } catch(x) { return toast(x.message); } toast('Snoozed'); ACT.openInbox(); };
async function openFromInbox(i) {
  api('inbox-act', { id: i.id }).catch(() => {}); setBadge(Math.max(0, UNREAD - (i.read ? 0 : 1)));
  closeSheet(); if (!i.act) return;
  if (i.act === 'go') return show(i.arg || 'home');
  const f = ACT[i.act]; if (f) { if (['eventOpen'].includes(i.act)) await loadData(['event']); f({ dataset: { arg: i.arg }, value: '' }); }
}
ACT.inboxOpen = el => { const i = INBOX.items.find(x => x.id === Number(el.dataset.arg)); if (i) openFromInbox(i); };
// tapping a phone notification opens DayWeaver at #n=<id>
// Actions are selected from the signed-in user's inbox. A push URL only opens the
// action sheet; it never changes a shared item without a tap in the app.
function noticeButtons(i, preferred='') {
  if(!i.choices?.length)return '';
  const choices=[...i.choices].sort(([a],[b])=>Number(b===preferred)-Number(a===preferred));
  return `<div class="dw-notice">${choices.map(([key,title])=>`<button type="button" class="chip" data-act="noticeChoice" data-arg="${i.id}|${esc(key)}">${esc(title)}</button>`).join('')}</div>`;
}
function noticeDetails(i,preferred){
  SHEET_LIVE=null;
  openSheet(`<h2>${esc(i.title)}</h2><p>${esc(i.body)}</p>${noticeButtons(i,preferred)}
    <button class="btn ghost" data-act="inboxOpen" data-arg="${i.id}">Open details</button>`);
}
ACT.requestGrocery=async el=>{
  const item=$('#gN').value.trim();
  if(!item)return toast('Type a grocery item first');
  el.disabled=true;
  try{
    await api('inbox-act',{requestItem:item});
    if(el.isConnected)$('#gN').value='';
    toast('Request sent');
  }catch(e){toast(e.message);}finally{el.disabled=false;}
};
ACT.noticeChoice=async el=>{
  const [id,key]=el.dataset.arg.split('|'), i=INBOX?.items.find(n=>n.id===Number(id));
  if(!i?.choices?.some(([a])=>a===key))return toast('Refresh your notifications');
  if(key==='delay'||key==='snooze')return ACT.inboxSnooze({dataset:{arg:id}});
  if(key==='suggest'){
    const event=D.event.find(e=>e.id===i.arg);
    return openSheet(`<h2>Suggest another time</h2><p class="dim">${esc(i.body)} · Your partner can update the shared event.</p>
      <div class="field"><label for="replyDate">Date</label><input id="replyDate" type="date" value="${esc(event?.date||todayIso())}" min="${todayIso()}"></div>
      <div class="field"><label for="replyTime">Time</label><input id="replyTime" type="time" value="${esc(event?.start||'18:00')}"></div>
      <button class="btn" data-act="sendSuggestion" data-arg="${id}">Send suggestion</button>`);
  }
  if(key==='adjust')return ACT.mealSlot({dataset:{arg:todayIso()+'|dinner'}});
  el.disabled=true;
  try{
    let reply, after, success='Done';
    if(key==='complete'){
      await loadData(['task']);
      const task=D.task.find(t=>t.id===i.arg);
      if(!task || task.done || task.due>todayIso())return toast('That chore is no longer due');
      const r=await api('task-done',{id:i.arg});
      if(r.queued)return toast('Chore will sync when online');
      await loadData(['task']);
      DWLook.finish(); success='Chore completed';
    }else if(key==='cook'){
      await loadData(['meal','recipe']);
      const meal=D.meal.find(m=>m.id===i.arg);
      if(!meal || meal.date!==todayIso() || meal.slot!=='dinner')return toast('This dinner is no longer planned for today');
      const r=D.recipe.find(x=>x.id===meal.recipeId);
      after=()=>r?.steps?.length?ACT.cookStart({dataset:{arg:r.id}}):
        openSheet(`<h2>${esc(meal.name)}</h2><p>Cooking started at ${esc(clock(Date.now()))}</p><p class="dim">${esc(meal.notes||'No recipe steps attached.')}</p><button class="btn" data-act="openMeals">Meal plan</button>`);
    }else if(key==='add'){
      await loadData(['meal','recipe','gitem','inv']);
      if(i.request){
        const p=parseIng(i.arg);
        if(!D.gitem.some(g=>!g.done && g.name.toLowerCase()===p.name.toLowerCase())){
          const r=await save('gitem',{name:p.name,qty:p.qty,unit:p.unit,category:guessCat(p.name)});
          if(!r)return; if(r.pending)return toast('Queued offline. Reply when connected.');
        }
        reply='add';
      }else{
        const meal=D.meal.find(m=>m.id===i.arg),recipe=D.recipe.find(r=>r.id===meal?.recipeId);
        if(!recipe)return toast('This recipe is no longer linked');
        const have=[...D.inv.filter(x=>x.qty>0),...D.gitem.filter(x=>!x.done)].map(x=>x.name.toLowerCase());
        const missing=recipe.ingredients.filter(g=>!have.some(h=>h.includes(g.name.toLowerCase())||g.name.toLowerCase().includes(h)));
        if(missing.length && !(await addIngredients([{recipe:{...recipe,ingredients:missing},ref:meal.id}])))return;
      }
      after=()=>ACT.openGroceries();
    }else if(key==='have'&&!i.request)success='Reminder dismissed';
    else {reply=key;success='Reply sent';}
    await api('inbox-act',{id:i.id,reply});
    if(!i.read)setBadge(Math.max(0,UNREAD-1));
    i.read=1;i.choices=[];
    closeSheet();refresh();
    if(after)after();else toast(success);
  }catch(x){toast(x.message);}finally{el.disabled=false;}
};
ACT.sendSuggestion=async el=>{
  const date=$('#replyDate').value,time=$('#replyTime').value;
  if(!date||!time||date<todayIso())return toast('Choose a date and time');
  el.disabled=true;
  try{
    await api('inbox-act',{id:Number(el.dataset.arg),reply:'suggest',date,time});
    closeSheet();toast('Suggestion sent');await loadInbox();
  }catch(x){toast(x.message);}finally{el.disabled=false;}
};

async function openNotifHash() {
  const m=location.hash.match(/^#n=(\d+)(?:&choice=([a-z]+))?$/);
  if(!m || !ME || document.body.classList.contains('gated'))return;
  history.replaceState(null,'',location.pathname);
  try {
    await loadInbox();
    const i=INBOX.items.find(x=>x.id===Number(m[1]));
    if(!i)return ACT.openInbox();
    if(i.choices?.length)return noticeDetails(i,m[2]);
    await openFromInbox(i);
  }catch(e){toast(e.message);}
}
if (navigator.serviceWorker) navigator.serviceWorker.addEventListener('message', e => { if (e.data && e.data.open) { location.hash = new URL(e.data.open, location.href).hash; openNotifHash(); } });
window.addEventListener('hashchange', openNotifHash);

// ---------- notification settings ----------
const b64uToBytes = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - s.length % 4) % 4)), c => c.charCodeAt(0));
async function deviceSub() { try { const r = await navigator.serviceWorker.getRegistration('/dayweave/'); return r && await r.pushManager.getSubscription(); } catch { return null; } }
async function checkPhone(sub) {
  const owner=ME;
  try {
    const s=sub || await deviceSub();
    if(!s||!owner||owner!==ME)return;
    const result=await api('push',{sub:s.toJSON(),refresh:true});
    if(owner!==ME)return;
    if(!result.registered && !sub)toast('Reconnect phone alerts in Notification settings');
    return result.registered;
  }catch{return undefined}
}
async function notifySheet() {
  const b = await loadInbox(), n = b.notify, sub = await deviceSub(), canPush = 'PushManager' in window && 'serviceWorker' in navigator && 'Notification' in window;
  const registered=sub?await checkPhone(sub):false;
  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone, iOS = /iPhone|iPad/.test(navigator.userAgent);
  const tog = (key, on, label, sub2 = '') => `<label class="row" style="padding:9px 0"><input type="checkbox" data-nset="${esc(key)}" ${on ? 'checked' : ''} style="width:22px;height:22px"><span class="grow">${esc(label)}${sub2 ? `<span class="dim tiny" style="display:block">${esc(sub2)}</span>` : ''}</span></label>`;
  return `<h2>Notifications</h2>${Refine.tonesLink()}<p class="dim small">Push devices · ${Number(b.devices||0)} connected · ${esc(typeof Notification==='undefined'?'Unavailable here':Notification.permission==='granted'?'Permission granted':Notification.permission==='denied'?'Permission denied':'Permission pending')}</p>
  <p class="small dim">On supported phones, expand an alert to complete a task, snooze for 15 minutes, acknowledge a delay or accept a date. Private previews hide buttons. If a change needs review, tap the alert to open DayWeaver.</p>
  <button type="button" class="btn ghost" data-act="dwHealth">Notification health</button>
  <div class="glass card"><h3>${ico('bell')}This phone</h3>
    ${!canPush ? `<p class="small">${iOS && !standalone ? 'On iPhone, add DayWeaver to your Home Screen first (Us → Settings → Add to Home Screen), then open it from there to turn on notifications.' : 'This browser can’t show notifications. Everything still shows up in the bell.'}</p>`
      : sub ? `<p class="small" style="margin:6px 0">${registered===true?'This phone is connected.':registered===false?'This phone needs to reconnect. Tap Send a test to register it again.':'Could not verify this phone. Try Send a test.'} A test goes only to this phone, even during quiet hours.</p>${/Android/.test(navigator.userAgent) ? '<p class="dim tiny" style="margin:0 0 8px">Android tip: if alerts arrive late, press and hold the DayWeaver icon → <b>App info</b> → <b>Battery</b> → <b>Unrestricted</b>.</p>' : ''}<div class="btns"><button type="button" class="btn ghost" data-act="pushTest">Send a test</button><button type="button" class="btn ghost" data-act="pushOff">Turn off</button></div>`
      : `<p class="small" style="margin:6px 0">${Notification.permission === 'denied' ? `Notifications are blocked for DayWeaver on this phone. ${iOS ? 'Open the <b>Settings</b> app → <b>Notifications</b> → <b>DayWeaver</b> → turn on <b>Allow Notifications</b>, then come back here.' : 'Press and hold the DayWeaver icon → <b>App info</b> → <b>Notifications</b> → on. (In Chrome without the app: ⋮ → <b>Settings</b> → <b>Site settings</b> → <b>Notifications</b> → allow this site.)'}` : 'Get reminders on this phone even when DayWeaver is closed. Each phone turns this on for itself.'}</p>${Notification.permission === 'denied' ? '' : '<button type="button" class="btn" data-act="pushOn">Turn on notifications</button>'}`}</div>
  <div class="glass card"><h3>Tomorrow briefing</h3>
  ${tog('briefOn',!!n.briefing,'Send an evening summary','Both schedules, dinner notes, plans and responsibilities. Enable the digest category below.')}
  <input type="time" aria-label="Briefing time" id="briefAt" value="${esc(n.briefing||'19:00')}"></div>
  <div class="glass card"><h3>${ico('sparkles')}Daily digest</h3><div class="row" style="gap:10px;margin-top:8px"><label class="row grow"><input type="checkbox" data-nset="digestOn" ${n.digest ? 'checked' : ''} style="width:22px;height:22px"><span>A summary of my day at</span></label><input type="time" id="nDigest" value="${esc(n.digest || '07:30')}" style="width:120px" aria-label="Digest time"></div></div>
  <div class="glass card"><label for="nDinner">Dinner reminder time</label><input type="time" id="nDinner" value="${esc(n.dinnerTime || '17:00')}"><p class="dim small">Enable “Remind me to start a planned dinner” below. Reminders can take a few minutes.</p></div>
  <div class="glass card"><h3>${ico('lock')}Quiet hours</h3><label class="row" style="gap:10px;margin-top:8px"><input type="checkbox" data-nset="quietOn" ${n.quiet.on ? 'checked' : ''} style="width:22px;height:22px"><span>Hold notifications from</span></label><div style="display:grid;grid-template-columns:minmax(0,1fr) auto minmax(0,1fr);gap:8px;align-items:center;margin-top:8px"><input type="time" id="nQf" value="${esc(n.quiet.from)}" aria-label="Quiet hours start"><span class="dim">to</span><input type="time" id="nQt" value="${esc(n.quiet.to)}" aria-label="Quiet hours end"></div><p class="dim tiny" style="margin:6px 0 0">They still land in the bell. Running-late alerts always come through.</p>
    <label class="row" style="padding:9px 0 0"><input type="checkbox" data-nset="private" ${n.preview === 'private' ? 'checked' : ''} style="width:22px;height:22px"><span class="grow">Hide details on the lock screen<span class="dim tiny" style="display:block">Shows only “You have something new.”</span></span></label></div>
  <div class="glass card"><h3>${ico('check')}What to remind me about</h3>${Object.entries(b.rules).map(([k, r]) => tog('rule:' + k, k in n.rules ? n.rules[k] : r.on, r.label)).join('')}</div>
  <div class="glass card"><h3>${ico('list')}Categories</h3>${Object.entries(b.cats).map(([k, nm]) => tog('cat:' + k, n.cats[k] !== false, nm)).join('')}</div>
  <button type="button" class="btn" data-act="notifySave">Save</button><button type="button" class="btn ghost" style="margin-top:10px" data-act="autoLog">Automation history</button>`;
}
ACT.openNotifySettings = async () => { SHEET_LIVE = null; openSheet('<h2>Notifications</h2><p class="dim">Loading…</p>'); openSheet(await notifySheet()); };
ACT.notifySave = async () => {
  const v = k => { const e = document.querySelector(`[data-nset="${k}"]`); return e ? e.checked : false; };
  const notify = { briefing:v('briefOn')?$('#briefAt').value:'', dinnerTime: $('#nDinner').value, rules: {}, cats: {}, digest: v('digestOn') ? $('#nDigest').value : '', quiet: { on: v('quietOn'), from: $('#nQf').value, to: $('#nQt').value }, preview: v('private') ? 'private' : 'full' };
  document.querySelectorAll('[data-nset^="rule:"]').forEach(e => { notify.rules[e.dataset.nset.slice(5)] = e.checked; });
  document.querySelectorAll('[data-nset^="cat:"]').forEach(e => { notify.cats[e.dataset.nset.slice(4)] = e.checked; });
  try { const r = await api('profile', { notify }); ME.prefs = r.prefs; INBOX = null; toast('Saved'); closeSheet(); } catch (x) { toast(x.message); }
};
ACT.pushOn = async () => {
  try {
    if ((await Notification.requestPermission()) !== 'granted') return toast('Notifications weren’t allowed.');
    const reg = await navigator.serviceWorker.register('/dayweave/sw.js', { scope: '/dayweave/' }); await navigator.serviceWorker.ready;
    const key = (INBOX || await loadInbox()).key; if (!key) return toast('Notifications aren’t set up on the server yet.');
    const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64uToBytes(key) });
    await api('push', { sub: sub.toJSON(), test: true }); toast('Notifications are on'); openSheet(await notifySheet());
  } catch (x) { toast(x.message || 'Couldn’t turn notifications on.'); }
};
ACT.pushTest = async () => { const s = await deviceSub(); if (!s) return toast('Turn notifications on for this phone first'); try { await api('push', { sub: s.toJSON(), test: true }); toast('Push service accepted the test. Check this phone.');if($('#sheet.on [data-act=pushTest]'))openSheet(await notifySheet()); } catch (x) { toast(x.message); } };
ACT.pushOff = async () => { const s = await deviceSub(); if (s) { await api('push', { off: true, endpoint: s.endpoint }).catch(() => {}); await s.unsubscribe().catch(() => {}); } toast('Turned off on this phone'); openSheet(await notifySheet()); };
ACT.autoLog = async () => { try { const r = await api('automations'); openSheet(`<h2>Automation history</h2><p class="dim small" style="margin:-6px 0 12px">Reminders and suggestions DayWeaver sent you in the last 60 days.</p><div class="glass card list" style="padding:2px 12px">${r.log.map(l => `<div class="li small"><span class="grow">${esc(l.result)}<span class="dim tiny" style="display:block">${esc(l.rule)} · ${esc(new Date(l.at).toLocaleString())}</span></span></div>`).join('') || '<div class="li dim small">Nothing yet.</div>'}</div><button type="button" class="btn ghost" data-act="openNotifySettings">Back</button>`); } catch (x) { toast(x.message); } };

// ---------- calendar subscription ----------
async function calSubSheet() {
  const on = (await api('ics-status')).on;
  return `<h2>${ico('calendar')} Calendar subscription</h2><p class="small">See your shifts, both of your events (${PARTNER ? esc(PARTNER.name) + '’s' : 'your partner’s'} private ones as “busy”) and trips in Apple, Google or Samsung Calendar. Surprises are never included.</p>
  ${on ? '<p class="small">A link is active. Making a new one turns the old one off.</p>' : ''}<div id="icsBox"></div>
  <button type="button" class="btn" data-act="icsNew">${on ? 'Make a new link' : 'Make my calendar link'}</button>${on ? '<button type="button" class="btn ghost" style="margin-top:10px" data-act="icsOff">Turn the link off</button>' : ''}
  <p class="dim tiny" style="margin-top:10px">Anyone with the link can see what’s in it, so keep it to yourself. It updates about every hour.</p>`;
}
ACT.openCalSub = async () => { SHEET_LIVE = null; openSheet(await calSubSheet()); };
ACT.icsNew = async () => { try { const r = await api('ics-token', {}); const url = location.origin + r.path; $('#icsBox').innerHTML = `<div class="glass card"><input id="icsUrl" readonly value="${esc(url)}" aria-label="Calendar link"><div class="btns"><button type="button" class="btn" data-act="icsCopy">Copy link</button><a class="btn ghost" href="${esc(url.replace(/^https:/, 'webcal:'))}">Add to calendar</a></div><p class="dim tiny" style="margin:6px 0 0">Google Calendar: Settings → Add calendar → From URL, and paste it.</p></div>`; } catch (x) { toast(x.message); } };
ACT.icsCopy = async () => { try { await navigator.clipboard.writeText($('#icsUrl').value); toast('Copied'); } catch { $('#icsUrl').select(); } };
ACT.icsOff = async () => { await api('ics-token', { off: true }).catch(() => {}); toast('Turned off'); ACT.openCalSub(); };

// ---------- right now: running late and status ----------
const STATES = { free: ['🟢', 'Free'], busy: ['🔴', 'Busy'], work: ['💼', 'At work'], driving: ['🚗', 'Driving'], out: ['🛍️', 'Out'], sleep: ['😴', 'Sleeping'], home: ['🏠', 'Home safe'], custom: ['💬', ''] };
const activeLate = uid => D.late.filter(l => l.owner === uid && !l.cancelled && l.until > Date.now()).sort((a, b) => b.updated - a.updated)[0];
const activeStatus = uid => D.status.filter(s => s.owner === uid && (!s.until || s.until > Date.now())).sort((a, b) => b.updated - a.updated)[0];
function nowCard() {
  const row = p => { const l = activeLate(p.id), s = activeStatus(p.id), st = s && STATES[s.state], md = moodOf(p.id);
    return `<div class="row" style="padding:7px 0"><span class="dot" style="background:${esc(p.color)}"></span><span class="grow">${esc(p.name)}${p.me ? ' <span class="dim small">(you)</span>' : ''}${l ? `<span class="small" style="display:block;color:var(--warn);font-weight:700">⏱ Running ${l.minutes} min late${l.arrive ? ` · here ~${esc(tfmt(tmin(l.arrive)))}` : ''}</span>${l.message ? `<span class="dim tiny" style="display:block">“${esc(l.message)}”</span>` : ''}` : ''}</span><span class="small">${md ? `<span title="${esc(MOODS[md.weather][1])}" aria-label="Today: ${esc(MOODS[md.weather][1])}">${MOODS[md.weather][0]}</span> ` : ''}${st ? `${st[0]} ${esc(s.text || st[1])}` : (md ? '' : '<span class="dim">—</span>')}</span></div>`; };
  return `${moodCareCard()}<section class="glass card" aria-labelledby="hNow"><div class="spread"><h3 id="hNow">${ico('users')}Right now</h3></div>${people().map(row).join('')}${moodPicker()}${Moments.energy()}
  ${shiftEndedToday() && !(activeStatus(ME.id) && activeStatus(ME.id).state === 'home') ? '<button type="button" class="btn" style="margin-top:8px" data-act="homeSafe">🏠 I made it home</button>' : ''}
  ${PARTNER ? `<button type="button" class="btn ghost" style="margin-top:8px" data-act="pulse" aria-label="Send ${esc(PARTNER.name)} a pulse: thinking of you">💜 Pulse — thinking of you</button>` : ''}
  <div class="btns" style="margin-top:6px"><button type="button" class="btn ghost" data-act="lateOpen">${activeLate(ME.id) ? 'Update “running late”' : '⏱ Running late'}</button><button type="button" class="btn ghost" data-act="statusOpen">Set my status</button></div></section>`;
}
function lateSheet() {
  const l = activeLate(ME.id), now = new Date(), base = now.getHours() * 60 + now.getMinutes();
  return `<h2>⏱ Running late</h2><p class="dim small" style="margin:-6px 0 12px">${PARTNER ? esc(PARTNER.name) + ' gets a notification.' : 'Your partner gets a notification.'} No location is shared.</p>
  <div class="chips" style="margin-bottom:12px">${[5, 10, 15, 30, 60].map(m => `<button type="button" class="chip ${l && l.minutes === m ? 'on' : ''}" data-act="lateMin" data-arg="${m}">${m} min</button>`).join('')}</div>
  <form data-act="lateSend">${grid2(`<div class="field"><label for="ltM">Minutes late</label><input id="ltM" inputmode="numeric" value="${esc(l ? l.minutes : 15)}" data-act="lateCalc"></div><div class="field"><label for="ltA">Arriving around</label><input id="ltA" type="time" value="${esc(l ? l.arrive : `${String(Math.floor((base + 15) / 60) % 24).padStart(2, '0')}:${String((base + 15) % 60).padStart(2, '0')}`)}"></div>`)}
  <div class="field"><label for="ltT">Message (optional)</label><input id="ltT" maxlength="140" value="${esc(l ? l.message : '')}" placeholder="e.g. Stuck in traffic"></div>
  <div class="field"><label for="ltX">Clear it after</label><select id="ltX"><option value="60">An hour after I arrive</option><option value="15">15 minutes after</option><option value="180">3 hours after</option></select></div>
  <button class="btn">${l ? 'Update' : 'Let them know'}</button></form>${l ? `<button type="button" class="btn ghost" style="margin-top:10px" data-act="lateCancel">I’m back on time — cancel it</button>` : ''}`;
}
ACT.lateOpen = () => { SHEET_LIVE = null; openSheet(lateSheet()); };
ACT.lateMin = el => { $('#ltM').value = el.dataset.arg; ACT.lateCalc($('#ltM')); document.querySelectorAll('[data-act="lateMin"]').forEach(c => c.classList.toggle('on', c === el)); };
ACT.lateCalc = el => { const m = Number(el.value) || 0, n = new Date(), t = n.getHours() * 60 + n.getMinutes() + m; $('#ltA').value = `${String(Math.floor(t / 60) % 24).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`; };
ACT.lateSend = async (el, e) => {
  e.preventDefault(); const l = activeLate(ME.id), minutes = Number($('#ltM').value), arrive = $('#ltA').value; if (!(minutes > 0)) return toast('How many minutes?');
  const n = new Date(), [h, m] = arrive.split(':').map(Number); let at = new Date(n); at.setHours(h, m, 0, 0); if (at < n - 3600000) at = new Date(+at + 864e5);
  const item = { minutes, arrive, message: $('#ltT').value, until: +at + Number($('#ltX').value) * 60000 }; if (l) Object.assign(item, { id: l.id, version: l.version });
  if (await save('late', item)) { closeSheet(); refresh(); toast(`${PARTNER ? PARTNER.name : 'Your partner'} knows`); }
};
ACT.lateCancel = async () => { const l = activeLate(ME.id); if (l && await save('late', { id: l.id, version: l.version, minutes: l.minutes, arrive: l.arrive, message: l.message, until: Date.now() + 600000, cancelled: true })) { closeSheet(); refresh(); toast('Cancelled'); } };
ACT.statusOpen = () => { SHEET_LIVE = null; const s = activeStatus(ME.id); openSheet(`<h2>My status</h2><div class="list glass card" style="padding:2px 12px">${Object.entries(STATES).filter(([k]) => k !== 'custom').map(([k, [em, nm]]) => `<button type="button" class="li" style="width:100%;text-align:left" data-act="statusSet" data-arg="${k}">${em} <span class="grow">${nm}</span>${s && s.state === k ? '✓' : ''}</button>`).join('')}</div>
  <form data-act="statusCustom" class="row" style="gap:8px"><input id="stT" maxlength="60" placeholder="Or say something…" class="grow" aria-label="Custom status" value="${esc(s && s.state === 'custom' ? s.text : '')}"><button class="btn" style="width:auto;padding:12px 16px">Set</button></form>
  <div class="field" style="margin-top:10px"><label for="stU">Clear it</label><select id="stU"><option value="0">When I change it</option><option value="3600000">In 1 hour</option><option value="14400000">In 4 hours</option><option value="tonight">At midnight</option></select></div>
  ${s ? '<button type="button" class="btn ghost" data-act="statusClear">Clear my status</button>' : ''}`); };
const stUntil = () => { const v = $('#stU').value; if (v === 'tonight') { const d = new Date(); d.setHours(23, 59, 0, 0); return +d; } return Number(v) ? Date.now() + Number(v) : 0; };
async function setStatus(state, text) { const s = D.status.find(x => x.owner === ME.id), item = { state, text, until: stUntil() }; if (s) Object.assign(item, { id: s.id, version: s.version }); if (await save('status', item)) { closeSheet(); refresh(); } }
ACT.statusSet = el => setStatus(el.dataset.arg, '');
ACT.statusCustom = (el, e) => { e.preventDefault(); const t = $('#stT').value.trim(); if (t) setStatus('custom', t); };
ACT.statusClear = async () => { const s = D.status.find(x => x.owner === ME.id); if (s && await save('status', { id: s.id, version: s.version, state: s.state, text: s.text, until: Date.now() + 300000 })) { s.until = Date.now() - 1; closeSheet(); refresh(); } };

// ---------- search ----------
const RECENT_KEY = 'dw-recent-searches';
const recent = () => { try { return JSON.parse(localStorage.getItem(RECENT_KEY) || '[]'); } catch { return []; } };
const KIND_NAME = { inbound: 'To review', qa: 'Daily question', qpool: 'Question pool', surprise: 'Surprise', shift: 'Work', event: 'Calendar', meal: 'Meals', recipe: 'Recipes', idea: 'Meal ideas', gitem: 'Groceries', task: 'Chores', routine: 'Routines', inv: 'Pantry', note: 'Notes', pet: 'Pets', vehicle: 'Garage', dateidea: 'Date ideas', memory: 'Memories', album: 'Albums', bucket: 'Bucket list', wish: 'Wishlist', countdown: 'Countdowns', travel: 'Trips' };
const OPEN_BY = { qa: 'openQA', qpool: 'qaPool', surprise: 'surpriseOpen', shift: 'dayOpen', event: 'eventOpen', meal: 'dayOpen', recipe: 'recipeOpen', idea: 'openMeals', gitem: 'openGroceries', task: 'taskOpen', routine: 'routineOpen', inv: 'invOpen', note: 'noteOpen', pet: 'petOpen', vehicle: 'vehOpen', dateidea: 'ideaOpen', memory: 'memoryOpen', album: 'albumOpen', bucket: 'bucketEdit', wish: 'wishEdit', countdown: 'countdownEdit', travel: 'tripOpen' };
let SR = { q: '', results: null, t: 0 };
function searchSheet() {
  const groups = {}; for (const r of SR.results || []) (groups[r.kind] = groups[r.kind] || []).push(r);
  return `<h2>Search</h2><input id="srQ" type="search" placeholder="Search everything" value="${esc(SR.q)}" data-act="srType" aria-label="Search" autocomplete="off">
  <div id="srBody" style="margin-top:12px">${Refine.directory(SR.q)}${SR.results == null ? (recent().length ? `<p class="dim tiny" style="margin:0 2px 6px">Recent</p><div class="chips">${recent().map(q => `<button type="button" class="chip" data-act="srRecent" data-arg="${esc(q)}">${esc(q)}</button>`).join('')}<button type="button" class="chip" data-act="srClear">Clear</button></div>` : '<p class="dim small">Shifts, meals, recipes, chores, notes, memories, trips, restaurants…</p>')
    : Object.keys(groups).length ? Object.entries(groups).map(([k, l]) => `<p class="small" style="margin:12px 2px 4px;color:var(--accent);font-weight:700">${esc(KIND_NAME[k] || k)}</p><div class="glass card list" style="padding:2px 12px">${l.map(r => `<button type="button" class="li" style="width:100%;text-align:left" data-act="srOpen" data-arg="${esc(r.kind)}|${esc(r.id)}|${esc(r.date || '')}">${esc(r.title)}</button>`).join('')}</div>`).join('') : '<p class="dim small">Nothing found.</p>'}</div>`;
}
ACT.openSearch = () => { SHEET_LIVE = null; SR = { q: '', results: null }; openSheet(searchSheet()); setTimeout(() => $('#srQ') && $('#srQ').focus(), 50); };
ACT.srType = el => { SR.q = el.value; clearTimeout(SR.t); SR.t = setTimeout(runSearch, 300); };
async function runSearch() { const q = SR.q.trim(); if (q.length < 2) { SR.results = null; } else { try { SR.results = (await api('search?q=' + encodeURIComponent(q))).results; } catch { SR.results = []; } } const b = $('#srBody'); if (b) { const tmp = document.createElement('div'); tmp.innerHTML = searchSheet(); b.innerHTML = tmp.querySelector('#srBody').innerHTML; } }
ACT.srRecent = el => { SR.q = el.dataset.arg; $('#srQ').value = SR.q; runSearch(); };
ACT.srClear = () => { try { localStorage.removeItem(RECENT_KEY); } catch {} openSheet(searchSheet()); };
ACT.srOpen = async el => {
  const [kind, id, date] = el.dataset.arg.split('|');
  try { const r = [SR.q.trim(), ...recent().filter(x => x.toLowerCase() !== SR.q.trim().toLowerCase())].slice(0, 8); localStorage.setItem(RECENT_KEY, JSON.stringify(r)); } catch {}
  if (date && ['shift', 'event', 'meal'].includes(kind)) await ensureRange(date);
  const f = ACT[OPEN_BY[kind]]; if (f) f({ dataset: { arg: ['shift', 'meal'].includes(kind) ? date : id }, value: '' });
};

// ---------- activity history and recently deleted ----------
let AV = 'history';
async function activitySheet() {
  const r = AV === 'history' ? await api('activity') : await api('deleted');
  const when = t => new Date(t).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
  const verb = { create: 'added', update: 'changed', delete: 'deleted', done: '', restore: 'restored', undo: '' };
  return `<h2>History</h2>${Refine.strip(Refine.chip('dwChanges','Since last visit'),Refine.chip('dwRollback','Roll back imports'))}<div class="seg" style="margin-bottom:12px"><button type="button" class="${AV === 'history' ? 'on' : ''}" data-act="actView" data-arg="history">Recent changes</button><button type="button" class="${AV === 'deleted' ? 'on' : ''}" data-act="actView" data-arg="deleted">Recently deleted</button></div>
  <div class="glass card list" style="padding:2px 12px">${AV === 'history' ? r.items.map(a => `<div class="li" style="align-items:flex-start"><span class="grow"><span style="display:block">${esc(nameOf(a.by) || 'Someone')} ${esc(verb[a.action] ?? a.action)} ${esc(a.summary)}${a.undone ? ' <span class="tag">undone</span>' : ''}</span><span class="dim tiny">${esc(when(a.at))}${a.changedSince ? ' · changed since' : ''}</span></span>${Refine.previous(a)}${a.canUndo ? `<button type="button" class="tag" data-act="actUndo" data-arg="${a.id}">Undo</button>` : ''}</div>`).join('') || '<div class="li dim small">No changes yet.</div>'
    : r.items.map(x => `<div class="li"><span class="grow"><span style="display:block">${esc(x.summary)}</span><span class="dim tiny">Deleted by ${esc(nameOf(x.by) || 'someone')} · ${esc(when(x.deleted))}</span></span>${x.canRestore ? `<button type="button" class="tag" data-act="actRestore" data-arg="${esc(x.id)}">Restore</button>` : ''}</div>`).join('') || '<div class="li dim small">Nothing deleted in the last 30 days.</div>'}</div>
  <p class="dim tiny" style="margin-top:8px">${AV === 'history' ? 'Undo only works if nothing changed it since — it never overwrites a newer edit. Kept 90 days.' : 'Deleted things can be restored for 30 days. Photos are removed right away.'}</p>`;
}
ACT.openActivity = async () => { SHEET_LIVE = null; AV = 'history'; openSheet('<h2>History</h2><p class="dim">Loading…</p>'); openSheet(await activitySheet()); };
ACT.actView = async el => { AV = el.dataset.arg; openSheet(await activitySheet()); };
ACT.actUndo = async el => { try { const r = await api('undo', { id: Number(el.dataset.arg) }); await loadData([r.kind]); refresh(); toast('Undone'); openSheet(await activitySheet()); } catch (x) { toast(x.message); } };
ACT.actRestore = async el => { try { const r = await api('restore', { id: el.dataset.arg }); await loadData([r.kind]); refresh(); toast('Restored'); openSheet(await activitySheet()); } catch (x) { toast(x.message); } };

// ---------- quick access ----------
const QUICK = { dwReview:["calendar","Schedule review"], dwStudio:["palette","Personalize"], dwUpdates:["sparkles","Updates"], openSpots: ['sparkles', 'Places nearby'], openTonight: ['heart', 'Tonight 🎲'], planNew: ['heart', 'Loose plan'], openActivities: ['sparkles', 'Activities'], openGroceries: ['cart', 'Groceries'], openShop: ['cart', 'Shopping'], openMeals: ['utensils', 'Meals'], openRecipes: ['note', 'Recipes'], openChores: ['check', 'Chores'], openRoutines: ['sparkles', 'Routines'], openInv: ['box', 'Pantry'], openNotes: ['note', 'Notes'], openDates: ['heart', 'Date nights'], openRestaurants: ['utensils', 'Restaurants'], openMemories: ['images', 'Memories'], openCountdowns: ['timer', 'Countdowns'], openTrips: ['plane', 'Trips'], openWish: ['gift', 'Wishlist'], openPets: ['paw', 'Pets'], openGarage: ['car', 'Garage'], openSurprise: ['lock', 'Surprise Mode'], openWeave: ['calendar', 'Weekly Weave'], openDraft: ['heart', 'Date Night Draft'], handoffNew: ['note', 'Note for later'], pulse: ['heart', 'Pulse 💜'], eatOpen: ['utensils', 'What should we eat?'], duelOpen: ['utensils', 'Dinner duel'], openLeftovers: ['box', 'Leftovers'], openScan: ['images', 'Fridge scan'], recipeSnap: ['images', 'Recipe snap'], openAssist: ['sparkles', 'Weave Assist'], importShots: ['images', 'Shifts from screenshot'] };
const quickList = () => (ME.prefs.quick && ME.prefs.quick.length ? ME.prefs.quick : ['openGroceries', 'openAssist', 'openWeave', 'openDates']).filter(k => QUICK[k]);
const quickRow = () => `<section id="quickStrip" aria-label="Quick access" style="margin-bottom:12px"><div class="row" style="gap:8px;overflow-x:auto;padding-bottom:4px">${quickList().map(k => `<button type="button" class="chip" style="white-space:nowrap" data-act="${k}">${ico(QUICK[k][0])}${esc(QUICK[k][1])}</button>`).join('')}<button type="button" class="chip" data-act="quickEdit" aria-label="Edit quick access">＋</button></div></section>`;
ACT.quickEdit = () => { SHEET_LIVE = null; const on = new Set(quickList()); openSheet(`<h2>Quick access</h2><p class="dim small" style="margin:-6px 0 12px">Pick up to 8 for the top of Home. Just for you.</p><div class="glass card" style="padding:4px 12px">${Object.entries(QUICK).map(([k, [i, n]]) => `<label class="row" style="padding:8px 0"><input type="checkbox" data-quick="${k}" ${on.has(k) ? 'checked' : ''} style="width:22px;height:22px">${ico(i)}<span class="grow">${esc(n)}</span></label>`).join('')}</div><button type="button" class="btn" data-act="quickSave">Save</button>`); };
ACT.quickSave = async () => { const quick = [...document.querySelectorAll('[data-quick]')].filter(c => c.checked).map(c => c.dataset.quick).slice(0, 8); try { const r = await api('profile', { quick }); ME.prefs = r.prefs; closeSheet(); show('home'); } catch (x) { toast(x.message); } };

// ---------- Weekly Weave: plan the coming week together ----------
const weaveWeekStart = () => { const t = todayIso(), dow = new Date(t + 'T12:00:00Z').getUTCDay(), mon = isoAdd(t, -((dow + 6) % 7)); return dow === 1 || dow === 2 ? mon : isoAdd(mon, 7); };
const weekDays = w => [0, 1, 2, 3, 4, 5, 6].map(i => isoAdd(w, i));
const fp = v => { const s = JSON.stringify(v); let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return String(h >>> 0); };
const WSTEPS = [
  ['schedules', 'Work schedules', 'briefcase', w => D.shift.filter(s => weekDays(w).includes(s.date)).map(s => [s.owner, s.date, s.start, s.end, s.status])],
  ['daysoff', 'Days off', 'home2', w => D.shift.filter(s => weekDays(w).includes(s.date) && !['scheduled', 'completed', 'cancelled'].includes(s.status)).map(s => [s.owner, s.date, s.status])],
  ['together', 'Shared availability', 'heart', w => weekDays(w).map(d => ourTimeText(ourTime(d))[0])],
  ['vote', 'Suggest and vote on meals', 'sparkles', w => D.idea.filter(i => i.week === w).map(i => [i.name, i.votes])],
  ['meals', 'Breakfast, lunch and dinner', 'utensils', w => D.meal.filter(m => weekDays(w).includes(m.date)).map(m => [m.date, m.slot, m.name])],
  ['groceries', 'Groceries', 'cart', () => D.gitem.filter(g => !g.done).map(g => g.name)],
  ['chores', 'Household responsibilities', 'check', w => D.task.filter(t => !t.done && !t.petId && t.due && t.due <= isoAdd(w, 6)).map(t => [t.title, t.due, t.who])],
  ['pets', 'Pet care', 'paw', w => D.task.filter(t => !t.done && t.petId && t.due && t.due <= isoAdd(w, 6)).map(t => [t.title, t.due])],
  ['events', 'Upcoming events', 'calendar', w => D.event.filter(e => weekDays(w).includes(e.date)).map(e => [e.date, e.start, e.title || ''])],
  ['dates', 'Time together', 'heart', w => dateEvents().filter(e => weekDays(w).includes(e.date)).map(e => [e.date, e.title])],
  ['reminders', 'Travel and vehicle reminders', 'car', w => [...D.travel.filter(t => t.start <= isoAdd(w, 13) && t.end >= w).map(t => t.name), ...D.vehicle.flatMap(v => vehDue(v).filter(x => x.st !== 'ok').map(x => x.name))]],
];
let WK = null, WSTEP = '';
const weekPlan = w => D.weekplan.find(p => p.week === w);
function stepBody(k, w) {
  const days = weekDays(w), dl = d => esc(fmtDate(d, { weekday: 'short', month: 'short', day: 'numeric' }));
  if (k === 'schedules' || k === 'daysoff') return `<div class="glass card" style="padding:6px 12px">${days.map(d => `<div class="row" style="padding:6px 0;align-items:flex-start"><b class="small" style="width:92px">${dl(d)}</b><span class="grow small">${people().map(p => { const sh = shiftsOn(d, p.id); return `<span style="display:block"><span class="dot" style="background:${esc(p.color)}"></span> ${esc(p.name)}: ${sh.length ? esc(sh.map(shiftText).join(', ')) : '<span style="color:var(--warn)">not confirmed</span>'}</span>`; }).join('')}</span></div>`).join('')}</div>
    <div class="btns"><button type="button" class="btn ghost" data-act="bulkOpen">Add my week</button><button type="button" class="btn ghost" data-act="importShots">📷 From screenshot</button></div>`;
  if (k === 'together') return `<div class="glass card" style="padding:6px 12px">${days.map(d => `<div class="row" style="padding:6px 0"><b class="small" style="width:92px">${dl(d)}</b><span class="grow small">${esc(ourTimeText(ourTime(d))[0])}</span></div>`).join('')}</div><p class="dim tiny">Only from confirmed schedules — never guessed.</p>`;
  if (k === 'vote') return `<p class="small">Suggest meals for the week and vote on each other’s.</p><button type="button" class="btn ghost" data-act="openMeals" data-arg="${w}">Open meal suggestions</button>`;
  if (k === 'meals') return `<div class="glass card" style="padding:6px 12px">${days.map(d => `<button type="button" class="row" style="width:100%;padding:6px 0;text-align:left" data-act="dayOpen" data-arg="${d}"><b class="small" style="width:92px">${dl(d)}</b><span class="grow small">${['breakfast', 'lunch', 'dinner'].map(s => { const m = mealsOn(d).filter(x => x.slot === s); return m.length ? esc(m.map(x => x.name).join(', ')) : `<span class="dim">${s[0].toUpperCase()}${s.slice(1)} —</span>`; }).join(' · ')}</span></button>`).join('')}</div><button type="button" class="btn ghost" data-act="openMeals" data-arg="${w}">Plan meals</button>`;
  if (k === 'groceries') { const left = D.gitem.filter(g => !g.done); return `<p class="small">${left.length} item${left.length === 1 ? '' : 's'} on the list.</p><div class="btns"><button type="button" class="btn ghost" data-act="gFromPlan">Add what this week’s meals need</button><button type="button" class="btn ghost" data-act="openGroceries">Open the list</button></div>`; }
  if (k === 'chores' || k === 'pets') { const l = openTasks(t => (k === 'pets' ? !!t.petId : !t.petId) && t.due && t.due <= isoAdd(w, 6)); return `<div class="glass card" style="padding:6px 12px">${l.map(taskRow).join('') || '<p class="dim small">Nothing due this week.</p>'}</div><button type="button" class="btn ghost" data-act="${k === 'pets' ? 'openPets' : 'openChores'}">${k === 'pets' ? 'Pets' : 'All chores'}</button>`; }
  if (k === 'events') { const l = days.flatMap(d => eventsOn(d)); return `<div class="glass card" style="padding:6px 12px">${l.map(e => `<div><span class="dim tiny">${dl(e.date)}</span>${eventRow(e)}</div>`).join('') || '<p class="dim small">Nothing on the calendar.</p>'}</div>`; }
  if (k === 'dates') { const free = days.filter(d => ourTime(d).kind === 'free' || ourTime(d).kind === 'allday'); const planned = dateEvents().filter(e => days.includes(e.date)); return `${planned.length ? `<div class="glass card" style="padding:6px 12px">${planned.map(e => `<div class="row" style="padding:6px 0"><span class="grow">${esc(e.title)}</span><span class="dim small">${dl(e.date)}</span></div>`).join('')}</div>` : '<p class="small">No date night planned yet.</p>'}${free.length ? `<p class="dim small">You’re both free on ${free.map(dl).join(', ')}.</p>` : ''}<button type="button" class="btn ghost" data-act="openDates">Plan time together</button>`; }
  if (k === 'reminders') { const trips = D.travel.filter(t => t.start <= isoAdd(w, 13) && t.end >= w), veh = D.vehicle.flatMap(v => vehDue(v).filter(x => x.st !== 'ok').map(x => ({ ...x, v }))); return `<div class="glass card" style="padding:6px 12px">${trips.map(t => `<button type="button" class="row" style="width:100%;padding:6px 0;text-align:left" data-act="tripOpen" data-arg="${esc(t.id)}">${ico('plane')}<span class="grow">${esc(t.name)} · ${esc(tripWhen(t))}</span></button>`).join('')}${veh.map(x => `<button type="button" class="row" style="width:100%;padding:6px 0;text-align:left" data-act="vehOpen" data-arg="${esc(x.v.id)}">${ico('car')}<span class="grow">${esc(vName(x.v))}: ${esc(x.name)} <span class="dim tiny">${esc(dueText(x))}</span></span></button>`).join('') || '<p class="dim small">Nothing coming up.</p>'}</div>`; }
  return '';
}
function weaveSheet() {
  const w = WK, plan = weekPlan(w) || { steps: {} }, done = WSTEPS.filter(([k, , , f]) => plan.steps[k] && plan.steps[k].fp === fp(f(w))).length;
  if (WSTEP) { const s = WSTEPS.find(x => x[0] === WSTEP), st = plan.steps[WSTEP], changed = st && st.fp !== fp(s[3](w)), i = WSTEPS.indexOf(s);
    return `<p class="dim tiny" style="margin:0">Step ${i + 1} of ${WSTEPS.length}</p><h2 style="margin-top:2px">${ico(s[2])} ${esc(s[1])}</h2>${changed ? `<p class="small" style="color:var(--warn)">Something changed since ${esc(nameOf(st.by))} checked this — take another look.</p>` : st ? `<p class="dim small">✓ Checked by ${esc(nameOf(st.by))}</p>` : ''}
    ${stepBody(WSTEP, w)}<button type="button" class="btn" style="margin-top:12px" data-act="weaveDone" data-arg="${WSTEP}">${st && !changed ? 'Next step →' : 'Looks good →'}</button><button type="button" class="btn ghost" style="margin-top:10px" data-act="weaveStep" data-arg="">All steps</button>`; }
  return `<h2>${ico('calendar')} Weekly Weave</h2><p class="dim small" style="margin:-6px 0 8px">Week of ${esc(fmtDate(w, { month: 'long', day: 'numeric' }))}. Either of you can do any step, any time.</p>
  <div style="height:8px;background:var(--surface2);border-radius:8px;overflow:hidden;margin-bottom:12px"><i style="display:block;height:100%;width:${done / WSTEPS.length * 100}%;background:var(--accent)"></i></div>
  <div class="glass card list" style="padding:2px 12px">${WSTEPS.map(([k, n, i, f], j) => { const st = plan.steps[k], ok = st && st.fp === fp(f(w)); return `<button type="button" class="li" style="width:100%;text-align:left" data-act="weaveStep" data-arg="${k}"><span style="width:24px">${ok ? '✓' : st ? '⚠️' : j + 1}</span>${ico(i)}<span class="grow">${esc(n)}${st && !ok ? '<span class="tiny" style="display:block;color:var(--warn)">Changed — check again</span>' : ok ? `<span class="dim tiny" style="display:block">${esc(nameOf(st.by))}</span>` : ''}</span>${ico('chev')}</button>`; }).join('')}</div>
  <div class="btns"><button type="button" class="btn ghost" data-act="weaveWeek" data-arg="-7">← Earlier week</button><button type="button" class="btn ghost" data-act="weaveWeek" data-arg="7">Next week →</button></div>
  <p class="dim tiny">No money here — just schedules, meals, chores and time together.</p>`;
}
ACT.openWeave = () => { WK = WK || weaveWeekStart(); WSTEP = ''; ensureRange(isoAdd(WK, 13)).then(() => live(() => openSheet(weaveSheet()))); };
ACT.weaveWeek = el => { WK = isoAdd(WK, Number(el.dataset.arg)); WSTEP = ''; ensureRange(WK).then(() => ensureRange(isoAdd(WK, 13))).then(() => live(() => openSheet(weaveSheet()))); };
ACT.weaveStep = el => { WSTEP = el.dataset.arg; live(() => openSheet(weaveSheet())); };
ACT.weaveDone = async el => {
  const k = el.dataset.arg, s = WSTEPS.find(x => x[0] === k), p = weekPlan(WK), steps = { ...(p ? p.steps : {}), [k]: { by: ME.id, at: Date.now(), fp: fp(s[3](WK)) } };
  const r = await save('weekplan', p ? { id: p.id, version: p.version, week: WK, steps } : { week: WK, steps }); if (!r) return;
  const next = WSTEPS.slice(WSTEPS.indexOf(s) + 1).find(([kk, , , f]) => !(r.steps[kk] && r.steps[kk].fp === fp(f(WK))));
  WSTEP = next ? next[0] : ''; if (!next) toast('The week is woven 🎉'); live(() => openSheet(weaveSheet()));
};

// ---------- Weekly recap (no scores, no comparisons; only confirmed time together) ----------
function recapSheet() {
  const t = todayIso(), from = isoAdd(t, -7), inWeek = d => d && d > from && d <= t, msIn = ms => ms > Date.parse(from + 'T12:00:00Z');
  const meals = D.meal.filter(m => inWeek(m.date) && m.done), chores = D.task.flatMap(x => (x.history || []).filter(h => msIn(h.at)).map(() => x)), routines = D.routine.reduce((n, r) => n + Object.entries(r.progress || {}).filter(([d, s]) => inWeek(d) && s.length >= r.steps.length && r.steps.length).length, 0);
  const dates = dateEvents().filter(e => inWeek(e.date)), together = D.event.filter(e => inWeek(e.date) && !e.busy && (e.category === 'date' || e.category === 'shared')), mems = D.memory.filter(m => inWeek(m.date)), bucket = D.bucket.filter(b => b.done && inWeek(b.doneAt));
  const next = D.event.filter(e => e.date > t && e.date <= isoAdd(t, 7) && !e.busy).sort((a, b) => a.date.localeCompare(b.date));
  const line = (em, n, label) => `<div class="row" style="padding:7px 0"><span style="font-size:20px;width:32px">${em}</span><span class="grow">${label}</span><b>${n}</b></div>`;
  return `<h2>Our week</h2><p class="dim small" style="margin:-6px 0 12px">${esc(fmtDate(isoAdd(from, 1), { month: 'short', day: 'numeric' }))} – ${esc(fmtDate(t, { month: 'short', day: 'numeric' }))}</p>
  <div class="glass card" style="padding:4px 14px">${line('🍽️', meals.length, 'Meals made')}${line('✅', chores.length, 'Chores and pet care done')}${line('✨', routines, 'Routines finished')}${line('🌙', dates.length, 'Date nights')}${line('💞', together.length, 'Plans together')}${line('📸', mems.length, 'New memories')}${line('🏔️', bucket.length, 'Bucket list adventures')}</div>
  ${mems.length ? `<div class="glass card"><h3>${ico('images')}Memories</h3>${mems.map(m => `<button type="button" class="row" style="width:100%;padding:6px 0;text-align:left" data-act="memoryOpen" data-arg="${esc(m.id)}"><span class="grow">${esc(m.title)}</span></button>`).join('')}</div>` : ''}
  <div class="glass card"><h3>${ico('calendar')}Coming up next week</h3>${next.slice(0, 8).map(e => `<div class="row small" style="padding:4px 0"><span class="grow">${esc(e.title)}</span><span class="dim">${esc(fmtDate(e.date, { weekday: 'short' }))}</span></div>`).join('') || '<p class="dim small">Nothing yet.</p>'}</div>
  <p class="dim tiny">Time together counts only date nights and shared plans you put on the calendar. No scores, ever.</p><button type="button" class="btn" data-act="openWeave">Plan the coming week</button>`;
}
ACT.openRecap = () => live(() => openSheet(recapSheet()));

// ---------- Weave Assist: answers from your own DayWeaver data (no outside AI) ----------
const ASK_CHIPS = ['What’s happening tomorrow?', 'When are we both off next week?', 'What’s for dinner tonight?', 'What can we make with what we have?', 'What groceries do we need?', 'What chores are left?', 'Suggest a date night', 'What pet care is due?', 'Any car maintenance coming up?', 'Help us get ready for our trip'];
function answer(q) {
  const s = q.toLowerCase(), t = todayIso(), btn = (act, label, arg = '') => `<button type="button" class="btn ghost" style="margin-top:8px" data-act="${act}" data-arg="${esc(arg)}">${label}</button>`;
  const dayWhen = s.includes('tomorrow') ? isoAdd(t, 1) : t;
  if (/\b(off|free)\b/.test(s) && /week|both/.test(s)) {
    const w = s.includes('this week') ? isoAdd(t, -((new Date(t + 'T12:00:00Z').getUTCDay() + 6) % 7)) : isoAdd(t, 7 - ((new Date(t + 'T12:00:00Z').getUTCDay() + 6) % 7));
    const days = weekDays(w), both = days.filter(d => people().every(p => shiftsOn(d, p.id).length && shiftsOn(d, p.id).every(x => !['scheduled', 'completed'].includes(x.status))));
    const unk = days.filter(d => people().some(p => !shiftsOn(d, p.id).length));
    return `<p>${both.length ? `You’re both off on <b>${both.map(d => esc(fmtDate(d, { weekday: 'long', month: 'short', day: 'numeric' }))).join(', ')}</b>.` : 'No days where you’re both off are confirmed yet.'}</p>${unk.length ? `<p class="dim small">${unk.length} day${unk.length === 1 ? ' isn’t' : 's aren’t'} confirmed for one of you yet, so there could be more.</p>` : ''}${btn('openWeave', 'Open Weekly Weave')}`;
  }
  if (/dinner|lunch|breakfast|eat/.test(s) && !/make|ingredient|have/.test(s)) { const slot = /breakfast/.test(s) ? 'breakfast' : /lunch/.test(s) ? 'lunch' : 'dinner', m = mealsOn(dayWhen).filter(x => x.slot === slot); return m.length ? `<p>${slot[0].toUpperCase() + slot.slice(1)} ${dayWhen === t ? 'tonight' : 'tomorrow'}: <b>${m.map(x => esc(x.name)).join(', ')}</b>${m[0].cook ? ` — ${esc(nameOf(m[0].cook))} is cooking` : ''}.</p>` : `<p>Nothing planned for ${slot} yet.</p>${btn('openRandom', 'Pick something')}${btn('mealSlot', 'Plan it', `${dayWhen}|${slot}`)}`; }
  if (/make|cook|ingredient|have/.test(s)) {
    const have = D.inv.filter(i => i.qty > 0).map(i => i.name.toLowerCase()), hasIng = g => have.some(h => h.includes(g.name.toLowerCase()) || g.name.toLowerCase().includes(h));
    const ranked = D.recipe.map(r => { const ing = r.ingredients || [], got = ing.filter(hasIng).length; return { r, got, n: ing.length, miss: ing.filter(g => !hasIng(g)) }; }).filter(x => x.n && x.got).sort((a, b) => (b.got / b.n) - (a.got / a.n)).slice(0, 5);
    return ranked.length ? `<p>From what’s in the pantry:</p>${ranked.map(x => `<button type="button" class="glass card" style="width:100%;text-align:left;padding:10px 12px" data-act="recipeOpen" data-arg="${esc(x.r.id)}"><b>${esc(x.r.name)}</b><span class="dim tiny" style="display:block">You have ${x.got} of ${x.n}${x.miss.length ? ` · need ${esc(x.miss.slice(0, 4).map(g => g.name).join(', '))}` : ' — everything!'}</span></button>`).join('')}` : `<p>${D.recipe.length ? 'None of your recipes match what’s in the pantry yet.' : 'Add some recipes first, then I can match them to your pantry.'}</p>${btn('openInv', 'Open the pantry')}`;
  }
  if (/grocer|shopping|buy|need to get/.test(s)) { const l = D.gitem.filter(g => !g.done); return `<p>${l.length ? `${l.length} thing${l.length === 1 ? '' : 's'} on the list: ${esc(l.slice(0, 10).map(g => g.name).join(', '))}${l.length > 10 ? '…' : ''}` : 'The grocery list is empty.'}</p>${btn('openShop', '🛒 Shopping mode')}${btn('gFromPlan', 'Add what planned meals need')}`; }
  if (/chore|clean|task|to do|todo/.test(s)) { const l = openTasks(x => !x.petId && x.due && x.due <= isoAdd(t, 7)); return `<p>${l.length ? `${l.length} due in the next week:` : 'No chores due this week. 🎉'}</p>${l.length ? `<div class="glass card" style="padding:4px 12px">${l.slice(0, 8).map(taskRow).join('')}</div>` : ''}${btn('openChores', 'All chores')}`; }
  if (/pet|feed|litter|vet|cat|dog/.test(s)) { const l = openTasks(x => x.petId && x.due && x.due <= t); return `<p>${l.length ? `${l.length} pet-care task${l.length === 1 ? '' : 's'} due:` : 'All caught up on pet care.'}</p>${l.length ? `<div class="glass card" style="padding:4px 12px">${l.map(taskRow).join('')}</div>` : ''}${btn('openPets', 'Pets')}`; }
  if (/car|vehicle|oil|maintenance|inspection|registration/.test(s)) { const l = D.vehicle.flatMap(v => vehDue(v).filter(x => x.st !== 'ok').map(x => ({ ...x, v }))); return `<p>${l.length ? 'Coming up:' : D.vehicle.length ? 'Nothing due soon on your vehicles.' : 'Add your vehicles in the Garage first.'}</p>${l.map(x => `<p class="small">🚗 ${esc(vName(x.v))}: <b>${esc(x.name)}</b> — ${esc(dueText(x))}</p>`).join('')}${btn('openGarage', 'Garage')}`; }
  if (/trip|vacation|travel|pack|con\b/.test(s)) { const tr = D.travel.filter(x => x.end >= t).sort((a, b) => a.start.localeCompare(b.start))[0]; if (!tr) return `<p>No trips planned.</p>${btn('tripNew', 'Plan a trip')}`; const mine = (tr.packing || []).filter(p => !p.done && (p.who === ME.id || p.who === 'both')), prep = (tr.prep || []).filter(p => !p.done); return `<p><b>${esc(tr.name)}</b> ${daysTo(tr.start) > 0 ? `is in ${daysTo(tr.start)} day${daysTo(tr.start) === 1 ? '' : 's'}` : 'is happening now'}.</p><p class="small">${mine.length ? `You still need to pack: ${esc(mine.slice(0, 8).map(p => p.t).join(', '))}` : (tr.packing || []).length ? 'Your packing is done ✓' : 'No packing list yet.'}</p>${prep.length ? `<p class="small">Before you go: ${esc(prep.map(p => p.t).join(', '))}</p>` : ''}${btn('tripOpen', 'Open the trip', tr.id)}`; }
  if (/what (should|can|could) we do|something to do|activity|activities|boardwalk|market/.test(s) && activities().length) { const f = PARTNER ? freeEvenings() : [], pick = activities().sort(() => Math.random() - 0.5).slice(0, 3); return `<p>${f.length ? `You’re both free ${esc(whenLabel(f[0].iso).toLowerCase())}. ` : ''}A few of your favorites:</p>${pick.map(a => `<button type="button" class="glass card" style="width:100%;text-align:left;padding:10px 12px" data-act="planNew" data-arg='${esc(JSON.stringify({ ideaId: a.id, date: f[0] ? f[0].iso : t }))}'><b>${activityEmoji(a)} ${esc(a.title)}</b><span class="dim tiny" style="display:block">Add as a loose plan${f[0] ? ` for ${esc(whenLabel(f[0].iso).toLowerCase())}` : ''}</span></button>`).join('')}`; }
  if (/date|romantic|go out|together/.test(s)) { const f = PARTNER ? freeEvenings() : [], pool = D.dateidea.filter(i => !i.visited || i.category !== 'restaurant'), idea = pool[Math.floor(Math.random() * pool.length)]; return `<p>${f.length ? `You’re both free <b>${esc(whenLabel(f[0].iso).toLowerCase())}</b>${f[0].all ? '' : ` from ${esc(tfmt(f[0].a))}`}.` : 'I don’t see a confirmed free evening for both of you in the next two weeks.'}${idea ? ` How about <b>${esc(idea.title)}</b>?` : ''}</p>${idea ? btn('ideaOpen', 'See the idea', idea.id) : btn('ideaNew', 'Add date ideas')}${f.length ? btn('dateNew', 'Plan it', `${f[0].iso}|${f[0].a}|${f[0].b}`) : ''}`; }
  if (/today|tomorrow|happening|schedule|plan/.test(s)) {
    const d = dayWhen, ev = eventsOn(d), m = mealsOn(d), tasks = openTasks(x => x.due === d);
    return `<p><b>${esc(d === t ? 'Today' : 'Tomorrow')}, ${esc(fmtDate(d, { weekday: 'long', month: 'short', day: 'numeric' }))}</b></p>${people().map(p => `<p class="small" style="margin:4px 0">${esc(p.name)}: ${shiftsOn(d, p.id).length ? esc(shiftsOn(d, p.id).map(shiftText).join(', ')) : 'schedule not confirmed'}</p>`).join('')}<p class="small" style="margin:4px 0">Together: ${esc(ourTimeText(ourTime(d))[0])}</p>${ev.length ? `<p class="small" style="margin:4px 0">On the calendar: ${esc(ev.map(e => e.busy ? `${nameOf(e.owner)} busy` : e.title).join(', '))}</p>` : ''}<p class="small" style="margin:4px 0">Meals: ${m.length ? esc(m.map(x => `${x.slot} ${x.name}`).join(', ')) : 'none planned'}</p>${tasks.length ? `<p class="small" style="margin:4px 0">Chores: ${esc(tasks.map(x => x.title).join(', '))}</p>` : ''}${btn('dayOpen', 'Open the day', d)}`;
  }
  return null;
}
let ASK_LOG = [];
function assistSheet() {
  return `<h2>${ico('sparkles')} Weave Assist</h2><p class="dim tiny" style="margin:-6px 0 10px">Answers come from your own DayWeaver — nothing is sent to an outside AI.</p>
  ${ASK_LOG.map(x => `<p class="small" style="text-align:right;margin:12px 0 6px"><span class="tag">${esc(x.q)}</span></p><div class="glass card" style="padding:10px 14px">${x.a}</div>`).join('')}
  <form data-act="askGo" class="row" style="gap:8px;margin-top:12px"><input id="askQ" placeholder="Ask about your plans…" maxlength="120" class="grow" autocomplete="off" aria-label="Ask Weave Assist"><button class="btn" style="width:auto;padding:12px 16px">Ask</button></form>
  <div class="chips" style="margin-top:10px">${ASK_CHIPS.map(c => `<button type="button" class="chip" data-act="askChip" data-arg="${esc(c)}">${esc(c)}</button>`).join('')}</div>`;
}
ACT.openAssist = () => { SHEET_LIVE = null; openSheet(assistSheet()); };
function ask(q) { const a = answer(q); ASK_LOG = [...ASK_LOG, { q, a: a || `<p>I’m not sure about that one yet. Here’s what I can help with — or try search.</p><button type="button" class="btn ghost" style="margin-top:8px" data-act="openSearch">Search for “${esc(q.slice(0, 30))}”</button>` }].slice(-4); openSheet(assistSheet()); const s = $('#sheet'); if (s) s.scrollTop = s.scrollHeight; }
ACT.askGo = (el, e) => { e.preventDefault(); const q = $('#askQ').value.trim(); if (q) ask(q); };
ACT.askChip = el => ask(el.dataset.arg);

// ---------- Phase 6: works offline ----------
// The last copy of what you can see is kept on this phone (per person, removed when you sign out), so DayWeaver opens
// without a connection. Changes made offline wait in a queue and are sent in order when you're back online; each
// carries an id so it's never applied twice. A change that clashes with one your partner made is never dropped or
// forced through: you choose. Nothing in the queue is ever thrown away without you saying so.
const QUEUEABLE = new Set(['pet-fed','save', 'remove', 'tick', 'task-done', 'task-undo', 'subtask', 'routine-step', 'inv-adjust', 'bulk-shifts', 'bulk-groceries', 'vote', 'fav', 'note-pin', 'idea-rate']);
const LABELS = { 'pet-fed':'Pet feeding', save: 'Change', remove: 'Delete', tick: 'Grocery check-off', 'task-done': 'Chore done', 'task-undo': 'Chore undo', subtask: 'Checklist tick', 'routine-step': 'Routine step', 'inv-adjust': 'Pantry count', 'bulk-shifts': 'Work shifts', 'bulk-groceries': 'Groceries', vote: 'Vote', fav: 'Favorite', 'note-pin': 'Pin', 'idea-rate': 'Rating' };
let OUT = [], ISSUES = [], OFFLINE = false, SYNCING = false;
const newId = () => [...crypto.getRandomValues(new Uint8Array(12))].map(x => x.toString(16).padStart(2, '0')).join('');
const newOp = () => 'op-' + newId();
async function storeOut(strict=false) { if (!ME) return; try { await idbS('outbox', 'readwrite', st => st.put({ out: OUT, issues: ISSUES }, ME.id)); } catch {if(strict)throw Error("Could not store this change offline. Free device storage and try again.")} drawSync(); }
async function loadOut() { OUT=[];ISSUES=[];try { const v = await idbS('outbox', 'readonly', st => st.get(ME.id)); OUT = (v && v.out) || []; ISSUES = (v && v.issues) || []; } catch {} drawSync(); }
async function enqueue(path, body) { OUT.push({ path, body, at: Date.now(), label: LABELS[path] || 'Change', what: body.kind ? (body.item && (body.item.title || body.item.name)) || body.kind : '' }); OFFLINE = true; try{await storeOut(true)}catch(e){OUT=OUT.filter(x=>x.body!==body);throw e} }
// what this phone last saw, for opening offline
let SNAP_T = 0;
function saveSnap() { clearTimeout(SNAP_T); SNAP_T = setTimeout(async () => { if (!ME||ME.prefs.studio?.idle) return; try { await idbS('data', 'readwrite', st => { st.put({ at: Date.now(), D, ME, PARTNER, HH }, ME.id); st.put(ME.id, 'last'); }); } catch {} }, 1500); }
async function loadSnap() { try { const last = await idbS('data', 'readonly', st => st.get('last')); const s=last ? await idbS('data', 'readonly', st => st.get(last)) : null; return s?.ME?.prefs?.studio?.idle?null:s; } catch { return null; } }
async function dropLocal() { try { const id = ME && ME.id; await idbS('data', 'readwrite', st => { if (id) st.delete(id); st.delete('last'); }); if (id) await idbS('outbox', 'readwrite', st => st.delete(id)); } catch {} OUT = []; ISSUES = []; }
function drawSync() {
  let el = $('#syncPill'); if (!el) { el = document.createElement('button'); el.id = 'syncPill'; el.type = 'button'; el.className = 'syncpill'; el.dataset.act = 'openSync'; document.body.appendChild(el); }
  const n = OUT.length, bad = ISSUES.length;
  el.hidden = !(OFFLINE || n || bad || SYNCING);
  el.textContent = bad ? `⚠️ ${bad} change${bad === 1 ? '' : 's'} need${bad === 1 ? 's' : ''} you` : SYNCING ? `Syncing ${n}…` : OFFLINE ? `Offline${n ? ` · ${n} waiting` : ''}` : `${n} waiting to sync`;
  el.classList.toggle('bad', !!bad);
}
async function flushOut() {
  if (SYNCING || !OUT.length || !ME) return; const account=ME; SYNCING = true; drawSync(); let changed = new Set(), stop = false;
  while (OUT.length && !stop && account===ME) {
    const x = OUT[0];
    try {
      const r = await fetch('/api/dw/' + x.path, { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(x.body) });
      const j = await r.json().catch(() => ({}));
      if(account!==ME||OUT[0]!==x){SYNCING=false;drawSync();return}
      if (r.status === 401) { stop = true; break; }
      if ((r.ok&&j&&!j.error&&Object.keys(j).length) || (x.path==="pet-fed"&&r.status===409&&j.already)) { OUT.shift(); changed.add(x.body.kind || x.path); }
      else if (r.ok||r.status >= 500||r.status===429) { stop = true; }
      else { OUT.shift();changed.add(x.path); ISSUES.push({ ...x, error: j.error || 'That change couldn’t be saved.', conflict: !!j.conflict, current: j.current || null }); }
    } catch { stop = true; OFFLINE = true; }
    await storeOut();
  }
  if (!stop) OFFLINE = false;
  SYNCING = false; drawSync();
  if (changed.size) { try { await loadData(); refresh(); } catch {} if (!OUT.length) toast(ISSUES.length ? 'Synced — one or more changes need you' : 'All changes synced'); }
}
window.addEventListener('online', () => { OFFLINE = false; drawSync(); flushOut(); });
window.addEventListener('offline', () => { OFFLINE = true; drawSync(); });
function syncSheet() {
  const when = t => new Date(t).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
  return `<h2>Sync</h2><p class="small">${OFFLINE ? 'You’re offline. DayWeaver shows what this phone last saw, and saves your changes here until you’re back online.' : 'You’re online.'}</p>
  ${ISSUES.length ? `<h3 style="font-size:16px;margin:14px 2px 6px">Needs you</h3>${ISSUES.map((x, i) => `<div class="glass card"><b>${esc(x.label)}${x.what ? `: ${esc(x.what)}` : ''}</b><p class="small" style="margin:4px 0">${esc(x.error)}</p><p class="dim tiny" style="margin:0 0 8px">Made ${esc(when(x.at))}</p>
    ${x.conflict && x.path === 'save' ? `<div class="btns"><button type="button" class="btn ghost" data-act="issueTheirs" data-arg="${i}">Keep ${esc(PARTNER ? PARTNER.name + '’s' : 'the newer')} version</button><button type="button" class="btn" data-act="issueMine" data-arg="${i}">Use mine instead</button></div>` : `<div class="btns"><button type="button" class="btn ghost" data-act="issueRetry" data-arg="${i}">Try again</button><button type="button" class="btn bad" data-act="issueDrop" data-arg="${i}">Discard it</button></div>`}</div>`).join('')}` : ''}
  <h3 style="font-size:16px;margin:14px 2px 6px">Waiting to sync</h3><div class="glass card list" style="padding:2px 12px">${OUT.map(x => `<div class="li small"><span class="grow">${esc(x.label)}${x.what ? `: ${esc(x.what)}` : ''}</span><span class="dim tiny">${esc(when(x.at))}</span></div>`).join('') || '<div class="li dim small">Nothing — everything is saved.</div>'}</div>
  ${OUT.length && !OFFLINE ? '<button type="button" class="btn" data-act="syncNow">Sync now</button>' : ''}`;
}
ACT.openSync = () => { SHEET_LIVE = null; openSheet(syncSheet()); };
ACT.syncNow = async () => { await flushOut(); openSheet(syncSheet()); };
ACT.issueTheirs = async el => { ISSUES.splice(Number(el.dataset.arg), 1); await storeOut(); try { await loadData(); refresh(); } catch {} toast('Kept the newer version'); openSheet(syncSheet()); };
ACT.issueMine = async el => { const i = Number(el.dataset.arg), x = ISSUES[i]; const cur = x.current; if (!cur) return ACT.issueRetry(el); OUT.push({ ...x, body: { ...x.body, op: newOp(), item: { ...x.body.item, version: cur.version } }, at: Date.now() }); ISSUES.splice(i, 1); await storeOut(); await flushOut(); openSheet(syncSheet()); };
ACT.issueRetry = async el => { const i = Number(el.dataset.arg), x = ISSUES[i]; OUT.push({ ...x, body: { ...x.body, op: newOp() } }); ISSUES.splice(i, 1); await storeOut(); await flushOut(); openSheet(syncSheet()); };
ACT.issueDrop = async el => { if (!confirm('Discard this change for good?')) return; ISSUES.splice(Number(el.dataset.arg), 1); await storeOut(); openSheet(syncSheet()); };

// ---------- export ----------
function csv(rows) { return rows.map(r => r.map(v => { const s = String(v ?? ''); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; }).join(',')).join('\r\n'); }
function download(name, text, type) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000); }
function exportSheet() {
  return `<h2>${ico('download')} Export</h2>${Refine.backupLink()}<p class="small">Download a copy of what you can see in DayWeaver. ${PARTNER ? esc(PARTNER.name) + '’s' : 'Your partner’s'} private things and Surprise Mode are never included.</p>
  <div class="list glass card" style="padding:2px 12px"><a class="li" href="/api/dw/export" download>${ico('download')}<span class="grow">Everything (JSON)<span class="dim tiny" style="display:block">All your records in one file</span></span></a>
  <button type="button" class="li" style="width:100%;text-align:left" data-act="exportCsv" data-arg="shift">${ico('briefcase')}<span class="grow">Work shifts (CSV)<span class="dim tiny" style="display:block">Opens in Excel or Google Sheets</span></span></button>
  <button type="button" class="li" style="width:100%;text-align:left" data-act="exportCsv" data-arg="restaurants">${ico('utensils')}<span class="grow">Restaurants (CSV)</span></button>
  <button type="button" class="li" style="width:100%;text-align:left" data-act="exportCsv" data-arg="recipes">${ico('note')}<span class="grow">Recipes (CSV)</span></button>
  <button type="button" class="li" style="width:100%;text-align:left" data-act="openCalSub">${ico('calendar')}<span class="grow">Calendar (subscription link)</span></button>
  <button type="button" class="li" style="width:100%;text-align:left" data-act="openAlbums">${ico('images')}<span class="grow">Photos<span class="dim tiny" style="display:block">Open a photo and tap Download</span></span></button></div>`;
}
ACT.openExport = () => { SHEET_LIVE = null; openSheet(exportSheet()); };
ACT.exportCsv = async el => {
  const k = el.dataset.arg, d = new Date().toISOString().slice(0, 10);
  if (k === 'shift') { try { const r = await api('data?kinds=shift&from=2000-01-01&to=2099-12-31'); download(`dayweave-shifts-${d}.csv`, csv([['Date', 'Person', 'Status', 'Start', 'End', 'Overnight', 'Workplace', 'Notes'], ...r.shift.sort((a, b) => a.date.localeCompare(b.date)).map(s => [s.date, nameOf(s.owner), s.status, s.start, s.end, s.overnight ? 'yes' : '', s.workplace, s.notes])]), 'text/csv'); } catch (x) { toast(x.message); } }
  if (k === 'restaurants') download(`dayweave-restaurants-${d}.csv`, csv([['Name', 'Been there', 'Went on', ...people().map(p => `${p.name}: go back?`), 'Where', 'Notes'], ...restaurants().map(i => [i.title, i.visited ? 'yes' : 'no', i.visitedOn, ...people().map(p => (i.ratings || {})[p.id] || ''), i.location, i.notes])]), 'text/csv');
  if (k === 'recipes') download(`dayweave-recipes-${d}.csv`, csv([['Name', 'Servings', 'Ingredients', 'Steps', 'Source'], ...D.recipe.map(r => [r.name, r.servings, (r.ingredients || []).map(ingText).join('; '), (r.steps || []).join(' / '), r.sourceUrl])]), 'text/csv');
};

// ---------- Date Night Draft: swipe in secret, see only the matches ----------
const draftPool = () => D.dateidea.filter(i => !(i.category === 'restaurant' && i.visited));
const mySwipe = i => (i.swipes || {})[ME.id];
const isMatch = i => people().length === 2 && people().every(p => (i.swipes || {})[p.id] === 'yes');
let DRV = 'swipe';
function draftSheet() {
  const left = draftPool().filter(i => !mySwipe(i)), matches = D.dateidea.filter(isMatch), i = left[0];
  const head = `<div class="spread"><h2 style="margin:0">Date Night Draft</h2><span class="dim small">${left.length} left</span></div>
  ${D.dateidea.some(mySwipe) ? '<div class="row" style="gap:8px;margin:8px 0 0"><button type="button" class="tag" data-act="drReset">↺ Start over</button></div>' : ''}
  <div class="seg" style="margin-top:12px"><button type="button" class="${DRV === 'swipe' ? 'on' : ''}" data-act="drView" data-arg="swipe">Swipe</button><button type="button" class="${DRV === 'tonight' ? 'on' : ''}" data-act="drView" data-arg="tonight">🎲 Tonight</button><button type="button" class="${DRV === 'matches' ? 'on' : ''}" data-act="drView" data-arg="matches">Matches (${matches.length})</button></div>`;
  if (DRV === 'tonight') return head + tonightView();
  if (DRV === 'matches') return `${head}<div class="glass card list" style="padding:2px 12px">${matches.map(m => `<button type="button" class="li" style="width:100%;text-align:left" data-act="ideaOpen" data-arg="${esc(m.id)}">💜<span class="grow"><b>${esc(m.title)}</b><span class="dim tiny" style="display:block">${esc([catName(DATE_CATS, m.category), m.location || (m.place && !m.place.none ? m.place.addr : '')].filter(Boolean).join(' · '))}</span></span>${ico('chev')}</button>`).join('') || `<div class="li dim small">No matches yet. ${PARTNER ? `When you and ${esc(PARTNER.name)} both say yes to something, it shows up here.` : ''}</div>`}</div>
    ${matches.length ? `<button type="button" class="btn" data-act="drPick">${ico('sparkles')} Pick one of our matches</button>` : ''}`;
  if (!i) return `${head}<div class="glass card" style="text-align:center;padding:28px 16px"><p style="font-size:40px;margin:0">✨</p><h3 style="justify-content:center">You’ve swiped everything</h3><p class="dim small">${D.dateidea.length ? 'Add more date ideas or restaurants to keep going.' : 'Add some date ideas or restaurants first.'}</p><div class="btns"><button type="button" class="btn ghost" data-act="ideaNew">Add an idea</button><button type="button" class="btn ghost" data-act="drReset">Start over</button></div></div>`;
  return `${head}<p class="dim tiny" style="margin:0 2px 10px">${PARTNER ? esc(PARTNER.name) + ' can’t see your answers — only the ones you both say yes to.' : 'Your answers stay secret.'}</p>
  <div id="drCard" class="glass" style="border-radius:24px;padding:170px 18px 22px;min-height:300px;display:flex;flex-direction:column;justify-content:flex-end;touch-action:pan-y;position:relative;overflow:hidden;user-select:none" data-id="${esc(i.id)}">
    ${draftHero(i)}
    <span id="drStamp" class="tag" style="position:absolute;top:18px;left:18px;font-size:16px;opacity:0;z-index:2"></span>
    <div style="position:relative"><span class="tag">${esc(catName(DATE_CATS, i.category))}</span><h2 style="margin:10px 0 4px;font-size:28px">${esc(i.title)}</h2>${i.location ? `<p class="dim" style="margin:0">${esc(i.location)}</p>` : ''}${i.place && i.place.cuisine && !i.location ? `<p class="dim" style="margin:0">${esc(i.place.cuisine)}</p>` : ''}${i.description ? `<p class="small" style="margin:8px 0 0">${esc(i.description.slice(0, 160))}</p>` : ''}${i.place && !i.place.none ? cardMore({ addr: i.place.addr, facts: i.place.facts, web: i.website ? '' : i.place.web }) : ''}${i.website ? `<p class="small" style="margin:6px 0 0"><a href="${esc(i.website)}" target="_blank" rel="noopener noreferrer">🌐 Website</a></p>` : ''}</div></div>
  <div class="row" style="gap:16px;justify-content:center;margin-top:16px"><button type="button" class="iconbtn" style="width:64px;height:64px;font-size:26px" data-act="drSwipe" data-arg="${esc(i.id)}|no" aria-label="Not for us">✕</button><button type="button" class="iconbtn" style="width:72px;height:72px;font-size:30px;background:var(--accent);color:var(--accent-ink)" data-act="drSwipe" data-arg="${esc(i.id)}|yes" aria-label="Yes, I’d do this">♥</button></div>
  <p class="dim tiny" style="text-align:center;margin-top:8px">Swipe right for yes, left for no.</p>`;
}
// the top of a Draft card: your own photo, else the restaurant's photo or logo, else an emoji for the idea
const DATE_HUE = { restaurant: ['#6C5CE7', '#A29BFE'], outdoor: ['#27AE60', '#6FCF97'], home: ['#B07A57', '#E6C29A'], entertainment: ['#EB5757', '#F2994A'], daytrip: ['#2D9CDB', '#56CCF2'], special: ['#9B51E0', '#F06292'] };
const DATE_EMOJI = [[/bowl/, '🎳'], [/movie|cinema|film/, '🎬'], [/beach|ocean/, '🏖️'], [/hike|trail|park|nature/, '🥾'], [/museum|art|gallery/, '🖼️'], [/aquarium/, '🐠'], [/zoo/, '🦒'], [/concert|music|show/, '🎵'], [/game|arcade/, '🕹️'], [/anime|con\b|convention/, '🎌'], [/picnic/, '🧺'], [/spa|massage/, '💆'], [/cook|bake/, '👩‍🍳'], [/karaoke/, '🎤'], [/escape room/, '🔐'], [/mini.?golf|golf/, '⛳'], [/skat/, '⛸️'], [/star|sunset|sunrise/, '🌅']];
function draftHero(i) {
  const [a, b] = DATE_HUE[i.category] || ['#9B51E0', '#F06292'], pl = i.place && !i.place.none ? i.place : {}, t = i.title.toLowerCase();
  const emoji = i.category === 'restaurant' ? (foodEmoji({ name: i.title, cuisine: pl.cuisine }) || '🍽️') : ((DATE_EMOJI.find(([re]) => re.test(t)) || [])[1] || ({ outdoor: '🌲', home: '🏠', entertainment: '🎳', daytrip: '🚗', special: '✨' })[i.category] || '💜');
  const img = havePhoto(i.photo) ? photoSrc(i.photo) : pl.img;
  return `<div aria-hidden="true" style="position:absolute;left:0;right:0;top:0;height:150px;background:linear-gradient(135deg,${a},${b});display:grid;place-items:center;font-size:64px">${emoji}${img ? `<img src="${esc(img)}" alt="" loading="lazy" referrerpolicy="no-referrer" data-hero="1" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover">` : pl.logo ? `<span data-hero="1" style="position:absolute;inset:0;background:#fff;display:grid;place-items:center"><img src="${esc(pl.logo)}" alt="" loading="lazy" referrerpolicy="no-referrer" data-hero="1" style="max-width:62%;max-height:96px;object-fit:contain"></span>` : ''}</div>`;
}
// look restaurant ideas up in the background (a few at a time), then refresh the card if it's still open
let ENRICHING = false;
async function enrichDraft() {
  if (ENRICHING || !homeNear()) return; const ids = D.dateidea.filter(i => ((i.category === 'restaurant' && !i.visited) || i.spot) && !i.place).map(i => i.id).slice(0, 4); if (!ids.length) return;
  ENRICHING = true; try { const r = await api('idea-enrich', { ids }); if (r.done) { await loadData(['dateidea']); const h = document.querySelector('#sheetBody h2'); if (h && h.textContent === 'Date Night Draft') { openSheet(draftSheet()); bindDraftCard(); } else if (SHEET_LIVE) SHEET_LIVE(); } } catch {} ENRICHING = false;
}
function bindDraftCard() {
  const c = $('#drCard'); if (!c) return; let x0 = null, dx = 0;
  c.addEventListener('pointerdown', e => { if (e.target.closest('a,button')) return; x0 = e.clientX; dx = 0; c.setPointerCapture(e.pointerId); c.style.transition = 'none'; });
  c.addEventListener('pointermove', e => { if (x0 == null) return; dx = e.clientX - x0; c.style.transform = `translateX(${dx}px) rotate(${dx / 20}deg)`; const s = $('#drStamp'); s.textContent = dx > 0 ? 'YES ♥' : 'NOPE'; s.style.opacity = Math.min(1, Math.abs(dx) / 90); });
  const end = () => { if (x0 == null) return; x0 = null; c.style.transition = 'transform .25s'; if (Math.abs(dx) > 90) { c.style.transform = `translateX(${dx > 0 ? 600 : -600}px) rotate(${dx / 10}deg)`; doSwipe(c.dataset.id, dx > 0 ? 'yes' : 'no'); } else { c.style.transform = ''; $('#drStamp').style.opacity = 0; } };
  c.addEventListener('pointerup', end); c.addEventListener('pointercancel', end);
}
async function doSwipe(id, v) {
  const i = D.dateidea.find(x => x.id === id); i.swipes = { ...(i.swipes || {}), [ME.id]: v };
  let r = {}; try { r = await api('idea-swipe', { id, value: v }); } catch (x) { toast(x.message); }
  if (r.match || r.queued) await loadData(['dateidea']).catch(() => {});
  if (r.match) { SHEET_LIVE = null; openSheet(`<div style="text-align:center;padding:20px 0"><p style="font-size:56px;margin:0">💜</p><h2>It’s a match!</h2><p>You both said yes to <b>${esc(i.title)}</b>.</p></div><button type="button" class="btn" data-act="dateNew" data-arg="idea:${esc(id)}">Plan it</button><button type="button" class="btn ghost" style="margin-top:10px" data-act="openDraft">Keep swiping</button>`); return; }
  setTimeout(() => { openSheet(draftSheet()); bindDraftCard(); }, 180);
}
ACT.openDraft = () => { SHEET_LIVE = null; DRV = 'swipe'; openSheet(draftSheet()); bindDraftCard(); enrichDraft(); };
ACT.drView = async el => { DRV = el.dataset.arg; if (DRV === 'tonight') { SHEET_LIVE = null; loadWx(); await loadData(['eatround']).catch(() => {}); live(() => { openSheet(draftSheet()); bindDraftCard(); bindTonightCard(); }); return; } SHEET_LIVE = null; openSheet(draftSheet()); bindDraftCard(); };
ACT.drSwipe = el => { const [id, v] = el.dataset.arg.split('|'); doSwipe(id, v); };
ACT.drPick = () => { const m = D.dateidea.filter(isMatch); ACT.ideaOpen({ dataset: { arg: m[Math.floor(Math.random() * m.length)].id } }); };
ACT.drReset = async () => { if (!confirm('Clear all your swipes and start over? Matches go away until you both say yes again.')) return; try { await api('draft-reset', {}); await loadData(['dateidea']); ACT.openDraft(); } catch (x) { toast(x.message); } };

// restaurant passport
function passport() {
  const all = restaurants().sort((a, b) => (b.visited - a.visited) || (a.visitedOn || '').localeCompare(b.visitedOn || '') || a.title.localeCompare(b.title)), got = all.filter(i => i.visited).length;
  return `<p class="small" style="margin:0 2px 10px"><b>${got}</b> of ${all.length} stamped</p><div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px">${all.map(i => `<button type="button" data-act="ideaOpen" data-arg="${esc(i.id)}" style="aspect-ratio:1;border-radius:50%;border:${i.visited ? '3px solid var(--accent)' : '2px dashed var(--line)'};display:grid;place-items:center;text-align:center;padding:10px;${i.visited ? 'background:color-mix(in srgb,var(--accent) 16%,transparent);transform:rotate(-6deg)' : 'opacity:.75'}" aria-label="${esc(i.title)}${i.visited ? ', been there' : ''}"><span><span style="display:block;font-size:${i.visited ? 22 : 18}px">${i.visited ? '🍽️' : '○'}</span><span class="tiny" style="display:block;font-weight:700;line-height:1.15">${esc(i.title.slice(0, 26))}</span>${i.visited && i.visitedOn ? `<span class="tiny dim" style="display:block">${esc(fmtDate(i.visitedOn, { month: 'short', year: '2-digit' }))}</span>` : ''}</span></button>`).join('')}</div>`;
}

// ---------- Year in Weave ----------
let YR = null, YS = 0;
function yearData(y) {
  const inY = d => d && String(d).slice(0, 4) === String(y), msY = ms => new Date(ms).getFullYear() === y;
  const rest = restaurants().filter(i => i.visited && inY(i.visitedOn)), dates = dateEvents().filter(e => inY(e.date)), trips = D.travel.filter(t => inY(t.start)), mems = D.memory.filter(m => inY(m.date)).sort((a, b) => a.date.localeCompare(b.date));
  const cooked = {}; for (const m of D.meal.filter(x => inY(x.date) && x.recipeId)) cooked[m.recipeId] = (cooked[m.recipeId] || 0) + 1;
  const topR = Object.entries(cooked).sort((a, b) => b[1] - a[1])[0], top = topR && D.recipe.find(r => r.id === topR[0]);
  const photos = D.photo.filter(p => inY(p.date)), chores = D.task.reduce((n, t) => n + (t.history || []).filter(h => msY(h.at)).length, 0), bucket = D.bucket.filter(b => b.done && inY(b.doneAt)), ms = mems.filter(m => m.milestone);
  const cats = {}; for (const e of dates) { const i = D.dateidea.find(x => x.id === e.ideaId); if (i) cats[i.category] = (cats[i.category] || 0) + 1; }
  const favCat = Object.entries(cats).sort((a, b) => b[1] - a[1])[0];
  const away = trips.reduce((n, t) => n + tripDays(t).length, 0);
  return { y, rest, dates, trips, mems, top, topN: topR ? topR[1] : 0, photos, chores, bucket, ms, favCat: favCat ? catName(DATE_CATS, favCat[0]) : '', away, meals: D.meal.filter(m => inY(m.date)).length };
}
function yearSlides(d) {
  const S = [], big = (n, label) => `<div class="head" style="font-size:72px;line-height:1">${n}</div><p style="font-size:20px;margin:8px 0 0">${label}</p>`;
  S.push(`<p class="small" style="letter-spacing:.2em;text-transform:uppercase;opacity:.8">DayWeaver</p><h1 style="font-size:46px;margin:6px 0">${d.y}<br>Year in Weave</h1><p style="font-size:18px">${people().map(p => esc(p.name)).join(' & ')}</p><p class="small" style="opacity:.75;margin-top:30px">Tap to start →</p>`);
  if (d.rest.length) S.push(`${big(d.rest.length, `new restaurant${d.rest.length === 1 ? '' : 's'} tried`)}<div class="chips" style="justify-content:center;margin-top:18px">${d.rest.slice(0, 9).map(i => `<span class="chip">🍽️ ${esc(i.title)}</span>`).join('')}</div>`);
  if (d.dates.length) S.push(`${big(d.dates.length, `date night${d.dates.length === 1 ? '' : 's'}`)}${d.favCat ? `<p style="margin-top:14px">Your favorite kind: <b>${esc(d.favCat.toLowerCase())}</b></p>` : ''}`);
  if (d.trips.length) S.push(`${big(d.trips.length, `trip${d.trips.length === 1 ? '' : 's'} together`)}<p style="margin-top:14px">${d.away} day${d.away === 1 ? '' : 's'} away</p><div class="chips" style="justify-content:center;margin-top:12px">${d.trips.map(t => `<span class="chip">✈️ ${esc(t.name)}</span>`).join('')}</div>`);
  if (d.photos.length || d.mems.length) S.push(`${big(d.mems.length, `memor${d.mems.length === 1 ? 'y' : 'ies'} saved`)}<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin-top:18px">${d.photos.slice(-9).map(p => `<img src="${photoSrc(p.id, true)}" alt="" style="width:100%;aspect-ratio:1;object-fit:cover;border-radius:10px">`).join('')}</div>`);
  if (d.top) S.push(`<p style="font-size:18px;margin:0">Your most-made meal</p><div class="head" style="font-size:40px;margin:10px 0">${esc(d.top.name)}</div><p>${d.topN} time${d.topN === 1 ? '' : 's'} · ${d.meals} meals planned in all</p>`);
  if (d.chores) S.push(`${big(d.chores, 'chores and pet care handled')}<p style="margin-top:14px;opacity:.85">Together. No scoreboard.</p>`);
  if (d.ms.length || d.bucket.length) S.push(`<h2 style="font-size:28px">Milestones</h2><div style="text-align:left;margin-top:12px">${[...d.ms.map(m => [m.date, m.title]), ...d.bucket.map(b => [b.doneAt, `🏔️ ${b.title}`])].sort((a, b) => a[0].localeCompare(b[0])).slice(0, 8).map(([dt, t]) => `<p style="margin:8px 0"><span class="small" style="opacity:.75">${esc(fmtDate(dt, { month: 'short', day: 'numeric' }))}</span> · ${esc(t)}</p>`).join('')}</div>`);
  const a = annivInfo(); S.push(`<p style="font-size:44px;margin:0">💞</p><h2 style="font-size:30px">${a ? `Together ${esc(a.together)}` : 'Here’s to us'}</h2><p style="font-size:18px">Here’s to ${d.y + 1}.</p><button type="button" class="btn" style="margin-top:20px;width:auto;padding:12px 22px" data-act="yrClose">Done</button>`);
  return S;
}
function yearView() {
  const S = yearSlides(yearData(YR)), i = Math.min(YS, S.length - 1), bg = ['#3B2E5A', '#2C4566', '#43386A', '#33493F', '#5A3540', '#2E3F5C', '#4A3A2A'][i % 7];
  return `<div id="yrBox" data-act="yrNext" style="position:fixed;inset:0;z-index:90;background:linear-gradient(160deg,${bg},#0F1320);color:#fff;display:flex;flex-direction:column;padding:calc(env(safe-area-inset-top,0px) + 14px) 22px 30px">
  <div class="row" style="gap:4px">${S.map((_, k) => `<i style="flex:1;height:3px;border-radius:3px;background:rgba(255,255,255,${k <= i ? .95 : .3})"></i>`).join('')}</div>
  <button type="button" data-act="yrClose" aria-label="Close" style="align-self:flex-end;margin-top:10px;color:#fff;font-size:22px">✕</button>
  <div class="yrSlide" style="flex:1;display:flex;flex-direction:column;justify-content:center;text-align:center" aria-live="polite">${S[i]}</div>
  <div class="row" style="justify-content:space-between"><button type="button" data-act="yrPrev" style="color:#fff;opacity:${i ? .85 : .3}" ${i ? '' : 'disabled'}>← Back</button><span class="tiny" style="opacity:.7">${i + 1} / ${S.length}</span>${i < S.length - 1 ? '<button type="button" data-act="yrNext" style="color:#fff">Next →</button>' : '<span></span>'}</div></div>`;
}
const drawYear = () => { let o = $('#yrOverlay'); if (!o) { o = document.createElement('div'); o.id = 'yrOverlay'; document.body.appendChild(o); } o.innerHTML = yearView(); };
ACT.openYear = async el => { YR = Number(el && el.dataset && el.dataset.arg) || new Date().getFullYear(); YS = 0; closeSheet(); await ensureRange(`${YR}-01-01`).catch(() => {}); drawYear(); };
ACT.yrNext = (el, e) => { if (e && e.target.closest('a,input,[data-act="yrClose"],[data-act="yrPrev"],[data-act="dateNew"]')) return; const n = yearSlides(yearData(YR)).length; if (YS < n - 1) { YS++; drawYear(); } };
ACT.yrPrev = () => { if (YS > 0) { YS--; drawYear(); } };
ACT.yrClose = () => { const o = $('#yrOverlay'); if (o) o.remove(); };
const yearBanner = () => { const n = new Date(), m = n.getMonth(), y = m === 0 ? n.getFullYear() - 1 : n.getFullYear(); return (m === 11 || (m === 0 && n.getDate() <= 15)) ? `<button type="button" class="glass card row" style="width:100%;text-align:left;background:linear-gradient(120deg,color-mix(in srgb,var(--accent) 30%,transparent),transparent)" data-act="openYear" data-arg="${y}"><span style="font-size:26px">✨</span><span class="grow"><b>Your ${y} Year in Weave</b><span class="dim tiny" style="display:block">A look back at your year together</span></span>${ico('chev')}</button>` : ''; };

// ---------- Notes for when they get off ----------
const incoming = () => D.handoff.filter(h => h.to === ME.id).sort((a, b) => a.unlockAt - b.unlockAt);
const unlockText = ms => { const d = new Date(ms), t = d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }); const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; return `${whenLabel(iso) === 'Today' ? 'today' : whenLabel(iso)} at ${t}`; };
function handoffCard() {
  const inc = incoming().filter(h => h.locked || h.unlockAt > Date.now() - 2 * 864e5); if (!inc.length) return '';
  return `<section class="glass card"><h3>💌 ${inc.length === 1 ? 'A note for you' : `${inc.length} notes for you`}</h3>${inc.map(h => h.locked ? `<div class="row" style="padding:7px 0">🔒<span class="grow">From ${esc(nameOf(h.owner))}<span class="dim tiny" style="display:block">Unlocks ${esc(h.label || unlockText(h.unlockAt))}</span></span></div>` : `<button type="button" class="row" style="width:100%;padding:7px 0;text-align:left" data-act="handoffOpen" data-arg="${esc(h.id)}">💌<span class="grow"><b>From ${esc(nameOf(h.owner))}</b><span class="dim tiny" style="display:block">Tap to read</span></span>${ico('chev')}</button>`).join('')}</section>`;
}
ACT.handoffOpen = async el => { await loadData(['handoff', 'audio']).catch(() => {}); const h = D.handoff.find(x => x.id === el.dataset.arg); if (!h) return toast('That note isn’t here.'); if (h.locked) return toast(`It unlocks ${h.label || unlockText(h.unlockAt)}.`); SHEET_LIVE = null;
  openSheet(`<div class="envelope" style="text-align:center;padding:10px 0"><p style="font-size:54px;margin:0">💌</p><p class="dim small">From ${esc(nameOf(h.owner))}${h.label ? ` · ${esc(h.label)}` : ''}</p></div>${voicePlayer(h.voice)}${h.body ? `<div class="glass card" style="white-space:pre-wrap;font-size:18px;line-height:1.5">${esc(h.body)}</div>` : ''}${h.owner === ME.id ? '' : `<button type="button" class="btn ghost" data-act="handoffNew">Write one back</button>`}`); };
function handoffForm() {
  if (!PARTNER) return '<h2>Note for later</h2><p class="dim">Your partner needs to join first.</p>';
  const now = Date.now(), ends = D.shift.filter(s => s.owner === PARTNER.id && WORKS.includes(s.status) && s.end).map(s => { const [h, m] = s.end.split(':').map(Number), d = new Date(s.date + 'T00:00:00'); if (s.overnight) d.setDate(d.getDate() + 1); d.setHours(h, m, 0, 0); return { at: +d, s }; }).filter(x => x.at > now && x.at < now + 14 * 864e5).sort((a, b) => a.at - b.at).slice(0, 6);
  const sent = D.handoff.filter(h => h.owner === ME.id).sort((a, b) => b.unlockAt - a.unlockAt).slice(0, 8);
  return `<h2>💌 A note for when ${esc(PARTNER.name)} gets off</h2><form data-act="handoffSave">
  <div class="field"><label for="hoB">Your note</label>${ta('hoB', '', 5)}</div>
  ${recorderHtml()}
  <div class="field"><label>Unlocks</label><div class="list glass card" style="padding:2px 12px">${ends.map((x, i) => `<label class="li" style="gap:10px"><input type="radio" name="hoW" value="${x.at}" data-label="when you get off ${esc(new Date(x.at).toLocaleString(undefined, { weekday: 'short', hour: 'numeric', minute: '2-digit' }))}" ${i === 0 ? 'checked' : ''}><span class="grow">When ${esc(PARTNER.name)} gets off<span class="dim tiny" style="display:block">${esc(unlockText(x.at))}</span></span></label>`).join('') || `<div class="li dim small">No upcoming shifts for ${esc(PARTNER.name)} — pick a time below.</div>`}
    <label class="li" style="gap:10px"><input type="radio" name="hoW" value="custom" ${ends.length ? '' : 'checked'}><span class="grow">At a time I pick</span></label></div>
    <input id="hoT" type="datetime-local" style="margin-top:8px" aria-label="Unlock time"></div>
  <label class="row" style="margin-bottom:12px"><input id="hoS" type="checkbox"><span class="small">Total surprise — don’t even tell ${esc(PARTNER.name)} a note is waiting</span></label>
  <button class="btn">Seal it</button></form>
  ${sent.length ? `<h3 style="font-size:16px;margin:16px 2px 6px">Sent</h3><div class="glass card list" style="padding:2px 12px">${sent.map(h => `<div class="li"><span class="grow small">${h.voice ? '🎙️ ' : ''}${esc(h.body.slice(0, 50))}${h.body.length > 50 ? '…' : ''}<span class="dim tiny" style="display:block">${h.unlockAt > Date.now() ? `🔒 Unlocks ${esc(h.label || unlockText(h.unlockAt))}` : '✓ Unlocked'}</span></span><button type="button" class="tag" data-act="handoffDelete" data-arg="${esc(h.id)}">Delete</button></div>`).join('')}</div>` : ''}
  <p class="dim tiny" style="margin-top:10px">The server keeps it sealed until then — ${esc(PARTNER.name)} can’t open it early.</p>`;
}
ACT.handoffNew = () => { SHEET_LIVE = null; recReset(); openSheet(handoffForm()); };
ACT.handoffSave = async (el, e) => {
  e.preventDefault(); const pick = document.querySelector('[name="hoW"]:checked'); let at, label = '';
  if (!pick || pick.value === 'custom') { const v = $('#hoT').value; if (!v) return toast('Pick when it unlocks'); at = +new Date(v); label = new Date(at).toLocaleString(undefined, { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }); } else { at = Number(pick.value); label = pick.dataset.label; }
  if (!Number.isFinite(at)||at<=Date.now())return toast('Choose a future time');
  if (!$('#hoB').value.trim() && !REC.blob) return toast('Write a note or record one');
  let voice = ''; try { voice = await uploadVoice(at); } catch (x) { return toast(x.message); }
  if (await save('handoff', { body: $('#hoB').value, unlockAt: at, label, tease: !$('#hoS').checked, voice })) { toast('Sealed 💌'); openSheet(handoffForm()); }
};
ACT.handoffDelete = async el => { const h = D.handoff.find(x => x.id === el.dataset.arg); if (await remove('handoff', el.dataset.arg)) { if (h && h.voice) await remove('audio', h.voice).catch(() => {}); openSheet(handoffForm()); } };


// ---------- Countdown to the next day off (from confirmed schedules only) ----------
const OFF_KINDS = ['off', 'pto', 'vacation'];
const isOff = (iso, uid) => { const sh = shiftsOn(iso, uid); return sh.length > 0 && sh.every(x => OFF_KINDS.includes(x.status)); };
const nextOff = (uid, span = 28) => { const t = todayIso(); for (let i = 0; i <= span; i++) { const d = isoAdd(t, i); if (isOff(d, uid)) return { d, n: i, kind: shiftsOn(d, uid)[0].status }; } return null; };
const bothOff = (span = 28) => { if (!PARTNER) return null; const t = todayIso(); for (let i = 0; i <= span; i++) { const d = isoAdd(t, i); if (isOff(d, ME.id) && isOff(d, PARTNER.id)) return { d, n: i }; } return null; };
const offWhen = x => x.n === 0 ? 'today' : x.n === 1 ? 'tomorrow' : x.n < 7 ? `on ${fmtDate(x.d, { weekday: 'long' })}` : `on ${fmtDate(x.d, { weekday: 'short', month: 'short', day: 'numeric' })}`;
function dayOffCard() {
  const mine = nextOff(ME.id), theirs = PARTNER && nextOff(PARTNER.id), both = bothOff();
  if (!mine && !theirs) return D.shift.some(x => x.owner === ME.id && x.date >= todayIso()) ? '' : `<section class="glass card row" style="gap:12px"><span style="font-size:26px">🎉</span><span class="grow small">Add your days off (or import a schedule screenshot) to see a countdown to your next one.</span><button type="button" class="tag" data-act="importShots" aria-label="Add shifts from a screenshot">📷</button></section>`;
  const big = mine ? (mine.n === 0 ? '<span class="head" style="font-size:30px">You’re off today 🎉</span>' : `<span class="head" style="font-size:44px;line-height:1">${mine.n}</span><span class="small" style="display:block">day${mine.n === 1 ? '' : 's'} until your ${mine.kind === 'vacation' ? 'vacation' : mine.kind === 'pto' ? 'PTO' : 'day off'} · ${esc(fmtDate(mine.d, { weekday: 'long' }))}</span>`) : '<span class="small dim">No day off confirmed in the next 4 weeks.</span>';
  const plan = both || mine;
  return `<section class="glass card" aria-labelledby="hOff"><h3 id="hOff">🎉 Next day off</h3><div style="margin:8px 0 4px">${big}</div>
  ${theirs ? `<p class="small" style="margin:6px 0 0">${esc(PARTNER.name)} is off ${esc(offWhen(theirs))}</p>` : ''}
  ${both ? `<p class="small" style="margin:4px 0 0;color:var(--accent);font-weight:700">💜 You’re both off ${esc(offWhen(both))}</p>` : ''}
  ${plan ? `<div class="btns" style="margin-top:10px"><button type="button" class="btn ghost" data-act="dateNew" data-arg="${plan.d}|${11 * 60}|${23 * 60}">Plan something${both ? ' together' : ''}</button><button type="button" class="btn ghost" data-act="planNew" data-arg='${esc(JSON.stringify({ date: plan.d }))}'>Loose plan</button></div>` : ''}</section>`;
}

// ---------- Safe home ----------
ACT.homeSafe = async () => {
  const s = D.status.find(x => x.owner === ME.id), item = { state: 'home', text: '', until: Date.now() + 12 * 3600000 }; if (s) Object.assign(item, { id: s.id, version: s.version });
  if (await save('status', item)) { closeSheet(); refresh(); toast(PARTNER ? `${PARTNER.name} knows you’re home 🏠` : 'Checked in 🏠'); }
};
const shiftEndedToday = () => shiftsOn(todayIso(), ME.id).some(s => WORKS.includes(s.status) && s.end && s.status !== 'cancelled' && tmin(s.start) <= new Date().getHours() * 60 + new Date().getMinutes() + 60);

// ---------- Voice notes ----------
const REC = { mr: null, chunks: [], blob: null, url: '', secs: 0, t: 0, started: 0, stream: null };
const recMime = () => { const M = window.MediaRecorder; if (!M) return ''; for (const t of ['audio/mp4', 'audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus']) if (M.isTypeSupported && M.isTypeSupported(t)) return t; return ''; };
function recorderHtml() {
  if (!window.MediaRecorder || !navigator.mediaDevices) return '<p class="dim tiny">This browser can’t record voice notes.</p>';
  return `<div id="recBox" class="glass card row" style="gap:10px;margin:0 0 12px">${REC.blob ? `<audio controls src="${REC.url}" style="flex:1;min-width:0;height:40px"></audio><button type="button" class="tag" data-act="recClear" aria-label="Delete this recording">✕</button>` : REC.mr ? `<span style="width:12px;height:12px;border-radius:50%;background:var(--bad)" aria-hidden="true"></span><span class="grow" id="recTime" role="timer">0:00</span><button type="button" class="btn" style="width:auto;padding:10px 16px" data-act="recStop">Stop</button>` : `<button type="button" class="btn ghost" data-act="recStart">🎙️ Record a voice note</button><span class="dim tiny">Up to 2 minutes</span>`}</div>`;
}
const redrawRec = () => { const b = $('#recBox'); if (b) b.outerHTML = recorderHtml(); };
ACT.recStart = async () => {
  try {
    REC.stream = await navigator.mediaDevices.getUserMedia({ audio: true }); const type = recMime();
    REC.mr = new MediaRecorder(REC.stream, type ? { mimeType: type, audioBitsPerSecond: 64000 } : undefined); REC.chunks = [];
    REC.mr.ondataavailable = e => { if (e.data && e.data.size) REC.chunks.push(e.data); };
    REC.mr.onstop = () => { REC.blob = new Blob(REC.chunks, { type: REC.mr.mimeType || type || 'audio/webm' }); REC.url = URL.createObjectURL(REC.blob); REC.secs = Math.round((Date.now() - REC.started) / 1000); REC.stream.getTracks().forEach(t => t.stop()); REC.mr = null; clearInterval(REC.t); redrawRec(); };
    REC.started = Date.now(); REC.mr.start(); redrawRec();
    REC.t = setInterval(() => { const s = Math.round((Date.now() - REC.started) / 1000), el = $('#recTime'); if (el) el.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; if (s >= 120) ACT.recStop(); }, 250);
  } catch { toast('DayWeaver needs microphone access to record. You can allow it in your phone’s settings.'); }
};
ACT.recStop = () => { if (REC.mr && REC.mr.state !== 'inactive') REC.mr.stop(); };
ACT.recClear = () => { if (REC.url) URL.revokeObjectURL(REC.url); Object.assign(REC, { blob: null, url: '', secs: 0 }); redrawRec(); };
const recReset = () => { if (REC.mr) { try { REC.mr.stop(); } catch {} } if (REC.url) URL.revokeObjectURL(REC.url); Object.assign(REC, { mr: null, chunks: [], blob: null, url: '', secs: 0 }); };
async function uploadVoice(sealUntil = 0) {
  if (!REC.blob) return '';
  const fd = new FormData(); fd.append('audio', REC.blob, REC.blob.type.includes('mp4') ? 'voice.m4a' : 'voice.webm'); fd.append('secs', REC.secs); if (sealUntil) fd.append('sealUntil', sealUntil);
  const r = await fetch('/api/dw/audio', { method: 'POST', credentials: 'same-origin', body: fd }), j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || 'The voice note couldn’t be saved.');
  upsert('audio', j.item); recReset(); return j.item.id;
}
const voicePlayer = id => id && D.audio.some(a => a.id === id) ? `<div class="glass card row" style="gap:10px">🎙️<audio controls preload="metadata" src="/api/dw/audio?id=${encodeURIComponent(id)}" style="flex:1;min-width:0;height:40px" aria-label="Voice note"></audio></div>` : '';

// ---------- Rain checks ----------
let RAIN_PENDING = '';
const openRain = () => D.raincheck.filter(r => r.status === 'open').sort((a, b) => (a.from || '').localeCompare(b.from || ''));
function rainCard() {
  const list = openRain(); if (!list.length) return '';
  const free = PARTNER ? freeEvenings(14) : [];
  return `<div class="glass card" style="padding:8px 14px"><h3>☔ Rain checks</h3><p class="dim tiny" style="margin:2px 0 6px">Plans that fell through. DayWeaver brings them back when you’re both free.</p>${list.map(r => `<div class="row" style="padding:8px 0"><span class="grow"><b>${esc(r.title)}</b><span class="dim tiny" style="display:block">${esc([r.from ? `Was ${fmtDate(r.from, { weekday: 'short', month: 'short', day: 'numeric' })}` : '', r.location].filter(Boolean).join(' · '))}</span></span><button type="button" class="tag" data-act="rainPlan" data-arg="${esc(r.id)}${free[0] ? `|${free[0].iso}|${free[0].a}|${free[0].b}` : ''}">${free[0] ? `Plan ${esc(whenLabel(free[0].iso).toLowerCase())}` : 'Plan it'}</button><button type="button" class="tag" data-act="rainDrop" data-arg="${esc(r.id)}" aria-label="Let “${esc(r.title)}” go">✕</button></div>`).join('')}</div>`;
}
ACT.rainCheck = async el => {
  const ev = D.event.find(x => x.id === el.dataset.arg); if (!ev) return;
  const r = await save('raincheck', { title: ev.title, location: ev.location, notes: ev.notes, ideaId: ev.ideaId || '', from: ev.date, start: ev.allDay ? '' : ev.start }); if (!r) return;
  if (await remove('event', ev.id)) { closeSheet(); refresh(); toast('Saved as a rain check ☔ — it’ll come back when you’re both free'); }
};
ACT.rainPlan = el => { const [id, iso, a, b] = el.dataset.arg.split('|'), r = D.raincheck.find(x => x.id === id); if (!r) return toast('That rain check is gone.'); RAIN_PENDING = id; SHEET_LIVE = null; openSheet(planForm({ ideaId: r.ideaId, title: r.title, location: r.location, iso: iso || '', a: a ? Number(a) : undefined, b: b ? Number(b) : undefined, rain: true })); };
ACT.rainDrop = async el => { const r = D.raincheck.find(x => x.id === el.dataset.arg); if (!confirm(`Let “${r.title}” go?`)) return; if (await remove('raincheck', r.id)) { if (SHEET_LIVE) SHEET_LIVE(); refresh(); } };

// ---------- Pulse ----------
const buzz = () => { try { if (navigator.vibrate && (!navigator.userActivation || navigator.userActivation.hasBeenActive)) navigator.vibrate([30, 60, 30]); } catch {} };
function heartsBurst() {
  if (document.documentElement.classList.contains('calm') || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const box = document.createElement('div'); box.className = 'hearts'; box.setAttribute('aria-hidden', 'true');
  box.innerHTML = Array.from({ length: 14 }, (_, i) => `<i style="left:${10 + (i * 53) % 80}%;animation-delay:${(i % 7) * 0.08}s;font-size:${18 + (i * 7) % 18}px">💜</i>`).join('');
  document.body.appendChild(box); setTimeout(() => box.remove(), 2200);
}
async function sendPulse(back) { try { await api('pulse', back ? { back: true } : {}); heartsBurst(); buzz(); toast(back ? 'Sent one back 💜' : `${PARTNER ? PARTNER.name : 'They'}’ll feel that 💜`); } catch (x) { toast(x.message); } }
ACT.pulse = () => sendPulse(false);
ACT.pulseBack = () => sendPulse(true);
// a pulse arriving while DayWeaver is open
async function checkPulse() { try { const b = await loadInbox(); const p = b.items.find(i => i.cat === 'pulse' && !i.read && Date.now() - i.at < 60000); if (p?.act==='receiveHug') return Living.received(p); if (p) { heartsBurst(); buzz(); snack(p.title, p.act === 'pulseBack' ? () => { api('inbox-act', { id: p.id }).catch(() => {}); sendPulse(true); } : null); const u = $('#snack button'); if (u) u.textContent = 'Send one back'; } } catch {} }

// ---------- Mood weather ----------
const MOODS = { sunny: ['☀️', 'Great day'], partly: ['⛅', 'Okay'], rainy: ['🌧️', 'Rough day'], stormy: ['⛈️', 'Need extra love'] };
const moodOf = uid => D.mood.filter(m => m.owner === uid && m.date === todayIso()).sort((a, b) => b.updated - a.updated)[0];
function moodPicker() {
  const m = moodOf(ME.id);
  return `<div class="row" style="gap:8px;margin-top:8px;flex-wrap:wrap"><span class="small dim" style="width:100%">${m ? 'Your day:' : 'How’s your day?'}</span>${Object.entries(MOODS).map(([k, [em, n]]) => `<button type="button" class="chip ${m && m.weather === k ? 'on' : ''}" data-act="moodSet" data-arg="${k}" aria-label="${n}" aria-pressed="${!!(m && m.weather === k)}">${em} <span class="small">${n}</span></button>`).join('')}</div>`;
}
async function saveMood(weather, note) {
  const m = moodOf(ME.id), item = { date: todayIso(), weather, note: note ?? (m ? m.note : '') }; if (m) Object.assign(item, { id: m.id, version: m.version });
  const r = await save('mood', item); if (r) { refresh(); toast(['rainy', 'stormy'].includes(weather) && PARTNER ? `${PARTNER.name} will know to go easy 💜` : 'Got it'); } return r;
}
ACT.moodSet = el => {
  const w = el.dataset.arg;
  if (!['rainy', 'stormy'].includes(w)) return saveMood(w, '');
  SHEET_LIVE = null;
  openSheet(`<h2>${MOODS[w][0]} ${MOODS[w][1]}</h2><p class="dim small" style="margin:-6px 0 12px">${PARTNER ? `${esc(PARTNER.name)} gets a gentle heads-up.` : ''} Add a few words if you want — or don’t.</p><form data-act="moodNote" data-arg="${w}"><input id="mdN" maxlength="80" placeholder="e.g. Long shift, need quiet" aria-label="A few words (optional)"><button class="btn" style="margin-top:10px">Share</button></form>`);
};
ACT.moodNote = async (el, e) => { e.preventDefault(); if (await saveMood(el.dataset.arg, $('#mdN').value)) closeSheet(); };
function careIdeas(p) {
  const t = todayIso(), out = [], late = shiftsOn(t, p.id).filter(s => WORKS.includes(s.status) && s.end && tmin(s.end) > new Date().getHours() * 60 + new Date().getMinutes());
  out.push(`<button type="button" class="btn ghost" data-act="pulse">💜 Send a Pulse</button>`);
  if (late.length) out.push(`<button type="button" class="btn ghost" data-act="handoffNew">💌 A note for when ${esc(p.name)} gets off at ${esc(tfmt(tmin(late[0].end)))}</button>`);
  const chores = openTasks(x => x.due && x.due <= t && ((x.assign === 'person' || x.assign === 'rotate') && x.who === p.id));
  for (const c of chores.slice(0, 3)) out.push(`<button type="button" class="btn ghost" data-act="moodTake" data-arg="${esc(c.id)}">🧹 I’ll do “${esc(c.title)}” today</button>`);
  const fav = restaurants().filter(i => (i.ratings || {})[p.id] === 'yes'), dinner = mealsOn(t).some(m => m.slot === 'dinner');
  if (fav.length) { const f = fav[Math.floor(Date.now() / 864e5) % fav.length]; out.push(`<button type="button" class="btn ghost" data-act="ideaOpen" data-arg="${esc(f.id)}">🍽️ Bring home ${esc(f.title)} (${esc(p.name)} loved it)</button>`); }
  else if (!dinner) out.push(`<button type="button" class="btn ghost" data-act="mealSlot" data-arg="${t}|dinner">🍽️ Take care of dinner tonight</button>`);
  return out.join('');
}
function moodCareCard() {
  if (!PARTNER) return ''; const m = moodOf(PARTNER.id); if (!m || !['rainy', 'stormy'].includes(m.weather)) return '';
  return `<section class="glass card" aria-labelledby="hCare" style="border-color:color-mix(in srgb,var(--accent) 45%,var(--line))"><h3 id="hCare">${MOODS[m.weather][0]} ${esc(PARTNER.name)}${m.weather === 'stormy' ? ' could use some gentleness today' : '’s having a rough day'}</h3>${m.note ? `<p class="small" style="margin:6px 0 0">“${esc(m.note)}”</p>` : ''}<div style="display:grid;gap:8px;margin-top:10px">${careIdeas(PARTNER)}</div></section>`;
}
ACT.moodCare = async () => { await loadData(['mood', 'task']).catch(() => {}); SHEET_LIVE = null; const c = moodCareCard(); openSheet(c ? c.replace('<section class="glass card"', '<section') : `<h2>All good</h2><p class="dim">${PARTNER ? esc(PARTNER.name) + '’s' : 'Their'} day looks better now.</p>`); };
ACT.moodTake = async el => { const t = D.task.find(x => x.id === el.dataset.arg); if (!t) return; if (await save('task', strip(t, { assign: 'me', who: ME.id }))) { toast(`You’ve got “${t.title}” 💪`); if ($('#sheet') && $('#sheet').classList.contains('open')) ACT.moodCare(); refresh(); } };

// ---------- What should we eat? / Dinner duel ----------
const EAT_KINDS = { fast: ['🍔', 'Fast food'], sit: ['🍽️', 'Sit-down'], sweet: ['☕', 'Coffee & dessert'], bar: ['🍺', 'Bars & breweries'] };
const EATS = { eat: { kinds: ['fast', 'sit'], radius: 5, where: 'home', open: true }, duel: { kinds: ['fast', 'sit'], radius: 5, where: 'home', open: true } };
let EM = 'eat', EAT = EATS.eat;
const setMode = m => { EM = m === 'duel' ? 'duel' : 'eat'; EAT = EATS[EM]; };
const modeOf = r => r && ['duel', 'roll'].includes(r.mode) ? r.mode : 'eat';
const eatRound = (m = EM) => D.eatround.find(r => modeOf(r) === m);
const EAT_TITLE = { eat: '🍔 What should we eat?', duel: '🥘 Dinner duel' };
function homeAreaBox() {
  const n = homeNear();
  return `<h3 style="font-size:17px;margin:22px 0 6px">Home area</h3><p class="dim small" style="margin:0 2px 10px">Used for your dashboard forecast, restaurants and nearby places. A rough area (about half a mile), never your address.</p>
  <div class="glass card" style="margin-bottom:10px"><span class="dim tiny" style="display:block">Now</span><b id="haNow">${n ? esc(String(n.label || '').replace(/^[,\s]+/, '')) : 'Not set yet'}</b></div>
  <form data-act="homeAreaSave" class="row" style="gap:8px"><input id="haQ" maxlength="80" class="grow" placeholder="Town or ZIP (e.g. 23453)" aria-label="Home town or ZIP" autocomplete="postal-code"><button class="btn" style="width:auto;padding:12px 16px">${n ? 'Change' : 'Save'}</button></form>
  ${n ? '<button type="button" class="btn ghost" style="margin-top:10px" data-act="homeAreaClear">Remove home area</button>' : ''}`;
}
ACT.homeAreaSave = async (el, e) => { e.preventDefault(); const q = $('#haQ').value.trim(); if (!q) return toast('Type a town or ZIP'); try { const r = await api('eat-home', { q }); HH = { ...HH, near: JSON.stringify(r.near) }; syncSky(); toast(`Home area: ${r.near.label}`); openSheet(SHEETS.household()); } catch (x) { toast(x.message); } };
ACT.homeAreaClear = async () => { if (!confirm('Remove your home area? “Home” searches will ask for it again.')) return; try { await api('eat-home', { clear: true }); HH = { ...HH, near: null }; syncSky(); toast('Home area removed'); openSheet(SHEETS.household()); } catch (x) { toast(x.message); } };
const homeNear = () => { try { return HH && HH.near ? JSON.parse(HH.near) : null; } catch { return null; } };
const placeUrl = p => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(p.lat != null ? `${p.name} ${p.lat},${p.lon}` : p.name)}`;
const eatOthers = r => [PARTNER, ...(r.guests || []).map(g => ({ name: g.name }))].filter(Boolean);
function eatStartSheet() {
  const near = homeNear(), duel = EM === 'duel';
  return `<h2>${EAT_TITLE[EM]}</h2><p class="dim small" style="margin:-6px 0 12px">${duel ? `Cook at home or go out? Your recipes — ranked by what’s in the pantry — go up against real places nearby. The first card you both say yes to wins${PARTNER ? ` — ${esc(PARTNER.name)} can swipe now or later` : ''}.` : `You each swipe through real places nearby. The first one you both say yes to wins${PARTNER ? ` — ${esc(PARTNER.name)} can swipe now or later` : ''}.`}</p>
  ${duel && !D.recipe.length && !D.leftover.some(x => x.status === 'open') ? `<div class="glass card" style="border-color:var(--warn)"><p class="small" style="margin:0">Add a few recipes first — they’re the “cook at home” side.</p><button type="button" class="btn ghost" style="margin-top:8px" data-act="recipeNew">Add a recipe</button></div>` : ''}
  <div class="field"><label>${duel ? 'Going out means' : 'Kinds of places'}</label><div class="chips" style="flex-wrap:wrap;overflow:visible">${Object.entries(EAT_KINDS).map(([k, [em, n]]) => `<button type="button" class="chip ${EAT.kinds.includes(k) ? 'on' : ''}" data-act="eatKind" data-arg="${k}" aria-pressed="${EAT.kinds.includes(k)}">${em} ${n}</button>`).join('')}</div></div>
  <div class="field"><label for="eatR">Within <b id="eatRv">${EAT.radius}</b> mile${EAT.radius === 1 ? '' : 's'}</label><input id="eatR" type="range" min="1" max="25" step="1" value="${EAT.radius}" data-act="eatRadius" style="width:100%;padding:0;accent-color:var(--accent)" aria-valuetext="${EAT.radius} miles"><div class="spread tiny dim"><span>1 mi</span><span>25 mi</span></div></div>
  <div class="field"><label>Around</label><div class="list glass card" style="padding:2px 12px">
    <label class="li" style="gap:10px"><input type="radio" name="eatW" value="home" ${EAT.where === 'home' ? 'checked' : ''} data-act="eatWhere"><span class="grow">Home${near ? ` · ${esc(near.label)}` : ''}<span class="dim tiny" style="display:block">${near ? 'Your home area' : 'Not set yet'}</span></span>${near ? '<button type="button" class="tag" data-act="eatHomeEdit">Change</button>' : ''}</label>
    <label class="li" style="gap:10px"><input type="radio" name="eatW" value="here" ${EAT.where === 'here' ? 'checked' : ''} data-act="eatWhere"><span class="grow">Where I am now<span class="dim tiny" style="display:block">Asks for your location this once, rounded to about half a mile, not saved</span></span></label>
    <label class="li" style="gap:10px"><input type="radio" name="eatW" value="else" ${EAT.where === 'else' ? 'checked' : ''} data-act="eatWhere"><span class="grow">Somewhere else<span class="dim tiny" style="display:block">Another town or ZIP — great for trips</span></span></label></div>
    <div id="eatHomeBox" ${EAT.where === 'home' && !near ? '' : 'hidden'}><form data-act="eatHomeSave" class="row" style="gap:8px;margin-top:8px"><input id="eatHq" maxlength="80" placeholder="Your town or ZIP" class="grow" aria-label="Home town or ZIP"><button class="btn" style="width:auto;padding:12px 16px">Save</button></form><p class="dim tiny" style="margin:4px 2px 0">Saved for both of you as a rough area (about half a mile), not your address.</p></div>
    <input id="eatElse" maxlength="80" placeholder="Town or ZIP (e.g. Norfolk, VA)" aria-label="Town or ZIP" style="margin-top:8px" ${EAT.where === 'else' ? '' : 'hidden'}></div>
  <label class="row" style="margin-bottom:12px"><input id="eatO" type="checkbox" ${EAT.open ? 'checked' : ''}><span class="small">Only places open now<span class="dim tiny" style="display:block">Places without listed hours still show, marked “hours unknown”</span></span></label>
  <button type="button" class="btn" data-act="eatGo">Start swiping</button>
  <p class="dim tiny" style="margin-top:10px">Places come from OpenStreetMap: your phone asks their free servers directly, sending only the search area (like visiting any website, they see your phone’s internet address). Never your name or anything else in DayWeaver.${duel ? ' Recipes and pantry stay in DayWeaver.' : ''}</p>`;
}
ACT.eatOpen = async el => { setMode(el && el.dataset && el.dataset.arg); SHEET_LIVE = null; await loadData(EM === 'duel' ? ['eatround', 'leftover', 'recipe'] : ['eatround']).catch(() => {}); const r = eatRound(); if (r && (r.match || r.started > Date.now() - 12 * 3600000)) return showEat(); openSheet(eatStartSheet()); };
ACT.duelOpen = () => ACT.eatOpen({ dataset: { arg: 'duel' } });
ACT.eatNew = () => { SHEET_LIVE = null; openSheet(eatStartSheet()); };
// end the round for both of you (a new one also ends the old one); "Start over" ends it and opens the settings
async function endRound() { const r = eatRound(); if (!r) return true; if (!confirm(`End this round${PARTNER ? ` for you and ${PARTNER.name}` : ''}? Nobody’s swipes are kept.`)) return false; try { await api('eat-end', { id: r.id }); D.eatround = D.eatround.filter(x => x.id !== r.id); refresh(); return true; } catch (x) { toast(x.message); return false; } }
ACT.eatEnd = async () => { if (await endRound()) { SHEET_LIVE = null; closeSheet(); toast('Round ended'); } };
ACT.eatRestart = async () => { if (await endRound()) { SHEET_LIVE = null; openSheet(eatStartSheet()); } };
ACT.eatKind = el => { const k = el.dataset.arg; EAT.kinds = EAT.kinds.includes(k) ? EAT.kinds.filter(x => x !== k) : [...EAT.kinds, k]; el.classList.toggle('on'); el.setAttribute('aria-pressed', EAT.kinds.includes(k)); };
ACT.eatRadius = el => { EAT.radius = Number(el.value); $('#eatRv').textContent = EAT.radius; el.setAttribute('aria-valuetext', `${EAT.radius} miles`); el.closest('.field').querySelector('label').lastChild.textContent = ` mile${EAT.radius === 1 ? '' : 's'}`; };
ACT.eatWhere = el => { EAT.where = el.value; $('#eatElse').hidden = EAT.where !== 'else'; $('#eatHomeBox').hidden = !(EAT.where === 'home' && !homeNear()); if (EAT.where === 'else') $('#eatElse').focus(); };
ACT.eatHomeEdit = e => { $('#eatHomeBox').hidden = false; $('#eatHq').focus(); };
ACT.eatHomeSave = async (el, e) => { e.preventDefault(); try { const r = await api('eat-home', { q: $('#eatHq').value }); HH = { ...HH, near: JSON.stringify(r.near) }; syncSky(); toast(`Home area: ${r.near.label}`); openSheet(eatStartSheet()); } catch (x) { toast(x.message); } };
const here = () => new Promise((res, rej) => { if (!navigator.geolocation) return rej(new Error('This phone can’t share its location.')); navigator.geolocation.getCurrentPosition(p => res({ lat: Math.round(p.coords.latitude * 100) / 100, lon: Math.round(p.coords.longitude * 100) / 100 }), () => rej(new Error('Location wasn’t allowed. Use your home area or type a town instead.')), { enableHighAccuracy: false, maximumAge: 600000, timeout: 15000 }); });
// OpenStreetMap's public search servers refuse requests from Cloudflare's network (where DayWeaver's server runs), so the
// phone asks them itself: the main server first, a backup if it's slow or says no, and whichever answers first wins.
function osmFromPhone(query, servers, { stagger = 3000, deadline = 30000 } = {}) {
  return new Promise((resolve, reject) => {
    const ctls = [], errs = [], started = new Set(), timers = []; let done = false;
    const finish = (ok, v) => { if (done) return; done = true; timers.forEach(clearTimeout); ctls.forEach(c => c.abort()); ok ? resolve(v) : reject(v); };
    const go = i => {
      if (done || i >= servers.length || started.has(i)) return; started.add(i);
      const c = new AbortController(), host = new URL(servers[i]).host, t0 = Date.now(); ctls.push(c);
      fetch(servers[i], { method: 'POST', signal: c.signal, headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'data=' + encodeURIComponent(query), credentials: 'omit', referrerPolicy: 'no-referrer' })
        .then(async r => { const text = await r.text(); if (!r.ok || /^\s*</.test(text)) { const plain = text.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim(), at = plain.search(/error|remark|capacity|timeout|rate/i); throw new Error(`${host} ${r.status}: ${plain.slice(Math.max(0, at), Math.max(0, at) + 160)}`); } finish(true, { text, host, ms: Date.now() - t0 }); })
        .catch(e => { if (done) return; errs.push(e && e.name === 'AbortError' ? `${host} stopped` : String(e && e.message || e)); go(i + 1); if (errs.length >= servers.length) finish(false, Object.assign(new Error('OpenStreetMap’s places search isn’t answering right now. Try again in a few minutes.'), { why: errs.join(' | ') })); });
    };
    go(0); for (let i = 1; i < servers.length; i++) timers.push(setTimeout(() => go(i), stagger * i));
    timers.push(setTimeout(() => finish(false, Object.assign(new Error('OpenStreetMap’s places search is very busy right now. Try a smaller distance, or try again in a few minutes.'), { why: `no answer in ${deadline / 1000}s ${errs.join(' | ')}` })), deadline));
  });
}
const milesApart = (a, b) => { const r = x => x * Math.PI / 180, dA = r(b.lat - a.lat), dO = r(b.lon - a.lon); const h = Math.sin(dA / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(dO / 2) ** 2; return 7917.6 * Math.asin(Math.sqrt(h)); };
// tab-separated rows -> [type, id, lat, lon, name, amenity, shop, craft, cuisine, hours], the nearest 300 inside the distance
function osmRows(text, center, radius) {
  const rows = [];
  for (const line of text.split('\n')) { const c = line.split('\t'); if (c.length < 10 || !/^(node|way|relation)$/.test(c[0]) || !c[2] || !c[3] || !c[4]) continue; const lat = Number(c[2]), lon = Number(c[3]); const d = milesApart(center, { lat, lon }); if (d > radius * 1.05) continue; rows.push([d, [c[0], c[1], lat, lon, ...c.slice(4, 24).map((x, i) => (x || '').slice(0, i === 18 ? 160 : i >= 13 && i <= 15 ? 200 : 80))]]); }
  return rows.sort((a, b) => a[0] - b[0]).slice(0, 200).map(r => r[1]);
}
ACT.eatGo = async el => {
  EAT.open = $('#eatO').checked; if (!EAT.kinds.length) return toast('Pick at least one kind of place');
  if (EM === 'duel' && !D.recipe.length && !D.leftover.some(x => x.status === 'open')) return toast('Add a few recipes first');
  const body = { mode: EM, kinds: EAT.kinds, radius: EAT.radius, openNow: EAT.open }, where = {};
  const label = t => { el.textContent = t; };
  try {
    if (EAT.where === 'here') Object.assign(where, await here());
    else if (EAT.where === 'else') { const w = $('#eatElse').value.trim(); if (!w) return toast('Type a town or ZIP'); where.where = w; }
    else if (!homeNear()) { $('#eatHomeBox').hidden = false; return toast('Set your home area first'); }
    el.disabled = true; label('Finding the area…');
    const area = await api('eat-area', { ...where, kinds: EAT.kinds, radius: EAT.radius });
    if (area.cached) { label('Shuffling the deck…'); await api('eat-start', { ...body, center: area.center, cached: true }); await loadData(['eatround']); return showEat(); }
    label('Asking OpenStreetMap…');
    let osm = null, why = '';
    if (area.osmDown) why = 'skipped: down in the last 15 minutes';
    else try { osm = await osmFromPhone(area.query, area.servers); }
    catch (e) {
      why = e.why || e.message;
      // their servers say to retry when they're full: one more go at the first two after a short wait
      if (!/no answer in/.test(why)) { label('OpenStreetMap is busy, retrying…'); await new Promise(r => setTimeout(r, 3000)); try { osm = await osmFromPhone(area.query, area.servers.slice(0, 2), { stagger: 2000, deadline: 15000 }); } catch (e2) { why += ' || retry: ' + (e2.why || e2.message); } }
    }
    if (osm) { label('Shuffling the deck…'); await api('eat-start', { ...body, center: area.center, places: osmRows(osm.text, area.center, EAT.radius), from: osm.host, ms: osm.ms }); }
    else { label('Using the backup place finder…'); await api('eat-start', { ...body, center: area.center, finder: true, why: area.osmDown ? '' : why.slice(0, 600) }); }
    await loadData(['eatround']); showEat();
  } catch (x) { toast(x.message); el.disabled = false; el.textContent = 'Start swiping'; }
};
// the top of a card: the place's own photo when OpenStreetMap links one, else an illustrated band in its kind's colors
const HERO = { fast: ['#F2994A', '#EB5757'], sit: ['#6C5CE7', '#A29BFE'], sweet: ['#B07A57', '#E6C29A'], bar: ['#D4A017', '#8E5B1A'], mine: ['#9B51E0', '#F06292'], cook: ['#27AE60', '#6FCF97'], leftover: ['#E67E22', '#F2C94C'] };
// a photo of the place if OpenStreetMap links one, else the chain's logo on white, else an emoji for the food
const cardHero = p => { const [a, b] = HERO[p.kind] || HERO.sit; return `<div aria-hidden="true" style="position:absolute;left:0;right:0;top:0;height:150px;background:linear-gradient(135deg,${a},${b});display:grid;place-items:center;font-size:64px">${cardEmoji(p)}${p.img ? `<img src="${esc(p.img)}" alt="" loading="lazy" referrerpolicy="no-referrer" data-hero="1" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover">` : p.logo ? `<span data-hero="1" style="position:absolute;inset:0;background:#fff;display:grid;place-items:center"><img src="${esc(p.logo)}" alt="" loading="lazy" referrerpolicy="no-referrer" data-hero="1" style="max-width:62%;max-height:96px;object-fit:contain"></span>` : ''}</div>`; };
const cardMore = p => {
  const bits = [];
  if (p.addr) bits.push(`<p class="small" style="margin:6px 0 0">📍 ${esc(p.addr)}</p>`);
  if (p.facts && p.facts.length) bits.push(`<p class="tiny" style="margin:6px 0 0;display:flex;gap:6px;flex-wrap:wrap">${p.facts.map(f => `<span class="tag" style="font-size:11px">${esc(f)}</span>`).join('')}</p>`);
  if (p.about) bits.push(`<p class="small dim" style="margin:6px 0 0;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden">${esc(p.about)}</p>`);
  if (p.web) bits.push(`<p class="small" style="margin:6px 0 0"><a href="${esc(p.web)}" target="_blank" rel="noopener noreferrer">🌐 Website</a></p>`);
  return bits.join('');
};
document.addEventListener('error', e => { if (e.target && e.target.dataset && e.target.dataset.hero) { const box = e.target.parentElement; e.target.remove(); if (box && box.dataset.hero) box.remove(); } }, true);  // a photo that won't load leaves the illustration
const FOOD_EMOJI = [[/donut|doughnut|dunkin|krispy/, '🍩'], [/coffee|cafe|caf[eé]|espresso|starbucks|tea/, '☕'], [/ice.?cream|frozen.?yogurt|gelato|custard|dairy.?queen/, '🍦'], [/bakery|pastry|bagel|croissant|cake|cupcake/, '🥐'], [/pizza/, '🍕'], [/mexican|taco|burrito|tex.?mex/, '🌮'], [/sushi|japanese|ramen/, '🍣'], [/chinese|thai|vietnamese|pho|asian|korean/, '🥡'], [/chicken|wings|fried/, '🍗'], [/sandwich|sub|deli|subway|jersey mike/, '🥪'], [/seafood|fish|crab|oyster|shrimp/, '🦐'], [/bbq|barbecue|steak/, '🍖'], [/breakfast|pancake|waffle|diner|ihop/, '🥞'], [/italian|pasta/, '🍝'], [/indian|curry/, '🍛'], [/burger|hamburger|mcdonald|wendy|five guys|cook out|sonic/, '🍔'], [/brewery|beer|pub|bar|tavern/, '🍺'], [/wine/, '🍷']];
const foodEmoji = p => { const t = `${p.cuisine || ''} ${p.name || ''}`.toLowerCase(); for (const [re, e] of FOOD_EMOJI) if (re.test(t)) return e; return null; };
const cardEmoji = p => p.kind === 'leftover' ? '🥡' : p.kind === 'cook' ? '🍳' : p.mine ? (foodEmoji(p) || '💜') : foodEmoji(p) || { fast: '🍟', sit: '🍽️', sweet: '☕', bar: '🍺' }[p.kind] || '🍽️';
const cardTag = p => p.kind === 'leftover' ? 'Already made 🔥' : p.kind === 'cook' ? 'Cook at home' : p.mine ? 'On your list' : EM === 'duel' ? `Go out · ${(EAT_KINDS[p.kind] || ['', 'Food'])[1]}` : (EAT_KINDS[p.kind] || ['', 'Food'])[1];
const cardMeta = p => p.kind === 'leftover' ? `${p.servings} serving${p.servings === 1 ? '' : 's'} left` : p.kind === 'cook' ? [p.cuisine, p.mins ? `${p.mins} min` : ''].filter(Boolean).join(' · ') : [p.cuisine, p.dist != null ? `${p.dist} mi away` : ''].filter(Boolean).join(' · ');
const cardLine = p => p.kind === 'leftover' ? (p.daysLeft <= 0 ? '⏰ Eat it today' : p.daysLeft === 1 ? '⏰ Good until tomorrow' : `Good for ${p.daysLeft} more days`) : p.kind === 'cook' ? (p.need ? (p.missing.length ? `🥫 You have ${p.have} of ${p.need} · need ${esc(p.missing.slice(0, 3).join(', '))}${p.missing.length > 3 ? '…' : ''}` : `🥫 You have everything (${p.need} of ${p.need})`) : '🥫 No ingredients listed') : p.open === true ? '🟢 Open now' : p.open === false ? '🔴 Closed now' : p.mine ? '' : 'Hours unknown';
function guestBox(r) {
  if (modeOf(r) !== 'eat' || r.match) return '';
  const gs = r.guests || [];
  return `<div class="glass card" style="padding:12px 14px;margin:0 0 12px"><div class="row" style="gap:10px"><span style="font-size:22px" aria-hidden="true">👥</span><span class="grow"><b class="small">${gs.length ? `With ${esc(gs.map(g => `${g.name} (${g.n})`).join(', '))}` : 'Eating with friends?'}</b><span class="dim tiny" style="display:block">${r.guestLink ? `Link works until ${esc(new Date(r.guestExp).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }))} · they only see these places` : 'Send a link — they swipe without an account and only see this round'}</span></span></div>
  <div class="row" style="gap:8px;margin-top:10px"><button type="button" class="btn ${r.guestLink ? 'ghost' : ''}" style="padding:10px 12px" data-act="eatInvite">${r.guestLink ? 'New link' : 'Invite friends'}</button>${r.guestLink ? '<button type="button" class="btn ghost" style="padding:10px 12px" data-act="eatInviteOff">Turn off link</button>' : ''}</div>${EAT_LINK && EAT_LINK.id === r.id ? `<input class="tiny" readonly value="${esc(EAT_LINK.url)}" aria-label="Guest link" style="margin-top:8px" data-act="eatLinkSel">` : ''}</div>`;
}
let EAT_LINK = null;
ACT.eatInvite = async () => {
  const r = eatRound('eat'); if (!r) return;
  if (r.guestLink && !confirm('Make a new link? The old one stops working, but friends who already joined stay in.')) return;
  try {
    const res = await api('eat-guest', { id: r.id }), url = location.origin + res.url; EAT_LINK = { id: r.id, url };
    await loadData(['eatround']);
    if (navigator.share) { try { await navigator.share({ title: 'Help us pick a place to eat', text: `${ME.name} wants your vote on where to eat 🍔`, url }); } catch {} }
    else { try { await navigator.clipboard.writeText(url); toast('Link copied'); } catch { toast('Copy the link below'); } }
    if (SHEET_LIVE) SHEET_LIVE();
  } catch (x) { toast(x.message); }
};
ACT.eatInviteOff = async () => { const r = eatRound('eat'); if (!r) return; try { await api('eat-guest', { id: r.id, off: true }); EAT_LINK = null; await loadData(['eatround']); toast('Link turned off'); if (SHEET_LIVE) SHEET_LIVE(); } catch (x) { toast(x.message); } };
ACT.eatLinkSel = el => el.select();
function matchSheet(r, m, best) {
  const saved = m.kind !== 'cook' && restaurants().some(i => i.title.toLowerCase() === m.name.toLowerCase()), all = (r.guests || []).length ? 'You all' : 'You both';
  const top = best ? `<h2 style="margin:6px 0">No one place won everyone</h2><p class="dim small" style="margin:0">Most picked — ${best.yes} of ${best.of} said yes</p>` : `<h2 style="margin:6px 0">${all} picked</h2>`;
  if (m.kind === 'leftover') return `<div style="text-align:center;padding:16px 0 6px"><p style="font-size:54px;margin:0">🔥</p>${top}<p class="head" style="font-size:30px;margin:4px 0">Leftover ${esc(m.name)}</p><p class="dim">Already made — just heat it up</p></div>
    <div style="display:grid;gap:10px;margin-top:8px"><button type="button" class="btn" data-act="leftEat" data-arg="${esc(m.leftoverId)}">We’re eating it tonight</button><button type="button" class="btn ghost" data-act="eatNew">New round</button></div>`;
  if (m.kind === 'cook') {
    const planned = mealsOn(todayIso()).some(x => x.slot === 'dinner' && x.recipeId === m.recipeId);
    return `<div style="text-align:center;padding:16px 0 6px"><p style="font-size:54px;margin:0">🍳</p>${top}<p class="head" style="font-size:30px;margin:4px 0">Cooking ${esc(m.name)}</p><p class="dim">${esc(cardMeta(m))}</p><p class="small">${cardLine(m)}</p></div>
    <div style="display:grid;gap:10px;margin-top:8px">${planned ? '<p class="small" style="text-align:center;margin:0">✓ It’s tonight’s dinner</p>' : `<button type="button" class="btn" data-act="duelPlan" data-arg="${esc(m.recipeId)}">Make it tonight’s dinner</button>`}${m.missing && m.missing.length ? `<button type="button" class="btn ghost" data-act="duelGroceries">🛒 Add ${m.missing.length} missing to groceries</button>` : ''}<button type="button" class="btn ghost" data-act="recipeOpen" data-arg="${esc(m.recipeId)}">Open recipe</button><button type="button" class="btn ghost" data-act="leftNew" data-arg="${esc(m.name)}|${esc(m.recipeId)}">🥡 Made extra? Save leftovers</button><button type="button" class="btn ghost" data-act="eatNew">New round</button></div>`;
  }
  return `<div style="text-align:center;padding:16px 0 6px"><p style="font-size:54px;margin:0">${best ? '🏆' : '🎉'}</p>${top}<p class="head" style="font-size:30px;margin:4px 0">${esc(m.name)}</p><p class="dim">${esc([m.cuisine, m.dist != null ? `${m.dist} mi` : ''].filter(Boolean).join(' · '))}</p>${m.addr ? `<p class="small" style="margin:4px 0">📍 ${esc(m.addr)}</p>` : ''}${m.web ? `<p class="small" style="margin:4px 0"><a href="${esc(m.web)}" target="_blank" rel="noopener noreferrer">🌐 Website</a></p>` : ''}</div>
    <a class="btn" href="${esc(placeUrl(m))}" target="_blank" rel="noopener noreferrer" style="text-decoration:none">📍 Directions</a>
    <div class="btns">${saved || m.kind === 'mine' ? '' : `<button type="button" class="btn ghost" data-act="eatSave" data-arg="${esc(m.name)}">💜 Save to our restaurants</button>`}<button type="button" class="btn ghost" data-act="eatNew">New round</button></div>`;
}
function eatSheet() {
  const r = eatRound(); if (!r) return eatStartSheet();
  const mine = (r.swipes || {})[ME.id] || {}, done = Object.keys(mine).length, theirs = PARTNER ? ((r.others || {})[PARTNER.id] || 0) : 0, p = r.deck.find(d => !mine[d.id]);
  if (r.match) return matchSheet(r, r.deck.find(d => d.id === r.match));
  if (r.best) { const b = r.deck.find(d => d.id === r.best.id); if (b) return matchSheet(r, b, r.best); }
  const gs = r.guests || [], others = eatOthers(r);
  const head = `<div class="spread"><h2 style="margin:0">${EAT_TITLE[modeOf(r)]}</h2><span class="dim small">${done}/${r.deck.length}</span></div><p class="dim tiny" style="margin:4px 2px 8px">${esc(r.center.label)} · within ${r.radius} mi${PARTNER ? ` · ${esc(PARTNER.name)} has swiped ${theirs}` : ''}</p>
  <div class="row" style="gap:8px;margin:0 0 12px"><button type="button" class="tag" data-act="eatRestart">↺ Start over</button><button type="button" class="tag" data-act="eatEnd">End this round</button></div>${guestBox(r)}`;
  if (!p) { const allDone = theirs >= r.deck.length && gs.every(g => g.n > 0);
    return `${head}<div class="glass card" style="text-align:center;padding:26px 16px"><p style="font-size:40px;margin:0">${allDone && !gs.length ? '🤷' : '⏳'}</p><h3 style="justify-content:center">${allDone && !gs.length ? 'No match this time' : `Waiting for ${esc(others.map(o => o.name).join(', ') || 'your partner')}`}</h3><p class="dim small">${allDone && !gs.length ? 'You both went through everything. Try a bigger distance or different kinds.' : 'You’ll get a notification the moment it’s settled.'}</p></div><button type="button" class="btn ghost" data-act="eatNew">New round</button>`; }
  return `${head}<div id="eatCard" class="glass" data-id="${esc(p.id)}" style="border-radius:24px;padding:22px 18px;min-height:300px;display:flex;flex-direction:column;justify-content:flex-end;position:relative;overflow:hidden;touch-action:pan-y;user-select:none;padding-top:170px${p.kind === 'cook' ? ';border-color:color-mix(in srgb,var(--accent) 55%,var(--line))' : ''}">
    ${cardHero(p)}<span id="eatStamp" class="tag" style="position:absolute;top:18px;left:18px;font-size:16px;opacity:0;z-index:2"></span>
    <div><span class="tag">${esc(cardTag(p))}</span><h2 style="margin:10px 0 4px;font-size:28px">${esc(p.name)}</h2><p class="dim" style="margin:0">${esc(cardMeta(p))}</p><p class="small" style="margin:6px 0 0">${cardLine(p)}</p>${cardMore(p)}${p.mine && gs.length ? '<p class="dim tiny" style="margin:6px 0 0">Your friends don’t see this one — it’s from your own list.</p>' : ''}</div></div>
  <div class="row" style="gap:16px;justify-content:center;margin-top:16px"><button type="button" class="iconbtn" style="width:64px;height:64px;font-size:26px" data-act="eatSwipe" data-arg="${esc(p.id)}|no" aria-label="Not this one">✕</button>${p.kind === 'cook' ? `<button type="button" class="iconbtn" style="width:48px;height:48px" data-act="recipeOpen" data-arg="${esc(p.recipeId)}" aria-label="See the recipe">ⓘ</button>` : `<a class="iconbtn" style="width:48px;height:48px;display:grid;place-items:center;text-decoration:none" href="${esc(placeUrl(p))}" target="_blank" rel="noopener noreferrer" aria-label="Look it up">ⓘ</a>`}<button type="button" class="iconbtn" style="width:72px;height:72px;font-size:30px;background:var(--accent);color:var(--accent-ink)" data-act="eatSwipe" data-arg="${esc(p.id)}|yes" aria-label="${p.kind === 'cook' ? 'Yes, let’s cook this' : 'Yes, I’d eat here'}">♥</button></div>
  <p class="dim tiny" style="text-align:center;margin-top:8px">Swipe right for yes, left for no. ${others.length ? 'Nobody can see your answers.' : ''}</p>`;
}
function bindEatCard() {
  const c = $('#eatCard'); if (!c) return; let x0 = null, dx = 0;
  c.addEventListener('pointerdown', e => { if (e.target.closest('a,button')) return; x0 = e.clientX; dx = 0; c.setPointerCapture(e.pointerId); c.style.transition = 'none'; });
  c.addEventListener('pointermove', e => { if (x0 == null) return; dx = e.clientX - x0; c.style.transform = `translateX(${dx}px) rotate(${dx / 20}deg)`; const s = $('#eatStamp'); s.textContent = dx > 0 ? 'YES ♥' : 'NOPE'; s.style.opacity = Math.min(1, Math.abs(dx) / 90); });
  const end = () => { if (x0 == null) return; x0 = null; c.style.transition = 'transform .25s'; if (Math.abs(dx) > 90) { c.style.transform = `translateX(${dx > 0 ? 600 : -600}px) rotate(${dx / 10}deg)`; eatSwipe(c.dataset.id, dx > 0 ? 'yes' : 'no'); } else { c.style.transform = ''; $('#eatStamp').style.opacity = 0; } };
  c.addEventListener('pointerup', end); c.addEventListener('pointercancel', end);
}
function showEat() { live(() => { openSheet(eatSheet()); bindEatCard(); }); }
async function eatSwipe(place, v) {
  const r = eatRound(); r.swipes = { ...(r.swipes || {}), [ME.id]: { ...((r.swipes || {})[ME.id] || {}), [place]: v } };
  try { const res = await api('eat-swipe', { id: r.id, place, value: v }); if (res.match) { r.match = res.match.id; heartsBurst(); buzz(); } else if (!r.deck.some(d => !r.swipes[ME.id][d.id])) await loadData(['eatround']).catch(() => {}); } catch (x) { toast(x.message); }
  setTimeout(() => { if (SHEET_LIVE) SHEET_LIVE(); }, 160);
}
ACT.eatSwipe = el => { const [id, v] = el.dataset.arg.split('|'); eatSwipe(id, v); };
ACT.eatSave = async el => { try { const r = await api('bulk-ideas', { items: [{ title: el.dataset.arg, category: 'restaurant' }] }); await loadData(['dateidea']); toast(r.added ? 'Saved to your restaurants 💜' : 'Already on your list'); if (SHEET_LIVE) SHEET_LIVE(); } catch (x) { toast(x.message); } };
ACT.duelPlan = async el => { const rc = D.recipe.find(x => x.id === el.dataset.arg); if (!rc) return toast('That recipe is gone'); const ok = await save('meal', { date: todayIso(), slot: 'dinner', name: rc.name, kind: 'homemade', recipeId: rc.id }); if (ok) { await loadData(['meal']).catch(() => {}); toast('It’s tonight’s dinner 🍳'); if (SHEET_LIVE) SHEET_LIVE(); } };
ACT.duelGroceries = async () => { const r = eatRound('duel'), m = r && r.deck.find(d => d.id === r.match); if (!m) return; const have = new Set(D.gitem.filter(g => !g.done).map(g => g.name.toLowerCase())), items = m.missing.filter(n => !have.has(n.toLowerCase())).map(name => ({ name, category: guessCat(name) })); if (!items.length) return toast('They’re already on the list'); try { const res = await api('bulk-groceries', { items }); await loadData(['gitem']); toast(`${res.added} added to groceries`); } catch (x) { toast(x.message); } };
function eatHomeCard() {
  const tr = tonightRound(), tonightCard = tr && !tr.match && tr.deck.some(c => !((tr.swipes || {})[ME.id] || {})[c.id] && !(tr.picks || {})[c.slot]) ? `<button type="button" class="glass card row" style="width:100%;text-align:left;gap:12px" data-act="openTonight"><span style="font-size:28px">🎲</span><span class="grow"><b>${tr.by === ME.id ? 'Tonight’s cards are dealt' : `${esc(nameOf(tr.by))} dealt tonight`}</b><span class="dim tiny" style="display:block">Swipe to pick something to do, eat and something sweet</span></span>${ico('chev')}</button>` : '';
  return tonightCard + ['eat', 'duel'].map(mode => {
    const r = eatRound(mode); if (!r || r.started < Date.now() - 12 * 3600000) return '';
    const arg = mode === 'duel' ? 'duel' : '', win = r.match ? r.deck.find(d => d.id === r.match) : r.best ? r.deck.find(d => d.id === r.best.id) : null;
    if (win) return `<button type="button" class="glass card row" style="width:100%;text-align:left;gap:12px" data-act="eatOpen" data-arg="${arg}"><span style="font-size:28px">${win.kind === 'leftover' ? '🥡' : win.kind === 'cook' ? '🍳' : r.match ? '🎉' : '🏆'}</span><span class="grow"><b>${win.kind === 'leftover' ? `Leftover ${esc(win.name)} tonight` : win.kind === 'cook' ? `Cooking ${esc(win.name)} tonight` : `${r.match ? ((r.guests || []).length ? 'You all picked' : 'You both picked') : 'Most picked:'} ${esc(win.name)}`}</b><span class="dim tiny" style="display:block">${esc(cardMeta(win))}</span></span>${ico('chev')}</button>`;
    const mine = Object.keys((r.swipes || {})[ME.id] || {}).length; if (mine >= r.deck.length) return '';
    return `<button type="button" class="glass card row" style="width:100%;text-align:left;gap:12px" data-act="eatOpen" data-arg="${arg}"><span style="font-size:28px">${mode === 'duel' ? '🥘' : '🍔'}</span><span class="grow"><b>${r.by === ME.id ? (mode === 'duel' ? 'Your Dinner duel' : 'Your food round') : `${esc(nameOf(r.by))} ${mode === 'duel' ? 'started a Dinner duel' : 'wants to pick a place to eat'}`}</b><span class="dim tiny" style="display:block">${r.deck.length - mine} cards left to swipe</span></span>${ico('chev')}</button>`;
  }).join('');
}


// ---------- Recipe snap: a link or a screenshot -> recipe form, filled in ----------
function snapSheet(msg = '') {
  return `<h2>📸 Recipe snap</h2><p class="dim small" style="margin:-4px 0 12px">Paste a recipe link (any recipe site, TikTok or Instagram), or use a screenshot or photo of a recipe. DayWeaver fills in the recipe for you to check before saving.</p>
  <form data-act="recipeLink" class="glass card"><label for="snU" class="small" style="font-weight:700">Recipe link</label><input id="snU" type="url" inputmode="url" placeholder="https://" style="margin:8px 0 10px" required><button class="btn">Read the link</button></form>
  <label class="btn ghost" style="display:flex;align-items:center;justify-content:center;gap:8px;cursor:pointer">${ico('images')}Use a screenshot or photo<input type="file" accept="image/*" data-act="recipeShot" class="sr"></label>
  <div id="snMsg" class="small" style="margin-top:12px;min-height:20px" role="status">${esc(msg)}</div>
  <p class="dim tiny" style="margin-top:8px">Links are opened by DayWeaver’s server; most recipe sites publish the recipe in a standard format that’s read directly. Otherwise, and for pictures, Cloudflare’s AI reads it once and nothing is kept.</p>`;
}
ACT.recipeSnap = () => { SHEET_LIVE = null; openSheet(snapSheet()); };
const draftToForm = (d, via) => ({ name: d.name, description: d.description || '', servings: d.servings, prep: d.prep, cook: d.cook, cuisine: d.cuisine || '', tags: [], slots: [], ingredients: (d.ingredients || []).map(parseIng), steps: d.steps || [], sourceUrl: d.sourceUrl || '', notes: '', _via: via });
const snapBusy = (on, t) => { const m = $('#snMsg'); if (m) m.textContent = t || ''; document.querySelectorAll('#sheet .btn').forEach(b => { b.disabled = on; b.style.opacity = on ? .6 : ''; }); };
ACT.recipeLink = async (el, e) => {
  e.preventDefault(); const url = $('#snU').value.trim(); if (!url) return;
  snapBusy(true, 'Reading the recipe…');
  try { const r = await api('recipe-read', { url }); SHEET_LIVE = null; openSheet(recipeForm(draftToForm(r.recipe, r.via))); }
  catch (x) { snapBusy(false, x.message); }
};
ACT.recipeShot = async el => {
  const f = el.files && el.files[0]; if (!f) return; snapBusy(true, 'Reading the picture… this takes a few seconds');
  try {
    const fd = new FormData(); fd.append('image', await shrinkShot(f), 'recipe.jpg');
    const r = await fetch('/api/dw/recipe-read', { method: 'POST', credentials: 'same-origin', body: fd }), j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || 'That picture couldn’t be read.');
    SHEET_LIVE = null; openSheet(recipeForm(draftToForm(j.recipe, 'ai')));
  } catch (x) { snapBusy(false, x.message); }
  el.value = '';
};

// ---------- Leftovers clock ----------
const openLeft = () => D.leftover.filter(x => x.status === 'open').sort((a, b) => a.expires.localeCompare(b.expires));
const leftLabel = () => { const l = openLeft(); if (!l.length) return 'Nothing in the fridge'; const d = daysTo(l[0].expires); return `${l.length} in the fridge${d <= 1 ? ' · eat one soon' : ''}`; };
const leftWhen = x => { const d = daysTo(x.expires); return d < 0 ? `⚠️ Past its time (${Math.abs(d)} day${d === -1 ? '' : 's'} ago)` : d === 0 ? '⏰ Eat it today' : d === 1 ? '⏰ Eat by tomorrow' : `Good for ${d} more days`; };
function leftSheet() {
  const open = openLeft(), done = D.leftover.filter(x => x.status !== 'open').sort((a, b) => b.made.localeCompare(a.made)).slice(0, 5);
  return `<div class="spread"><h2 style="margin:0">🥡 Leftovers</h2><button type="button" class="btn" style="width:auto;padding:10px 16px" data-act="leftNew">+ Add</button></div>
  <p class="dim small" style="margin:6px 2px 12px">What’s already made. They show up first in Dinner duel, and you’ll get a nudge at 5 PM the day before they should be eaten.</p>
  ${open.length ? `<div class="glass card list" style="padding:4px 14px">${open.map(x => { const d = daysTo(x.expires); return `<div class="li" style="gap:10px;align-items:flex-start;padding:10px 0"><span style="font-size:24px" aria-hidden="true">${d <= 1 ? '🔥' : '🥡'}</span><span class="grow"><b>${esc(x.name)}</b><span class="tiny" style="display:block;color:${d <= 1 ? 'var(--warn)' : 'var(--dim)'};font-weight:${d <= 1 ? 700 : 400}">${leftWhen(x)}</span><span class="dim tiny" style="display:block">${x.servings} serving${x.servings === 1 ? '' : 's'} · made ${esc(fmtDate(x.made, { weekday: 'short', month: 'short', day: 'numeric' }))}</span>
    <span class="row" style="gap:6px;margin-top:8px;flex-wrap:wrap"><button type="button" class="tag" data-act="leftServe" data-arg="${esc(x.id)}" aria-label="Ate one serving of ${esc(x.name)}">Ate one</button><button type="button" class="tag" data-act="leftDone" data-arg="${esc(x.id)}|eaten" aria-label="Finished ${esc(x.name)}">All gone ✓</button><button type="button" class="tag" data-act="leftDone" data-arg="${esc(x.id)}|tossed" aria-label="Threw out ${esc(x.name)}">Tossed</button></span></span></div>`; }).join('')}</div>` : '<div class="glass card" style="text-align:center;padding:22px 14px"><p style="font-size:36px;margin:0">🥡</p><p class="small dim" style="margin:6px 0 0">No leftovers right now. Made extra? Add it so it doesn’t get forgotten.</p></div>'}
  ${done.length ? `<p class="small dim" style="margin:14px 4px 6px">Recently finished</p><div class="glass card list" style="padding:2px 14px">${done.map(x => `<div class="li small"><span class="grow">${esc(x.name)}</span><span class="dim tiny">${x.status === 'tossed' ? 'Tossed' : 'Eaten'}</span></div>`).join('')}</div>` : ''}`;
}
ACT.openLeftovers = async () => { SHEET_LIVE = null; await loadData(['leftover']).catch(() => {}); live(() => openSheet(leftSheet())); };
function leftForm(name = '', recipeId = '') {
  return `<h2>🥡 Save leftovers</h2><form data-act="leftSave" data-arg="${esc(recipeId)}">
  <div class="field"><label for="lfN">What is it?</label><input id="lfN" maxlength="50" value="${esc(name)}" placeholder="e.g. Chicken Alfredo" required></div>
  ${grid2(`<div class="field"><label for="lfS">Servings left</label><input id="lfS" inputmode="numeric" value="2"></div><div class="field"><label for="lfM">Made</label><input id="lfM" type="date" value="${esc(todayIso())}" max="${esc(todayIso())}"></div>`)}
  <div class="field"><label for="lfD">Good for</label><select id="lfD">${[1, 2, 3, 4, 5, 6, 7].map(n => `<option value="${n}" ${n === 4 ? 'selected' : ''}>${n} day${n === 1 ? '' : 's'}${n === 4 ? ' (most cooked food)' : n === 3 ? ' (seafood, rice)' : ''}</option>`).join('')}</select></div>
  <button class="btn">Save</button></form><p class="dim tiny" style="margin-top:10px">Most cooked leftovers keep 3–4 days in the fridge. When in doubt, throw it out.</p>`;
}
ACT.leftNew = el => { const [n, rid] = String(el && el.dataset && el.dataset.arg || '').split('|'); SHEET_LIVE = null; openSheet(leftForm(n || '', rid || '')); };
ACT.leftSave = async (el, e) => { e.preventDefault(); const r = await save('leftover', { name: $('#lfN').value, servings: Number($('#lfS').value) || 1, made: $('#lfM').value || todayIso(), days: Number($('#lfD').value), recipeId: el.dataset.arg || '' }); if (r) { toast('Saved — we’ll remind you before it goes bad'); await loadData(['leftover']).catch(() => {}); live(() => openSheet(leftSheet())); } };
const leftUpdate = async (id, patch) => { const x = D.leftover.find(y => y.id === id); if (!x) return null; const r = await save('leftover', { ...x, ...patch, id: x.id, version: x.version }); if (r) { await loadData(['leftover']).catch(() => {}); refresh(); if (SHEET_LIVE) SHEET_LIVE(); } return r; };
ACT.leftServe = async el => { const x = D.leftover.find(y => y.id === el.dataset.arg); if (!x) return; const n = Math.max(0, (x.servings || 1) - 1); await leftUpdate(x.id, n ? { servings: n } : { servings: 0, status: 'eaten' }); toast(n ? `${n} serving${n === 1 ? '' : 's'} left` : 'All gone ✓'); };
ACT.leftDone = async el => { const [id, st] = el.dataset.arg.split('|'); if (await leftUpdate(id, { status: st })) toast(st === 'tossed' ? 'Tossed' : 'All gone ✓'); };
ACT.leftEat = async el => { const x = D.leftover.find(y => y.id === el.dataset.arg); if (!x) return toast('That’s gone'); const ok = await save('meal', { date: todayIso(), slot: 'dinner', name: x.name, kind: 'leftovers', recipeId: x.recipeId || '' }); if (ok) { await loadData(['meal']).catch(() => {}); SHEET_LIVE = null; openSheet(`<div style="text-align:center;padding:16px 0"><p style="font-size:48px;margin:0">🍽️</p><h2>Leftover ${esc(x.name)} for dinner</h2><p class="dim small">Want to update how much is left?</p></div><div style="display:grid;gap:10px"><button type="button" class="btn" data-act="leftDone" data-arg="${esc(x.id)}|eaten">We’ll finish it</button><button type="button" class="btn ghost" data-act="leftServe" data-arg="${esc(x.id)}">Just one serving</button><button type="button" class="btn ghost" data-act="openLeftovers">Leftovers</button></div>`); } };
function leftHomeCard() {
  const soon = openLeft().filter(x => daysTo(x.expires) <= 1); if (!soon.length) return '';
  return `<button type="button" class="glass card row" style="width:100%;text-align:left;gap:12px" data-act="openLeftovers"><span style="font-size:28px">🔥</span><span class="grow"><b>${soon.length === 1 ? `Eat the ${esc(soon[0].name)} ${daysTo(soon[0].expires) <= 0 ? 'today' : 'by tomorrow'}` : `${soon.length} leftovers to eat soon`}</b><span class="dim tiny" style="display:block">${esc(soon.map(x => x.name).join(', '))}</span></span>${ico('chev')}</button>`;
}

// ---------- Fridge scan: photo -> pantry (shelf, or one item at a time) ----------
let SCAN = { mode: 'shelf', items: [], added: 0 };
const normName = s => String(s || '').toLowerCase().replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim().split(' ').map(w => w.length > 3 ? w.replace(/(es|s)$/, '') : w).join(' ');
const scanMatch = name => { const n = normName(name); return D.inv.find(i => i.area === 'pantry' && normName(i.name) === n); };
function scanStart(msg = '') {
  return `<h2>📸 Fridge scan</h2><p class="dim small" style="margin:-4px 0 12px">Take a photo and DayWeaver adds what it sees to the pantry — you check everything before it’s saved.</p>
  <div style="display:grid;gap:10px">
  <label class="glass card row" style="gap:12px;cursor:pointer;margin:0"><span style="font-size:30px" aria-hidden="true">🧊</span><span class="grow"><b>A whole shelf</b><span class="dim tiny" style="display:block">Fridge, freezer or pantry — finds everything it can see</span></span>${ico('chev')}<input type="file" accept="image/*" capture="environment" data-act="scanFile" data-arg="shelf" class="sr"></label>
  <label class="glass card row" style="gap:12px;cursor:pointer;margin:0"><span style="font-size:30px" aria-hidden="true">🔎</span><span class="grow"><b>One item at a time</b><span class="dim tiny" style="display:block">Reads the label, size and expiration date — great after a grocery run</span></span>${ico('chev')}<input type="file" accept="image/*" capture="environment" data-act="scanFile" data-arg="one" class="sr"></label></div>
  <div id="scMsg" class="small" style="margin-top:12px;min-height:20px" role="status">${esc(msg)}</div>
  <p class="dim tiny" style="margin-top:8px">The photo is read once by Cloudflare’s AI and isn’t kept. It can get things wrong, so nothing is added until you say so.</p>`;
}
ACT.openScan = async () => { SHEET_LIVE = null; SCAN = { mode: 'shelf', items: [], added: 0 }; await loadData(['inv']).catch(() => {}); openSheet(scanStart()); };
ACT.scanFile = async el => {
  const f = el.files && el.files[0], mode = el.dataset.arg === 'one' ? 'one' : 'shelf'; if (!f) return;
  const msg = t => { const m = $('#scMsg'); if (m) m.textContent = t; }; msg(mode === 'one' ? 'Reading the label…' : 'Looking at the shelf… this takes a few seconds');
  try {
    const fd = new FormData(); fd.append('image', await shrinkShot(f), 'scan.jpg'); fd.append('mode', mode);
    const r = await fetch('/api/dw/pantry-read', { method: 'POST', credentials: 'same-origin', body: fd }), j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || 'That photo couldn’t be read.');
    SCAN.mode = mode; SCAN.items = j.items.map(x => ({ ...x, on: true, qty: x.qty || 1, unit: x.unit || (x.size || '') }));
    openSheet(scanReview());
  } catch (x) { msg(x.message); }
  el.value = '';
};
function scanReview() {
  const one = SCAN.mode === 'one', its = SCAN.items;
  const row = (x, i) => { const m = scanMatch(x.name); return `<div class="glass card" style="padding:12px 14px;margin:0 0 10px">
    <label class="row" style="gap:10px"><input type="checkbox" data-act="scanTick" data-arg="${i}" ${x.on ? 'checked' : ''} aria-label="Add ${esc(x.name)}"><input data-act="scanEdit" data-arg="${i}|name" value="${esc(x.name)}" maxlength="50" aria-label="Item name" class="grow" style="font-weight:700"></label>
    <div style="display:grid;grid-template-columns:70px 1fr 1fr;gap:8px;margin-top:8px"><input data-act="scanEdit" data-arg="${i}|qty" inputmode="decimal" value="${esc(x.qty)}" aria-label="How many"><input data-act="scanEdit" data-arg="${i}|unit" value="${esc(x.unit)}" maxlength="14" placeholder="unit" aria-label="Unit"><select data-act="scanEdit" data-arg="${i}|where" aria-label="Where it’s kept">${['Refrigerator', 'Freezer', 'Pantry'].map(w => `<option ${w === x.where ? 'selected' : ''}>${w}</option>`).join('')}</select></div>
    <div class="row" style="gap:8px;margin-top:8px"><label class="tiny dim" for="scE${i}" style="flex:none">Use by</label><input id="scE${i}" type="date" data-act="scanEdit" data-arg="${i}|expires" value="${esc(x.expires)}" class="grow"></div>
    ${m ? `<p class="tiny" style="margin:6px 0 0;color:var(--accent)">Adds to “${esc(m.name)}” (you have ${esc(+m.qty)}${m.unit ? ' ' + esc(m.unit) : ''})</p>` : '<p class="tiny dim" style="margin:6px 0 0">New to the pantry</p>'}</div>`; };
  const n = its.filter(x => x.on).length;
  return `<h2>${one ? '🔎 Is this right?' : `🧊 Found ${its.length} thing${its.length === 1 ? '' : 's'}`}</h2><p class="dim small" style="margin:-4px 0 12px">${one ? 'Fix anything it got wrong.' : 'Untick anything that’s wrong, fix names and counts, then add.'}</p>
  ${its.map(row).join('')}
  <button type="button" class="btn" data-act="scanSave" ${n ? '' : 'disabled'}>${one ? 'Add it' : `Add ${n} to the pantry`}</button>
  <button type="button" class="btn ghost" style="margin-top:8px" data-act="openScan">Start over</button>`;
}
ACT.scanTick = el => { SCAN.items[Number(el.dataset.arg)].on = el.checked; const n = SCAN.items.filter(x => x.on).length, b = document.querySelector('[data-act="scanSave"]'); if (b) { b.disabled = !n; if (SCAN.mode !== 'one') b.textContent = `Add ${n} to the pantry`; } };
ACT.scanEdit = el => { const [i, k] = el.dataset.arg.split('|'); SCAN.items[Number(i)][k] = el.value; };
ACT.scanSave = async el => {
  const list = SCAN.items.filter(x => x.on && String(x.name).trim()); if (!list.length) return;
  el.disabled = true; el.textContent = 'Adding…'; let added = 0, merged = 0; const changes = [];
  for (const x of list) {
    const qty = Math.max(0, Number(x.qty) || 1), m = scanMatch(x.name);
    if (m) { changes.push({ id: m.id, delta: qty, why: 'Fridge scan' }); if (x.expires && (!m.expires || x.expires < m.expires)) await save('inv', { ...m, expires: x.expires, id: m.id, version: m.version }); merged++; }
    else if (await save('inv', { name: x.name, qty, unit: String(x.unit || '').slice(0, 14), area: 'pantry', location: x.where, expires: x.expires || '', category: guessCat(x.name) })) added++;
  }
  if (changes.length) { try { await api('inv-adjust', { changes }); } catch (e) { toast(e.message); } }
  await loadData(['inv']).catch(() => {}); SCAN.added += added + merged;
  const done = `${added ? `${added} added` : ''}${added && merged ? ' · ' : ''}${merged ? `${merged} topped up` : ''}`;
  if (SCAN.mode === 'one') { openSheet(`<div style="text-align:center;padding:14px 0 4px"><p style="font-size:44px;margin:0">✅</p><h2 style="margin:6px 0">${esc(list[0].name)} — ${merged ? 'topped up' : 'added'}</h2><p class="dim small">${SCAN.added} item${SCAN.added === 1 ? '' : 's'} scanned so far</p></div>
    <label class="btn" style="display:flex;align-items:center;justify-content:center;gap:8px;cursor:pointer">📸 Next item<input type="file" accept="image/*" capture="environment" data-act="scanFile" data-arg="one" class="sr"></label><div id="scMsg" class="small" style="margin-top:10px;min-height:20px;text-align:center" role="status"></div>
    <div style="display:grid;gap:8px;margin-top:6px"><button type="button" class="btn ghost" data-act="openInv" data-arg="pantry">I’m done — see the pantry</button></div>`); }
  else { toast(done || 'Nothing added'); ACT.openInv({ dataset: { arg: 'pantry' } }); }
};


// ---------- Loose plans: things for a day with no set time; Activities: the things you like to do ----------
const PARTS = { morning: ['🌅', 'Morning'], afternoon: ['☀️', 'Afternoon'], evening: ['🌆', 'Evening'], tonight: ['🌙', 'Tonight'], anytime: ['🗓️', 'Sometime'] };
const plansOn = iso => D.plan.filter(p => p.date === iso && p.status === 'open').sort((a, b) => Object.keys(PARTS).indexOf(a.part) - Object.keys(PARTS).indexOf(b.part));
const stalePlans = () => D.plan.filter(p => p.status === 'open' && p.date < todayIso()).sort((a, b) => b.date.localeCompare(a.date));
const activities = () => D.dateidea.filter(i => i.category !== 'restaurant');
const ideaOf = p => p.ideaId && D.dateidea.find(i => i.id === p.ideaId);
function activityEmoji(i) { const t = (i.title || '').toLowerCase(); return (DATE_EMOJI.find(([re]) => re.test(t)) || [])[1] || (/walk|stroll|boardwalk/.test(t) ? '🚶' : /market|shop|mercantile|mall|thrift|antique/.test(t) ? '🛍️' : ({ restaurant: '🍽️', outdoor: '🌲', market: '🛍️', home: '🏠', entertainment: '🎳', daytrip: '🚗', special: '✨' })[i.category] || '💜'); }
const planEmoji = p => { const i = ideaOf(p); return i ? (i.category === 'restaurant' ? (foodEmoji({ name: i.title, cuisine: i.place && i.place.cuisine }) || '🍽️') : activityEmoji(i)) : activityEmoji({ title: p.title }); };
const partLabel = p => p.part === 'anytime' ? 'Sometime' : PARTS[p.part][1];
function planRow(p) { return `<button type="button" class="row" style="width:100%;padding:8px 10px;margin:4px 0;text-align:left;border:1.5px dashed color-mix(in srgb,var(--accent) 55%,var(--line));border-radius:12px" data-act="planOpen" data-arg="${esc(p.id)}"><span style="font-size:20px" aria-hidden="true">${planEmoji(p)}</span><span class="grow"><b>${esc(p.title)}</b><span class="dim tiny" style="display:block">${esc(partLabel(p))} · no set time${p.owner && p.owner !== ME.id ? ` · from ${esc(nameOf(p.owner))}` : ''}</span></span>${ideaOf(p) && ideaOf(p).cost === 'free' ? costTag('free') : ''}${ico('chev')}</button>`; }
function loosePlansCard(iso) {
  const l = plansOn(iso);
  return `<section class="glass card" aria-labelledby="hLoose-${iso}"><div class="spread"><h3 id="hLoose-${iso}">${ico('heart')}Loose plans</h3><button type="button" class="tag" data-act="planNew" data-arg='${esc(JSON.stringify({ date: iso }))}'>+ Add</button></div>${l.map(planRow).join('') || `<p class="dim small" style="margin:6px 0 0">Nothing loose for ${iso === todayIso() ? 'today' : 'this day'}. Walk the boardwalk? Browse a market?</p>`}</section>`;
}
function staleCard() {
  const l = stalePlans().slice(0, 3); if (!l.length) return '';
  return `<section class="glass card" aria-labelledby="hStale"><h3 id="hStale">🤔 Still want to?</h3>${l.map(p => `<div class="row" style="gap:10px;padding:8px 0"><span style="font-size:20px" aria-hidden="true">${planEmoji(p)}</span><span class="grow"><b>${esc(p.title)}</b><span class="dim tiny" style="display:block">Was ${esc(daysTo(p.date) >= -6 ? fmtDate(p.date, { weekday: 'long' }) : fmtDate(p.date, { month: 'short', day: 'numeric' }))}</span></span></div><div class="row" style="gap:6px;flex-wrap:wrap;margin:-2px 0 6px 30px"><button type="button" class="tag" data-act="planDid" data-arg="${esc(p.id)}">We did it ✓</button><button type="button" class="tag" data-act="planToday" data-arg="${esc(p.id)}">Move to today</button><button type="button" class="tag" data-act="planOpen" data-arg="${esc(p.id)}">Another day</button><button type="button" class="tag" data-act="planDrop" data-arg="${esc(p.id)}">Let it go</button></div>`).join('')}</section>`;
}
function looseUpcoming() {
  const t = todayIso(), l = D.plan.filter(p => p.status === 'open' && p.date >= t).sort((a, b) => a.date.localeCompare(b.date)).slice(0, 6);
  return l.length ? `<div class="glass card" style="padding:8px 14px"><h3>${ico('heart')}Loose plans</h3>${l.map(p => planRow(p).replace('no set time', esc(whenLabel(p.date)))).join('')}</div>` : '';
}
function looseForm(pre = {}) {
  const old = pre.id && D.plan.find(x => x.id === pre.id), idea = (pre.ideaId || old?.ideaId) && D.dateidea.find(i => i.id === (pre.ideaId || old.ideaId));
  const x = old || { title: idea ? idea.title : '', date: pre.date || todayIso(), part: pre.part || (idea && idea.category === 'restaurant' ? 'evening' : 'anytime'), ideaId: idea ? idea.id : '', notes: '' };
  const picks = [...activities(), ...restaurants().filter(r => !r.visited)].slice(0, 40);
  const used = {}; for (const pl of D.plan) if (pl.ideaId) used[pl.ideaId] = (used[pl.ideaId] || 0) + 1;
  const usuals = activities().filter(i => used[i.id] || (i.favs || []).length).sort((a, b) => (used[b.id] || 0) - (used[a.id] || 0) || (b.favs || []).length - (a.favs || []).length).slice(0, 5);
  return `<h2>${old ? 'Edit loose plan' : '💜 Loose plan'}</h2><p class="dim small" style="margin:-6px 0 12px">Something for the day, no set time. It doesn’t block “our time”.</p><form data-act="planSave" data-arg="${old ? esc(old.id) : ''}">
  ${!old && usuals.length ? `<div class="field"><label>Your usuals</label><div class="chips" style="flex-wrap:wrap;overflow:visible">${usuals.map(i => `<button type="button" class="chip ${x.ideaId === i.id ? 'on' : ''}" data-act="planUsual" data-arg="${esc(i.id)}">${activityEmoji(i)} ${esc(i.title)}</button>`).join('')}</div></div>` : ''}
  ${picks.length ? `<div class="field"><label for="plI">From your ideas (optional)</label><select id="plI" data-act="planPick"><option value="">— Type your own below —</option>${picks.map(i => `<option value="${esc(i.id)}" ${x.ideaId === i.id ? 'selected' : ''}>${esc(i.category === 'restaurant' ? '🍽️ ' : activityEmoji(i) + ' ')}${esc(i.title)}</option>`).join('')}</select></div>` : ''}
  <div class="field"><label for="plT">What</label><input id="plT" maxlength="80" value="${esc(x.title)}" placeholder="e.g. Walk the boardwalk" required></div>
  <div class="field"><label for="plD">Day</label><input id="plD" type="date" value="${esc(x.date)}" required></div>
  <div class="field"><label>Roughly when</label><div class="chips" style="flex-wrap:wrap;overflow:visible">${Object.entries(PARTS).map(([k, [em, n]]) => `<label class="chip ${x.part === k ? 'on' : ''}" style="cursor:pointer"><input type="radio" name="plP" value="${k}" ${x.part === k ? 'checked' : ''} class="sr" data-act="planPart">${em} ${n}</label>`).join('')}</div></div>
  <div class="field"><label for="plN">Notes (optional)</label><input id="plN" maxlength="200" value="${esc(x.notes)}" placeholder="e.g. grab ice cream after"></div>
  ${old ? '' : `<label id="plKeepRow" class="row" style="margin-bottom:12px" ${x.ideaId ? 'hidden' : ''}><input id="plKeep" type="checkbox" checked><span class="small">Save it to our Activities<span class="dim tiny" style="display:block">So next time it’s one tap</span></span></label>`}
  <button class="btn">${old ? 'Save' : 'Add to the day'}</button></form>`;
}
ACT.planNew = el => { SHEET_LIVE = null; let pre = {}; try { pre = el && el.dataset && el.dataset.arg ? JSON.parse(el.dataset.arg) : {}; } catch {} openSheet(looseForm(pre)); };
ACT.planPick = el => { const i = D.dateidea.find(x => x.id === el.value); if (i) $('#plT').value = i.title; const k = $('#plKeepRow'); if (k) k.hidden = !!i; };
ACT.planUsual = el => { const i = D.dateidea.find(x => x.id === el.dataset.arg); if (!i) return; $('#plT').value = i.title; if ($('#plI')) $('#plI').value = i.id; document.querySelectorAll('[data-act="planUsual"]').forEach(c => c.classList.toggle('on', c === el)); const k = $('#plKeepRow'); if (k) k.hidden = true; };
ACT.planPart = el => { document.querySelectorAll('[name="plP"]').forEach(r => r.closest('label').classList.toggle('on', r.checked)); };
ACT.planSave = async (el, e) => {
  e.preventDefault(); const old = el.dataset.arg && D.plan.find(x => x.id === el.dataset.arg), pick = $('#plI') ? $('#plI').value : '';
  const f = { title: $('#plT').value, date: $('#plD').value, part: (document.querySelector('[name="plP"]:checked') || {}).value || 'anytime', ideaId: pick && D.dateidea.find(i => i.id === pick && i.title === $('#plT').value.trim()) ? pick : (old && old.title === $('#plT').value.trim() ? old.ideaId : ''), notes: $('#plN').value, status: 'open' };
  // typed fresh with "save it to our Activities": make the activity once, so next time it's a tap
  if (!old && !f.ideaId && $('#plKeep') && $('#plKeep').checked && f.title.trim()) {
    const same = D.dateidea.find(i => i.title.toLowerCase() === f.title.trim().toLowerCase());
    if (same) f.ideaId = same.id;
    else { const t = f.title.toLowerCase(), cat = /market|shop|mercantile|mall|thrift|antique|store/.test(t) ? 'market' : outdoorish({ title: f.title }) ? 'outdoor' : /movie|bowl|arcade|game|show|concert|karaoke|escape/.test(t) ? 'entertainment' : 'custom'; const made = await save('dateidea', { title: f.title.trim(), category: cat, spot: cat === 'market' }); if (made) { f.ideaId = made.id; await loadData(['dateidea']).catch(() => {}); } }
  }
  const r = await save('plan', old ? { ...f, id: old.id, version: old.version } : f); if (!r) return;
  await loadData(['plan']).catch(() => {}); refresh(); toast(old ? 'Saved' : `Added to ${whenLabel(f.date).toLowerCase()} 💜`); ACT.planOpen({ dataset: { arg: r.id } });
};
function planView(p) {
  const i = ideaOf(p), pl = i && i.place && !i.place.none ? i.place : null, mapQ = (i && (i.location || (pl && pl.addr))) || p.title;
  return `<div style="text-align:center;padding:6px 0 4px"><p style="font-size:46px;margin:0">${planEmoji(p)}</p><h2 style="margin:6px 0 2px">${esc(p.title)}</h2><p class="dim small" style="margin:0">${esc(whenLabel(p.date))} · ${esc(partLabel(p))} · no set time</p>${p.notes ? `<p class="small" style="margin:8px 0 0">${esc(p.notes)}</p>` : ''}</div>
  <div id="plWx" class="small" style="text-align:center;margin-top:8px;min-height:18px">${wxLine(p)}</div>
  ${pl || (i && (i.website || i.location)) ? `<div class="glass card" style="padding:10px 14px;margin-top:12px">${i.location ? `<p class="small" style="margin:0">📍 ${esc(i.location)}</p>` : ''}${pl ? cardMore({ addr: i.location ? '' : pl.addr, facts: pl.facts, web: i.website ? '' : pl.web }) : ''}${i.website ? `<p class="small" style="margin:6px 0 0"><a href="${esc(i.website)}" target="_blank" rel="noopener noreferrer">🌐 Website</a></p>` : ''}</div>` : ''}
  ${p.status === 'open' ? `<div style="display:grid;gap:10px;margin-top:12px"><button type="button" class="btn" data-act="planDid" data-arg="${esc(p.id)}">We did it ✓</button>
  <a class="btn ghost" style="text-decoration:none" href="${esc(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(mapQ)}`)}" target="_blank" rel="noopener noreferrer">📍 Map</a>
  <div class="row" style="gap:8px"><input id="plMv" type="date" value="${esc(p.date)}" aria-label="Move to another day" class="grow"><button type="button" class="btn ghost" style="width:auto;padding:12px 14px" data-act="planMove" data-arg="${esc(p.id)}">Move</button></div>
  <div class="btns"><button type="button" class="btn ghost" data-act="planEdit" data-arg="${esc(p.id)}">Edit</button><button type="button" class="btn ghost" data-act="planDrop" data-arg="${esc(p.id)}">Let it go</button></div></div>` : `<p class="small" style="text-align:center;margin-top:12px">${p.status === 'done' ? '✓ You did it' : 'Let go'}</p>`}`;
}
ACT.planOpen = async el => { const id = el.dataset.arg; loadWx(); if (!D.plan.some(x => x.id === id)) await loadData(['plan']).catch(() => {}); live(() => { const p = D.plan.find(x => x.id === id); if (p) openSheet(planView(p)); else closeSheet(); }); };
ACT.planEdit = el => { SHEET_LIVE = null; openSheet(looseForm({ id: el.dataset.arg })); };
const planPatch = async (id, patch) => { const p = D.plan.find(x => x.id === id); if (!p) return null; const r = await save('plan', { ...p, ...patch, id: p.id, version: p.version }); if (r) { await loadData(['plan']).catch(() => {}); refresh(); } return r; };
ACT.planMove = async el => { const d = $('#plMv').value; if (!d) return; if (await planPatch(el.dataset.arg, { date: d })) { toast(`Moved to ${whenLabel(d).toLowerCase()}`); if (SHEET_LIVE) SHEET_LIVE(); } };
ACT.planToday = async el => { if (await planPatch(el.dataset.arg, { date: todayIso() })) toast('Moved to today'); };
ACT.planDrop = async el => { if (await planPatch(el.dataset.arg, { status: 'dropped' })) { SHEET_LIVE = null; closeSheet(); toast('Let go — no worries'); } };
ACT.planDid = async el => {
  const p = D.plan.find(x => x.id === el.dataset.arg); if (!p) return; const i = ideaOf(p);
  if (!(await planPatch(p.id, { status: 'done', doneOn: p.date }))) return;
  SHEET_LIVE = null; openSheet(`<div style="text-align:center;padding:16px 0"><p style="font-size:48px;margin:0">${planEmoji(p)}</p><h2>Nice — ${esc(p.title)} ✓</h2><p class="dim small">Want to save it as a memory? Add a photo or a few words.</p></div><div style="display:grid;gap:10px"><button type="button" class="btn" data-act="memoryNew" data-arg='${esc(JSON.stringify({ title: p.title, date: p.date, location: (i && (i.location || (i.place && i.place.addr))) || '', category: 'date' }))}'>📸 Save a memory</button><button type="button" class="btn ghost" data-act="closeSheet">Not now</button></div>`);
};
ACT.closeSheet = () => closeSheet();
// weather for loose plans (from DayWeaver's server, which asks Open-Meteo about the rounded home area; cached)
let WXD = null, WXAT = 0;
async function loadWx() { if (Date.now() - WXAT < 20 * 60000) return; WXAT = Date.now(); const area = HH?.near; try { const r = await api('weather'); if (area !== HH?.near) return; WXD = r.none ? null : r; updateSky(); if (SHEET_LIVE) SHEET_LIVE(); } catch { WXAT = 0; } }
const WX_HOURS = { morning: [8, 11], afternoon: [12, 16], evening: [17, 20], tonight: [19, 22], anytime: [10, 20] };
const wxIcon = c => c >= 95 ? '⛈️' : c >= 71 && c <= 86 ? '🌨️' : c >= 51 ? '🌧️' : c >= 45 ? '🌫️' : c >= 2 ? '⛅' : '☀️';
function wxOutlook(date, part) {
  const day = WXD && WXD.days && WXD.days[date]; if (!day) return null; const [a, z] = WX_HOURS[part] || WX_HOURS.anytime, hrs = [];
  for (let h = a; h <= z; h++) if (day.hours[h]) hrs.push([h, day.hours[h]]); if (!hrs.length) return { sunset: day.sunset };
  const wet = hrs.reduce((m, x) => x[1].rain > m[1].rain ? x : m, hrs[0]), mid = hrs[Math.floor(hrs.length / 2)][1];
  return { rain: wet[1].rain, rainAt: wet[0], temp: mid.temp, code: mid.code, sunset: day.sunset };
}
const outdoorish = (p, i) => i && i.setting ? i.setting === 'outdoor' : i && ['outdoor', 'daytrip'].includes(i.category) ? true : i && ['restaurant', 'market', 'home', 'entertainment'].includes(i.category) ? false : /walk|stroll|boardwalk|beach|park|hike|trail|picnic|bike|garden|festival|fair|outdoor|zoo|farm|lake|river|kayak|fishing|sunset|sunrise|stars/i.test(p.title);
function wxLine(p) {
  const o = wxOutlook(p.date, p.part); if (!o) return ''; const out = outdoorish(p, ideaOf(p));
  const bits = [o.code != null ? `${wxIcon(o.code)} ${o.temp}°F` : '', o.rain != null ? `${o.rain}% rain${o.rain >= 30 ? ` around ${tfmt(o.rainAt * 60)}` : ''}` : '', out && o.sunset && ['evening', 'tonight', 'anytime'].includes(p.part) ? `🌅 sunset ${tfmt(tmin(o.sunset))}` : ''].filter(Boolean);
  const warn = out && o.rain >= 50 ? `<span style="display:block;color:var(--warn);font-weight:700;margin-top:4px">Looks wet for being outside — maybe another day, or something indoors?</span>` : '';
  return bits.length ? `<span class="dim">${esc(bits.join(' · '))}</span>${warn}` : '';
}

// ---------- Tonight (a tab in Date Night Draft): one evening, three slots ----------
const SLOTS = { do: ['✨', 'Something to do'], eat: ['🍽️', 'Somewhere to eat'], sweet: ['🍦', 'Something sweet'] };
const tonightRound = () => { const r = eatRound('roll'); return r && r.date === todayIso() ? r : null; };
function tonightCardEmoji(c) { return c.kind === 'activity' ? activityEmoji({ title: c.name, category: c.category }) : cardEmoji(c); }
function tonightView() {
  const r = tonightRound(), o = wxOutlook(todayIso(), 'tonight');
  const wx = o && o.code != null ? `<p class="dim small" style="margin:10px 2px 0">${wxIcon(o.code)} Tonight: ${o.temp}°F · ${o.rain}% rain${o.sunset ? ` · 🌅 ${tfmt(tmin(o.sunset))}` : ''}${o.rain >= 50 ? ' — outdoor ideas left out' : ''}</p>` : '';
  if (!r) return `${wx}<div class="glass card" style="text-align:center;padding:24px 16px;margin-top:12px"><p style="font-size:44px;margin:0">🎲</p><h3 style="justify-content:center">Free tonight?</h3><p class="dim small">DayWeaver deals one evening from your activities, restaurants, places you’ve looked at nearby and any leftovers: <b>something to do, somewhere to eat, something sweet</b>. You each swipe — the ones you both keep become tonight’s loose plans.</p></div><label class="row" style="gap:10px;margin:12px 2px"><input id="tnFree" type="checkbox" ${TN_FREE ? 'checked' : ''} data-act="tnFree"><span class="small">Free night<span class="dim tiny" style="display:block">Only activities marked Free, and leftovers for dinner</span></span></label><button type="button" class="btn" data-act="rollStart">🎲 Deal tonight</button>`;
  const mine = (r.swipes || {})[ME.id] || {}, picks = r.picks || {}, theirs = PARTNER ? ((r.others || {})[PARTNER.id] || 0) : 0;
  const slotsRow = `<div style="display:grid;gap:6px;margin:12px 0">${r.slots.map(k => { const pc = picks[k] && r.deck.find(c => c.id === picks[k]); return `<div class="row" style="gap:10px;padding:8px 12px;border-radius:12px;border:1.5px ${pc ? 'solid var(--accent)' : 'dashed var(--line)'}"><span style="font-size:20px">${pc ? tonightCardEmoji(pc) : SLOTS[k][0]}</span><span class="grow small"><span class="dim tiny" style="display:block">${SLOTS[k][1]}</span><b>${pc ? esc(pc.kind === 'leftover' ? `Leftover ${pc.name}` : pc.name) : '…'}</b></span>${pc ? '<span class="tag">✓ Tonight</span>' : ''}</div>`; }).join('')}</div>`;
  const next = r.deck.find(c => !mine[c.id] && !picks[c.slot]);
  if (r.match || !next) return `${wx}${slotsRow}<div class="glass card" style="text-align:center;padding:18px 14px"><p style="font-size:36px;margin:0">${Object.keys(picks).length ? '💜' : r.match ? '🤷' : '⏳'}</p><h3 style="justify-content:center">${Object.keys(picks).length ? 'Tonight’s set' : r.match ? 'No matches this time' : `Waiting for ${esc(PARTNER ? PARTNER.name : 'your partner')}`}</h3><p class="dim small">${Object.keys(picks).length ? 'Your picks are on today’s loose plans.' : r.match ? 'Deal again for new cards.' : `${PARTNER ? esc(PARTNER.name) + ' has swiped ' + theirs + '.' : ''} You’ll both get a notification for each pick.`}</p></div><div class="btns"><button type="button" class="btn ghost" data-act="rollStart">🎲 Deal again${TN_FREE ? ' (free)' : ''}</button><button type="button" class="btn ghost" data-act="tnHome">Today’s plans</button></div>`;
  return `${wx}${slotsRow}<div id="tnCard" class="glass" data-id="${esc(next.id)}" style="border-radius:24px;padding:170px 18px 22px;min-height:300px;display:flex;flex-direction:column;justify-content:flex-end;position:relative;overflow:hidden;touch-action:pan-y;user-select:none">
    ${next.kind === 'activity' ? `<div aria-hidden="true" style="position:absolute;left:0;right:0;top:0;height:150px;background:linear-gradient(135deg,#9B51E0,#F06292);display:grid;place-items:center;font-size:64px">${tonightCardEmoji(next)}</div>` : cardHero(next)}
    <span id="tnStamp" class="tag" style="position:absolute;top:18px;left:18px;font-size:16px;opacity:0;z-index:2"></span>
    <div><span class="tag">${SLOTS[next.slot][0]} ${SLOTS[next.slot][1]}</span> ${costTag(next.cost)}<h2 style="margin:10px 0 4px;font-size:28px">${esc(next.kind === 'leftover' ? `Leftover ${next.name}` : next.name)}</h2>${next.kind === 'activity' ? `<p class="dim" style="margin:0">${esc(catName(DATE_CATS, next.category))}</p>` : `<p class="dim" style="margin:0">${esc(cardMeta(next))}</p><p class="small" style="margin:6px 0 0">${cardLine(next)}</p>`}${cardMore(next)}</div></div>
  <div class="row" style="gap:16px;justify-content:center;margin-top:16px"><button type="button" class="iconbtn" style="width:64px;height:64px;font-size:26px" data-act="tnSwipe" data-arg="${esc(next.id)}|no" aria-label="Not tonight">✕</button><button type="button" class="iconbtn" style="width:72px;height:72px;font-size:30px;background:var(--accent);color:var(--accent-ink)" data-act="tnSwipe" data-arg="${esc(next.id)}|yes" aria-label="Yes, tonight">♥</button></div>
  <p class="dim tiny" style="text-align:center;margin-top:8px">Swipe right for yes. The first one you both keep in each slot is the plan.</p>`;
}
function bindTonightCard() {
  const c = $('#tnCard'); if (!c) return; let x0 = null, dx = 0;
  c.addEventListener('pointerdown', e => { if (e.target.closest('a,button')) return; x0 = e.clientX; dx = 0; c.setPointerCapture(e.pointerId); c.style.transition = 'none'; });
  c.addEventListener('pointermove', e => { if (x0 == null) return; dx = e.clientX - x0; c.style.transform = `translateX(${dx}px) rotate(${dx / 20}deg)`; const s = $('#tnStamp'); s.textContent = dx > 0 ? 'YES ♥' : 'NOPE'; s.style.opacity = Math.min(1, Math.abs(dx) / 90); });
  const end = () => { if (x0 == null) return; x0 = null; c.style.transition = 'transform .25s'; if (Math.abs(dx) > 90) { c.style.transform = `translateX(${dx > 0 ? 600 : -600}px)`; tonightSwipe(c.dataset.id, dx > 0 ? 'yes' : 'no'); } else { c.style.transform = ''; $('#tnStamp').style.opacity = 0; } };
  c.addEventListener('pointerup', end); c.addEventListener('pointercancel', end);
}
async function tonightSwipe(id, v) {
  const r = tonightRound(); if (!r) return; r.swipes = { ...(r.swipes || {}), [ME.id]: { ...((r.swipes || {})[ME.id] || {}), [id]: v } };
  try { const res = await api('eat-swipe', { id: r.id, place: id, value: v }); if (res.picked) { heartsBurst(); buzz(); toast(`Tonight: ${res.picked.name} 💜`); await loadData(['eatround', 'plan']); } } catch (x) { toast(x.message); }
  setTimeout(() => { if (SHEET_LIVE) SHEET_LIVE(); }, 160);
}
let TN_FREE = false;
ACT.tnFree = el => { TN_FREE = el.checked; };
ACT.tnHome = () => { SHEET_LIVE = null; closeSheet(); DAY = 0; show('home'); };
ACT.tnSwipe = el => { const [id, v] = el.dataset.arg.split('|'); tonightSwipe(id, v); };
ACT.rollStart = async el => {
  if (tonightRound() && !confirm('Deal a new evening? The current cards go away (plans you already picked stay).')) return;
  if (el) { el.disabled = true; el.textContent = 'Dealing…'; }
  try { await api('eat-start', { mode: 'roll', freeOnly: TN_FREE }); await loadData(['eatround']); DRV = 'tonight'; live(() => { openSheet(draftSheet()); bindTonightCard(); }); }
  catch (x) { toast(x.message); if (el) { el.disabled = false; el.textContent = '🎲 Deal tonight'; } }
};
ACT.openTonight = async () => { SHEET_LIVE = null; DRV = 'tonight'; loadWx(); await loadData(['eatround', 'plan']).catch(() => {}); live(() => { openSheet(draftSheet()); bindTonightCard(); }); };

// ---------- Pet sitter link ----------
const activeSitter = () => D.sitter.filter(x => x.to >= isoAdd(todayIso(), -1)).sort((a, b) => b.created - a.created)[0];
let SIT_LINK = null;
function sitterSheet() {
  const a = activeSitter(), names = ids => D.pet.filter(p => ids.includes(p.id)).map(p => p.name).join(', ');
  if (a) return `<h2>🧳 Pet sitter link</h2><div class="glass card"><p style="margin:0"><b>On for ${esc(names(a.pets))}</b></p><p class="dim small" style="margin:4px 0 0">${esc(fmtDate(a.from, { month: 'short', day: 'numeric' }))} – ${esc(fmtDate(a.to, { month: 'short', day: 'numeric' }))} · stops working the day after</p>
    ${SIT_LINK && SIT_LINK.id === a.id ? `<input class="tiny" readonly value="${esc(SIT_LINK.url)}" aria-label="Sitter link" style="margin-top:10px" data-act="eatLinkSel">` : ''}
    <div class="btns" style="margin-top:10px"><button type="button" class="btn ghost" data-act="sitterNew" data-arg="${esc(a.id)}">${SIT_LINK && SIT_LINK.id === a.id ? 'Share again' : 'New link'}</button><button type="button" class="btn ghost" data-act="sitterOff" data-arg="${esc(a.id)}">Turn off</button></div></div>
    <h3 style="font-size:16px;margin:14px 2px 6px">What the sitter did</h3><div class="glass card list" style="padding:2px 12px">${(a.log || []).slice().reverse().map(l => `<div class="li small" style="gap:8px">${l.photo ? `<button type="button" class="tag" data-act="photoOpen" data-arg="${esc(l.photo)}">📸 See</button>` : '🐾'}<span class="grow"><b>${esc(l.who)}</b> ${l.photo ? '' : '· '}${esc(l.what)}</span><span class="dim tiny">${esc(new Date(l.at).toLocaleString([], { weekday: 'short', hour: 'numeric', minute: '2-digit' }))}</span></div>`).join('') || '<div class="li dim small">Nothing yet. You’ll get a notification when they tick something off or send a photo.</div>'}</div>`;
  const t = todayIso();
  return `<h2>🧳 Pet sitter link</h2><p class="dim small" style="margin:-6px 0 12px">One link for whoever’s watching your pets — no account. They see only the pets you pick, your notes, the vet and how to reach you, and today’s pet care to tick off. They can send photos; you’ll get a notification for each update.</p>
  <form data-act="sitterSave">
  <div class="field"><label>Which pets</label>${D.pet.map(p => `<label class="row" style="gap:10px;padding:4px 0"><input type="checkbox" data-sitpet="${esc(p.id)}" checked><span>${esc(p.name)}${p.species ? ` <span class="dim small">(${esc(p.species)})</span>` : ''}</span></label>`).join('')}</div>
  ${grid2(`<div class="field"><label for="siF">Away from</label><input id="siF" type="date" value="${esc(t)}" min="${esc(t)}" required></div><div class="field"><label for="siT">Back on</label><input id="siT" type="date" value="${esc(isoAdd(t, 3))}" min="${esc(t)}" required></div>`)}
  <div class="field"><label for="siN">Notes for the sitter</label>${ta('siN', '', 5).replace('<textarea', '<textarea placeholder="Feeding amounts, litter, meds, hiding spots, house quirks…"')}</div>
  <div class="field"><label for="siC">How to reach you (optional)</label><input id="siC" maxlength="300" placeholder="e.g. Alex 757-555-0100"></div>
  <div class="field"><label for="siV">Vet (optional)</label><input id="siV" maxlength="300" placeholder="e.g. Owl Creek Vet 757-555-0199, 24h ER …"></div>
  <button class="btn">Make the link</button></form><p class="dim tiny" style="margin-top:10px">Each pet’s own notes and pet-care chores show up too. Keep door codes and passwords out of the notes — send those directly.</p>`;
}
ACT.openSitter = async () => { SHEET_LIVE = null; await loadData(['sitter', 'pet', 'task']).catch(() => {}); live(() => openSheet(sitterSheet())); };
async function shareSitter(res) { const url = location.origin + res.url; SIT_LINK = { id: res.id, url }; await loadData(['sitter']); if (navigator.share) { try { await navigator.share({ title: 'Pet sitting', text: 'Everything you need for our pets 🐾', url }); } catch {} } else { try { await navigator.clipboard.writeText(url); toast('Link copied'); } catch { toast('Copy the link below'); } } if (SHEET_LIVE) SHEET_LIVE(); }
ACT.sitterSave = async (el, e) => { e.preventDefault(); const pets = [...document.querySelectorAll('[data-sitpet]')].filter(x => x.checked).map(x => x.dataset.sitpet); try { const r = await api('sitter-link', { pets, from: $('#siF').value, to: $('#siT').value, note: $('#siN').value, contact: $('#siC').value, vet: $('#siV').value }); await shareSitter(r); } catch (x) { toast(x.message); } };
ACT.sitterNew = async el => { const a = D.sitter.find(x => x.id === el.dataset.arg); if (!a) return; if (!(SIT_LINK && SIT_LINK.id === a.id) && !confirm('Make a new link? The old one stops working.')) return; if (SIT_LINK && SIT_LINK.id === a.id) return shareSitter({ id: a.id, url: SIT_LINK.url.replace(location.origin, '') }); try { const r = await api('sitter-link', { id: a.id, pets: a.pets, from: a.from, to: a.to, note: a.note, contact: a.contact, vet: a.vet }); await shareSitter(r); } catch (x) { toast(x.message); } };
ACT.sitterOff = async el => { if (!confirm('Turn off the sitter link? It stops working right away.')) return; try { await api('sitter-link', { id: el.dataset.arg, off: true }); SIT_LINK = null; await loadData(['sitter']); toast('Sitter link turned off'); if (SHEET_LIVE) SHEET_LIVE(); } catch (x) { toast(x.message); } };

// the Activities library: everything you like to do that isn't a restaurant
const costTag = c => c === 'free' ? '<span class="costtag free">Free</span>' : c === 'paid' ? '<span class="costtag paid">Paid</span>' : '';
let ACTF = 'all';
function activitiesSheet() {
  const all = activities().sort((a, b) => ((b.favs || []).length - (a.favs || []).length) || a.title.localeCompare(b.title));
  const free = all.filter(i => i.cost === 'free'), paid = all.filter(i => i.cost === 'paid'), other = all.filter(i => !i.cost);
  const row = i => `<div class="li" style="gap:10px"><span style="font-size:24px" aria-hidden="true">${activityEmoji(i)}</span><button type="button" class="grow" style="text-align:left;min-width:0" data-act="ideaOpen" data-arg="${esc(i.id)}"><span style="display:block;font-weight:600">${esc(i.title)}</span><span class="dim tiny">${esc([catName(DATE_CATS, i.category), i.location || (i.place && !i.place.none ? i.place.addr : '')].filter(Boolean).join(' · '))}</span></button>${costTag(i.cost)}<button type="button" class="tag" data-act="planNew" data-arg='${esc(JSON.stringify({ ideaId: i.id }))}' aria-label="Add ${esc(i.title)} to a day">+ Day</button></div>`;
  const group = (name, l) => l.length ? `<p class="dim tiny" style="margin:12px 4px 6px">${name}</p><div class="glass card list" style="padding:2px 12px;margin:0">${l.map(row).join('')}</div>` : '';
  const body = ACTF === 'free' ? group('Free', free) || '<p class="dim small">Nothing marked free yet. Open an activity → Edit → Free.</p>' : ACTF === 'paid' ? group('Paid', paid) || '<p class="dim small">Nothing marked paid yet.</p>' : group('Free', free) + group('Paid', paid) + group(free.length || paid.length ? 'Not marked' : 'Your activities', other);
  return `<div class="spread"><h2 style="margin:0">✨ Activities</h2><button type="button" class="btn" style="width:auto;padding:10px 16px" data-act="activityNew">+ Add</button></div><p class="dim small" style="margin:6px 2px 12px">Walks, markets, outings — the things you like to do. Add one to any day with no set time.</p>
  <button type="button" class="glass card row" style="width:100%;text-align:left;gap:12px;margin:0 0 12px;border-color:color-mix(in srgb,var(--accent) 50%,var(--line))" data-act="openSpots"><span style="font-size:26px" aria-hidden="true">🔎</span><span class="grow"><b>Find places nearby</b><span class="dim tiny" style="display:block">Parks, beaches, museums, markets, arcades…</span></span>${ico('chev')}</button>
  ${all.length ? `<div class="seg" role="tablist" aria-label="Cost">${[['all', `All (${all.length})`], ['free', `Free (${free.length})`], ['paid', `Paid (${paid.length})`]].map(([k, n]) => `<button type="button" role="tab" aria-selected="${ACTF === k}" class="${ACTF === k ? 'on' : ''}" data-act="actFilter" data-arg="${k}">${n}</button>`).join('')}</div>` : ''}
  ${all.length ? body : '<div class="glass card dim small">Nothing yet. Find places nearby, or add the boardwalk, your favorite markets, parks — anything you two like to do.</div>'}`;
}
ACT.actFilter = el => { ACTF = el.dataset.arg; live(() => openSheet(activitiesSheet())); };

// ---------- Find places nearby (for Activities) ----------
const SPOT_KINDS = { parks: ['🌳', 'Parks & trails'], beaches: ['🏖️', 'Beaches'], museums: ['🖼️', 'Museums'], markets: ['🛍️', 'Markets & antiques'], bowling: ['🎳', 'Bowling'], arcades: ['🕹️', 'Arcades'], minigolf: ['⛳', 'Mini golf'], movies: ['🎬', 'Movies'] };
let SP = { kinds: ['parks', 'markets'], radius: 10, cost: 'any', places: null, busy: false, msg: '', where: 'home', other: '', pick: false };
const spotAdded = p => D.dateidea.some(i => i.title.toLowerCase() === p.name.toLowerCase());
function spotsSheet() {
  const shown = (SP.places || []).filter(p => SP.cost === 'any' || p.cost === SP.cost);
  const ctag = p => p.cost === 'free' ? `<span class="costtag free">${p.sure ? 'Free' : 'Free?'}</span>` : p.cost === 'paid' ? `<span class="costtag paid">${p.sure ? 'Paid' : 'Paid?'}</span>` : '';
  return `<div class="row" style="gap:10px"><button type="button" class="iconbtn" data-act="openActivities" aria-label="Back to Activities"><svg viewBox="0 0 24 24"><path d="m15 18-6-6 6-6"/></svg></button><h2 style="margin:0">Find places nearby</h2></div>
  <p class="dim small row" style="margin:8px 2px 10px;gap:8px;flex-wrap:wrap"><span>${spWhereText()} · within <b id="spRv">${SP.radius}</b> miles</span><button type="button" class="tag" data-act="spPick" aria-expanded="${SP.pick}">Change</button></p>
  ${SP.pick ? spWhereBox() : ''}
  <div class="chips" style="flex-wrap:wrap;overflow:visible;margin-bottom:10px">${Object.entries(SPOT_KINDS).map(([k, [em, n]]) => `<button type="button" class="chip ${SP.kinds.includes(k) ? 'on' : ''}" data-act="spKind" data-arg="${k}" aria-pressed="${SP.kinds.includes(k)}">${em} ${n}</button>`).join('')}</div>
  <input type="range" min="1" max="25" step="1" value="${SP.radius}" data-act="spRadius" aria-label="Distance in miles" aria-valuetext="${SP.radius} miles" style="width:100%;padding:0;accent-color:var(--accent);margin-bottom:10px">
  <div class="seg" role="tablist" aria-label="Cost">${[['any', 'Any'], ['free', 'Free only'], ['paid', 'Paid']].map(([k, n]) => `<button type="button" role="tab" aria-selected="${SP.cost === k}" class="${SP.cost === k ? 'on' : ''}" data-act="spCost" data-arg="${k}">${n}</button>`).join('')}</div>
  <button type="button" class="btn" data-act="spGo" ${SP.busy ? 'disabled' : ''}>${SP.busy ? esc(SP.msg || 'Searching…') : SP.places ? '🔎 Search again' : '🔎 Search'}</button>
  ${SP.places ? (shown.length ? `<div style="display:grid;gap:10px;margin-top:12px">${shown.map(p => { const added = spotAdded(p); return `<div class="glass card row" style="gap:12px;margin:0;align-items:center"><span style="width:52px;height:52px;flex:none;border-radius:12px;display:grid;place-items:center;font-size:26px;background:color-mix(in srgb,var(--accent) 14%,transparent)" aria-hidden="true">${p.icon}</span><span class="grow" style="min-width:0"><b style="display:block">${esc(p.name)}</b><span class="dim tiny" style="display:block">${esc(p.label)} · ${p.dist} mi</span>${p.addr ? `<span class="tiny" style="display:block">📍 ${esc(p.addr)}</span>` : ''}${ctag(p) ? `<span style="display:block;margin-top:4px">${ctag(p)}</span>` : ''}</span><button type="button" class="${added ? 'btn' : 'tag'}" style="${added ? 'width:auto;padding:10px 12px' : ''}" data-act="spAdd" data-arg="${esc(p.id)}" ${added ? 'disabled' : ''} aria-label="${added ? 'Added' : 'Add'} ${esc(p.name)}">${added ? '✓ Added' : '+ Add'}</button></div>`; }).join('')}</div>` : `<p class="dim small" style="margin-top:12px">${(SP.places || []).length ? 'Nothing matches that cost filter.' : 'Nothing found — try a bigger distance or other kinds.'}</p>`) : ''}
  <p class="dim tiny" style="margin-top:12px">Places come from OpenStreetMap. “Free?” and “Paid?” are a guess from the kind of place; you can change it after adding. Never prices.</p>`;
}
function spWhereText() {
  const n = homeNear(), lab = n ? String(n.label || '').replace(/^[,\s]+/, '') : '';
  return SP.where === 'here' ? 'Around where you are now' : SP.where === 'else' ? `Around ${esc(SP.other || 'another town')}` : n ? `Around home · ${esc(lab)}` : 'Home area not set';
}
function spWhereBox() {
  const n = homeNear(), r = (v, t, d) => `<label class="li" style="gap:10px"><input type="radio" name="spW" value="${v}" ${SP.where === v ? 'checked' : ''} data-act="spWhere"><span class="grow">${t}<span class="dim tiny" style="display:block">${d}</span></span></label>`;
  return `<div class="glass card list" style="padding:2px 12px;margin-bottom:10px">${r('home', `Home${n ? ` · ${esc(String(n.label || '').replace(/^[,\s]+/, ''))}` : ''}`, n ? 'Your home area — change it in Us → Household' : 'Not set yet')}${r('here', 'Where I am now', 'Asks for your location this once, rounded to about half a mile, not saved')}${r('else', 'Somewhere else', 'Another town or ZIP — great for trips')}</div>
  ${SP.where === 'home' && !n ? `<form data-act="spHomeSave" class="row" style="gap:8px;margin-bottom:10px"><input id="spHq" maxlength="80" class="grow" placeholder="Your home town or ZIP" aria-label="Home town or ZIP"><button class="btn" style="width:auto;padding:12px 16px">Save</button></form>` : ''}
  <input id="spElse" maxlength="80" placeholder="Town or ZIP (e.g. Norfolk, VA)" aria-label="Town or ZIP" value="${esc(SP.other)}" style="margin-bottom:10px" ${SP.where === 'else' ? '' : 'hidden'}>`;
}
ACT.spPick = () => { SP.pick = !SP.pick; openSheet(spotsSheet()); };
ACT.spWhere = el => { SP.where = el.value; SP.places = null; openSheet(spotsSheet()); if (SP.where === 'else') $('#spElse')?.focus(); };
ACT.spHomeSave = async (el, e) => { e.preventDefault(); try { const r = await api('eat-home', { q: $('#spHq').value }); HH = { ...HH, near: JSON.stringify(r.near) }; syncSky(); toast(`Home area: ${r.near.label}`); openSheet(spotsSheet()); } catch (x) { toast(x.message); } };
ACT.openSpots = () => { SHEET_LIVE = null; openSheet(spotsSheet()); };
ACT.spKind = el => { const k = el.dataset.arg; SP.kinds = SP.kinds.includes(k) ? SP.kinds.filter(x => x !== k) : [...SP.kinds, k]; el.classList.toggle('on'); el.setAttribute('aria-pressed', SP.kinds.includes(k)); };
ACT.spRadius = el => { SP.radius = Number(el.value); $('#spRv').textContent = SP.radius; el.setAttribute('aria-valuetext', `${SP.radius} miles`); };
ACT.spCost = el => { SP.cost = el.dataset.arg; openSheet(spotsSheet()); };
function spotRows(text, center, radius) {
  const rows = [];
  for (const line of text.split('\n')) { const c = line.split('\t'); if (c.length < 8 || !/^(node|way|relation)$/.test(c[0]) || !c[2] || !c[3] || !c[4]) continue; const lat = Number(c[2]), lon = Number(c[3]), d = milesApart(center, { lat, lon }); if (d > radius * 1.05) continue; rows.push([d, [c[0], c[1], lat, lon, ...c.slice(4, 18).map(x => (x || '').slice(0, 120))]]); }
  const out = rows.sort((a, b) => a[0] - b[0]).slice(0, 250).map(r => r[1]);
  while (out.length && JSON.stringify(out).length > 100000) out.pop(); // stays under the server's size limit
  return out;
}
ACT.spGo = async () => {
  if (!SP.kinds.length) return toast('Pick at least one kind of place');
  const step = m => { SP.busy = true; SP.msg = m; openSheet(spotsSheet()); };
  try {
    const where = {};
    if (SP.where === 'here') { step('Getting your location…'); Object.assign(where, await here()); }
    else if (SP.where === 'else') { const w = ($('#spElse')?.value || SP.other).trim(); if (!w) { SP.pick = true; openSheet(spotsSheet()); return toast('Type a town or ZIP'); } SP.other = w; where.where = w; }
    else if (!homeNear()) { SP.pick = true; openSheet(spotsSheet()); return toast('Set your home area first'); }
    step('Finding the area…');
    const body = { kinds: SP.kinds, radius: SP.radius }, area = await api('spots-area', { ...body, ...where });
    if (SP.where === 'else' && area.center?.label) SP.other = area.center.label;
    let res;
    if (area.cached) res = await api('spots-list', { ...body, center: area.center });
    else {
      // OpenStreetMap busy in the last 15 minutes: go straight to the backup instead of waiting on it again
      let osm = null, why = area.osmDown ? '' : '', t0 = Date.now();
      if (!area.osmDown) { step('Asking OpenStreetMap…'); try { osm = await osmFromPhone(area.query, area.servers, { stagger: 2000, deadline: 15000 }); } catch (e) { why = String(e.why || e.message || 'failed').slice(0, 300); } }
      const took = Date.now() - t0;
      if (osm) res = await api('spots-list', { ...body, center: area.center, rows: spotRows(osm.text, area.center, SP.radius), took });
      else { step('Using the backup place finder…'); res = await api('spots-list', { ...body, center: area.center, finder: true, took, why }); }
    }
    SP.places = res.places;
  } catch (x) { toast(x.message); }
  SP.busy = false; openSheet(spotsSheet());
};
ACT.spAdd = async el => {
  const p = (SP.places || []).find(x => x.id === el.dataset.arg); if (!p || spotAdded(p)) return;
  el.disabled = true;
  const r = await save('dateidea', { title: p.name, category: p.cat, cost: p.cost || '', setting: p.setting, spot: true, description: p.about || '', website: /^https:/.test(p.web || '') ? p.web : '', place: { addr: p.addr, web: p.web, lat: p.lat, lon: p.lon } });
  if (r) { await loadData(['dateidea']).catch(() => {}); toast(`${p.name} added to Activities`); }
  openSheet(spotsSheet());
};
ACT.openActivities = () => { SHEET_LIVE = null; live(() => openSheet(activitiesSheet())); enrichDraft(); };
ACT.activityNew = () => { SHEET_LIVE = null; openSheet(ideaForm(null, { category: 'outdoor', heading: 'New activity', placeholder: 'e.g. Walk the boardwalk' })); };


// ---------- Together radar: your best shared free time over the next two weeks ----------
const RW0 = 7 * 60, RW1 = 23 * 60;
const partOf = m => m < 12 * 60 ? 'morning' : m < 17 * 60 ? 'afternoon' : 'tonight';
const hrs = n => { const h = Math.floor(n / 60), m = n % 60; return h ? `${h} hr${h > 1 ? 's' : ''}${m ? ` ${m} min` : ''}` : `${m} min`; };
function radarDays(n = 14) {
  const t = todayIso(), nowMin = new Date().getHours() * 60 + new Date().getMinutes();
  return Array.from({ length: n }, (_, i) => {
    const iso = isoAdd(t, i), o = ourTime(iso);
    let w = o.kind === 'allday' ? [[RW0, RW1]] : o.kind === 'free' ? o.windows : [];
    if (i === 0) w = w.map(([a, b]) => [Math.max(a, nowMin), b]).filter(([a, b]) => b - a >= 60);  // what's left of today
    return { iso, kind: o.kind, missing: o.missing || [], windows: w, best: w.reduce((m, x) => Math.max(m, x[1] - x[0]), 0) };
  });
}
function radarCard() {
  if (!PARTNER) return '';
  const days = radarDays(7).filter(d => d.best), top = days.slice().sort((a, b) => b.best - a.best)[0];
  const unknown = radarDays(7).filter(d => d.kind === 'unknown').length;
  if (!top && !unknown) return '';
  const w = top && top.windows.find(x => x[1] - x[0] === top.best);
  return `<button type="button" class="glass card" style="width:100%;text-align:left" data-act="openRadar"><div class="spread"><h3 style="margin:0">📡 Best time together</h3>${ico('chev')}</div>
  ${top ? `<p style="margin:8px 0 2px;font-size:20px;font-weight:700">${esc(daysTo(top.iso) === 0 ? 'Today' : daysTo(top.iso) === 1 ? 'Tomorrow' : shortDay(top.iso))} · ${esc(tfmt(w[0]))} – ${esc(tfmt(w[1]))}</p><p class="dim small" style="margin:0">${esc(hrs(top.best))} free together — your longest stretch this week${unknown ? ` · ${unknown} day${unknown > 1 ? 's' : ''} not confirmed yet` : ''}</p>` : `<p class="dim small" style="margin:8px 0 0">${unknown} day${unknown > 1 ? 's' : ''} this week aren’t confirmed yet — add shifts or days off to see your time together.</p>`}</button>`;
}
function radarSheet() {
  const days = radarDays(14), ranked = days.flatMap(d => d.windows.map(w => ({ iso: d.iso, len: w[1] - w[0] }))).sort((a, b) => b.len - a.len).slice(0, 3);
  const isTop = (iso, w) => ranked.some(r => r.iso === iso && r.len === w[1] - w[0]);
  const bar = d => `<div style="position:relative;height:14px;border-radius:7px;background:color-mix(in srgb,var(--text) 10%,transparent);margin:8px 0 4px" aria-hidden="true">${d.windows.map(([a, b]) => `<span style="position:absolute;top:0;bottom:0;left:${((a - RW0) / (RW1 - RW0) * 100).toFixed(1)}%;width:${((b - a) / (RW1 - RW0) * 100).toFixed(1)}%;border-radius:7px;background:var(--accent)"></span>`).join('')}</div><div class="spread tiny dim" aria-hidden="true"><span>7 AM</span><span>3 PM</span><span>11 PM</span></div>`;
  const row = d => {
    const label = daysTo(d.iso) === 0 ? 'Today' : daysTo(d.iso) === 1 ? 'Tomorrow' : `${shortDay(d.iso)}, ${fmtDate(d.iso)}`;
    if (d.kind === 'unknown') return `<div class="glass card" style="margin:0 0 8px;padding:12px 14px"><div class="spread"><b>${esc(label)}</b><span class="dim tiny">Not confirmed</span></div><p class="dim small" style="margin:4px 0 0">Waiting on ${esc(d.missing.map(p => p.me ? 'your' : `${p.name}’s`).join(' and '))} schedule.</p></div>`;
    if (!d.windows.length) return `<div class="glass card" style="margin:0 0 8px;padding:12px 14px;opacity:.7"><div class="spread"><b>${esc(label)}</b><span class="dim tiny">No time together</span></div></div>`;
    const big = d.windows.slice().sort((a, b) => (b[1] - b[0]) - (a[1] - a[0]))[0];
    return `<div class="glass card" style="margin:0 0 8px;padding:12px 14px"><div class="spread"><b>${esc(label)}</b>${d.windows.some(w => isTop(d.iso, w)) ? '<span class="costtag free">Top pick</span>' : ''}</div>
      <p class="small" style="margin:4px 0 0">${d.windows.map(([a, b]) => `${esc(tfmt(a))} – ${esc(tfmt(b))}`).join(' · ')} <span class="dim">(${esc(hrs(d.best))})</span></p>${bar(d)}
      <div class="row" style="gap:8px;margin-top:8px;flex-wrap:wrap"><button type="button" class="tag" data-act="planNew" data-arg='${esc(JSON.stringify({ date: d.iso, part: partOf(big[0]) }))}'>+ Loose plan</button>${daysTo(d.iso) === 0 && big[1] >= 17 * 60 ? '<button type="button" class="tag" data-act="openTonight">🎲 Deal tonight</button>' : ''}${PARTNER ? `<button type="button" class="tag" data-act="surpriseNew" data-arg="${esc(d.iso)}|${esc(String(Math.floor(big[0] / 60)).padStart(2, '0'))}:${esc(String(big[0] % 60).padStart(2, '0'))}">🎁 Surprise</button>` : ''}</div></div>`;
  };
  return `<h2>📡 Time together</h2><p class="dim small" style="margin:-6px 2px 12px">The next two weeks, from both of your confirmed shifts and calendars (7 AM – 11 PM, stretches of an hour or more).</p>${days.map(row).join('')}`;
}
ACT.openRadar = () => { SHEET_LIVE = null; live(() => openSheet(radarSheet())); };

// ---------- Surprise planner ----------
const atOf = (iso, hm) => new Date(`${iso}T${hm}:00`).getTime();
const whenText = ms => { const d = new Date(ms), iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`, dd = daysTo(iso); return `${dd === 0 ? 'today' : dd === 1 ? 'tomorrow' : dd === -1 ? 'yesterday' : shortDay(iso)} at ${tfmt(d.getHours() * 60 + d.getMinutes())}`; };
const untilText = ms => { const s = Math.max(0, ms - Date.now()), d = Math.floor(s / 864e5), h = Math.floor(s % 864e5 / 3600000), m = Math.floor(s % 3600000 / 60000); return d ? `${d} day${d > 1 ? 's' : ''}${h ? ` ${h} hr${h > 1 ? 's' : ''}` : ''}` : h ? `${h} hr${h > 1 ? 's' : ''}${m ? ` ${m} min` : ''}` : `${m} min`; };
const REVEALS = { start: ['When it starts', 0], hour: ['1 hour before', 3600000], morning: ['The morning of (8 AM)', null], day: ['The day before (6 PM)', null] };
const revealAtFor = (k, iso, hm) => { const st = atOf(iso, hm); if (k === 'hour') return st - 3600000; if (k === 'morning') return Math.min(st, atOf(iso, '08:00')); if (k === 'day') return atOf(isoAdd(iso, -1), '18:00'); return st; };
const revealKey = s => { if (!s) return 'start'; const st = s.startAt; return s.revealAt === st ? 'start' : s.revealAt === st - 3600000 ? 'hour' : s.revealAt === atOf(s.date, '08:00') ? 'morning' : s.revealAt === atOf(isoAdd(s.date, -1), '18:00') ? 'day' : 'start'; };
const liveSurprises = () => D.surprise.filter(s => s.startAt > Date.now() - 864e5).sort((a, b) => a.startAt - b.startAt);
function surpriseCard() {
  const l = liveSurprises(); if (!l.length) return '';
  return l.map(s => {
    if (s.owner === ME.id) return `<button type="button" class="glass card row" style="width:100%;text-align:left;gap:12px" data-act="surpriseOpen" data-arg="${esc(s.id)}"><span style="font-size:30px" aria-hidden="true">🎁</span><span class="grow"><b>Your surprise for ${esc(PARTNER ? PARTNER.name : 'them')}</b><span class="dim small" style="display:block">${esc(s.title)} · ${esc(whenText(s.startAt))}</span><span class="dim tiny" style="display:block">${Date.now() < s.revealAt ? `Revealed ${esc(whenText(s.revealAt))} · ${(s.hints || []).filter(h => h.at <= Date.now()).length} of ${(s.hints || []).length} hints out` : 'Revealed'}</span></span>${ico('chev')}</button>`;
    if (s.locked) return `<button type="button" class="glass card" style="width:100%;text-align:left;border-color:color-mix(in srgb,var(--accent) 55%,var(--line))" data-act="surpriseOpen" data-arg="${esc(s.id)}"><div class="row" style="gap:12px"><span style="font-size:34px" aria-hidden="true">🎁</span><span class="grow"><b>A surprise from ${esc(nameOf(s.owner))}</b><span class="small" style="display:block">${esc(whenText(s.startAt))} — keep it free!</span><span class="dim tiny" style="display:block">Revealed in ${esc(untilText(s.revealAt))}</span></span></div>${(s.hints || []).length ? `<div style="margin-top:10px">${s.hints.map(h => `<p class="small" style="margin:4px 0">💡 ${esc(h.text)}</p>`).join('')}</div>` : ''}${s.hintsLeft ? `<p class="dim tiny" style="margin:6px 0 0">${s.hintsLeft} more hint${s.hintsLeft > 1 ? 's' : ''} coming${s.nextHintAt ? ` · next ${esc(whenText(s.nextHintAt))}` : ''}</p>` : ''}</button>`;
    return `<button type="button" class="glass card row" style="width:100%;text-align:left;gap:12px" data-act="surpriseOpen" data-arg="${esc(s.id)}"><span style="font-size:30px" aria-hidden="true">🎉</span><span class="grow"><b>Surprise: ${esc(s.title)}</b><span class="dim small" style="display:block">${esc([whenText(s.startAt), s.place].filter(Boolean).join(' · '))}</span></span>${ico('chev')}</button>`;
  }).join('');
}
function surpriseView(s) {
  if (s.owner !== ME.id && s.locked) return `<div style="text-align:center;padding:6px 0 10px"><p style="font-size:60px;margin:0">🎁</p><h2 style="margin:6px 0 2px">A surprise from ${esc(nameOf(s.owner))}</h2><p style="margin:0">${esc(whenText(s.startAt))}</p><p class="dim small">Revealed in ${esc(untilText(s.revealAt))} — keep that time free.</p></div>
    <div class="glass card"><h3>💡 Hints</h3>${(s.hints || []).map(h => `<p style="margin:6px 0">${esc(h.text)}<span class="dim tiny" style="display:block">${esc(whenText(h.at))}</span></p>`).join('') || '<p class="dim small">No hints yet.</p>'}${s.hintsLeft ? `<p class="dim small" style="margin:8px 0 0">${s.hintsLeft} more coming${s.nextHintAt ? ` · next ${esc(whenText(s.nextHintAt))}` : ''}</p>` : ''}</div>`;
  const mine = s.owner === ME.id;
  return `<div style="text-align:center;padding:6px 0 10px"><p style="font-size:56px;margin:0">${mine ? '🎁' : '🎉'}</p><h2 style="margin:6px 0 2px">${esc(s.title)}</h2><p style="margin:0">${esc(whenText(s.startAt))}${s.place ? ` · ${esc(s.place)}` : ''}</p>${mine ? `<p class="dim small">${Date.now() < s.revealAt ? `${esc(PARTNER ? PARTNER.name : 'They')} sees it ${esc(whenText(s.revealAt))}` : 'Revealed'}</p>` : `<p class="dim small">Planned by ${esc(nameOf(s.owner))}</p>`}</div>
  ${s.details ? `<div class="glass card"><p style="margin:0;white-space:pre-wrap">${esc(s.details)}</p></div>` : ''}
  ${(s.hints || []).length ? `<div class="glass card"><h3>💡 Hints</h3>${s.hints.map(h => `<p style="margin:6px 0">${esc(h.text)}<span class="dim tiny" style="display:block">${h.at <= Date.now() ? 'Sent' : 'Goes out'} ${esc(whenText(h.at))}</span></p>`).join('')}</div>` : ''}
  ${mine ? `<div class="btns"><button type="button" class="btn" data-act="surpriseEdit" data-arg="${esc(s.id)}">Edit</button><button type="button" class="btn bad" data-act="surpriseDelete" data-arg="${esc(s.id)}">Cancel the surprise</button></div>` : ''}`;
}
function surpriseForm(s, pre = {}) {
  if (!PARTNER) return '<h2>🎁 Plan a surprise</h2><p class="dim">Your partner needs to join first.</p>';
  const x = s || { title: '', date: pre.date || isoAdd(todayIso(), 2), time: pre.time || '19:00', place: '', details: '', hints: [] };
  const rk = revealKey(s), hints = (x.hints || []).slice(0, 8);
  const dtl = ms => { const d = new Date(ms - new Date(ms).getTimezoneOffset() * 60000); return d.toISOString().slice(0, 16); };
  const hintRow = (h, i) => `<div class="glass card" style="margin:0 0 8px;padding:10px 12px" data-hint="${i}"><input class="hT" maxlength="120" value="${esc(h ? h.text : '')}" placeholder="e.g. Wear comfy shoes" aria-label="Hint ${i + 1}" style="margin-bottom:6px"><input class="hA" type="datetime-local" value="${esc(h ? dtl(h.at) : '')}" aria-label="When hint ${i + 1} goes out"></div>`;
  return `<h2>🎁 ${s ? 'Edit the surprise' : 'Plan a surprise'}</h2><p class="dim small" style="margin:-6px 2px 12px">${esc(PARTNER.name)} only sees the day and time, a countdown and your hints — nothing else until the reveal.</p>
  <form data-act="surpriseSave" data-arg="${s ? esc(s.id) : ''}">
  <div class="field"><label for="suT">What is it? (secret)</label><input id="suT" maxlength="80" required value="${esc(x.title)}" placeholder="e.g. Dinner and the aquarium"></div>
  ${grid2(`<div class="field"><label for="suD">Day</label><input id="suD" type="date" required value="${esc(x.date)}" min="${esc(todayIso())}"></div><div class="field"><label for="suH">Time</label><input id="suH" type="time" required value="${esc(x.time)}"></div>`)}
  <div class="field"><label for="suP">Where (secret, optional)</label><input id="suP" maxlength="120" value="${esc(x.place)}"></div>
  <div class="field"><label for="suX">Details (secret, optional)</label>${ta('suX', x.details, 3)}</div>
  <div class="field"><label for="suR">Reveal it</label><select id="suR">${Object.entries(REVEALS).map(([k, [n]]) => `<option value="${k}" ${k === rk ? 'selected' : ''}>${n}</option>`).join('')}</select></div>
  <fieldset class="field" style="border:0;padding:0;margin:0 0 12px"><legend style="font-weight:600;margin-bottom:4px">Hints (optional)</legend><p class="dim tiny" style="margin:0 2px 8px">Each goes out at its own time with a notification. Leave the time empty to send it now.</p><div id="suHints">${[...hints, ...Array(Math.max(0, 3 - hints.length)).fill(null)].map(hintRow).join('')}</div></fieldset>
  <button class="btn">${s ? 'Save' : 'Plan it'}</button></form>`;
}
ACT.surpriseNew = el => { SHEET_LIVE = null; const [date, time] = String(el?.dataset?.arg || '').split('|'); openSheet(surpriseForm(null, { date: date || undefined, time: time || undefined })); };
ACT.surpriseEdit = el => { SHEET_LIVE = null; openSheet(surpriseForm(D.surprise.find(x => x.id === el.dataset.arg))); };
ACT.surpriseOpen = async el => { const id = el.dataset.arg; await loadData(['surprise']).catch(() => {}); const s = D.surprise.find(x => x.id === id); if (!s) return toast('That surprise isn’t here anymore.'); live(() => { const n = D.surprise.find(x => x.id === id); if (n) openSheet(surpriseView(n)); }); };
ACT.surpriseSave = async (el, e) => {
  e.preventDefault(); const old = el.dataset.arg && D.surprise.find(x => x.id === el.dataset.arg);
  const date = $('#suD').value, time = $('#suH').value; if (!date || !time) return toast('Pick the day and time');
  const startAt = atOf(date, time), revealAt = revealAtFor($('#suR').value, date, time);
  if (startAt < Date.now() && !(old && old.startAt === startAt)) return toast('Pick a time that hasn’t happened yet');
  const now = Date.now(), hints = [...document.querySelectorAll('#suHints [data-hint]')].map((r, i) => { const t = r.querySelector('.hT').value.trim(), a = r.querySelector('.hA').value; const prev = old && (old.hints || [])[i]; return t ? { id: prev ? prev.id : undefined, text: t, at: a ? new Date(a).getTime() : now } : null; }).filter(Boolean);
  if (hints.some(h => h.at > revealAt)) return toast('Hints have to go out before the reveal');
  const item = { title: $('#suT').value, date, time, startAt, revealAt, place: $('#suP').value, details: $('#suX').value, hints, ...(old ? { id: old.id, version: old.version } : {}) };
  const r = await save('surprise', item); if (r) { toast(old ? 'Saved 🎁' : `Planned! ${PARTNER.name} just knows to keep it free 🎁`); ACT.surpriseOpen({ dataset: { arg: r.id || (r.item && r.item.id) } }); }
};
ACT.surpriseDelete = async el => { if (!confirm('Cancel this surprise? It disappears for both of you.')) return; if (await remove('surprise', el.dataset.arg)) { closeSheet(); toast('Cancelled'); refresh(); } };


// ---------- Siri & Shortcuts ----------
const HOOKS = [
  { do: 'grocery', name: 'Add to DayWeaver', say: 'Hey Siri, add to DayWeaver', ask: 'What should I add?', field: 'text', eg: '“milk, eggs and bread”' },
  { do: 'late', name: 'Running late', say: 'Hey Siri, running late', ask: 'How many minutes late?', field: 'minutes', number: true, eg: '“15”' },
  { do: 'ontime', name: 'Back on time', say: 'Hey Siri, back on time', eg: 'Cancels your running-late alert' },
  { do: 'fed', name: 'Fed the pets', say: 'Hey Siri, fed the pets', ask: 'Which pet? (or “all”)', field: 'pet', eg: '“Pluto” — with one pet you can skip asking' },
  { do: 'mood', name: 'My day', say: 'Hey Siri, my day', ask: 'How’s your day?', field: 'text', eg: '“great”, “okay”, “rough” or “really rough”' },
  { do: 'home', name: 'Made it home', say: 'Hey Siri, made it home' },
  { do: 'today', name: 'What’s today', say: 'Hey Siri, what’s today', eg: 'Siri reads your shifts, plans, dinner, groceries and pets' },
];
let NEWKEY = null;
async function siriSheet() {
  let keys = [], can = []; try { const r = await api('hook-keys'); keys = r.keys; can = r.can || []; } catch {}
  const url = `${location.origin}/api/dw/hook`, k = NEWKEY;
  const step = (n, t) => `<li style="margin:0 0 8px">${t}</li>`;
  const recipe = h => `<details class="glass card" style="padding:10px 14px"><summary style="font-weight:600;cursor:pointer">“${esc(h.say.replace('Hey Siri, ', ''))}”<span class="dim tiny" style="display:block;font-weight:400">${esc(h.eg || 'No questions asked')}</span></summary><ol class="small" style="padding-left:20px;margin:10px 0 0">
    ${step(1, `Open the <b>Shortcuts</b> app → <b>+</b>. Name it <b>${esc(h.name)}</b> (that’s what you’ll say to Siri).`)}
    ${h.ask ? step(2, `Add <b>Ask for Input</b>: ${h.number ? 'Number' : 'Text'}, prompt “${esc(h.ask)}”.`) : ''}
    ${step(3, `Add <b>Get Contents of URL</b>. URL: <code style="word-break:break-all">${esc(url)}</code><br>Tap ▸ : Method <b>POST</b>.<br>Headers: <b>Authorization</b> = <code>Bearer ${k ? esc(k) : 'your-key'}</code><br>Request Body <b>JSON</b>: <b>do</b> (Text) = <code>${h.do}</code>${h.ask ? `, <b>${h.field}</b> (${h.number ? 'Number' : 'Text'}) = <b>Provided Input</b>` : ''}`)}
    ${step(4, 'Add <b>Get Dictionary Value</b>: key <code>say</code>, then <b>Speak Text</b> (or Show Result).')}
    ${step(5, `Try it: “${esc(h.say)}”.`)}</ol></details>`;
  const one = `<div class="glass card" style="border-color:color-mix(in srgb,var(--accent) 55%,var(--line))"><h3 style="margin:0 0 4px">One shortcut for everything</h3><p class="dim small" style="margin:0 0 10px">Say “Hey Siri, DayWeaver”, then just talk: “add milk and eggs”, “running 15 minutes late”, “back on time”, “fed the pets”, “rough day”, “made it home” or “what’s today”.</p>
    <ol class="small" style="padding-left:20px;margin:0">
      <li style="margin-bottom:8px">${k ? 'Your key is ready (below). ' : 'Make a key below first. '}Then tap <b>Copy setup text</b>${k ? '' : ' (it appears once you have a new key)'}.</li>
      <li style="margin-bottom:8px">Open <b>Shortcuts</b> → <b>+</b>. Where it asks <b>“Describe a shortcut”</b>, paste and send.</li>
      <li style="margin-bottom:8px">Tap <b>Edit</b> to check it has: <b>Dictate Text</b> → <b>Get Contents of URL</b> (POST, the Authorization header, JSON with <code>do</code> = <code>say</code> and <code>text</code> = Dictated Text) → <b>Get Dictionary Value</b> (<code>say</code>) → <b>Speak Text</b>.</li>
      <li>Tap the name at the top and call it <b>DayWeaver</b>. Try: “Hey Siri, DayWeaver” … “add bananas”.</li></ol>
    ${k ? '<button type="button" class="btn" style="margin-top:10px" data-act="siriCopy" data-arg="setup">Copy setup text</button>' : ''}</div>`;
  const pets = D.pet.map(p => p.name), ex = t => pets.length ? t.replace(/\bPluto\b/, pets[0]) : t;
  const list = can.length ? `<details class="glass card" style="padding:12px 14px" open><summary style="font-weight:700;cursor:pointer">Everything you can say</summary><p class="dim tiny" style="margin:6px 0 4px">Say “Hey Siri, DayWeaver”, wait for it to listen, then say any of these — your own words work too.</p>
    <div class="list">${can.map(c => `<div class="li" style="align-items:flex-start;gap:10px"><span style="font-size:22px" aria-hidden="true">${c.icon}</span><span class="grow"><b>${esc(c.title)}</b><span class="dim tiny" style="display:block">${esc(c.what)}</span><span class="small" style="display:block;margin-top:4px">${c.say.map(x => `“${esc(ex(x))}”`).join(' · ')}</span></span></div>`).join('')}</div></details>` : '';
  return `<h2>🎙️ Siri & Shortcuts</h2><p class="dim small" style="margin:-6px 2px 12px">Do quick things hands-free — in the car, cooking, or with a cat on your lap. A shortcut acts as you and can only do what’s listed here.</p>${list}${one}
  ${k ? `<div class="glass card" style="border-color:var(--accent)"><b>Your new key</b><p class="dim tiny" style="margin:4px 0 8px">Shown only now. Copy it into your shortcuts — if you lose it, just make a new one.</p><code id="siriKey" style="display:block;word-break:break-all;padding:10px;border-radius:10px;background:var(--surface2)">${esc(k)}</code><div class="row" style="gap:8px;margin-top:8px"><button type="button" class="btn" data-act="siriCopy" data-arg="key">Copy key</button><button type="button" class="btn ghost" data-act="siriCopy" data-arg="header">Copy header</button></div></div>` : ''}
  <div class="glass card list" style="padding:2px 14px">${keys.map(x => `<div class="li" style="gap:10px"><span class="grow"><b>${esc(x.name)}</b><span class="dim tiny" style="display:block">Made ${esc(new Date(x.created).toLocaleDateString())} · ${x.used ? `last used ${esc(new Date(x.used).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }))}` : 'not used yet'}</span></span><button type="button" class="tag" data-act="siriOff" data-arg="${esc(x.id)}">Turn off</button></div>`).join('') || '<p class="dim small" style="margin:10px 0">No keys yet.</p>'}</div>
  ${keys.length < 5 ? `<form data-act="siriNew" class="row" style="gap:8px;margin-bottom:16px"><input id="siriN" maxlength="30" class="grow" placeholder="e.g. My iPhone" aria-label="Name for this key"><button class="btn" style="width:auto;padding:12px 16px">Make a key</button></form>` : ''}
  <h3 style="font-size:17px;margin:18px 2px 6px">Automations</h3><p class="dim small" style="margin:0 2px 10px">These run by themselves. For each: ${k ? 'tap its <b>Copy setup text</b>' : 'make a key, then tap its <b>Copy setup text</b>'}, paste it into Shortcuts’ <b>“Describe a shortcut”</b> and give it the name shown. Then in Shortcuts open the <b>Automation</b> tab → <b>+</b>, pick the trigger, choose <b>Run Immediately</b>, and pick that shortcut.</p>
  ${AUTOS.map(a => `<div class="glass card" style="padding:12px 14px"><b>${a.icon} ${esc(a.title)}</b><p class="small" style="margin:4px 0 0">${a.what}</p><p class="dim tiny" style="margin:6px 0 0">Name it <b>${esc(a.name)}</b> · Trigger: ${a.trigger}</p>${k ? `<button type="button" class="btn ghost" style="margin-top:8px" data-act="siriCopy" data-arg="auto:${a.id}">Copy setup text</button>` : ''}</div>`).join('')}
  <details style="margin-top:6px"><summary class="small" style="font-weight:600;cursor:pointer;padding:6px 2px">Or separate shortcuts, one per action</summary>${HOOKS.map(recipe).join('')}</details>
  <p class="dim tiny" style="margin-top:12px">Keys are stored only scrambled, work only for these things, and stop the moment you turn them off. Siri’s answers come from DayWeaver; no one else sees them.</p>`;
}
const AUTOS = [
  { id: 'omw', icon: '🚗', title: 'On my way, with your drive time', name: 'DayWeaver On My Way', trigger: '<b>CarPlay → Connects</b>, or <b>Leave</b> → your workplace', what: 'Your partner gets “on the way home, home in about 22 min”. Only the minutes are sent — never where you are. If you’re leaving 20+ minutes after your shift ended, it says you left late.',
    body: 'Get the driving travel time from my current location to my Home address. Then', json: '"do" set to "omw", "minutes" set to the travel time in minutes, and "fromWork" set to true', end: 'show the value as a notification' },
  { id: 'home', icon: '🏠', title: 'Made it home, automatically', name: 'DayWeaver Home', trigger: '<b>Wi-Fi</b> → your home network', what: 'When your phone joins your home Wi-Fi after a shift, your partner gets “made it home”. It does nothing on days you didn’t work, and only sends once.',
    body: '', json: '"do" set to "home" and "auto" set to true', end: 'show the value as a notification' },
  { id: 'share', icon: '📥', title: 'Share to DayWeaver (iPhone share sheet)', name: 'Share to DayWeaver', trigger: 'none — after building it, open its details (ⓘ) and turn on <b>Show in Share Sheet</b>', what: 'Share a text, screenshot, email or link from any app → Share to DayWeaver. It’s read on your phone and in DayWeaver, and waits as “To review” until you open the app.',
    body: 'Receive text, URLs and images from the Share Sheet. If the input is an image, extract text from the image. Then', json: '"do" set to "share" and "text" set to the shared text, link or extracted text', end: 'show the value as a notification' },
  { id: 'tomorrow', icon: '🌙', title: 'Bedtime briefing', name: 'DayWeaver Tomorrow', trigger: '<b>Time of Day</b> (e.g. 10 PM), or <b>Sleep → Wind Down starts</b>', what: 'Siri reads tomorrow: both of your shifts, plans and calendar, dinner, leftovers to eat, chores due, feeding times and the weather. You can also just say “Hey Siri, DayWeaver… what’s tomorrow”.',
    body: '', json: '"do" set to "tomorrow"', end: 'speak it' },
];
const autoSetupText = (id, key) => { const a = AUTOS.find(x => x.id === id); return `${a.body ? a.body + ' get' : 'Get'} the contents of URL ${location.origin}/api/dw/hook with method POST, a header named Authorization with the value "Bearer ${key}", and a JSON request body with ${a.json}. Then get the value for the key "say" from the result and ${a.end}.`; };
const siriSetupText = key => `Dictate text. Then get the contents of URL ${location.origin}/api/dw/hook with method POST, a header named Authorization with the value "Bearer ${key}", and a JSON request body with "do" set to "say" and "text" set to the dictated text. Then get the value for the key "say" from the result and speak it.`;
ACT.openSiri = async () => { SHEET_LIVE = null; openSheet('<h2>🎙️ Siri & Shortcuts</h2><p class="dim">Loading…</p>'); openSheet(await siriSheet()); };
ACT.siriNew = async (el, e) => { e.preventDefault(); try { const r = await api('hook-key-new', { name: $('#siriN').value }); NEWKEY = r.key; openSheet(await siriSheet()); toast('Key made — copy it now'); } catch (x) { toast(x.message); } };
ACT.siriOff = async el => { if (!confirm('Turn off this key? Shortcuts using it stop working.')) return; try { await api('hook-key-off', { id: el.dataset.arg }); NEWKEY = null; openSheet(await siriSheet()); toast('Turned off'); } catch (x) { toast(x.message); } };
ACT.siriCopy = async el => { const t = el.dataset.arg.startsWith('auto:') ? autoSetupText(el.dataset.arg.slice(5), NEWKEY) : el.dataset.arg === 'setup' ? siriSetupText(NEWKEY) : el.dataset.arg === 'header' ? `Bearer ${NEWKEY}` : NEWKEY; try { await navigator.clipboard.writeText(t); toast('Copied'); } catch { toast('Couldn’t copy — press and hold the key to copy it'); } };


// ---------- Daily question ----------
const QSTYLE = { sweet: '💗 Sweet', deep: '🌙 Deeper', pick: '⚖️ This or that', fun: '🎈 Just for fun', ai: '✨ Made for today', custom: '📝 From our pool' };
let QA_ASKED = '';
const qaToday = () => D.qa.find(q => q.date === todayIso());
async function ensureQA() { if (QA_ASKED === todayIso()) return; QA_ASKED = todayIso(); try { const r = await api('qa-today', {}); upsert('qa', r.item); saveSnap(); refresh(); } catch { QA_ASKED = ''; } }
function qaAnswerBox(q, mine) {
  const other = PARTNER ? PARTNER.name : 'your partner', pid = PARTNER ? PARTNER.id : '', theirs = q.both && PARTNER ? q.answers[PARTNER.id] : null, react = id => (q.reacts || {})[id];
  if (q.both) return `<div style="display:grid;gap:8px;margin-top:10px">
    <div class="glass" style="padding:10px 12px;border-radius:14px"><span class="dim tiny">You</span><p style="margin:2px 0 0;white-space:pre-wrap">${esc(mine.text)}</p>${react(PARTNER.id) ? `<span class="tiny" style="display:block;margin-top:4px">${esc(other)} reacted ${esc(react(PARTNER.id))}</span>` : ''}</div>
    <div class="glass" style="padding:10px 12px;border-radius:14px;border-color:color-mix(in srgb,var(--accent) 45%,var(--line))"><span class="dim tiny">${esc(other)}</span><p style="margin:2px 0 0;white-space:pre-wrap">${esc(theirs.text)}</p><div class="row" style="gap:8px;margin-top:6px"><button type="button" class="tag" data-act="qaReactOpen" data-arg="${esc(q.id)}" aria-label="${react(ME.id) ? `Your reaction: ${esc(react(ME.id))}. Change it` : `React to ${esc(other)}’s answer`}">${react(ME.id) ? `${esc(react(ME.id))} Change` : '😊 React'}</button></div></div></div>`;
  if (mine) return `<div class="glass" style="padding:10px 12px;border-radius:14px;margin-top:10px"><span class="dim tiny">Your answer</span><p style="margin:2px 0 0;white-space:pre-wrap">${esc(mine.text)}</p></div><p class="dim small" style="margin:8px 2px 0">${!PARTNER ? 'Saved. Once your partner joins, they can answer this day too — then you’ll both see the answers.' : q.answered.includes(pid) ? '' : `Waiting for ${esc(other)} — you’ll both see the answers once they answer.`}</p><button type="button" class="tag" style="margin-top:6px" data-act="qaEdit" data-arg="${esc(q.id)}">Edit my answer</button>`;
  return `<form data-act="qaSend" data-arg="${esc(q.id)}" style="margin-top:10px">${ta('qaT' + q.id, '', 2).replace('<textarea', `<textarea aria-label="Your answer" maxlength="500" placeholder="Your answer…"`)}<button class="btn" style="margin-top:8px">Answer</button></form><p class="dim tiny" style="margin:6px 2px 0">${!PARTNER ? 'Hidden from your partner until you’ve both answered — they can answer once they join.' : q.answered.includes(pid) ? `${esc(other)} answered — answer to see theirs.` : `Hidden from ${esc(other)} until you’ve both answered.`}</p>`;
}
function qaCard() {
  const q = qaToday(); if (!q) { ensureQA(); return ''; }
  const mine = (q.answers || {})[ME.id];
  return `<section class="glass card" aria-labelledby="hQA"><div class="spread"><h3 id="hQA" style="margin:0">💬 Today’s question</h3><span class="dim tiny">${esc(QSTYLE[q.style] || '')}</span></div>
    <p style="margin:10px 0 0;font-size:19px;font-weight:700;line-height:1.3">${esc(q.text)}</p>${q.src === 'custom' && q.addedBy ? `<p class="dim tiny" style="margin:4px 0 0">Added by ${esc(nameOf(q.addedBy) || 'you two')}</p>` : ''}
    ${qaAnswerBox(q, mine)}
    <div class="row" style="gap:8px;margin-top:10px;flex-wrap:wrap">${!q.answered.length && (q.swaps || 0) < 3 ? '<button type="button" class="tag" data-act="qaSwap">🔀 Different question</button>' : ''}<button type="button" class="tag" data-act="openQA">Things we said</button><button type="button" class="tag" data-act="qaPool">+ Add a question</button></div></section>`;
}
ACT.qaSend = async (el, e) => { e.preventDefault(); const t = $('#qaT' + el.dataset.arg).value.trim(); if (!t) return toast('Write your answer'); try { const r = await api('qa-answer', { id: el.dataset.arg, text: t }); upsert('qa', r.item); saveSnap(); toast(r.item.both ? 'Both answers are in 💬' : 'Answered — hidden until you’ve both answered'); if (SHEET_LIVE) SHEET_LIVE(); else refresh(); } catch (x) { toast(x.message); } };
ACT.qaEdit = el => { const q = D.qa.find(x => x.id === el.dataset.arg), mine = q.answers[ME.id]; SHEET_LIVE = null; openSheet(`<h2>Edit my answer</h2><p class="small" style="font-weight:700">${esc(q.text)}</p><form data-act="qaSend" data-arg="${esc(q.id)}">${ta('qaT' + q.id, mine.text, 4).replace('<textarea', '<textarea aria-label="Your answer" maxlength="500"')}<button class="btn" style="margin-top:8px">Save</button></form>`); };
ACT.qaSwap = async () => { try { const r = await api('qa-swap', {}); upsert('qa', r.item); saveSnap(); refresh(); } catch (x) { toast(x.message); } };
ACT.qaReactOpen = el => { const q = D.qa.find(x => x.id === el.dataset.arg), cur = (q.reacts || {})[ME.id] || ''; SHEET_LIVE = null;
  openSheet(`<h2>React to ${esc(PARTNER.name)}’s answer</h2><p class="dim small" style="margin:-6px 2px 12px">Tap the box, switch to your emoji keyboard (🌐 or 😀) and pick one.</p>
  <form data-act="qaReact" data-arg="${esc(q.id)}"><input id="qaE" value="${esc(cur)}" autocomplete="off" autocorrect="off" spellcheck="false" enterkeyhint="done" aria-label="Your emoji reaction" style="font-size:44px;text-align:center;height:76px"><button class="btn" style="margin-top:10px">React</button></form>${cur ? `<button type="button" class="btn ghost" style="margin-top:8px" data-act="qaUnreact" data-arg="${esc(q.id)}">Remove my reaction</button>` : ''}`);
  setTimeout(() => { const i = $('#qaE'); if (i) { i.focus(); i.select(); } }, 150); };
const firstEmoji = s => { const g = [...new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(String(s).trim())].map(x => x.segment).filter(x => /\p{Extended_Pictographic}|\p{Regional_Indicator}/u.test(x)); return g.at(-1) || ''; };
ACT.qaReact = async (el, e) => { e.preventDefault(); const em = firstEmoji($('#qaE').value); if (!em) return toast('Pick an emoji from your keyboard'); try { const r = await api('qa-react', { id: el.dataset.arg, emoji: em }); upsert('qa', r.item); saveSnap(); closeSheet(); refresh(); toast(`Reacted ${em}`); } catch (x) { toast(x.message); } };
ACT.qaUnreact = async el => { try { const r = await api('qa-react', { id: el.dataset.arg, emoji: '' }); upsert('qa', r.item); saveSnap(); closeSheet(); refresh(); } catch (x) { toast(x.message); } };
function qaBook() {
  const days = D.qa.slice().sort((a, b) => b.date.localeCompare(a.date)), open = days.filter(q => !(q.answers || {})[ME.id] && q.date !== todayIso()).slice(0, 5);
  const said = days.filter(q => q.both);
  return `<h2>💬 Things we said</h2><p class="dim small" style="margin:-6px 2px 12px">Every question you’ve both answered. No streaks — skipped days can be answered any time.</p>
  ${open.length ? `<h3 style="font-size:16px;margin:4px 2px 8px">Still open for you</h3>${open.map(q => `<div class="glass card"><span class="dim tiny">${esc(fmtDate(q.date, { weekday: 'short', month: 'short', day: 'numeric' }))} · ${esc(QSTYLE[q.style] || '')}</span><p style="margin:4px 0 0;font-weight:700">${esc(q.text)}</p>${qaAnswerBox(q, null)}</div>`).join('')}` : ''}
  ${said.map(q => `<div class="glass card"><span class="dim tiny">${esc(fmtDate(q.date, { weekday: 'short', month: 'short', day: 'numeric' }))} · ${esc(QSTYLE[q.style] || '')}</span><p style="margin:4px 0 0;font-weight:700">${esc(q.text)}</p>${qaAnswerBox(q, q.answers[ME.id])}</div>`).join('') || '<div class="glass card dim small">Your answers will collect here.</div>'}`;
}
ACT.openQA = async () => { SHEET_LIVE = null; await loadData(['qa']).catch(() => {}); live(() => openSheet(qaBook())); };
function qaPoolSheet() {
  const l = D.qpool.slice().sort((a, b) => (!!a.used - !!b.used) || (b.added || 0) - (a.added || 0));
  return `<h2>📝 Our question pool</h2><p class="dim small" style="margin:-6px 2px 12px">Add questions you want to ask each other. They come up on “From our pool” days, mixed in with the built-in and made-for-today ones. Each of you only sees your own until it comes up — so they stay a surprise.</p>
  <form data-act="qaPoolAdd" style="margin-bottom:12px">${ta('qpT', '', 2).replace('<textarea', '<textarea aria-label="Your question" maxlength="160" placeholder="e.g. What’s a trip you want us to take before we’re 40?"')}<button class="btn" style="margin-top:8px">Add to the pool</button></form>
  <div class="glass card list" style="padding:2px 14px">${l.map(p => `<div class="li" style="gap:10px"><span class="grow"><span style="${p.used ? 'opacity:.6' : ''}">${p.hidden ? '🔒 A question from ' + esc(nameOf(p.owner)) : esc(p.text)}</span><span class="dim tiny" style="display:block">${esc(p.owner === ME.id ? 'You' : nameOf(p.owner))}${p.used ? ` · asked ${esc(fmtDate(p.used))}` : ' · waiting its turn'}</span></span>${p.used || p.owner !== ME.id ? '' : `<button type="button" class="tag" data-act="qaPoolDel" data-arg="${esc(p.id)}" aria-label="Remove this question">Remove</button>`}</div>`).join('') || '<p class="dim small" style="margin:10px 0">No questions of your own yet.</p>'}</div>`;
}
ACT.qaPool = async () => { SHEET_LIVE = null; await loadData(['qpool']).catch(() => {}); live(() => openSheet(qaPoolSheet())); };
ACT.qaPoolAdd = async (el, e) => { e.preventDefault(); const t = $('#qpT').value.trim(); if (!t) return toast('Write the question'); if (await save('qpool', { text: t })) { toast('Added to the pool'); openSheet(qaPoolSheet()); } };
ACT.qaPoolDel = async el => { if (await remove('qpool', el.dataset.arg)) openSheet(qaPoolSheet()); };


// ---------- Cook-along: one big step at a time, timers from the steps, screen stays on, hands-free if the phone can ----------
let COOK = null;
const TIME_RE = /(\d+(?:\.\d+)?)(?:\s*(?:-|–|to)\s*(\d+(?:\.\d+)?))?\s*(hours?|hrs?|minutes?|mins?|seconds?|secs?)\b/gi;
function stepTimers(text) {
  const out = []; let m; TIME_RE.lastIndex = 0;
  while ((m = TIME_RE.exec(text)) && out.length < 3) { const n = Number(m[1]), u = m[3].toLowerCase(), unit = u.startsWith('h') ? 'hr' : u.startsWith('m') ? 'min' : 'sec', sec = Math.round(unit === 'hr' ? n * 3600 : unit === 'min' ? n * 60 : n); if (sec >= 10 && sec <= 12 * 3600) out.push({ sec, label: `${n} ${unit}` }); }  // a range (20–25 min) goes off at the low end, so you can check
  return out;
}
const mmss = s => { s = Math.max(0, Math.ceil(s)); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = s % 60; return h ? `${h}:${String(m).padStart(2, '0')}:${String(x).padStart(2, '0')}` : `${m}:${String(x).padStart(2, '0')}`; };
function cookHtml() {
  const r = COOK.r, i = COOK.i, n = r.steps.length, st = r.steps[i], tm = stepTimers(st);
  const timers = COOK.timers.map(t => { const left = (t.end - Date.now()) / 1000; return `<div class="row" style="gap:8px;padding:8px 12px;border-radius:12px;background:${left <= 0 ? 'var(--accent)' : 'var(--surface2)'};${left <= 0 ? 'color:#111' : ''}"><span class="grow small"><b data-timer="${t.id}">${left <= 0 ? 'Done!' : mmss(left)}</b> · ${esc(t.label)}</span><button type="button" class="tag" data-act="cookTimerOff" data-arg="${t.id}" aria-label="Stop the ${esc(t.label)} timer">${left <= 0 ? 'OK' : 'Stop'}</button></div>`; }).join('');
  return `<div class="spread" style="gap:10px"><button type="button" class="iconbtn" data-act="cookClose" aria-label="Close cook-along" style="font-size:20px">✕</button><b class="grow" style="text-align:center;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(r.name)}</b><button type="button" class="tag" data-act="cookIng" aria-expanded="${COOK.ing}">${COOK.ing ? 'Steps' : 'Ingredients'}</button></div>
  ${timers ? `<div style="display:grid;gap:6px;margin-top:10px" aria-live="polite">${timers}</div>` : ''}
  ${COOK.ing ? `<div style="flex:1;overflow:auto;margin-top:14px"><p class="dim small" style="margin:0 0 8px">Tap each one once it’s out.</p>${(r.ingredients || []).map((g, k) => `<label class="row" style="gap:12px;padding:12px 4px;border-bottom:1px solid var(--line);font-size:20px"><input type="checkbox" data-act="cookTick" data-arg="${k}" ${COOK.got.has(k) ? 'checked' : ''} style="width:26px;height:26px"><span style="${COOK.got.has(k) ? 'text-decoration:line-through;opacity:.6' : ''}">${esc(ingText(g))}</span></label>`).join('') || '<p class="dim">No ingredients listed.</p>'}</div>`
  : `<div style="flex:1;display:flex;flex-direction:column;justify-content:center;padding:10px 2px" aria-live="polite"><p class="dim small" style="margin:0 0 10px">Step ${i + 1} of ${n}</p><p style="font-size:clamp(24px,6.5vw,34px);line-height:1.35;font-weight:600;margin:0">${esc(st)}</p>
    ${tm.length ? `<div class="row" style="gap:8px;flex-wrap:wrap;margin-top:18px">${tm.map(t => `<button type="button" class="btn" style="width:auto;padding:12px 18px" data-act="cookTimer" data-arg="${t.sec}|${esc(t.label)}">⏱ Start ${esc(t.label)}</button>`).join('')}</div>` : ''}</div>`}
  <div class="row" style="gap:6px;justify-content:center;margin:8px 0" aria-hidden="true">${r.steps.map((_, k) => `<span style="width:${k === i ? 18 : 7}px;height:7px;border-radius:4px;background:${k <= i ? 'var(--accent)' : 'color-mix(in srgb,var(--text) 20%,transparent)'}"></span>`).join('')}</div>
  <div style="display:grid;grid-template-columns:1fr 2fr;gap:10px"><button type="button" class="btn ghost" style="min-height:64px;font-size:18px;${i === 0 ? 'visibility:hidden' : ''}" data-act="cookPrev" ${i === 0 ? 'tabindex="-1" aria-hidden="true"' : ''}>Back</button><button type="button" class="btn" style="min-height:64px;font-size:20px" data-act="cookNext">${i === n - 1 ? 'Done 🎉' : 'Next step'}</button></div>
  <div class="row" style="gap:8px;justify-content:center;flex-wrap:wrap;margin-top:10px">${COOK.canHear ? `<button type="button" class="tag" data-act="cookHear" aria-pressed="${COOK.hear}">${COOK.hear ? '🎙️ Listening — say “next”, “back”, “repeat” or “timer”' : '🎙️ Hands-free'}</button>` : ''}${'speechSynthesis' in window ? `<button type="button" class="tag" data-act="cookRead" aria-pressed="${COOK.read}">${COOK.read ? '🔊 Reading steps aloud' : '🔈 Read steps aloud'}</button>` : ''}</div>
  <p class="dim tiny" style="text-align:center;margin:8px 0 0">${COOK.awake ? 'Screen stays on while you cook.' : 'Keep DayWeaver open — timers run while this screen is up.'}</p>`;
}
function cookDraw() { const el = $('#cook'); if (el && COOK) el.innerHTML = cookHtml(); }
function cookSay(t) { try { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(t); u.rate = 1; speechSynthesis.speak(u); } catch {} }
async function cookWake() { try { if ('wakeLock' in navigator && document.visibilityState === 'visible') { COOK.lock = await navigator.wakeLock.request('screen'); COOK.awake = true; COOK.lock.addEventListener('release', () => { if (COOK) COOK.awake = false; }); } } catch { if (COOK) COOK.awake = false; } }
function cookGo(d) { if (!COOK) return; const n = COOK.r.steps.length, j = COOK.i + d; if (j >= n) { toast('Enjoy! 🍽️'); return ACT.cookClose(); } COOK.i = Math.max(0, j); COOK.ing = false; cookDraw(); if (COOK.read) cookSay(COOK.r.steps[COOK.i]); }
function cookBeep() {
  try { const A = window.AudioContext || window.webkitAudioContext, c = COOK.audio || (COOK.audio = new A()); [0, 0.35, 0.7].forEach(t => { const o = c.createOscillator(), g = c.createGain(); o.frequency.value = 880; o.connect(g); g.connect(c.destination); g.gain.setValueAtTime(0.25, c.currentTime + t); g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + t + 0.3); o.start(c.currentTime + t); o.stop(c.currentTime + t + 0.3); }); } catch {}
  try { navigator.vibrate && navigator.vibrate([300, 150, 300, 150, 300]); } catch {}
}
function cookTick() {
  if (!COOK) return; let changed = false;
  for (const t of COOK.timers) { const left = (t.end - Date.now()) / 1000, el = document.querySelector(`[data-timer="${t.id}"]`);
    if (left <= 0 && !t.rang) { t.rang = true; changed = true; cookBeep(); if (COOK.read || COOK.hear) cookSay(`Your ${t.label} timer is done.`);
      try { navigator.serviceWorker && navigator.serviceWorker.getRegistration('/dayweave/').then(rg => rg && Notification.permission === 'granted' && rg.showNotification('⏱ Timer done', { body: `${t.label} · ${COOK.r.name}`, tag: 'cook-' + t.id, icon: '/dayweave/icons/icon-192.png', badge: '/dayweave/icons/badge-96.png' })); } catch {} }
    else if (el && left > 0) el.textContent = mmss(left); }
  if (changed) cookDraw();
}
function cookListen() {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition; if (!SR || !COOK) return;
  const rec = new SR(); COOK.rec = rec; rec.lang = navigator.language || 'en-US'; rec.continuous = true; rec.interimResults = false;
  rec.onresult = e => { const w = e.results[e.results.length - 1][0].transcript.toLowerCase();
    if (/\b(next|done|okay next|go on)\b/.test(w)) cookGo(1); else if (/\b(back|previous|go back)\b/.test(w)) cookGo(-1);
    else if (/\b(repeat|again|what)\b/.test(w)) cookSay(COOK.r.steps[COOK.i]);
    else if (/\b(timer|start)\b/.test(w)) { const t = stepTimers(COOK.r.steps[COOK.i])[0]; if (t) ACT.cookTimer({ dataset: { arg: `${t.sec}|${t.label}` } }); else cookSay('There’s no time in this step.'); }
    else if (/\bingredients?\b/.test(w)) cookSay((COOK.r.ingredients || []).map(ingText).join(', ') || 'No ingredients listed.'); };
  rec.onend = () => { if (COOK && COOK.hear) { try { rec.start(); } catch {} } };
  rec.onerror = e => { if (e.error === 'not-allowed' || e.error === 'service-not-allowed') { COOK.hear = false; cookDraw(); toast('Microphone wasn’t allowed — the buttons still work.'); } };
  try { rec.start(); } catch {}
}
ACT.cookStart = el => {
  const r = D.recipe.find(x => x.id === el.dataset.arg); if (!r || !(r.steps || []).length) return toast('Add steps to this recipe first');
  closeSheet(); COOK = { r, i: 0, ing: (r.ingredients || []).length > 0, got: new Set(), timers: [], read: false, hear: false, awake: false, canHear: !!(window.SpeechRecognition || window.webkitSpeechRecognition) };
  const el2 = document.createElement('div'); el2.id = 'cook'; el2.setAttribute('role', 'dialog'); el2.setAttribute('aria-modal', 'true'); el2.setAttribute('aria-label', `Cook-along: ${r.name}`);
  el2.style.cssText = 'position:fixed;inset:0;z-index:80;background:var(--bg);display:flex;flex-direction:column;padding:calc(env(safe-area-inset-top) + 14px) 18px calc(env(safe-area-inset-bottom) + 14px);overflow:hidden';
  document.body.appendChild(el2); cookDraw(); cookWake(); COOK.tick = setInterval(cookTick, 500);
};
ACT.cookClose = () => { if (!COOK) return; if (COOK.timers.some(t => t.end > Date.now()) && !confirm('A timer is still running. Leave cook-along anyway?')) return; clearInterval(COOK.tick); try { COOK.lock && COOK.lock.release(); } catch {} try { COOK.rec && (COOK.hear = false, COOK.rec.stop()); } catch {} try { speechSynthesis.cancel(); } catch {} const id = COOK.r.id; COOK = null; const e = $('#cook'); if (e) e.remove(); ACT.recipeOpen({ dataset: { arg: id } }); };
ACT.cookNext = () => cookGo(1);
ACT.cookPrev = () => cookGo(-1);
ACT.cookIng = () => { COOK.ing = !COOK.ing; cookDraw(); };
ACT.cookTick = el => { const k = Number(el.dataset.arg); COOK.got.has(k) ? COOK.got.delete(k) : COOK.got.add(k); cookDraw(); };
ACT.cookTimer = el => { const [sec, label] = el.dataset.arg.split('|'); if (COOK.timers.length >= 4) return toast('Four timers at once is the limit'); try { (COOK.audio || (COOK.audio = new (window.AudioContext || window.webkitAudioContext)())).resume(); } catch {} COOK.timers.push({ id: Date.now(), end: Date.now() + Number(sec) * 1000, label, rang: false }); cookDraw(); toast(`Timer: ${label}`); };
ACT.cookTimerOff = el => { COOK.timers = COOK.timers.filter(t => t.id !== Number(el.dataset.arg)); cookDraw(); };
ACT.cookRead = () => { COOK.read = !COOK.read; cookDraw(); if (COOK.read) cookSay(COOK.r.steps[COOK.i]); else try { speechSynthesis.cancel(); } catch {} };
ACT.cookHear = () => { COOK.hear = !COOK.hear; cookDraw(); if (COOK.hear) cookListen(); else try { COOK.rec && COOK.rec.stop(); } catch {} };
document.addEventListener('visibilitychange', () => { if (COOK && document.visibilityState === 'visible') { cookWake(); cookTick(); } });


// ---------- Schedule clashes: work vs plans, events, surprises and feeding — with one-tap fixes ----------
var CLASH = { at: 0, list: [] };  // var: loadData may run before this line
async function loadClashes(force) { if (!force && Date.now() - CLASH.at < 60000) return; CLASH.at = Date.now(); try { CLASH.list = (await api('clashes')).clashes || []; } catch { CLASH.at = 0; } }
const CLASH_ICON = { plan: '💞', event: '📅', surprise: '🎁' };
function clashCard() {
  if (Date.now() - CLASH.at > 60000) loadClashes().then(() => { if (CLASH.list.length && !document.querySelector('#hClash')) refresh(); });
  const l = CLASH.list; if (!l.length) return '';
  const c = l[0];
  return `<button type="button" class="glass card" style="width:100%;text-align:left;border-color:color-mix(in srgb,var(--warn) 55%,var(--line))" data-act="openClashes"><div class="spread"><h3 id="hClash" style="margin:0">🔀 ${l.length === 1 ? 'A schedule clash' : `${l.length} schedule clashes`}</h3>${ico('chev')}</div>
  <p style="margin:8px 0 2px;font-weight:700">${CLASH_ICON[c.kind]} ${esc(c.title)}</p><p class="dim small" style="margin:0">${esc(c.when)} — ${esc(c.why)}${c.moves.length ? ` · <b>${esc(c.moves[0].label)}</b> works` : ''}</p></button>`;
}
function clashSheet() {
  const l = CLASH.list;
  const row = c => `<div class="glass card" style="padding:12px 14px"><span class="dim tiny">${esc(c.when)}</span><p style="margin:2px 0 0;font-weight:700">${CLASH_ICON[c.kind]} ${esc(c.title)}</p><p class="dim small" style="margin:2px 0 8px">${esc(c.what)} — ${esc(c.why)}</p>
    <div class="row" style="gap:8px;flex-wrap:wrap">${c.moves.map(m => `<button type="button" class="tag" style="font-weight:800" data-act="clashMove" data-arg="${esc(c.kind)}|${esc(c.id)}|${esc(m.date)}">Move to ${esc(m.label)}</button>`).join('')}
    ${c.kind === 'event' && !c.mine ? '' : `<button type="button" class="tag" data-act="clashOpen" data-arg="${esc(c.kind)}|${esc(c.id)}">Open</button>`}<button type="button" class="tag" data-act="clashKeep" data-arg="${esc(c.key)}">Keep it</button></div>
    ${!c.moves.length ? '<p class="dim tiny" style="margin:8px 0 0">No free day in the next two weeks — open it to pick another time.</p>' : ''}</div>`;
  return `<h2>🔀 Schedule clashes</h2>${Refine.chip("dwResolve","Review alternative times")}<p class="dim small" style="margin:-6px 2px 12px">Work that runs into your plans, events or surprises over the next three weeks. “Move to …” picks the soonest day that works.</p>${l.map(row).join('') || '<div class="glass card dim">No clashes — you’re all set. ✨</div>'}`;
}
ACT.openClashes = async () => { SHEET_LIVE = null; await loadClashes(true); openSheet(clashSheet()); };
ACT.clashKeep = async el => { try { await api('clash-keep', { key: el.dataset.arg }); await loadClashes(true); openSheet(clashSheet()); refresh(); } catch (x) { toast(x.message); } };
ACT.clashOpen = el => { const [k, id] = el.dataset.arg.split('|'); closeSheet(); ({ plan: ACT.planOpen, event: ACT.eventOpen, surprise: ACT.surpriseOpen })[k]({ dataset: { arg: id } }); };
ACT.clashMove = async el => {
  const [k, id, date] = el.dataset.arg.split('|'), it = (D[k] || []).find(x => x.id === id); if (!it) { await loadData([k]); }
  const x = (D[k] || []).find(y => y.id === id); if (!x) return toast('That’s not here anymore.');
  let item = { ...x, date };
  if (k === 'surprise') { const d = atOf(date, x.time) - x.startAt; item = { ...item, startAt: x.startAt + d, revealAt: x.revealAt + d, hints: (x.hints || []).map(h => ({ ...h, at: h.at + d })) }; }
  if (await save(k, item)) { toast(`Moved to ${fmtDate(date, { weekday: 'long', month: 'short', day: 'numeric' })}`); await loadClashes(true); openSheet(clashSheet()); refresh(); }
};


// ---------- Share to DayWeaver: anything in → suggestions you save one by one ----------
const SHARE_ICON = { event: '📅', plan: '💞', groceries: '🛒', activity: '✨', restaurant: '🍽️', task: '✅', recipe: '🍳', note: '📝' };
const SHARE_NAME = { event: 'Calendar event', plan: 'Loose plan', groceries: 'Groceries', activity: 'Activity', restaurant: 'Restaurant to try', task: 'Task', recipe: 'Recipe', note: 'Note' };
let SHARE = { list: [], from: '', inbound: '' };
function shareDetail(s) {
  const i = s.item;
  if (s.type === 'event') return [fmtDate(i.date, { weekday: 'short', month: 'short', day: 'numeric' }), i.allDay ? 'All day' : `${tfmt(hm2m(i.start))}–${tfmt(hm2m(i.end))}`, i.location].filter(Boolean).join(' · ');
  if (s.type === 'plan') return `${fmtDate(i.date, { weekday: 'short', month: 'short', day: 'numeric' })} · ${i.part === 'anytime' ? 'sometime' : i.part}`;
  if (s.type === 'groceries') return i.names.join(', ');
  if (s.type === 'recipe') return `${(i.ingredients || []).length} ingredients · ${(i.steps || []).length} steps`;
  if (s.type === 'task') return i.due ? `Due ${fmtDate(i.due, { weekday: 'short', month: 'short', day: 'numeric' })}` : 'No due date';
  if (s.type === 'note') return (i.body || '').slice(0, 90);
  return [i.location, i.description, i.cost ? (i.cost === 'free' ? 'Free' : 'Paid') : ''].filter(Boolean).join(' · ');
}
function shareReview() {
  const l = SHARE.list, left = l.filter(s => !s.done).length;
  return `<h2>📥 ${l.length ? 'Here’s what I found' : 'Nothing found'}</h2><p class="dim small" style="margin:-6px 2px 12px">${l.length ? 'Check each one — nothing is saved until you tap Save.' : 'Try a clearer screenshot, or paste the text.'}</p>
  ${l.map((s, k) => `<div class="glass card" style="padding:12px 14px;${s.done ? 'opacity:.6' : ''}"><span class="dim tiny">${SHARE_ICON[s.type] || '📌'} ${esc(SHARE_NAME[s.type] || s.type)}</span><p style="margin:2px 0 0;font-weight:700">${esc(s.item.title || s.item.name || (s.type === 'groceries' ? `${s.item.names.length} item${s.item.names.length > 1 ? 's' : ''}` : ''))}</p><p class="dim small" style="margin:2px 0 8px">${esc(shareDetail(s))}</p>
    ${s.done ? `<p class="small" style="margin:0">${s.done === 'saved' ? '✓ Saved' : 'Skipped'}</p>` : `<div class="row" style="gap:8px;flex-wrap:wrap"><button type="button" class="tag" style="font-weight:800" data-act="shareSave" data-arg="${k}">${s.type === 'recipe' ? 'Review & save' : 'Save'}</button>${s.type === 'event' ? `<button type="button" class="tag" data-act="shareEdit" data-arg="${k}">Edit first</button>` : ''}<button type="button" class="tag" data-act="shareSkip" data-arg="${k}">Skip</button></div>`}</div>`).join('')}
  ${l.length && !left ? '<button type="button" class="btn" data-act="shareDone">Done</button>' : ''}`;
}
async function shareFinish() { if (SHARE.inbound && SHARE.list.every(s => s.done)) { await remove('inbound', SHARE.inbound).catch(() => {}); SHARE.inbound = ''; refresh(); } }
ACT.shareSave = async el => {
  const k = Number(el.dataset.arg), s = SHARE.list[k]; if (!s || s.done) return;
  if (s.kind === 'recipe') { s.done = 'saved'; await shareFinish(); SHEET_LIVE = null; return openSheet(recipeForm(draftToForm(s.item, 'ai'))); }
  el.disabled = true; let ok = true;
  if (s.kind === 'gitem') { for (const n of s.item.names) ok = !!(await save('gitem', { name: n })) && ok; }
  else ok = !!(await save(s.kind, s.item));
  if (ok) { s.done = 'saved'; toast('Saved'); await shareFinish(); }
  openSheet(shareReview());
};
ACT.shareSkip = async el => { const s = SHARE.list[Number(el.dataset.arg)]; if (s) s.done = 'skipped'; await shareFinish(); openSheet(shareReview()); };
ACT.shareEdit = el => { const s = SHARE.list[Number(el.dataset.arg)]; s.done = 'saved'; shareFinish(); SHEET_LIVE = null; openSheet(eventForm({ ...s.item, id: '' }, s.item.date).replace('Edit event', 'New event')); };
ACT.shareDone = () => { closeSheet(); refresh(); };
function shareSheet(pre = {}) {
  return `<h2>📥 Share or paste anything</h2><p class="dim small" style="margin:-6px 2px 12px">A text message, an email, a flyer, a link, a list — DayWeaver turns it into events, plans, groceries, activities, restaurants, tasks or recipes. You check each one before it’s saved.</p>
  <form data-act="shareGo"><textarea id="shT" rows="5" maxlength="6000" aria-label="Text or a link" placeholder="Paste a message, a list or a link…" style="width:100%;background:var(--surface2);border:1px solid var(--line);border-radius:14px;padding:12px;color:var(--text);font:inherit">${esc(pre.text || '')}</textarea>
  <div class="row" style="gap:8px;margin-top:10px;flex-wrap:wrap">${fileBtn('shareShot', pre.img ? '✓ Screenshot added' : '📷 Add a screenshot or photo', '')}<button class="btn" style="width:auto;flex:1;padding:12px 16px">Read it</button></div></form>
  <p class="dim tiny" style="margin-top:10px">${/Android/.test(navigator.userAgent) ? 'Tip: in any app, tap Share → DayWeaver.' : 'Tip: on iPhone you can add DayWeaver to the share sheet — see Siri & Shortcuts.'} What you share is read by AI to make the suggestions; nothing is saved until you tap Save.</p><div id="shBusy" class="dim small" aria-live="polite"></div>`;
}
let SHARE_IMG = null;
async function shareRun(text, file) {
  $('#shBusy') && ($('#shBusy').textContent = 'Reading it… this takes a few seconds');
  try {
    const fd = new FormData(); fd.append('text', text || ''); if (file) fd.append('image', await shrinkShot(file), 'share.jpg');
    const r = await fetch('/api/dw/share-read', { method: 'POST', credentials: 'same-origin', body: fd }), j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || 'That couldn’t be read.');
    SHARE = { list: j.suggestions || [], inbound: '' }; SHARE_IMG = null; SHEET_LIVE = null; openSheet(shareReview());
  } catch (x) { $('#shBusy') && ($('#shBusy').textContent = x.message); toast(x.message); }
}
ACT.openShare = () => { SHEET_LIVE = null; SHARE_IMG = null; openSheet(shareSheet()); };
ACT.shareShot = el => { const f = el.files && el.files[0]; if (!f) return; SHARE_IMG = f; const t = $('#shT').value; openSheet(shareSheet({ text: t, img: true })); };
ACT.shareGo = (el, e) => { e.preventDefault(); const t = $('#shT').value.trim(); if (!t && !SHARE_IMG) return toast('Paste something or add a screenshot'); shareRun(t, SHARE_IMG); };
ACT.openInbound = async el => { await loadData(['inbound']).catch(() => {}); const x = D.inbound.find(i => i.id === (el && el.dataset.arg)) || D.inbound[0]; if (!x) return toast('Nothing waiting to review'); SHARE = { list: (x.suggestions || []).map(s => ({ ...s })), inbound: x.id }; SHEET_LIVE = null; openSheet(shareReview()); };
function inboundCard() { const n = D.inbound.length; if (!n) return ''; const c = D.inbound.reduce((a, x) => a + (x.suggestions || []).length, 0);
  return `<button type="button" class="glass card row" style="width:100%;text-align:left;gap:12px" data-act="openInbound"><span style="font-size:26px" aria-hidden="true">📥</span><span class="grow"><b>${c} thing${c > 1 ? 's' : ''} to review</b><span class="dim tiny" style="display:block">From what you shared${n > 1 ? ` (${n} shares)` : ''}</span></span>${ico('chev')}</button>`; }
// Android share menu → the service worker keeps the share and opens #share
async function openShareHash() {
  if (location.hash !== '#share') return; history.replaceState(null, '', location.pathname);
  try { const c = await caches.open('dw-share'), m = await c.match('/dayweave/__share.json'); if (!m) return; const meta = await m.json(), im = await c.match('/dayweave/__share.img');
    const file = im ? new File([await im.blob()], 'share.jpg', { type: im.headers.get('Content-Type') || 'image/jpeg' }) : null;
    await c.delete('/dayweave/__share.json'); await c.delete('/dayweave/__share.img');
    const text = [meta.title, meta.text, meta.url].filter(Boolean).join('\n'); SHARE_IMG = file; SHEET_LIVE = null; openSheet(shareSheet({ text, img: !!file })); shareRun(text, file);
  } catch {}
}
window.addEventListener('hashchange', openShareHash); setTimeout(openShareHash, 1200);

// ---------- Create (+) ----------
ACT.create = () => { SHEET_LIVE = null; const t = dayParts().iso; openSheet(`<h2>Create</h2><button type="button" class="btn" data-act="dwText">Quick entry</button><p class="small dim">Type or dictate shifts, meals and plans.</p><div class="list">${[['sleepEdit', t, 'timer', 'Sleep planner'], ['sleepNap', t, 'timer', 'Schedule a nap'], ['lateOpen', '', 'timer', 'I’m running late'], ['handoffNew', '', 'note', 'A note for when they get off'], ['pulse', '', 'heart', 'Send a pulse 💜'], ['eatOpen', '', 'utensils', 'What should we eat?'], ['duelOpen', '', 'utensils', 'Dinner duel: cook or go out?'], ['planNew', '', 'heart', 'Loose plan (no set time)'], ['openShare', '', 'sparkles', 'Share or paste anything 📥'], ['surpriseNew', '', 'gift', 'Plan a surprise 🎁'], ['openQA', '', 'heart', 'Daily question: things we said'], ['qaPool', '', 'note', 'Add a question to our pool'], ['openRadar', '', 'calendar', 'Time together (next 2 weeks)'], ['openActivities', '', 'sparkles', 'Activities'], ['leftNew', '', 'box', 'Leftovers'], ['openScan', '', 'images', 'Scan the fridge or pantry'], ['recipeSnap', '', 'images', 'Recipe from a link or screenshot'], ['openDraft', '', 'heart', 'Date Night Draft'], ['openAssist', '', 'sparkles', 'Ask Weave Assist'], ['openWeave', '', 'calendar', 'Plan the week (Weekly Weave)'], ['shiftNew', t, 'briefcase', 'Work shift'], ['bulkOpen', '', 'calendar', 'Several shifts (bulk)'], ['importShots', '', 'images', 'Shifts from a screenshot'], ['eventNew', t, 'calendar', 'Calendar event'], ['mealSlot', `${t}|dinner`, 'utensils', 'Meal'], ['recipeNew', '', 'note', 'Recipe'], ['openGroceries', '', 'cart', 'Grocery item'], ['openMeals', '', 'sparkles', 'Meal suggestion'], ['taskNew', '', 'check', 'Chore'], ['noteNew', '', 'note', 'Note'], ['invNew', '', 'box', 'Inventory item'], ['taskNew', '{&quot;category&quot;:&quot;pet&quot;}', 'paw', 'Pet-care task'], ['logService', '', 'car', 'Vehicle maintenance'], ['routineNew', '', 'sparkles', 'Routine'], ['dateNew', '', 'heart', 'Date night'], ['ideaNew', '', 'heart', 'Date idea'], ['memoryNew', '', 'images', 'Memory'], ['countdownNew', '', 'timer', 'Countdown'], ['wishNew', '', 'gift', 'Wishlist item'], ['bucketNew', '', 'sparkles', 'Bucket list item'], ['tripNew', '', 'plane', 'Trip'], ['openSurprise', '', 'lock', 'Something secret (Surprise Mode)']].map(([a, arg, i, n]) => `<button type="button" data-act="${a}" data-arg="${arg}">${ico(i)}<span class="grow">${n}</span>${ico('chev')}</button>`).join('')}
  </div>`); };

// ---------- Us ----------
function viewUs() {
  return `${topBar('Us')}${Refine.us()}${scene('Our Story', 'Every day is part of our story.')}
  ${storyCard()}
  ${Living.tile()}
  ${usTiles()}
  <div class="tiles"><button type="button" class="tile glass" data-act="openPets">${ico('paw')}<div><div class="t">Pets</div><div class="s">${D.pet.length ? esc(D.pet.map(p => p.name).join(', ')) : 'Care and vet visits'}</div></div></button><button type="button" class="tile glass" data-act="openGarage">${ico('car')}<div><div class="t">Garage</div><div class="s">${D.vehicle.length ? esc(D.vehicle.map(vName).join(', ')) : 'Maintenance reminders'}</div></div></button></div>
  `;
}
function viewSettings(){
  return topBar('Settings')+Refine.settings()+`
  <div class="glass card list" style="padding:4px 14px">${[['profile', 'user', 'Profile', 'Name and work schedule color'], ['appearance', 'palette', 'Appearance', 'Theme, light or dark, motion'], ['household', 'home2', 'Household', 'Name, anniversary, time zone, home area'], ['siri', 'sparkles', 'Siri & Shortcuts', '“Hey Siri, add milk to DayWeaver”'], ['notifications', 'bell', 'Notifications', 'Reminders, digest, quiet hours'], ['calsub', 'calendar', 'Calendar subscription', 'See DayWeaver in your phone’s calendar'], ['history', 'list', 'History', 'Recent changes, undo, recently deleted'], ['export', 'download', 'Export', 'Download a copy of your DayWeaver'], ['security', 'shield', 'Security', 'Password, passkeys, devices'], ['install', 'download', 'Add to Home Screen', 'Use DayWeaver like an app']].map(([k, i, t, d]) => `<button type="button" data-act="sheet" data-arg="${k}">${ico(i)}<span class="grow"><span style="display:block;font-weight:600">${t}</span><span class="dim small">${d}</span></span>${ico('chev')}</button>`).join('')}
  <button type="button" data-act="signout">${ico('logout')}<span class="grow" style="font-weight:600">Sign out</span></button></div>
  <footer class="release-footer"><button type="button" data-act="dwAbout"><strong>About DayWeaver</strong>
  <span class="dim small">${Refine.label} · ${Refine.channel}</span></button></footer>`;
}

// ---------- settings sheets ----------
const SHEETS = {
  profile: () => `<h2>Profile</h2><div class="field"><label for="pfN">Display name</label><input id="pfN" value="${esc(ME.name)}" maxlength="40"></div>
    <div class="field"><label>Work schedule color</label><p class="dim tiny" style="margin:-2px 2px 4px">Both of you see your shifts in this color.</p>${swatches(ME.prefs.workColor || '#5F7FA6', 'pfColor')}</div>
    <p class="dim small">Sign-in email: ${esc(ME.email)}</p><button class="btn" data-act="pfSave">Save</button>`,
  appearance: () => DWLook.appear(),
  household: () => `<h2>Household</h2><p class="dim small" style="margin:-8px 0 14px">Shared by both of you.</p><div class="field"><label for="hhN">Household name</label><input id="hhN" value="${esc(HH.name)}" maxlength="60" placeholder="e.g. Our place"></div>
    <div class="field"><label for="hhA">Anniversary</label><input id="hhA" type="date" value="${esc(HH.anniversary)}" max="${dayParts().iso}"></div>
    <div class="field"><label for="hhZ">Time zone</label>${tzSelect(HH.timezone)}</div><button class="btn" data-act="hhSave">Save</button>
    ${homeAreaBox()}`,
  security: () => `<h2>Security</h2>${ME.resetNote ? `<div class="glass card" style="border-color:var(--warn)"><p style="margin:0"><b>Your password was reset</b> with a reset link on ${esc(new Date(ME.resetNote).toLocaleString())}. If that wasn’t you, change your password now.</p><button class="btn ghost" style="margin-top:10px" data-act="ackReset">Got it</button></div>` : ''}
    <h3 style="font-size:17px;margin:4px 0 10px">Passkey</h3><div id="pkList" class="glass card list" style="padding:4px 14px"><div class="li dim">Loading…</div></div>
    ${window.PublicKeyCredential ? `<button class="btn ghost" data-act="pkAdd">Add a passkey on this device</button>` : ''}
    <h3 style="font-size:17px;margin:20px 0 10px">Signed-in devices</h3><div id="sessList" class="glass card list" style="padding:4px 14px"><div class="li dim">Loading…</div></div>
    <button class="btn ghost" data-act="endAll">Sign out all other devices</button>
    <h3 style="font-size:17px;margin:20px 0 10px">Change password</h3><form data-act="pwSave"><div class="field"><label for="pwC">Current password</label><input id="pwC" type="password" autocomplete="current-password" required></div>
    <div class="field"><label for="pwN">New password (10+ characters)</label><input id="pwN" type="password" autocomplete="new-password" minlength="10" required></div><p class="msg" id="pwMsg" role="alert"></p><button class="btn">Change password</button></form>`,
  install: () => `<h2>Add to Home Screen</h2><div class="glass card"><p style="margin:0 0 8px"><b>iPhone</b></p><ol class="small" style="margin:0;padding-left:20px"><li>Open DayWeaver in Safari.</li><li>Tap the Share button.</li><li>Tap <b>Add to Home Screen</b>, then <b>Add</b>.</li></ol></div>
    <div class="glass card"><p style="margin:0 0 8px"><b>Android</b></p><ol class="small" style="margin:0;padding-left:20px"><li>Open DayWeaver in Chrome.</li><li>Tap ⋮ then <b>Add to Home screen</b> or <b>Install app</b>.</li></ol></div>
    <div class="glass card"><p style="margin:0 0 8px"><b>Then turn on notifications</b></p><p class="small" style="margin:0">Open DayWeaver from the new Home Screen icon → <b>Us</b> → <b>Notifications</b> → <b>Turn on notifications</b> → <b>Allow</b>. Do this on each phone, then tap <b>Send a test</b>. On iPhone, notifications only work from the Home Screen app, not a Safari tab.</p></div>`,
};
ACT.sheet = el => { const x = { siri: 'openSiri', notifications: 'openNotifySettings', calsub: 'openCalSub', history: 'openActivity', export: 'openExport' }[el.dataset.arg]; if (x) return ACT[x](); openSheet(SHEETS[el.dataset.arg]()); if (el.dataset.arg === 'security') loadSecurity(); };
ACT.pfColor = el => { ME._c = el.dataset.arg; setColorUI(ME._c); };
ACT.pfColorPick = el => { ME._c = el.value.toUpperCase(); setColorUI(ME._c); };
ACT.pfColorHex = el => { if (/^#[0-9a-f]{6}$/i.test(el.value)) { ME._c = el.value.toUpperCase(); setColorUI(ME._c); } };
ACT.pfSave = async () => { try { const r = await api('profile', { name: $('#pfN').value, ...(ME._c ? { workColor: ME._c } : {}) }); ME.prefs = r.prefs; ME.name = r.name; delete ME._c; closeSheet(); show(VIEW); toast('Saved'); } catch (x) { toast(x.message); } };
ACT.hhSave = async () => { try { const r = await api('household', { name: $('#hhN').value, anniversary: $('#hhA').value, timezone: $('#hhZ').value }); HH = r.household; closeSheet(); show(VIEW); toast('Saved'); } catch (x) { toast(x.message); } };
ACT.ackReset = async () => { try { await api('profile', { clearResetNote: true }); ME.resetNote = 0; openSheet(SHEETS.security()); loadSecurity(); } catch (x) { toast(x.message); } };
async function loadSecurity() {
  try {
    const [pk, ss] = await Promise.all([api('passkeys'), api('sessions')]);
    const pkEl = $('#pkList'); if (pkEl) pkEl.innerHTML = pk.passkeys.length ? pk.passkeys.map(k => `<div class="li">${ico('key')}<span class="grow"><span style="display:block;font-weight:600">${esc(k.name)}</span><span class="dim tiny">Added ${esc(new Date(k.created).toLocaleDateString())}${k.last ? ' · last used ' + esc(new Date(k.last).toLocaleDateString()) : ''}</span></span><button type="button" class="tag" data-act="pkRemove" data-arg="${esc(k.id)}" aria-label="Remove ${esc(k.name)}">Remove</button></div>`).join('') : '<div class="li dim small">No passkeys yet.</div>';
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
    toast('Passkey is on for this device'); return true;
  } catch (x) { toast(x && x.name === 'NotAllowedError' ? 'Passkey was cancelled' : (x.message || 'Couldn’t add a passkey')); return false; }
}
ACT.signout = async () => { if (OUT.length + ISSUES.length && !confirm(`${OUT.length + ISSUES.length} change${OUT.length + ISSUES.length === 1 ? ' hasn’t' : 's haven’t'} synced yet. Signing out deletes ${OUT.length + ISSUES.length === 1 ? 'it' : 'them'} from this phone. Sign out anyway?`)) return; await dropLocal(); drawSync(); try { if (ME) await idb('readwrite', st => st.delete(keyName())); } catch {} SV.key = null; SV.items = []; SV.loaded = false; SV.row = null; try { await api('signout', {}); } catch {} ME = null; showGate('signin'); };

// ---------- delegated events ----------
function fire(e, kind) {
  const el = e.target.closest('[data-act]'); if (!el) return;
  const isForm = el.tagName === 'FORM';
  if (kind === 'submit' ? !isForm : isForm) return;
  if (kind === 'click' && /^(INPUT|SELECT)$/.test(el.tagName)) return;
  if ((kind === 'input' || kind === 'change') && !/^(INPUT|SELECT)$/.test(el.tagName)) return;
  if (kind === 'input' && (el.type === 'checkbox' || el.type === 'file')) return;
  if (kind === 'change' && el.type !== 'checkbox' && el.type !== 'color' && el.type !== 'file') return;
  const f = ACT[el.dataset.act]; if (f) f(el, e);
}
document.addEventListener('click', e => fire(e, 'click'));
document.addEventListener('submit', e => fire(e, 'submit'));
document.addEventListener('input', e => fire(e, 'input'));
document.addEventListener('change', e => fire(e, 'change'));
$('#scrim').addEventListener('click', closeSheet); $('#sheetX').addEventListener('click', closeSheet);
addEventListener('keydown', e => { if (e.key === 'Escape') closeSheet(); });
addEventListener('hashchange', () => { if (/^#(invite|reset)=/.test(location.hash)) boot(); });
Assist.install();DWPlus.install();Together.install();Refine.install();Moments.install();ThemeGallery.install();Daily.install();Living.install();DWLook.install();
installSleep();
bindTimeline();
installDashboard();
boot();
