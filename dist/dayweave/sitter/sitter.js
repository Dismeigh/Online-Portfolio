// DayWeave pet sitter page: one link, no account. Shows only the pets it was made for, the owners' notes, the vet and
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
  async function call(a, extra) { const r = await fetch('/api/dw/' + a, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ t: S.t, name: S.name, ...extra }) }); const j = await r.json().catch(() => ({})); if (!r.ok) throw Object.assign(new Error(j.error || 'Something went wrong.'), { status: r.status }); return j; }
  const gone = m => { $('#root').innerHTML = `<div style="text-align:center;padding:30px 0"><p style="font-size:48px;margin:0">🐾</p><h1 style="font-size:22px">This link isn’t working</h1><p class="dim">${esc(m)}</p></div>`; };
  function draw() {
    const root = $('#root'); if (!V) return;
    if (!S.name) {
      root.innerHTML = `<div style="text-align:center;padding:10px 0 4px"><p style="font-size:52px;margin:0">${V.pets.map(petEmoji).slice(0, 3).join('')}</p><h1 style="margin:8px 0 4px;font-size:24px">Thanks for watching ${esc(V.pets.map(p => p.name).join(' & '))}!</h1><p class="dim small" style="margin:0 0 18px">From ${esc(V.owners)} · ${esc(fmt(V.from))} – ${esc(fmt(V.to))}</p></div>
      <form id="nm" class="glass card"><label for="nmI" class="small" style="font-weight:700">Your first name</label><input id="nmI" maxlength="20" autocomplete="given-name" required style="margin:8px 0 12px"><button class="btn">Open the care list</button></form><p class="dim tiny" style="margin-top:10px">No account needed. Your name is shown to ${esc(V.owners)} next to what you tick off and the photos you send.</p>`;
      $('#nm').addEventListener('submit', e => { e.preventDefault(); const v = $('#nmI').value.trim(); if (!v) return; S.name = v.slice(0, 20); keep(); draw(); }); return;
    }
    const tasksFor = id => V.tasks.filter(t => t.petId === id).sort((a, b) => (a.done - b.done) || String(a.time).localeCompare(String(b.time)));
    root.innerHTML = `<h1 style="margin:0 0 2px;font-size:24px">🐾 Pet sitting</h1><p class="dim small" style="margin:0 2px 12px">Hi ${esc(S.name)} · for ${esc(V.owners)} · until ${esc(fmt(V.to))}</p>
      ${V.note ? `<section class="glass card"><h2 style="font-size:17px;margin:0 0 6px">📝 Notes from ${esc(V.owners)}</h2><p class="small" style="margin:0;white-space:pre-wrap">${esc(V.note)}</p></section>` : ''}
      ${V.pets.map(p => { const ts = tasksFor(p.id); return `<section class="glass card"><h2 style="font-size:20px;margin:0">${petEmoji(p)} ${esc(p.name)}</h2>${p.species || p.breed ? `<p class="dim small" style="margin:2px 0 0">${esc([p.species, p.breed].filter(Boolean).join(' · '))}</p>` : ''}${p.notes ? `<p class="small" style="margin:8px 0 0;white-space:pre-wrap">${esc(p.notes)}</p>` : ''}
        <h3 style="font-size:15px;margin:12px 0 4px">Today</h3>${ts.map(t => `<div class="row" style="gap:10px;padding:8px 0;border-top:1px solid var(--line)"><span class="grow"><b style="${t.done ? 'text-decoration:line-through;opacity:.6' : ''}">${esc(t.title)}</b>${t.time ? `<span class="dim tiny"> · ${esc(t.time)}</span>` : ''}${t.notes ? `<span class="dim tiny" style="display:block">${esc(t.notes)}</span>` : ''}${t.done ? `<span class="tiny" style="display:block;color:var(--accent)">✓ Done${t.doneBy && t.doneBy !== 'you' ? ` by ${esc(t.doneBy)}` : ''}${t.doneAt ? ` · ${esc(new Date(t.doneAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }))}` : ''}</span>` : ''}</span>${t.done ? '' : `<button type="button" class="btn" style="width:auto;padding:10px 14px" data-done="${esc(t.id)}">Done ✓</button>`}</div>`).join('') || '<p class="dim small" style="margin:4px 0 0">Nothing scheduled for today. Use the notes above.</p>'}</section>`; }).join('')}
      <section class="glass card"><h2 style="font-size:17px;margin:0 0 8px">📸 Send a photo</h2>${V.pets.length > 1 ? `<select id="phP" aria-label="Which pet" style="margin-bottom:8px">${V.pets.map(p => `<option value="${esc(p.id)}">${esc(p.name)}</option>`).join('')}</select>` : ''}<label class="btn ghost" style="display:flex;align-items:center;justify-content:center;gap:8px;cursor:pointer">📷 Take or choose a photo<input id="phF" type="file" accept="image/*" class="sr"></label><p id="phMsg" class="dim tiny" style="margin:6px 2px 0" role="status">${V.photos ? `${V.photos} sent so far — thank you!` : 'They’ll love it.'}</p></section>
      ${V.vet || V.contact ? `<section class="glass card"><h2 style="font-size:17px;margin:0 0 6px">☎️ If something’s wrong</h2>${V.contact ? `<p class="small" style="margin:0 0 6px"><b>${esc(V.owners)}:</b> ${phoneLink(V.contact)}</p>` : ''}${V.vet ? `<p class="small" style="margin:0"><b>Vet:</b> ${phoneLink(V.vet)}</p>` : ''}</section>` : ''}
      <p class="dim tiny" style="text-align:center;margin-top:14px">Made with DayWeave. This page only shows what ${esc(V.owners)} chose to share, and stops working after the trip.</p>`;
    root.querySelectorAll('[data-done]').forEach(b => b.addEventListener('click', () => done(b.dataset.done, b)));
    const f = $('#phF'); if (f) f.addEventListener('change', () => sendPhoto(f));
  }
  async function done(id, b) { if (busy) return; busy = true; b.disabled = true; b.textContent = '…'; try { V = await call('sitter-done', { task: id }); draw(); toast('Thanks! They’ve been told 🐾'); } catch (x) { toast(x.message); b.disabled = false; b.textContent = 'Done ✓'; } busy = false; }
  // re-draw the photo on a canvas: that drops its location/camera data and shrinks it, like DayWeave's own photo button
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
  load(); setInterval(() => { if (!document.hidden && !busy && S.name) load(); }, 60000);
})();
