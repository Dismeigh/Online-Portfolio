'use strict';
// ---------- pets ----------
const ageText = iso => { if (!iso) return ''; const d = daysTo(iso) * -1, y = Math.floor(d / 365.25), m = Math.floor((d % 365.25) / 30.4); return y ? `${y} yr${y > 1 ? 's' : ''}${m ? ` ${m} mo` : ''}` : `${m} mo`; };
function petsSheet() {
  const act = activeSitter();
  return `<div class="spread"><h2 style="margin:0">Pets</h2><button type="button" class="btn" style="width:auto;padding:10px 16px" data-act="petNew">+ Add</button></div>
  ${D.pet.length ? `<button type="button" class="glass card row" style="width:100%;text-align:left;margin:12px 0 0" data-act="openSitter">${ico('bag')}<span class="grow"><b>Pet sitter link</b><span class="dim tiny" style="display:block">${act ? `On until ${esc(fmtDate(act.to, { weekday: 'short', month: 'short', day: 'numeric' }))}${(act.log || []).length ? ` · ${act.log.length} update${act.log.length === 1 ? '' : 's'}` : ''}` : 'Going away? Send a sitter just what they need'}</span></span>${ico('chev')}</button>` : ''}
  ${D.pet.length ? feedScheduleCard() : ''}
  <div style="margin-top:12px">${D.pet.map(p => { const due = openTasks(t => t.petId === p.id && t.due && t.due <= todayIso()).length; return `<div class="glass card" style="padding:12px 14px"><button type="button" class="row" style="width:100%;text-align:left;gap:12px" data-act="petOpen" data-arg="${esc(p.id)}">${petAvatar(p, 52)}<span class="grow" style="min-width:0"><span class="spread"><b style="font-size:18px">${esc(p.name)}</b>${due ? `<span class="tag" style="color:var(--warn)">${due} due</span>` : ''}</span><span class="dim small" style="display:block">${esc([p.species, p.breed, ageText(p.birthday)].filter(Boolean).join(' · '))}</span></span></button>${fedStrip(p)}</div>`; }).join('') || '<div class="glass card"><p class="dim" style="margin:0">Add your pets to share feeding, litter, grooming and vet reminders.</p></div>'}</div>`;
}
let artOwner=null,petArt=null,loadingArt=false;
function clearPortraits(){
 artOwner=null;petArt=null;document.documentElement.style.removeProperty('--household-art');
}
async function loadPortraits(){
 if(!ME||loadingArt||artOwner===ME.id&&petArt)return;
 const uid=ME.id;
 clearPortraits();loadingArt=true;
 try{
   const art=await api('portraits');
   if(ME?.id!==uid||!Array.isArray(art.names)||!art.image||!/^[A-Za-z0-9+/]+={0,2}$/.test(art.image))return;
   petArt=art.names;artOwner=uid;
   document.documentElement.style.setProperty('--household-art','url(data:image/webp;base64,'+art.image+')');
   if($('#sheet.on [data-act="petOpen"],#sheet.on [data-act="petPhotoPick"]')&&SHEET_LIVE){const y=$('#sheet').scrollTop;SHEET_LIVE();$('#sheet').scrollTop=y}
 }catch{}finally{loadingArt=false}
}
ACT.openPets = () => {live(()=>openSheet(petsSheet()));loadPortraits()};
function petView(p) {
  const tasks = openTasks(t => t.petId === p.id), w = (p.weights || []).slice().sort((a, b) => a.date.localeCompare(b.date)), last = w.at(-1);
  const hist = D.task.filter(t => t.petId === p.id).flatMap(t => (t.history || []).map(h => ({ ...h, title: t.title }))).sort((a, b) => b.at - a.at).slice(0, 8);
  return `<div class="row" style="gap:14px;margin-bottom:6px"><button type="button" data-act="petPhotoPick" data-arg="${esc(p.id)}" aria-label="${p.photo ? 'Change' : 'Add'} ${esc(p.name)}’s photo" style="flex:none">${petAvatar(p, 76)}</button><div class="grow" style="min-width:0"><div class="spread"><h2 style="margin:0">${esc(p.name)}</h2><button type="button" class="tag" data-act="petEdit" data-arg="${esc(p.id)}">Edit</button></div><p class="dim small">${esc([p.species, p.breed, p.birthday ? `${ageText(p.birthday)} old` : '', last ? `${last.lbs} lb (${whenLabel(last.date)})` : ''].filter(Boolean).join(' · '))}</p></div></div>${p.notes ? `<p class="small">${esc(p.notes)}</p>` : ''}${havePhoto(p.photo)?`<div class="row">${photoAvatar(p,56)}<span class="dim small">Saved photo</span></div>`:""}${petProfile(p)}${fedCard(p)}
  <div class="glass card" style="padding:8px 14px"><div class="spread"><h3>${ico('check')}Care</h3><button type="button" class="tag" data-act="taskNew" data-arg='${esc(JSON.stringify({ category: 'pet', petId: p.id }))}'>+ Task</button></div>${tasks.map(taskRow).join('') || '<p class="dim small">Add feeding, water, litter, grooming, medicine or vaccine reminders.</p>'}</div>
  ${hist.length ? `<div class="glass card list" style="padding:2px 14px"><p class="small" style="margin:8px 0 2px;font-weight:700">Recent care</p>${hist.map(h => `<div class="li small"><span class="grow">${esc(h.title)}</span><span class="dim tiny">${esc(nameOf(h.by))} · ${esc(new Date(h.at).toLocaleDateString())}</span></div>`).join('')}</div>` : ''}
  <div class="glass card" style="padding:8px 14px"><h3>${ico('calendar')}Vet visits</h3>${(p.vet || []).slice().sort((a, b) => b.date.localeCompare(a.date)).map(v => `<div class="row" style="padding:6px 0"><span class="grow">${esc(v.what)}${v.notes ? `<span class="dim tiny" style="display:block">${esc(v.notes)}</span>` : ''}</span><span class="dim small">${esc(whenLabel(v.date))}</span></div>`).join('') || '<p class="dim small">None yet.</p>'}
    <form data-act="petVet" data-arg="${esc(p.id)}" style="margin-top:8px">${grid2(`<input id="pvD" type="date" aria-label="Visit date" value="${esc(todayIso())}"><input id="pvW" maxlength="80" placeholder="Checkup, shots…" aria-label="What for">`)}<button class="btn ghost" style="margin-top:8px">Add visit</button></form></div>
  <div class="glass card" style="padding:8px 14px"><h3>Weight</h3>${w.slice(-5).reverse().map(x => `<div class="row small" style="padding:4px 0"><span class="grow">${esc(whenLabel(x.date))}</span><b>${esc(x.lbs)} lb</b></div>`).join('') || '<p class="dim small">No weigh-ins yet.</p>'}
    <form data-act="petWeight" data-arg="${esc(p.id)}" class="row" style="gap:8px;margin-top:8px"><input id="pwL" inputmode="decimal" placeholder="lb" aria-label="Weight in pounds" style="width:90px"><button class="btn ghost" style="width:auto;padding:12px 16px">Log weight</button></form></div>
  <button type="button" class="btn ghost" data-act="openInv" data-arg="home">Pet supplies in Household →</button><button type="button" class="btn ghost" style="margin-top:8px" data-act="petPoster" data-arg="${esc(p.id)}">📣 Lost pet poster</button>
  <p class="dim tiny" style="margin-top:10px">DayWeaver keeps records and reminders. It doesn’t give medical advice or medicine doses — that’s for your vet.</p>`;
}
ACT.petOpen = el => { loadPortraits();const id = el.dataset.arg; live(() => { const p = D.pet.find(x => x.id === id); if (p) openSheet(petView(p)); }); };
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
const photoAvatar = (p, n) => havePhoto(p.photo) ? `<img src="${photoSrc(p.photo, true)}" alt="" style="width:${n}px;height:${n}px;border-radius:50%;object-fit:cover;display:block;background:var(--surface2)">` : `<span style="width:${n}px;height:${n}px;border-radius:50%;display:grid;place-items:center;font-size:${Math.round(n * 0.5)}px;background:color-mix(in srgb,var(--accent) 16%,transparent)" aria-hidden="true">${petEm(p)}</span>`;
const fedWho = f => f.sitter ? `${f.sitter} (sitter)` : f.by === ME.id ? 'you' : nameOf(f.by);
const clock = ms => { const d = new Date(ms); return tfmt(d.getHours() * 60 + d.getMinutes()); };
const hm2m = t => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
function mealsToday(p) { const t = (p.feedTimes || []).slice().sort(), iso = todayIso(); return t.map(time => ({ time, fed: (p.fed || []).filter(f => f.slot === `${iso}@${time}`).at(-1) || null })); }
function slotNow(p, now = new Date()) {
  const {iso,hour} = dayParts(now);
  return globalThis.DWFeedSlot(p.feedTimes, iso, hour*60 + now.getMinutes());
}
function fedNow(p) { const sl = slotNow(p), fed = p.fed || []; return sl ? fed.filter(f => f.slot === sl.key).at(-1) || null : fed.filter(f => Date.now() - f.at < 4 * 3600000).at(-1) || null; }
function fedStrip(p) {
  const meals = mealsToday(p), done = fedNow(p);
  const chips = meals.length ? meals.map(m => `<span class="tag" style="${m.fed ? 'color:var(--accent)' : ''}">${m.fed ? '✓' : '○'} ${esc(tfmt(hm2m(m.time)))}${m.fed ? ` · ${esc(fedWho(m.fed))}` : ''}</span>`).join(' ') : `<span class="dim small">${done ? `Fed ${esc(clock(done.at))} by ${esc(fedWho(done))}` : 'Not fed in the last 4 hours'}</span>`;
  return `<div class="row" style="gap:8px;margin-top:10px;flex-wrap:wrap;align-items:center"><span class="grow" style="display:flex;gap:6px;flex-wrap:wrap">${chips}</span><button type="button" class="tag" data-act="petFed" data-arg="${esc(p.id)}" aria-label="${done ? `${esc(p.name)} already fed` : `Mark ${esc(p.name)} fed`}">${done ? '✓ Fed' : ico('bowl')+' Fed'}</button></div>`;
}
function fedCard(p) {
  const meals = mealsToday(p), done = fedNow(p), sl = slotNow(p);
  return `<div class="glass card" style="padding:12px 14px"><div class="spread"><h3 style="margin:0">${Four.icon('sit')} Fed already?</h3></div>
  <p style="margin:8px 0;font-size:18px;font-weight:700">${done ? `Yes — ${esc(clock(done.at))} by ${esc(fedWho(done))}` : sl ? `Not yet for ${esc(tfmt(hm2m(sl.time)))}` : 'Not in the last 4 hours'}</p>
  ${meals.length ? `<div class="list">${meals.map(m => `<div class="li small"><span class="grow">${esc(tfmt(hm2m(m.time)))}</span>${m.fed ? `<span>✓ ${esc(clock(m.fed.at))} · ${esc(fedWho(m.fed))}</span>` : '<span class="dim">—</span>'}</div>`).join('')}</div>` : '<p class="dim tiny" style="margin:0 0 8px">Add feeding times (Edit) to track each meal.</p>'}
  <button type="button" class="btn" style="margin-top:8px" data-act="petFed" data-arg="${esc(p.id)}">${done ? 'Fed again' : `Fed ${esc(p.name)}`}</button>
  ${done && done.by === ME.id && !done.sitter && Date.now() - done.at < 3600000 ? `<button type="button" class="btn ghost" style="margin-top:8px" data-act="petUnfed" data-arg="${esc(p.id)}|${done.at}">Undo — tapped by mistake</button>` : ''}</div>`;
}
function petProfile(p) {
  const rows = [['eye', 'Looks', p.looks], ['bowl', 'Food', p.food], ['care', 'Vet', [p.vetName, p.vetPhone].filter(Boolean).join(' · ')], ['chip', 'Microchip', p.chipped ? 'Yes' : '']].filter(r => r[2]);
  if (!rows.length) return '';
  return `<div class="glass card list" style="padding:2px 14px">${rows.map(([em, k, v]) => `<div class="li small" style="gap:10px">${ico(em)}<span class="dim" style="width:76px;flex:none">${k}</span><span class="grow">${k === 'Vet' && p.vetPhone ? esc(v).replace(esc(p.vetPhone), `<a href="tel:${esc(p.vetPhone.replace(/[^\d+]/g, ''))}">${esc(p.vetPhone)}</a>`) : esc(v)}</span></div>`).join('')}</div>`;
}
ACT.petFed = async el => {
  const p = D.pet.find(x => x.id === el.dataset.arg); if (!p) return; el.disabled = true;
  if(fedNow(p)?.pending){el.disabled=false;return toast('Feeding already waiting to sync')}
  const fedAt=Date.now(), slot=slotNow(p,new Date(fedAt));
  const go = async force => { try { const r = await api('pet-fed', { id:p.id,force,fedAt,slot:slot?.key||'' }); if(r.queued){DWPlus.overlay();saveSnap();toast('Feeding saved on this phone · waiting to sync');return true} if(r.item)upsert('pet', r.item); saveSnap(); toast(`${p.name} fed 🍽️`); return true; } catch (x) {
    if (x.status === 409 && x.data && x.data.already) { const a = x.data.already, who = a.sitter ? `${a.sitter} (sitter)` : a.by === ME.id ? 'you' : nameOf(a.by); if (confirm(`${p.name} was already fed at ${clock(a.at)} by ${who}${x.data.time ? ` (for ${tfmt(hm2m(x.data.time))})` : ''}. Feed again anyway?`)) return go(true); await loadData(['pet']).catch(() => {}); return false; }
    toast(x.message); return false; } };
  if(await go(false)){
    const meal=D.pet.filter(x=>slot&&x.feedTimes?.includes(slot.time));
    if(meal.length&&meal.every(x=>x.fed?.some(f=>!f.pending&&f.slot===slot.key)))Four.milestone('Everyone’s fed!','paw');
    else Four.celebrate("paw");
  } el.disabled = false; refresh();
};
ACT.petUnfed = async el => { const [id, at] = el.dataset.arg.split('|'); try { await api('pet-unfed', { id, at: Number(at) }); await loadData(['pet']); toast('Undone'); refresh(); } catch (x) { toast(x.message); } };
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
  return `<button type="button" class="glass card row" style="width:100%;text-align:left;gap:12px;margin:12px 0 0" data-act="feedSched"><span style="font-size:24px" aria-hidden="true">${ico('timer')}</span><span class="grow"><b>Feeding schedule</b><span class="dim tiny" style="display:block">${t.length ? `Everyone at ${esc(t.map(x => tfmt(hm2m(x))).join(' and '))} · a reminder if no one’s tapped Fed 30 min later` : 'Set when you feed everyone — reminders if a meal gets missed'}</span></span>${ico('chev')}</button>`;
}
ACT.feedSched = () => { SHEET_LIVE = null; const t = hhFeed();
  openSheet(`<h2>${ico('timer')} Feeding schedule</h2><p class="dim small" style="margin:-6px 2px 12px">Early breakfasts count toward the morning meal. For a 9 AM and 9 PM schedule, breakfast starts counting at 3 AM. We keep the actual feeding time and only remind you if the meal is still unlogged 30 minutes after its scheduled time. These times apply to all pets. One pet on its own times? Change it in that pet’s Edit.</p>
  <form data-act="feedSchedSave"><div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px">${[0, 1, 2, 3].map(i => `<input class="fsT" type="time" value="${esc(t[i] || '')}" aria-label="Feeding time ${i + 1}">`).join('')}</div>
  <button class="btn" style="margin-top:12px">Save for all ${D.pet.length} pet${D.pet.length === 1 ? '' : 's'}</button></form>
  <p class="dim tiny" style="margin-top:10px">Turn the reminder off in Notifications → Pet care. DayWeaver doesn’t say how much to feed — that’s for the food label or your vet.</p>`); };
