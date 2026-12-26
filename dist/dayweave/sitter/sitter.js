// DayWeaver pet sitter page: one link, no account. Shows only the pets it was made for, the owners' notes, the vet and
// how to reach them, and today's care tasks to tick off. Photos are shrunk and stripped of location data on this phone
// before they're sent, and go straight to the owners.
(() => {
  const $ = s => document.querySelector(s);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const toast = m => { const t = $('#toast'); t.textContent = m; t.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('on'), 2600); };
  const EMOJI = [[/cat|kitten/i, '🐱'], [/dog|puppy/i, '🐶'], [/bird|parrot|parakeet|budgie|cockatiel/i, '🐦'], [/fish|betta|goldfish/i, '🐠'], [/rabbit|bunny/i, '🐰'], [/hamster|gerbil|mouse|rat/i, '🐹'], [/guinea/i, '🐹'], [/turtle|tortoise/i, '🐢'], [/snake/i, '🐍'], [/lizard|gecko|dragon|reptile/i, '🦎'], [/ferret/i, '🦦'], [/horse/i, '🐴'], [/chicken|hen/i, '🐔']];
  const petEmoji = p => (EMOJI.find(([re]) => re.test(`${p.species} ${p.breed}`)) || [])[1] || '🐾';
  const fmt = iso => new Date(iso + 'T12:00:00Z').toLocaleDateString(undefined, { timeZone: 'UTC', weekday: 'short', month: 'short', day: 'numeric' });
  const phoneLink = s => esc(s).replace(/(\+?\d[\d ().-]{8,}\d)/g, m => `<a href="tel:${m.replace(/[^\d+]/g, '')}">${m}</a>`);
  let S = {}; try { S = JSON.parse(localStorage.getItem('dwSitter') || '{}'); } catch {}
  const h = location.hash.slice(1);
  if (/^[A-Za-z0-9_-]{30,40}$/.test(h)) { if (S.t !== h) S = { t: h, name: S.name || '' }; history.replaceState(null, '', location.pathname); }
  const keep = () => { try { localStorage.setItem('dwSitter', JSON.stringify(S)); } catch {} };
  keep();
  let V = null, busy = false;
  async function call(a, extra) { const r = await fetch('/api/dw/' + a, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ t: S.t, name: S.name, ...extra }) }); const j = await r.json().catch(() => ({})); if (!r.ok) throw Object.assign(new Error(j.error || 'Something went wrong.'), { status: r.status, data: j }); return j; }
  const gone = m => { $('#root').innerHTML = `<div style="text-align:center;padding:30px 0"><p style="font-size:48px;margin:0">🐾</p><h1 style="font-size:22px">This link isn’t working</h1><p class="dim">${esc(m)}</p></div>`; };
  function dayPlan(){
    const steps=V.pets.flatMap(p=>p.meals.map(m=>({time:m.time,done:!!m.fed,label:'Feed '+p.name})));
    for(const t of V.tasks)steps.push({time:t.time,done:t.done,label:t.title+' · '+(V.pets.find(p=>p.id===t.petId)?.name||'')});
    if(V.requestPhoto)steps.push({label:'Send a photo',done:V.photoToday});
    if(V.requestNote)steps.push({label:'Send a check-in',done:!!V.checkin});
    if(!steps.length)return '';
    const left=steps.filter(s=>!s.done).sort((a,b)=>(a.time||'99').localeCompare(b.time||'99'));
    return `<section class="glass card"><b>Today · ${steps.length-left.length} of ${steps.length} done</b>
      <progress max="${steps.length}" value="${steps.length-left.length}" style="width:100%;accent-color:var(--accent)" aria-label="Daily care"></progress>
      ${left.map(s=>{const due=s.time&&+s.time.slice(0,2)*60+Number(s.time.slice(3))<=V.minute;
        return `<p class="small" style="margin:6px 0">${due?'<strong>Due · </strong>':''}${s.time?t12(s.time)+' · ':''}${esc(s.label)}</p>`}).join('')||'<p>All caught up. Thank you!</p>'}
      <small>Reminders update while this page is open.</small></section>`;
  }
  function draw() {
    const root = $('#root'); if (!V) return;
    if (!S.name) {
      root.innerHTML = `<div style="text-align:center;padding:10px 0 4px"><p style="font-size:52px;margin:0">${V.pets.map(petEmoji).slice(0, 3).join('')}</p><h1 style="margin:8px 0 4px;font-size:24px">Thanks for watching ${esc(V.pets.map(p => p.name).join(' & '))}!</h1><p class="dim small" style="margin:0 0 18px">From ${esc(V.owners)} · ${esc(fmt(V.from))} – ${esc(fmt(V.to))}</p></div>
      <form id="nm" class="glass card"><label for="nmI" class="small" style="font-weight:700">Your first name</label><input id="nmI" maxlength="20" autocomplete="given-name" required style="margin:8px 0 12px"><button class="btn">Open the care list</button></form><p class="dim tiny" style="margin-top:10px">No account needed. Your name is shown to ${esc(V.owners)} next to what you tick off and the photos you send.</p>`;
      $('#nm').addEventListener('submit', e => { e.preventDefault(); const v = $('#nmI').value.trim(); if (!v) return; S.name = v.slice(0, 20); keep(); draw(); }); return;
    }
    const tasksFor = id => V.tasks.filter(t => t.petId === id).sort((a, b) => (a.done - b.done) || String(a.time).localeCompare(String(b.time)));
    root.innerHTML = `<h1 style="margin:0 0 2px;font-size:24px">🐾 Pet sitting</h1><p class="dim small" style="margin:0 2px 12px">Hi ${esc(S.name)} · for ${esc(V.owners)} · until ${esc(fmt(V.to))}</p>
      ${dayPlan()}${V.note ? `<section class="glass card"><h2 style="font-size:17px;margin:0 0 6px">📝 Notes from ${esc(V.owners)}</h2><p class="small" style="margin:0;white-space:pre-wrap">${esc(V.note)}</p></section>` : ''}
      ${V.pets.map(p => { const ts = tasksFor(p.id); return `<section class="glass card"><div class="row" style="gap:12px;align-items:center">${avatar(p)}<span style="flex:1;min-width:0"><h2 style="font-size:20px;margin:0">${esc(p.name)}</h2>${p.species || p.breed ? `<p class="dim small" style="margin:2px 0 0">${esc([p.species, p.breed].filter(Boolean).join(' · '))}</p>` : ''}</span></div>
        ${p.looks || p.food ? `<p class="small" style="margin:10px 0 0">${p.looks ? `👀 ${esc(p.looks)}` : ''}${p.looks && p.food ? '<br>' : ''}${p.food ? `🥣 ${esc(p.food)}` : ''}</p>` : ''}${p.notes ? `<p class="small" style="margin:8px 0 0;white-space:pre-wrap">${esc(p.notes)}</p>` : ''}
        ${feeding(p)}
        <h3 style="font-size:15px;margin:12px 0 4px">Today</h3>${ts.map(t => `<div class="row" style="gap:10px;padding:8px 0;border-top:1px solid var(--line)"><span class="grow"><b style="${t.done ? 'text-decoration:line-through;opacity:.6' : ''}">${esc(t.title)}</b>${t.time ? `<span class="dim tiny"> · ${esc(t.time)}</span>` : ''}${t.notes ? `<span class="dim tiny" style="display:block">${esc(t.notes)}</span>` : ''}${t.done ? `<span class="tiny" style="display:block;color:var(--accent)">✓ Done${t.doneBy && t.doneBy !== 'you' ? ` by ${esc(t.doneBy)}` : ''}${t.doneAt ? ` · ${esc(new Date(t.doneAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }))}` : ''}</span>` : ''}</span>${t.done ? '' : `<button type="button" class="btn" style="width:auto;padding:10px 14px" data-done="${esc(t.id)}">Done ✓</button>`}</div>`).join('') || '<p class="dim small" style="margin:4px 0 0">Nothing scheduled for today. Use the notes above.</p>'}</section>`; }).join('')}
      ${checkinCard()}
      <section class="glass card"><h2 style="font-size:17px;margin:0 0 8px">📸 Send a photo</h2>${V.pets.length > 1 ? `<select id="phP" aria-label="Which pet" style="margin-bottom:8px">${V.pets.map(p => `<option value="${esc(p.id)}">${esc(p.name)}</option>`).join('')}</select>` : ''}<label class="btn ghost" style="display:flex;align-items:center;justify-content:center;gap:8px;cursor:pointer">📷 Take or choose a photo<input id="phF" type="file" accept="image/*" class="sr"></label><p id="phMsg" class="dim tiny" style="margin:6px 2px 0" role="status">${V.photos ? `${V.photos} sent so far — thank you!` : 'They’ll love it.'}</p></section>
      ${V.vet || V.contact ? `<section class="glass card"><h2 style="font-size:17px;margin:0 0 6px">☎️ If something’s wrong</h2>${V.contact ? `<p class="small" style="margin:0 0 6px"><b>${esc(V.owners)}:</b> ${phoneLink(V.contact)}</p>` : ''}${V.vet ? `<p class="small" style="margin:0"><b>Vet:</b> ${phoneLink(V.vet)}</p>` : ''}${V.pets.filter(p => p.vetName || p.vetPhone).map(p => `<p class="small" style="margin:6px 0 0"><b>${esc(p.name)}’s vet:</b> ${esc(p.vetName)} ${phoneLink(p.vetPhone)}</p>`).join('')}</section>` : V.pets.some(p => p.vetName || p.vetPhone) ? `<section class="glass card"><h2 style="font-size:17px;margin:0 0 6px">☎️ If something’s wrong</h2>${V.pets.filter(p => p.vetName || p.vetPhone).map(p => `<p class="small" style="margin:6px 0 0"><b>${esc(p.name)}’s vet:</b> ${esc(p.vetName)} ${phoneLink(p.vetPhone)}</p>`).join('')}</section>` : ''}
      <p class="dim tiny" style="text-align:center;margin-top:14px">Made with DayWeaver. This page only shows what ${esc(V.owners)} chose to share, and stops working after the trip.</p>`;
    root.querySelectorAll('[data-done]').forEach(b => b.addEventListener('click', () => done(b.dataset.done, b)));
    root.querySelectorAll('[data-fed]').forEach(b => b.addEventListener('click', () => fed(b.dataset.fed, b)));
    const ck = $('#ckF'); if (ck) ck.addEventListener('submit', e => { e.preventDefault(); checkin(); });
    V.pets.filter(p => p.photo && !PH[p.id]).forEach(loadPhoto);
    const f = $('#phF'); if (f) f.addEventListener('change', () => sendPhoto(f));
  }
  // pet photos: fetched once with the link's secret and shown from memory
  const PH = {};
  const avatar = p => PH[p.id] ? `<img src="${PH[p.id]}" alt="" style="width:64px;height:64px;border-radius:50%;object-fit:cover;flex:none">` : `<span style="width:64px;height:64px;border-radius:50%;display:grid;place-items:center;font-size:32px;flex:none;background:var(--surface2)" aria-hidden="true">${petEmoji(p)}</span>`;
  async function loadPhoto(p) { PH[p.id] = ''; try { const r = await fetch('/api/dw/sitter-pet-photo', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ t: S.t, pet: p.id }) }); if (r.ok && /^image\//.test(r.headers.get('Content-Type') || '')) { PH[p.id] = URL.createObjectURL(await r.blob()); draw(); } } catch {} }
  const clock = ms => new Date(ms).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  const t12 = hm => { const [h, m] = hm.split(':').map(Number); return new Date(2000, 0, 1, h, m).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }); };
  function feeding(p) {
    const lines = p.meals.length ? p.meals.map(m => `<div class="row" style="gap:10px;padding:6px 0;border-top:1px solid var(--line)"><span style="flex:1">${esc(t12(m.time))}</span>${m.fed ? `<span class="small" style="color:var(--accent)">✓ ${esc(clock(m.fed.at))} · ${esc(m.fed.who)}</span>` : '<span class="dim small">Not yet</span>'}</div>`).join('')
      : `<p class="small" style="margin:4px 0 0">${p.recent ? `✓ Fed ${esc(clock(p.recent.at))} by ${esc(p.recent.who)}` : 'Not fed in the last 4 hours'}</p>`;
    return `<h3 style="font-size:15px;margin:12px 0 4px">🍽️ Fed already?</h3>${lines}<button type="button" class="btn" style="margin-top:8px" data-fed="${esc(p.id)}">Fed ${esc(p.name)}</button>`;
  }
  function checkinCard() {
    const c = V.checkin;
    return `<section class="glass card"><h2 style="font-size:17px;margin:0 0 6px">✅ Daily check-in</h2>${c ? `<p class="small" style="margin:0 0 8px;color:var(--accent)">Sent at ${esc(clock(c.at))}${c.note ? ` — “${esc(c.note)}”` : ''}. You can send an update.</p>` : `<p class="dim small" style="margin:0 0 8px">Let ${esc(V.owners)} know how today went.</p>`}
      <form id="ckF"><textarea id="ckN" aria-label="Note for the owners (optional)" maxlength="300" rows="2" placeholder="Optional: ate well, played a lot…" style="width:100%;margin-bottom:8px"></textarea><button class="btn">${c ? 'Send an update' : 'All good today ✓'}</button></form></section>`;
  }
  async function fed(id, b, force = false) {
    if (busy) return; busy = true; b.disabled = true; const p = V.pets.find(x => x.id === id);
    try { V = await call('sitter-fed', { pet: id, force }); busy = false; draw(); toast(`Thanks! ${p.name} is marked fed 🍽️`); }
    catch (x) { busy = false; b.disabled = false;
      if (x.status === 409 && x.data && x.data.already) { const a = x.data.already; if (confirm(`${p.name} was already fed at ${clock(a.at)} by ${a.who}. Feed again anyway?`)) return fed(id, b, true); return load(); }
      toast(x.message); }
  }
  async function checkin() { if (busy) return; busy = true; try { V = await call('sitter-checkin', { note: ($('#ckN') || {}).value || '' }); draw(); toast('Sent — thank you! ✅'); } catch (x) { toast(x.message); } busy = false; }
  async function done(id, b) { if (busy) return; busy = true; b.disabled = true; b.textContent = '…'; try { V = await call('sitter-done', { task: id }); draw(); toast('Thanks! They’ve been told 🐾'); } catch (x) { toast(x.message); b.disabled = false; b.textContent = 'Done ✓'; } busy = false; }
  // re-draw the photo on a canvas: that drops its location/camera data and shrinks it, like DayWeaver's own photo button
  async function shrink(file, max, q) { const bmp = await createImageBitmap(file), k = Math.min(1, max / Math.max(bmp.width, bmp.height)), w = Math.round(bmp.width * k), hh = Math.round(bmp.height * k), c = document.createElement('canvas'); c.width = w; c.height = hh; c.getContext('2d').drawImage(bmp, 0, 0, w, hh); return { blob: await new Promise(r => c.toBlob(r, 'image/jpeg', q)), w, h: hh }; }
  async function sendPhoto(input) {
    const file = input.files && input.files[0]; if (!file || busy) return; busy = true; const m = $('#phMsg'); m.textContent = 'Sending…';
    try {
      const full = await shrink(file, 2000, 0.85), th = await shrink(file, 400, 0.8), fd = new FormData();
      fd.append('t', S.t); fd.append('name', S.name); fd.append('pet', ($('#phP') || {}).value || V.pets[0].id); fd.append('full', full.blob, 'p.jpg'); fd.append('thumb', th.blob, 't.jpg'); fd.append('w', full.w); fd.append('h', full.h); fd.append('date', V.today);
      const r = await fetch('/api/dw/sitter-photo', { method: 'POST', body: fd }), j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || 'That photo couldn’t be sent.');
      V.photos = j.photos; m.textContent = `Sent! ${j.photos} so far — thank you!`; toast('Photo sent 📸');
    } catch (x) { m.textContent = x.message; }
    input.value = ''; busy = false;
  }
  async function load() { try { V = await call('sitter-view'); draw(); } catch (x) { if (x.status === 404) gone(x.message); } }
  if (!S.t) return gone('Open the link the pet owners sent you.');
  load(); setInterval(() => { if (!document.hidden && !busy && S.name && !$('#ckN')?.value && !document.activeElement.matches('input,textarea,select')) load(); }, 60000);
})();
