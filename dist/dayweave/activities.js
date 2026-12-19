'use strict';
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
  const t = todayIso(), nowMin = dayParts().hour * 60 + new Date().getMinutes();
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
  { do: 'fed', name: 'Fed the pets', say: 'Hey Siri, fed the pets', ask: 'Which pet? (or “all”)', field: 'pet', eg: '“Buddy” — with one pet you can skip asking' },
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
  const pets = D.pet.map(p => p.name), ex = t => pets.length ? t.replace(/\bBuddy\b/, pets[0]) : t;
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
async function ensureQA() { if (QA_ASKED === todayIso()) return; QA_ASKED = todayIso(); try { const r = await api('qa-today', {}); if(!r.item?.id)return;upsert('qa', r.item); saveSnap(); refresh(); } catch { QA_ASKED = ''; } }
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
ACT.create = () => { SHEET_LIVE = null; const t = dayParts().iso; openSheet(`<h2>Create</h2><button type="button" class="btn" data-act="dwText">Quick entry</button><p class="small dim">Type or dictate shifts, meals and plans.</p><div class="list">${[['sleepEdit', t, 'timer', 'Sleep planner'], ['sleepNap', t, 'timer', 'Schedule a nap'], ['lateOpen', '', 'timer', 'I’m running late'], ['handoffNew', '', 'note', 'A note for when they get off'], ['pulse', '', 'heart', 'Send a pulse 💜'], ['eatOpen', '', 'utensils', 'What should we eat?'], ['duelOpen', '', 'utensils', 'Dinner duel: cook or go out?'], ['planNew', '', 'heart', 'Loose plan (no set time)'], ['openShare', '', 'sparkles', 'Share or paste anything 📥'], ['surpriseNew', '', 'gift', 'Plan a surprise 🎁'], ['openQA', '', 'heart', 'Daily question: things we said'], ['qaPool', '', 'note', 'Add a question to our pool'], ['openRadar', '', 'calendar', 'Time together (next 2 weeks)'], ['openActivities', '', 'sparkles', 'Activities'], ['leftNew', '', 'box', 'Leftovers'], ['openScan', '', 'images', 'Scan the fridge or pantry'], ['recipeSnap', '', 'images', 'Recipe from a link or screenshot'], ['openDraft', '', 'heart', 'Date Night Draft'], ['openAssist', '', 'sparkles', 'Ask DayWeaver'], ['openWeave', '', 'calendar', 'Plan the week (Weekly Weave)'], ['shiftNew', t, 'briefcase', 'Work shift'], ['bulkOpen', '', 'calendar', 'Several shifts (bulk)'], ['importShots', '', 'images', 'Shifts from a screenshot'], ['eventNew', t, 'calendar', 'Calendar event'], ['mealSlot', `${t}|dinner`, 'utensils', 'Meal'], ['recipeNew', '', 'note', 'Recipe'], ['openGroceries', '', 'cart', 'Grocery item'], ['openMeals', '', 'sparkles', 'Meal suggestion'], ['taskNew', '', 'check', 'Chore'], ['noteNew', '', 'note', 'Note'], ['invNew', '', 'box', 'Inventory item'], ['taskNew', '{&quot;category&quot;:&quot;pet&quot;}', 'paw', 'Pet-care task'], ['logService', '', 'car', 'Vehicle maintenance'], ['routineNew', '', 'sparkles', 'Routine'], ['dateNew', '', 'heart', 'Date night'], ['ideaNew', '', 'heart', 'Date idea'], ['memoryNew', '', 'images', 'Memory'], ['countdownNew', '', 'timer', 'Countdown'], ['wishNew', '', 'gift', 'Wishlist item'], ['bucketNew', '', 'sparkles', 'Bucket list item'], ['tripNew', '', 'plane', 'Trip'], ['openSurprise', '', 'lock', 'Something secret (Surprise Mode)']].map(([a, arg, i, n]) => `<button type="button" data-act="${a}" data-arg="${arg}">${ico(i)}<span class="grow">${n}</span>${ico('chev')}</button>`).join('')}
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
  return topBar('Settings')+Refine.settings()+HealthPanel.links()+Edition.controls()+`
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