ACT.feedSchedSave = async (el, e) => { e.preventDefault(); const times = [...document.querySelectorAll('.fsT')].map(i => i.value).filter(Boolean);
  try { const r = await api('pet-times', { times }); HH = { ...HH, feedTimes: JSON.stringify(r.times) }; await loadData(['pet']); toast(r.times.length ? `Feeding at ${r.times.map(x => tfmt(hm2m(x))).join(' and ')}` : 'Feeding schedule cleared'); ACT.openPets(); } catch (x) { toast(x.message); } };


// The four illustrated coats share a sprite. Source photographs are never shipped.
function petAvatar(p,n){
 const map=[[0,32,32,60,32,'#504145'],[1,31,41,58,41,'#18131b'],[2,34,24,62,30,'#a17a59'],[3,36,23,60,33,'#49312c']];
 const a=artOwner===ME.id&&petArt?map[petArt.indexOf(p.name.trim().toLowerCase())]:null;
 if(!Array.isArray(a))return photoAvatar(p,n);
 const [i,x,y,u,v,fur]=a;
 return `<span aria-hidden="true" class="pet-art ${fedNow(p)?'fed':''}" style="width:${n}px;height:${n}px;--speed:${4.9+i*.57}s;--fur:${fur};--pos:${i%2*100}% ${i>1?100:0}%"><i><em style="--x:${x}%;--y:${y}%"></em><em style="--x:${u}%;--y:${v}%"></em></i></span>`;
}

