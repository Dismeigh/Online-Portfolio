// DayWeaver — app shell (Phase 1): sign in, join by invite, onboarding, navigation, profile, appearance, household,
// security (password, passkeys, signed-in devices). No inline event handlers: every control carries
// data-act="name" and is handled by the delegated listeners at the bottom (the page's CSP forbids inline handlers).
'use strict';
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const b64u = buf => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64u = s => { s = String(s).replace(/-/g, '+').replace(/_/g, '/'); const bin = atob(s + '='.repeat((4 - s.length % 4) % 4)); return Uint8Array.from(bin, c => c.charCodeAt(0)); };
let ME = null, PARTNER = null, HH = null, VIEW = 'home', DAY = 0, CALM = 0, ACT = {};

// ---------- helpers ----------
const pendingWrites=new Map();
async function api(path,body){
 if(!body||!ME||['diagnostics','weaver'].includes(path))return timedApi(path,body);
 const key=JSON.stringify([ME.id,path,body]);
 if(pendingWrites.has(key))return pendingWrites.get(key);
 const job=timedApi(path,body).finally(()=>pendingWrites.delete(key));
 pendingWrites.set(key,job);return job;
}
async function timedApi(path,body){
 const start=performance.now();let failed=false;
 try{return await requestDW(path,body)}catch(x){failed=true;throw x}
 finally{if(path!=='diagnostics')HealthPanel.metric(performance.now()-start,failed)}
}
async function requestDW(path, body) {
  if(body&&ME)warnDuplicates(path,body,D,ME);
  const queueable = body && body.kind!=='cooking' && typeof QUEUEABLE !== 'undefined' && QUEUEABLE.has(path) && !(path === 'save' && ['secret', 'vault', 'late', 'status'].includes(body.kind)) && !(['save', 'remove'].includes(path) && /^fit/.test(String(body.kind || '')));  // Fitness never waits in the offline queue
  if(queueable&&path==='save'&&body.item?.id?.startsWith?.('waiting-'))throw Error('Sync this import before editing it.');
  if(queueable&&path==='remove'&&body.id?.startsWith?.('waiting-'))throw Error('Sync this import before removing it.');
  if(queueable&&ME&&(OUT.length||!navigator.onLine)){const queued={...body,op:body.op||newOp()};await enqueue(path,queued);if(navigator.onLine&&!SYNCING)setTimeout(flushOut,100);return {ok:true,queued:true}}
  if (queueable && !body.op) body = { ...body, op: newOp() };
  let r;
  const actor=ME;
  try { r = await fetch('/api/dw/' + path, { signal:typeof AbortSignal.timeout==='function'&&(!body||queueable)?AbortSignal.timeout(11000):undefined,method: body ? 'POST' : 'GET', credentials: 'same-origin', headers: body ? { 'Content-Type': 'application/json',...(queueable&&actor?{'X-DayWeaver-Account':actor.id}:{}) } : {}, body: body ? JSON.stringify(body) : undefined }); }
  catch { if (typeof OFFLINE !== 'undefined') { OFFLINE = true; drawSync(); } if (queueable && ME && ME===actor) { await enqueue(path, body); return { ok: true, queued: true }; } throw Object.assign(new Error('You’re offline. This needs a connection.'), { offline: true }); }
  if (queueable&&actor&&actor===ME&&[502,503,504].includes(r.status)){await enqueue(path,body);return {ok:true,queued:true}}
  if (r.status >= 200 && r.status < 500 && typeof OFFLINE !== 'undefined' && OFFLINE) { OFFLINE = false; drawSync(); }
  let j = {}; try { j = path.startsWith('data?')&&window.V5?await V5.decode(r):await r.json(); } catch {}
  if (r.status === 401 && j.signedOut) {
    clearTimeout(SNAP_T);
    try{await idbS('data','readwrite',st=>st.delete('last'))}catch{}
    if(!ME)throw Object.assign(Error('Signed out'),{status:401});
    ME = null; showGate('signin'); throw new Error('You were signed out.'); }
  if (!r.ok) throw Object.assign(new Error(j.error || 'Something went wrong. Try again.'), { status: r.status, data: j });
  if(queueable&&actor===ME)writeSerial++;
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
  const oldTheme=h.dataset.theme;
  h.dataset.theme = p.theme || 'slate';
  if(oldTheme!==h.dataset.theme||p.appearance?.dynamic===false||p.appearance?.saver)delete h.dataset.litScene;
  if(oldTheme!==h.dataset.theme&&ME&&$('#dock')?.childElementCount)drawDock();
  const mode = p.mode === 'auto' ? (matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark') : (p.mode || 'dark');
  h.dataset.mode = mode; h.classList.toggle('calm', !!p.reduceMotion);
  DWPlus.light(p); DWLook.apply(p); Refine.style(p);if(ME)Edition.matchIcon();
  if(!prefs && ME && !DWLook.editing) DWLook.remember(p);
  const m = document.querySelector('meta[name=theme-color]'); if (m) m.content = getComputedStyle(h).getPropertyValue('--bg').trim() || '#0F1B2D';
}
matchMedia('(prefers-color-scheme: light)').addEventListener?.('change', () => applyLook());

// ---------- sheets ----------
let lockY = null;
function openSheet(html) {
  const previous=$('#sheet.on #sheetBody h2')?.textContent,scroll=$('#sheet').scrollTop;
  const parent98=Atlas.before();Refine.open();
  $('#sheetBody').innerHTML = html; if($("#dwCompare"))DWPlus.compare(true); DWLook.saved(); $('#scrim').classList.add('on'); const s = $('#sheet'); s.classList.add('on'); s.style.transform = ''; s.scrollTop = previous&&previous===$('#sheetBody h2')?.textContent?scroll:0;Atlas.after(parent98);
  if (lockY === null) { lockY = scrollY; Object.assign(document.body.style, { position: 'fixed', top: -lockY + 'px', left: '0', right: '0' }); }
  setTimeout(() => { const f = s.querySelector('h2'); if (f) { f.id = 'sheetTitle'; } }, 0);
}
function closeSheet() {
  Atlas.exitPage();Atlas.clear();
  const resetLight=!!$('#dwSeason');Refine.close(); ThemeGallery.close();
  if(DWLook.editing&&!DWLook.previewing)DWLook.cancel();
  NEWKEY = null; $('#scrim').classList.remove('on'); $('#sheet').classList.remove('on'); if(resetLight)DWPlus.light();
  if (lockY !== null) { Object.assign(document.body.style, { position: '', top: '', left: '', right: '' }); scrollTo(0, lockY); lockY = null; }
}
// swipe the bar down to close
(() => { const bar = () => $('#sheetBar'); let y0 = null, dy = 0;
  document.addEventListener('touchstart', e => { if (!e.target.closest('#sheetBar') || e.target.closest('button')||$('#sheet').dataset.surface!=='sheet') return; y0 = e.touches[0].clientY; dy = 0; $('#sheet').style.transition = 'none'; }, { passive: true });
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
  Atlas.clear();
  LiveChanges.stop();
  clearPortraits();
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
    const snap = (x.offline||x.status>=500) && await loadSnap();
    if (snap) { ME = snap.ME; PARTNER = snap.PARTNER; HH = snap.HH; Object.assign(D, snap.D); lastSnapshot=snap.at;RANGE=snap.range||wantRange(); SEQ=0;applyLook(); document.body.classList.remove('gated'); $('#dock').hidden = false; drawDock(); await loadOut(); DWPlus.overlay(); OFFLINE = true; drawSync(); show(VIEW); toast(`Offline — showing what this phone saw ${new Date(snap.at).toLocaleString(undefined, { weekday: 'short', hour: 'numeric', minute: '2-digit' })}`); pollSync(); return; }
    $('#root').innerHTML = `<div class="gate"><div class="glass card"><h2>Can’t reach DayWeaver</h2><p class="dim">${esc(x.message)}</p><button class="btn" data-act="retry">Try again</button></div></div>`; return; }
  SEQ=0;RANGE=null;lastSnapshot=0;snapshotError=false;
  for(const kind of ALL_KINDS)D[kind]=[];
  ME = d.me; PARTNER = d.partner; HH = d.household; applyLook();
  document.body.classList.remove('gated');
  if (!ME.prefs.onboarded) return onboarding(1);
  $('#dock').hidden = false; drawDock();
  $('#root').innerHTML = DWLook.loading();
  const [,local]=await Promise.all([loadOut(),loadSnap()]);
  if(local?.ME.id===ME.id&&!ME.prefs.studio?.idle){Object.assign(D,local.D);lastSnapshot=local.at;RANGE=local.range||wantRange()}
  DWPlus.overlay();
  if(lastSnapshot)show(VIEW);
  if(navigator.onLine)V5.background(async()=>{await api('letter-open',{});await pollSync()});
  try { await loadData(); } catch (x) { toast(x.message); }
  show(VIEW); Four.specialDay(); LiveChanges.start(); Together.visit(); checkPhone(); Living.beat(); pollSync(); flushOut(); startupReveals(); openNotifHash();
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
  const T = [...[["kyoto", "Kyoto After Rain", ["#131c35", "#36435e", "#ffae73", "#fff4ef"]], ["bungalow", "Overwater Bungalow", ["#0b2734", "#185566", "#6ce5db", "#f1ffff"]], ["observatory", "Celestial Observatory", ["#151534", "#383763", "#bfafff", "#f5f3ff"]], ["cafe", "Rainy Coffee Shop", ["#27191a", "#594037", "#f5be84", "#fff6eb"]], ["lanterns", "Floating Lantern Festival", ["#241536", "#533353", "#ffb36c", "#fff2ec"]], ["springs", "Mountain Hot Springs", ["#102826", "#345652", "#8ce2c7", "#f1fcf7"]], ["orbit", "Space Station", ["#07172f", "#244473", "#81cbff", "#eef6ff"]], ["tide", "Bioluminescent Beach", ["#061b30", "#124964", "#57f6ed", "#e6ffff"]]],...[["shrine", "Rainy Japanese Shrine", ["#161a2a", "#41485a", "#ff9980", "#fff3eb"]], ["reef", "Underwater Sanctuary", ["#031e30", "#115269", "#65f4e2", "#ebfbff"]], ["autumn", "Autumn Forest", ["#261513", "#67402b", "#ffad5d", "#fff5df"]], ["hawaii", "Hawaiian Paradise", ["#162335", "#3a525c", "#ffae98", "#fff6eb"]], ["rooftop", "Cyberpunk Rooftop", ["#100e25", "#392e63", "#cf95ff", "#f7f1ff"]], ["meadow", "Cozy Countryside", ["#142521", "#425a44", "#d3eb96", "#f9ffeb"]], ["library", "Enchanted Library", ["#231727", "#5a3d48", "#f4ce85", "#fff6df"]], ["train", "Midnight Train Ride", ["#0c132a", "#324363", "#aacaff", "#f2f6ff"]]],...[["coast", "Midnight Coast", ["#081b33", "#234b68", "#7adbec", "#edf8fc"]], ["sakura", "Sakura", ["#29192e", "#674058", "#f9b6cf", "#fff3f7"]], ["aurora", "Northern Lights", ["#081c24", "#205054", "#7eebc0", "#ecfaf6"]], ["cabin", "Cozy Cabin", ["#241911", "#604537", "#f7c181", "#fff6e8"]], ["tokyo", "Tokyo Nights", ["#100f2b", "#42346b", "#fb97d3", "#f7f1ff"]], ["starfall", "Starfall", ["#16102e", "#49356c", "#c6afff", "#f6f3ff"]]], ['slate', 'Modern Slate', ['#0F1B2D', '#5F7FA6', '#C9D6E8', '#B8A5D9']], ['woven', 'Woven Home', ['#2F3F46', '#4F8E8B', '#A8BBA3', '#C98B91']], ['evening', 'Soft Evening', ['#3A1438', '#7A5167', '#C8A197', '#F3D6D5']]];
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
const NAV = [['home', 'Home', 'home'], ['calendar', 'Calendar', 'calendar'], ['create', 'Create', 'plus'], ['lists', 'Organize', 'list'], ['us', 'Us', 'users']];
// Keep the destination recognizable and give its icon a scene-specific detail.
function sceneIcon(name){
 const key=document.documentElement.dataset.theme;
 const group=({coast:'sea',hawaii:'sea',reef:'sea',tide:'sea',bungalow:'sea',springs:'sea',shrine:'lantern',kyoto:'lantern',lanterns:'lantern',orbit:'sky',observatory:'sky',starfall:'sky',aurora:'sky',evening:'sky',library:'book',cafe:'book',train:'city',rooftop:'city',tokyo:'city',slate:'city'})[key]||'leaf';
 const mark={
   sea:'M1 5 Q3 2 5 4 T9 4 M2 8 Q4 6 6 7 T10 7',
   lantern:'M3 1h4M5 1v1M2 4Q2 2 5 2T8 4V6Q8 8 5 8T2 6ZM5 8v2',
   sky:'M5 0Q5 5 10 5Q5 5 5 10Q5 5 0 5Q5 5 5 0Z',
   leaf:'M2 8Q0 1 9 1Q9 9 2 8ZM1 9L6 4',
   city:'M1 9V6H4V9M4 9V1H7V9M7 9V4H10V9',
   book:'M1 2Q3 1 5 3Q7 1 9 2V8Q7 7 5 9Q3 7 1 8ZM5 3V9'
 }[group];
 const shapes={
  home:'M2 11L12 2L21 10M5 9V21H12V14H15',
  calendar:'M20 12V7Q20 5 18 5H6Q4 5 4 7V19Q4 21 6 21H12M4 10H20M8 3V7M16 3V7M8 14H10M8 17H10',
  list:'M3 5L5 7L8 3M11 5H21M3 12L5 14L8 10M11 12H18M3 19L5 21L8 17M11 19H13',
  users:'M12 21C8 18 2 14 2 9A5 5 0 0 1 12 7A5 5 0 0 1 22 9Q22 10 21 12'
 };
 if(!shapes[name])return ico(name,'');
 return `<svg viewBox="0 0 24 24" data-motif="${group}" aria-hidden="true"><path d="${shapes[name]}"/><g transform="translate(14 14) scale(.9)"><path class="nav-detail" d="${mark}"/></g></svg>`;
}
function drawDock() {
  if(ME)initCalendar();
  if(inboxOwner!==ME?.id&&INBOX){INBOX=null;inboxOwner=null;setBadge(0)}
  $('#dock').innerHTML = Organize.dock().map(([id, n, i]) => id === 'create'
    ? `<button type="button" class="create" data-act="create" aria-label="Create"><span class="plus">${ico('plus', '')}</span><span>${n}</span></button>`
    : `<button type="button" data-act="${['home','calendar','lists','us'].includes(id)?'go':id}" data-arg="${['home','calendar','lists','us'].includes(id)?id:''}" ${VIEW === id ? 'aria-current="page"' : ''}>${sceneIcon(i)}<span>${n}</span></button>`).join('');
  Atlas.dock();
  Four.dock();
}
ACT.go = el => {
 const v=el.dataset.arg,owner=ME;
 const move=()=>{if(!ME||owner!==ME)return;Refine.nav(v);show(v);scrollTo(0,0)};
 move();
};
function show(v) { const changed=VIEW!==v; VIEW = v;document.documentElement.dataset.section=v; drawDock(); const f = { home: viewHome, calendar: viewCalendar, lists: viewLists, us: viewUs, settings: viewSettings, about: Refine.about }[v] || viewHome; $('#root').innerHTML = `<div class="wrap ${changed?'v5enter':''}">${f().replace(/<h3\b/g, '<h2 class="h3"').replace(/<\/h3>/g, '</h2>')}</div>`; dashboardMounted(v); Refine.mounted(); HealthPanel.sync(); }  // cards are level-2 headings on a page (level 3 inside sheets)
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
const D = { cooking: [], little: [], energy: [], favor: [], love: [], shift: [], event: [], meal: [], recipe: [], idea: [], gitem: [], task: [], routine: [], inv: [], note: [], pet: [], vehicle: [], trip: [], dateidea: [], memory: [], album: [], photo: [], bucket: [], wish: [], countdown: [], travel: [], late: [], status: [], weekplan: [], handoff: [], audio: [], raincheck: [], mood: [], eatround: [], leftover: [], plan: [], sitter: [], surprise: [], qa: [], qpool: [], inbound: [] };
let SEQ = 0, RANGE = null, SYNC_T = null, DIRTY = false;
const ALL_KINDS = Object.keys(D);
function wantRange(iso) { const t = dayParts().iso; return { from: isoAdd(iso && iso < isoAdd(t, -45) ? iso : t, -45), to: isoAdd(iso && iso > isoAdd(t, 75) ? iso : t, 75) }; }
let readSerial=0,writeSerial=0;
const readVersions=new WeakMap();
async function loadData(kinds = ALL_KINDS, around) {
  if (kinds.some(k => ['shift', 'event', 'plan', 'surprise'].includes(k)) && typeof CLASH !== 'undefined') CLASH.at = 0;  // re-check schedule clashes
  if (around || !RANGE) RANGE = wantRange(around);
  const reader=ME,serial=++readSerial,writes=writeSerial,range=RANGE;
  if(!reader)return;
  if(!readVersions.has(reader))readVersions.set(reader,new Map());
  const versions=readVersions.get(reader);
  let r; try { r = await api(`data?kinds=${kinds.join(',')}&from=${RANGE.from}&to=${RANGE.to}`); } catch (x) { if (x.offline) return; throw x; }
  if(!reader||reader!==ME)return;
  if(writes!==writeSerial||r.seq!=null&&r.seq<SEQ){setTimeout(()=>{if(reader===ME)pollSync()},350);return false}
  let complete=true;
  for(const k of kinds)if(r[k]){
    const prior=versions.get(k);
    if((prior&&prior.serial>serial&&prior.seq>=(r.seq||0))||(range!==RANGE&&['shift','event','meal'].includes(k))){
      if(!prior||prior.seq<(r.seq||0))complete=false;
      continue;
    }
    const local=new Map(D[k].map(v=>[v.id,v]));
    D[k]=r[k].map(v=>{const old=local.get(v.id);return old&&!old.pending&&old.version>v.version?old:v});
    versions.set(k,{seq:r.seq||0,serial});
  }
  DWPlus.overlay();if(complete&&kinds===ALL_KINDS)SEQ = Math.max(SEQ, r.seq || 0); saveSnap();return complete;
}
async function ensureRange(iso) { if (!RANGE || iso < RANGE.from || iso > RANGE.to) { await loadData(['shift', 'event', 'meal'], iso); } }
async function pollSync() {
  clearTimeout(SYNC_T);
  if(Refine.syncing)return; Refine.syncing=true;
  if (ME && document.visibilityState === 'visible') {
    try {
      const reader=ME;
      if (OUT.length) await flushOut();
      if(!ME||ME!==reader)throw Error('Account changed');
      const s = await api(`sync?since=${SEQ}`);
      if(!ME||ME!==reader)throw Error('Account changed');
      if(s.kinds?.includes('sleep')&&sleepSaving)throw Error('Wait for save');
      if (ME && s.kinds?.includes('sleep') && !sleepSaving) {
        const owner=ME, before=ME.prefs.sleep;
        const {me, partner}=await api('me');
        if(owner===ME && me.id===ME.id && !sleepSaving && before===ME.prefs.sleep) {
          const changed=JSON.stringify([before,PARTNER?.sleep])!==JSON.stringify([me.prefs.sleep,partner?.sleep]);
          if(changed||JSON.stringify([ME.prefs.buffers,PARTNER?.buffers])!==JSON.stringify([me.prefs.buffers,partner?.buffers])){ ME.prefs.buffers=me.prefs.buffers; ME.prefs.sleep=me.prefs.sleep; PARTNER=partner; saveSnap(); refresh(); }
        }
      }
      if(s.kinds?.includes('portrait')){
        const updated=await api('me');
        if(reader!==ME||reader.id!==updated.me.id)throw Error('Account changed');
        ME.prefs.portrait=updated.me.prefs.portrait; ME.name=updated.me.name;
        PARTNER=updated.partner;saveSnap();patchPartnerView()
      }
      if(s.kinds?.includes('suggestion')&&$('#sheet.on #dwIdeaList'))ACT.dwIdeas();
      if(s.kinds?.includes('decision'))Together.refreshRoom();
      const kinds=(s.kinds||[]).filter(k=>ALL_KINDS.includes(k));
      if(kinds.length){
        if(!await loadData(kinds)||OFFLINE||reader!==ME)throw Error('Retry when online');
        patchPartnerView();
      }
      if(reader!==ME)throw Error('Account changed');
      if (typeof s.unread === 'number' && s.unread !== INBOX?.unread) {
        const more=s.unread>(INBOX?.unread||0);
        if(more)checkPulse().then(()=>Refine.sound());else loadInbox().catch(()=>{});
      }
      SEQ = Math.max(SEQ, s.seq || 0);LiveChanges.synced();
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

// Shared availability, including sleep, private busy time, prep and travel.
function busyFor(iso,uid){return Schedule25.forPeople([{id:uid,me:uid===ME.id}]).day(iso).rows}
function workBusy(iso,uid){return busyFor(iso,uid).filter(x=>!['sleep','sleep goal'].includes(x[2]))}
const confirmed=(iso,uid)=>DWMatch.confirmed(D.shift,uid,iso);
function ourTime(iso){
 if(!PARTNER)return {kind:'solo'};
 const missing=people().filter(p=>!confirmed(iso,p.id));
 if(missing.length)return {kind:'unknown',missing};
 const {rows}=Schedule25.forPeople(people(),true).day(iso);
 const windows=DWMatch.gaps(rows,420,1380,60);
 if(!rows.length)return {kind:'allday'};
 return windows.length?{kind:'free',windows}:{kind:'none'};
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
  const days=[0,1].map(i=>`<button class="chip ${DAY===i?'on':''}" data-act="day" data-arg="${i}">${i?'Tomorrow':'Today'}</button>`).join('')+
    `<button class="chip ${DAY!==0&&DAY!==1?'on':''}" data-act="pickDay">${DAY===0||DAY===1?'Select date':esc(whenLabel(sel))}</button><button class="tag" data-act="tlDate" data-arg="${sel}">Timeline</button>`;
  const meals = mealsOn(sel), slot = s => meals.filter(m => m.slot === s);
  const left = D.gitem.filter(g => !g.done).length, evs = eventsOn(sel);
  const mealRow = (s, i, l) => { const m = slot(s); return `<button type="button" class="row" style="width:100%;padding:7px 0;text-align:left" data-act="mealSlot" data-arg="${sel}|${s}">${ico(i)}<span class="grow">${l}</span><span class="${m.length ? '' : 'dim'}" style="text-align:right">${m.length ? m.map(x => esc(x.name)).join(', ') : 'Not planned'}</span></button>`; };
  const current = sel === today;
  const cards = {
    surprises: current && surpriseCard(), dining: current && eatHomeCard(), leftovers: current && leftHomeCard(),
    year: current && yearBanner(), notes: current && handoffCard(), now: nowCard(), question: current && qaCard(),
    radar: current && radarCard(), dayOff: current && dayOffCard(),
    work: `<section class="glass card" aria-labelledby="hWork"><div class="spread"><h3 id="hWork">${ico('briefcase')}Work schedules</h3><span class="row" style="gap:6px"><button type="button" class="tag" data-act="importShots" aria-label="Add shifts from a screenshot">${Four.icon('camera')}</button><button type="button" class="tag" data-act="shiftNew" data-arg="${sel}">+ Shift</button></span></div>${Atlas.work(sel)}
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
  cards.now=current?cards.now:'';
  // One "Finish setting up" card in place of a separate row per missing item. It takes the slot of whichever missing
  // card comes first in this person's layout and disappears once everything is set.
  const missing=[!a&&'anniversary',!cards.pets&&'pets'].filter(Boolean);
  if(missing.length){
    const rows={anniversary:['sheet','household','heart','Add your anniversary','A countdown on Home'],pets:['openPets','','paw','Add your pets','Feeding times, “Fed already?” and sitter links']};
    const setup=`<section class="glass card" aria-labelledby="hSetup"><div class="spread"><h3 id="hSetup">${ico('check')}Finish setting up</h3><span class="tag">${missing.length} left</span></div>${missing.map(k=>{const [act,arg,i,t,d]=rows[k];return `<button type="button" class="row" style="width:100%;padding:9px 0;text-align:left" data-act="${act}"${arg?` data-arg="${arg}"`:''}>${ico(i)}<span class="grow"><span style="display:block;font-weight:600">${t}</span><span class="dim small">${d}</span></span>${ico('chev')}</button>`}).join('')}</section>`;
    const order=dashboardLayout().items.filter(x=>!x.hide).map(x=>x.id),first=missing.filter(k=>order.includes(k)).sort((x,y)=>order.indexOf(x)-order.indexOf(y))[0];
    for(const k of missing)cards[k]=k===first?setup:'';
  }
  const attention=current?Moments.incoming()+inboundCard()+clashCard():'';
  const picker=`<div class="dw-days">${days}</div>`;
  return `<div class="panorama">${topBar('DayWeaver')}${dashboardSky()}</div>
    ${renderDashboard(cards,picker+Four.today(sel)+(current?HomeHub.toolbar()+Companion.home()+LittleLove.home()+Atlas.next():''))}
    ${attention?'<section class="dw-attention"><h3>Needs attention</h3>'+attention+'</section>':''}
    <div id="actionReminder">${actionReminder()}</div>
    ${quickRow()}<button class="btn ghost" data-act="editDashboard">Edit dashboard</button>`;
}
ACT.day = el => { DAY = Number(el.dataset.arg); show('home'); };
function eventRow(e) {
  const mine = e.owner === ME.id, when = e.allDay ? 'All day' : `${tfmt(tmin(e.start))} – ${tfmt(tmin(e.end))}`;
  if (e.busy) return `<div class="row" style="padding:7px 0"><span class="dot" style="background:${esc(colorOf(e.owner))}"></span><span class="grow">${esc(nameOf(e.owner))} is busy <span class="dim small">(private)</span></span><span class="dim small">${when}</span></div>`;
  return `<button type="button" class="row" style="width:100%;padding:7px 0;text-align:left" data-act="eventOpen" data-arg="${esc(e.id)}"><span class="dot" style="background:${esc(colorOf(e.owner))}"></span><span class="grow">${esc(e.title)}${e.visibility === 'private' ? ' 🔒' : ''}${e.location ? `<span class="dim tiny" style="display:block">${esc(e.location)}</span>` : ''}</span><span class="dim small">${when}</span></button>${mine ? '' : ''}`;
}


// Reconcile only changed sections. Never remount the landscape, close a form
// or discard a typed draft because the other person changed an item.
function patchPartnerView(){
 const wrap=$('#root>.wrap'),render={home:viewHome,calendar:viewCalendar,lists:viewLists,us:viewUs}[VIEW];
 if(!wrap||!ME||document.body.classList.contains('gated'))return;
 const input='input,textarea,select,[contenteditable=true]';
 if(wrap.contains(document.activeElement)&&document.activeElement.matches(input)){
   document.activeElement.addEventListener('blur',()=>queueMicrotask(patchPartnerView),{once:true});return;
 }
 if(render){
   const tpl=document.createElement('template');
   tpl.innerHTML=render().replace(/<h3\b/g,'<h2 class="h3"').replace(/<\/h3>/g,'</h2>');
   const key=n=>n.id||n.dataset?.arg&&n.dataset?.act+'-'+n.dataset.arg||n.tagName+':'+n.classList[0];
   const reconcile=(parent,fresh)=>{
     let at=parent.firstElementChild;
     for(const node of [...fresh.children]){
       let match=at;
       while(match&&key(match)!==key(node))match=match.nextElementSibling;
       if(!match){parent.insertBefore(node,at);continue}
       while(at!==match){const next=at.nextElementSibling;at.remove();at=next}
       at=match.nextElementSibling;
       if(match.matches('.panorama,#quickStrip')||match.isEqualNode(node))continue;
       if(match.matches('.top'))continue;
       if(match.contains(document.activeElement)&&document.activeElement.matches(input))continue;
       if(match.matches('.tiles,.cal')&&match.className===node.className){reconcile(match,node);continue}
       if(match.tagName==='DETAILS')node.open=match.open;
       if(match.id==='fourToday'&&match.querySelector('details[open]'))node.querySelector('details').open=true;
       const x=match.scrollLeft,y=match.scrollTop;
       match.replaceWith(node);if(x)node.scrollLeft=x;if(y)node.scrollTop=y;
     }
     while(at){const next=at.nextElementSibling;at.remove();at=next}
   };
   reconcile(wrap,tpl.content);Refine.mounted();
 }
 if(SHEET_LIVE){
   if(Four.keepVote())return;
   if($('#sheet.on #joint')&&[...document.querySelectorAll('#joint input')].some(n=>n.value)){
     const btn=$('#joint form button');
     if(btn&&+$('#joint').dataset.ver!==(D.cooking.find(c=>c.recipe===$('#joint').dataset.id)?.version||0))btn.textContent='Review update';
     return;
   }
   const field=document.activeElement;
   if(field.matches(input)&&field.closest('#sheet')){
     const refreshList=SHEET_LIVE;
     field.addEventListener('blur',()=>setTimeout(()=>{if(SHEET_LIVE===refreshList&&!field.value&&!document.activeElement.matches(input))refreshList()},200),{once:true});
   }else if(![...document.querySelectorAll('#sheetBody input[type=text],#sheetBody input:not([type]),#sheetBody textarea')].some(n=>n.value!==n.defaultValue)){
     const box=$('#sheetBody'),pos=box.scrollTop;SHEET_LIVE();box.scrollTop=pos;
   }
 }
}
