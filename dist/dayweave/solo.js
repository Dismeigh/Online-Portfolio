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



export {cookBeep};