// Count the current scheduled meal, including early and locally queued taps.
function feedingProgress(){
  const groups=new Map(),now=new Date();
  for(const p of D.pet){
    const slot=slotNow(p,now);
    if(!slot)continue;
    if(!groups.has(slot.key))groups.set(slot.key,[]);
    groups.get(slot.key).push(p.fed?.filter(f=>f.slot===slot.key).at(-1));
  }
  return [...groups].map(([key,feeds])=>{
    const total=feeds.length,count=feeds.filter(Boolean).length;
    return `<button type="button" data-act="openPets" style="width:100%;text-align:left;padding:6px 0 12px">
      <span class="spread small"><span>${esc(tfmt(hm2m(key.slice(-5))))} feeding</span><strong>${count} of ${total} fed</strong></span>
      <progress aria-label="Pets fed" value="${count}" max="${total}" style="display:block;width:100%;height:7px;accent-color:var(--accent);margin-top:6px"></progress>
      ${feeds.some(f=>f?.pending)?'<span class="tiny dim">Waiting to sync</span>':''}</button>`;
  }).join('');
}
ACT.feedingSummary=el=>{
  let data;
  try{data=JSON.parse(el.dataset.arg)}catch{return ACT.openPets()}
  const {slot,rows}=data;
  openSheet(`<h2>${ico('paw')} Feeding summary</h2>
    <p class="dim small">${esc(slot.slice(0,10))} · ${esc(tfmt(hm2m(slot.slice(-5))))} feeding</p>
    <h3>All ${rows.length} fed</h3>
    <div class="glass card">${rows.map(([name,by,time])=>`<div class="li"><div class="grow"><strong>${esc(name)}</strong><div class="small dim">Fed by ${esc(by)}</div></div><b>${esc(time)}</b></div>`).join('')}</div>
    <button type="button" class="btn" data-act="openPets">Open pet care</button>`);
};
