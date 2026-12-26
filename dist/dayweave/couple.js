'use strict';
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
  <div class="btns" style="margin-top:12px"><button type="button" class="btn" data-act="eatAsk">${Four.icon('fast')} What should we eat?</button><button type="button" class="btn ghost" data-act="doAsk">${Four.icon('theater')} What should we do?</button><button type="button" class="btn ghost" data-act="openDraft">${Four.icon('heart')} Date Night Draft</button></div>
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
  <div class="glass card" style="padding:8px 14px"><h3>${ico('calendar')}Coming up</h3>${up.map(e => `<button type="button" class="row" style="width:100%;padding:8px 0;text-align:left" data-act="eventOpen" data-arg="${esc(e.id)}"><span class="grow"><span style="display:block;font-weight:600">${esc(e.title)}</span><span class="dim tiny">${esc([whenLabel(e.date), e.allDay ? 'All day' : tfmt(tmin(e.start)), e.location].filter(Boolean).join(' · '))}</span></span></button>`).join('') || Edition.empty(3,'Nothing planned yet.')}</div>
  ${past.length ? `<div class="glass card" style="padding:8px 14px"><h3>${ico('images')}Recent</h3>${past.map(e => `<div class="row" style="padding:8px 0"><span class="grow"><span style="display:block">${esc(e.title)}</span><span class="dim tiny">${esc(fmtDate(e.date, { month: 'long', day: 'numeric' }))}</span></span>${D.memory.some(m => m.eventId === e.id) ? '<span class="tag">Saved</span>' : `<button type="button" class="tag" data-act="memoryNew" data-arg='${esc(JSON.stringify({ title: e.title, date: e.date, location: e.location, category: 'date', eventId: e.id }))}'>Save as memory</button>`}</div>`).join('')}</div>` : ''}
  <p class="dim tiny" style="margin:6px 2px">Planning a surprise? Use Surprise Mode so it stays hidden.</p>`;
}
ACT.openDates = () => { DNV = 'plans'; live(() => openSheet(datesSheet())); };
ACT.dnView = el => { DNV = el.dataset.arg; live(() => openSheet(datesSheet())); };
ACT.dnCat = el => { DNC = el.dataset.arg; live(() => openSheet(datesSheet())); };
ACT.ideaFav = async el => { const i = D.dateidea.find(x => x.id === el.dataset.arg), on = !(i.favs || []).includes(ME.id); i.favs = on ? [...(i.favs || []), ME.id] : (i.favs || []).filter(x => x !== ME.id); if (SHEET_LIVE) SHEET_LIVE(); try { await api('fav', { id: i.id, on }); } catch (x) { toast(x.message); } };
// Random picks lean toward what you both enjoy (DWTastes in tastes.js); the idea shows why it came up.
let IDEA_WHY = null;
ACT.ideaRandom = () => { const pool = D.dateidea.filter(i => !DNC || (DNC === 'fav' ? (i.favs || []).includes(ME.id) : i.category === DNC)); const list = pool.length ? pool : D.dateidea; if (!list.length) return; const got = DWTastes.pick(list, 'idea'); if(!got)return toast('No date ideas match your preferences.'); ACT.ideaOpen({ dataset: { arg: got.item.id, why: got.why } }); };
function ideaView(i) {
  return `<div class="spread"><h2 style="margin:0">${esc(i.title)}</h2><button type="button" class="tag" data-act="ideaEdit" data-arg="${esc(i.id)}">Edit</button></div><p class="dim small">${esc([catName(DATE_CATS, i.category), i.location].filter(Boolean).join(' · '))}</p>${IDEA_WHY && IDEA_WHY.id === i.id ? `<p class="small" style="margin:-4px 0 10px">${ico('sparkles')} Picked because ${esc(IDEA_WHY.why)}</p>` : ''}
  ${havePhoto(i.photo) ? `<img src="${photoSrc(i.photo)}" alt="" style="width:100%;border-radius:16px;margin-bottom:12px">` : ''}${i.description ? `<p style="white-space:pre-wrap">${esc(i.description)}</p>` : ''}${i.notes ? `<p class="dim small" style="white-space:pre-wrap">${esc(i.notes)}</p>` : ''}
  <div class="btns" style="margin-bottom:10px">${i.website ? `<a class="btn ghost" href="${esc(i.website)}" target="_blank" rel="noopener noreferrer">Website ↗</a>` : ''}<a class="btn ghost" style="text-decoration:none" href="${esc(mapsUrl(i))}" target="_blank" rel="noopener noreferrer">📍 Map</a></div>
  ${i.category === 'restaurant' ? (i.visited ? `<div class="glass card"><p class="small" style="margin:0 0 6px">Been there${i.visitedOn ? ` · ${esc(fmtDate(i.visitedOn, { month: 'long', day: 'numeric', year: 'numeric' }))}` : ''}</p><p class="small" style="margin:0">${people().map(p => `${esc(p.name)}: ${(i.ratings || {})[p.id] ? esc(RATE[i.ratings[p.id]].join(' ')) : '—'}`).join(' · ')}</p><div class="btns"><button type="button" class="btn ghost" data-act="rRateOpen" data-arg="${esc(i.id)}">Would you go back?</button><button type="button" class="btn ghost" data-act="rUnvisit" data-arg="${esc(i.id)}">Not been yet</button></div></div>` : `<button type="button" class="btn ghost" style="margin-bottom:10px" data-act="rWent" data-arg="${esc(i.id)}">${Four.icon('sit')} We went!</button>`) : ''}
  ${i.place && !i.place.none ? `<div class="glass card" style="padding:10px 14px">${cardMore({ addr: i.place.addr, facts: i.place.facts, web: i.website ? '' : i.place.web })}</div>` : ''}
  <button type="button" class="btn" data-act="dateNew" data-arg="idea:${esc(i.id)}">Plan ${i.visited ? 'another visit' : 'this date'}</button>
  <button type="button" class="btn ghost" style="margin-top:8px" data-act="planNew" data-arg='${esc(JSON.stringify({ ideaId: i.id }))}'>Add to a day (no set time)</button>
  <div class="btns"><button type="button" class="btn ghost" data-act="${i.category === 'restaurant' ? 'openRestaurants' : 'ideaRandom'}">${i.category === 'restaurant' ? 'All restaurants' : 'Pick another'}</button><button type="button" class="btn ghost" data-act="openDates">Date nights</button></div>`;
}
ACT.ideaOpen = el => { const id = el.dataset.arg; IDEA_WHY = el.dataset.why ? { id, why: el.dataset.why } : null; live(() => { const i = D.dateidea.find(x => x.id === id); if (i) openSheet(ideaView(i)); else closeSheet(); }); };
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
ACT.ideaNew = el => { SHEET_LIVE = null; openSheet(el?.dataset?.arg === 'home' ? ideaForm(null, { category: 'home', heading: 'New idea for staying in', placeholder: 'e.g. Movie marathon with homemade pizza' }) : ideaForm(null)); };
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
  ${m && m.voice ? `<p class="dim tiny" style="margin:0 2px 6px">${ico('mic')} This memory has a voice note. Record a new one to replace it.</p>` : ''}${recorderHtml()}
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
ACT.bucketDone = async el => { const b = D.bucket.find(x => x.id === el.dataset.arg), r = await save('bucket', strip(b, { done: true, doneAt: todayIso() })); if (!r) return; Four.milestone('Goal completed!','check'); SHEET_LIVE = null; openSheet(`<div style="text-align:center"><p style="font-size:44px;margin:8px 0">${ico('sparkles')}</p><h2>You did it!</h2><p class="dim">“${esc(r.title)}” is crossed off. Add it to your timeline with photos?</p></div><button type="button" class="btn" data-act="memoryNew" data-arg='${esc(JSON.stringify({ title: r.title, date: todayIso(), location: r.location, category: 'milestone', bucketId: r.id }))}'>Add to our timeline</button><button type="button" class="btn ghost" style="margin-top:10px" data-act="openBucket">Not now</button>`); };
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
    <form data-act="tripAddPrep" class="glass card row" style="gap:8px"><input id="tqI" maxlength="80" placeholder="e.g. Ask someone to feed Buddy" aria-label="To do before the trip" class="grow" required><button class="btn" style="width:auto;padding:12px 14px">Add</button></form>${(t.prep || []).length ? '' : `<button type="button" class="btn ghost" data-act="tripBasics" data-arg="prep">Start with the usual</button>`}`;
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
  <p class="dim tiny" style="margin:6px 2px 12px">${ico('lock')} Encrypted on this phone. Only you can read these.</p>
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
  <p class="dim tiny">${ico('lock')} Only you can see this.${it.busy ? ` ${esc(PARTNER ? PARTNER.name : 'Your partner')} sees that time as “busy”.` : ''} ${it.revealOn ? `${it.autoReveal ? 'Reveals automatically' : 'Planned reveal'}: ${esc(longDate(it.revealOn))}.` : 'Reveal it whenever you’re ready.'}</p>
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
    ['eatAsk', 'utensils', 'What should we eat?', 'At home or eating out?'],
    ['doAsk', 'map', 'What should we do?', 'Stay in or go out?'],
    ['eatOpen', 'utensils', 'Restaurant voting', 'Vote on places nearby'],
    ['openDraft', 'heart', 'Date Night Draft', `${D.dateidea.filter(isMatch).length} matches`],
    ['loveWrite', 'heart', 'Love letter', 'Handwrite a letter and seal it for later'],
    ['handoffNew', 'note', 'Note for later', PARTNER ? `Photo, voice or text at shift end, wake-up or a time you pick` : 'Unlocks at a time you pick'],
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
  return `<h2>Check your days</h2><p class="small">${IMP.length} rows · ${IMP.filter(x=>mine(x.date).length).length} on existing dates · ${IMP.filter(x=>x.start&&x.end<x.start).length} overnight</p>${schedulePicker(uid,'impOwner')}<p class="dim small" style="margin:-4px 0 12px">Fix anything that was misread, uncheck what you don’t want, then add them.</p>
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
  ${RV === 'pass' ? Refine.chip('passport5','See visits & dishes')+passport() : `
  ${RV === 'try' && list.length ? `<button type="button" class="btn" style="margin-bottom:12px" data-act="rPick">${ico('sparkles')} Pick one for us</button>` : ''}
  <div class="glass card" style="padding:4px 14px">${list.map(i => `<div class="row" style="padding:8px 0;min-height:52px"><button type="button" class="grow" style="text-align:left" data-act="ideaOpen" data-arg="${esc(i.id)}"><span style="display:block;font-weight:600">${esc(i.title)}</span><span class="dim tiny">${esc(RV === 'been' ? [i.visitedOn ? `Went ${fmtDate(i.visitedOn, { month: 'short', day: 'numeric', year: 'numeric' })}` : 'Been there', i.location].filter(Boolean).join(' · ') : i.location || '')}</span>${RV === 'been' ? `<span style="display:block;margin-top:4px">${ratings(i)}</span>` : ''}</button>
    ${RV === 'try' ? `<button type="button" class="iconbtn" style="width:38px;height:38px" data-act="ideaFav" data-arg="${esc(i.id)}" aria-pressed="${(i.favs || []).includes(ME.id)}" aria-label="Favorite ${esc(i.title)}">${(i.favs || []).includes(ME.id) ? '♥' : '♡'}</button>` : ''}<a class="iconbtn" style="width:38px;height:38px;display:grid;place-items:center" href="${esc(mapsUrl(i))}" target="_blank" rel="noopener noreferrer" aria-label="Find ${esc(i.title)} on a map">📍</a></div>`).join('') || `<p class="dim small" style="margin:8px 0">${RV === 'been' ? 'Tap a restaurant and “We went!” after you go.' : 'Add the places you want to try.'}</p>`}</div>
  <form data-act="rAdd" class="glass card"><div class="row" style="gap:8px"><input id="rN" maxlength="80" placeholder="Add a restaurant" aria-label="Restaurant name" class="grow" autocomplete="off"><button class="btn" style="width:auto;padding:12px 16px">Add</button></div>
  <details style="margin-top:10px"><summary class="small dim">Add several at once</summary><p class="dim tiny" style="margin:6px 0">One per line — paste a list from your notes. Lines starting with ✓, [x] or ~ go in as “been there”.</p>${ta('rMany', '', 6)}<button type="button" class="btn ghost" style="margin-top:8px" data-act="rAddMany">Add the list</button></details></form>`}`;
}
ACT.openRestaurants = () => { RV = 'try'; live(() => openSheet(restaurantsSheet())); };
ACT.rView = el => { RV = el.dataset.arg; live(() => openSheet(restaurantsSheet())); };
ACT.rPick = () => { const pool = restaurants().filter(i => !i.visited && DWTastes.eligible(i)), fav = pool.filter(i => (i.favs || []).length), from = fav.length && Math.random() < 0.6 ? fav : pool; const got = DWTastes.pick(from, 'idea'); if(!got)return toast('No unvisited restaurants match your preferences.'); ACT.ideaOpen({ dataset: { arg: got.item.id, why: got.why } }); };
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
