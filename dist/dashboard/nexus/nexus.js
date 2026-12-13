// NEXUS (/dashboard/nexus/): push-to-talk voice assistant for the dashboard. While you hold the button (or Space), the
// browser records your mic; on release it turns the clip into a small 16 kHz WAV and sends it to /api/admin/nexus,
// which transcribes it with Workers AI and answers from the dashboard's data (lib/nexus.js). Answers can be read aloud
// by the browser's own voice. The conversation lives only in this page: nothing is stored in the browser.
(() => {
  const $ = id => document.getElementById(id);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  let pending = null, busy = false;

  async function call(body, headers = {}) {
    const isAudio = body instanceof Blob;
    const r = await fetch('/api/admin/nexus', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': isAudio ? 'audio/wav' : 'application/json', ...headers }, body: isAudio ? body : JSON.stringify(body) });
    if (r.status === 401) { $('nx-app').hidden = true; $('nx-gate').hidden = false; throw new Error('signed out'); }
    return { status: r.status, data: await r.json().catch(() => ({})) };
  }
  // ----- the log -----
  function add(cls, html) {
    const e = $('nx-log').querySelector('.nx-empty'); if (e) e.remove();
    const li = document.createElement('li'); li.className = cls; li.innerHTML = html; $('nx-log').append(li); li.scrollIntoView({ block: 'nearest' }); return li;
  }
  $('nx-clear').addEventListener('click', () => { $('nx-log').innerHTML = '<li class="nx-empty dash-note">Cleared.</li>'; pending = null; });
  function state(s, label) { $('nx-talk').dataset.state = s; $('nx-state').textContent = label; }
  const idle = () => state('idle', pending ? 'Say yes or no' : 'Hold to talk');

  // ----- speaking -----
  let voice = null;
  const pickVoice = () => { const v = speechSynthesis.getVoices(); voice = v.find(x => /en-GB/i.test(x.lang) && /male|daniel|george|arthur/i.test(x.name)) || v.find(x => /en-GB/i.test(x.lang)) || v.find(x => /^en/i.test(x.lang)) || null; };
  if ('speechSynthesis' in window) { pickVoice(); speechSynthesis.onvoiceschanged = pickVoice; }
  function speak(text) {
    if (!('speechSynthesis' in window) || !$('nx-speak').checked || !text) return;
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text); if (voice) u.voice = voice; u.rate = 1.03; u.pitch = 0.95;
    u.onstart = () => state('speaking', 'Speaking'); u.onend = idle; u.onerror = idle;
    speechSynthesis.speak(u);
  }
  // ----- answers -----
  function show(d) {
    document.querySelectorAll('.nx-ask').forEach(x => x.remove());
    if (d.heard) add('nx-you', `<span class="rm-sr">You said: </span>${esc(d.heard)}`);
    if (d.error) { pending = null; add('nx-err', esc(d.error)); idle(); return; }
    const hush = d.private && d.live && $('nx-quiet').checked;
    const li = add('nx-bot', `<b>NEXUS</b>${esc(d.say)}${hush ? '<span class="nx-note">Not read aloud: you&rsquo;re live and this one is private.</span>' : ''}`);
    pending = d.confirm?.id || null;
    if (d.confirm) {
      const box = document.createElement('div'); box.className = 'nx-ask';
      box.innerHTML = '<button type="button" class="dash-btn" data-yes="1">Yes, do it</button><button type="button" class="dash-btn dash-btn-ghost" data-yes="0">No</button>';
      box.addEventListener('click', e => { const b = e.target.closest('button'); if (b && pending === d.confirm.id) decide(b.dataset.yes === '1'); });
      li.append(box);
    }
    idle();
    if (!hush) speak(d.say);
  }
  async function decide(yes) {
    const id = pending; pending = null;
    const { data } = await call({ confirm: id, yes }); data.heard = yes ? 'Yes' : 'No'; show(data);
  }
  async function askText(text) {
    if (busy || !text.trim()) return; busy = true; state('thinking', 'Thinking');
    try { const { data } = await call({ say: text, pending }); if (!data.heard) data.heard = text; show(data); }
    catch (e) { if (e.message !== 'signed out') add('nx-err', 'Couldn’t reach the dashboard. Check your connection.'); idle(); }
    finally { busy = false; }
  }
  $('nx-form').addEventListener('submit', e => { e.preventDefault(); const t = $('nx-say').value; $('nx-say').value = ''; askText(t); });
  document.querySelectorAll('.nx-chip').forEach(b => b.addEventListener('click', () => askText(b.textContent)));

  // ----- push-to-talk -----
  let rec = null, chunks = [], stream = null, startedAt = 0, stopTimer = null;
  async function start() {
    if (rec || busy) return;
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) { add('nx-err', 'This browser can’t record. Type instead.'); return; }
    speechSynthesis?.cancel?.();
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, channelCount: 1 } }); }
    catch { add('nx-err', 'The microphone is blocked. Allow it for this page in the browser’s site settings.'); return; }
    chunks = []; rec = new MediaRecorder(stream); rec.ondataavailable = e => e.data.size && chunks.push(e.data);
    rec.onstop = finish; rec.start(); startedAt = Date.now(); state('listening', 'Listening');
    stopTimer = setTimeout(stop, 20000);  // 20 seconds at most
  }
  function stop() { clearTimeout(stopTimer); if (rec && rec.state !== 'inactive') rec.stop(); }
  async function finish() {
    stream?.getTracks().forEach(t => t.stop()); stream = null;  // mic off right away
    const r = rec; rec = null;
    if (Date.now() - startedAt < 350) { idle(); return; }
    busy = true; state('thinking', 'Thinking');
    try {
      const blob = new Blob(chunks, { type: r.mimeType || 'audio/webm' });
      const wav = await toWav(await blob.arrayBuffer());
      const { data } = await call(wav, pending ? { 'X-Nexus-Pending': pending } : {});
      show(data);
    } catch (e) { if (e.message !== 'signed out') add('nx-err', 'That didn’t go through. Try again or type it.'); idle(); }
    finally { busy = false; }
  }
  async function toWav(buf) {
    const AC = window.AudioContext || window.webkitAudioContext, ctx = new AC();
    const src = await ctx.decodeAudioData(buf); ctx.close();
    const len = Math.max(1, Math.ceil(src.duration * 16000)), off = new OfflineAudioContext(1, len, 16000), node = off.createBufferSource();
    node.buffer = src; node.connect(off.destination); node.start();
    const out = (await off.startRendering()).getChannelData(0);
    const b = new ArrayBuffer(44 + out.length * 2), v = new DataView(b), w = (o, s) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
    w(0, 'RIFF'); v.setUint32(4, 36 + out.length * 2, true); w(8, 'WAVE'); w(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
    v.setUint32(24, 16000, true); v.setUint32(28, 32000, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, out.length * 2, true);
    for (let i = 0; i < out.length; i++) v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, out[i])) * 0x7fff, true);
    return new Blob([b], { type: 'audio/wav' });
  }
  const t = $('nx-talk');
  t.addEventListener('pointerdown', e => { e.preventDefault(); t.setPointerCapture?.(e.pointerId); start(); });
  t.addEventListener('pointerup', stop); t.addEventListener('pointercancel', stop);
  t.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && !e.repeat) { e.preventDefault(); start(); } });
  t.addEventListener('keyup', e => { if (e.key === 'Enter' || e.key === ' ') stop(); });
  const typing = () => /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || '');
  addEventListener('keydown', e => { if (e.code === 'Space' && !e.repeat && !typing() && document.activeElement !== t) { e.preventDefault(); start(); } });
  addEventListener('keyup', e => { if (e.code === 'Space' && !typing() && document.activeElement !== t) stop(); });

  // signed in?
  fetch('/api/admin/nexus', { credentials: 'same-origin' })
    .then(r => { if (r.status === 401) { $('nx-gate').hidden = false; } else { $('nx-app').hidden = false; idle(); } })
    .catch(() => { $('nx-gate').hidden = false; });
})();
