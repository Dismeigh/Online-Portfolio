'use strict';
// ---------- Date Night Draft: swipe in secret, see only the matches ----------
const draftPool = () => D.dateidea.filter(i => !(i.category === 'restaurant' && i.visited));
const mySwipe = i => (i.swipes || {})[ME.id];
const isMatch = i => people().length === 2 && people().every(p => (i.swipes || {})[p.id] === 'yes');
let DRV = 'swipe';
function draftSheet() {
  const left = draftPool().filter(i => !mySwipe(i)), matches = D.dateidea.filter(isMatch), i = left[0];
  const head = `<div class="spread"><h2 style="margin:0">Date Night Draft</h2><span class="dim small">${left.length} left</span></div>
  ${D.dateidea.some(mySwipe) ? '<div class="row" style="gap:8px;margin:8px 0 0"><button type="button" class="tag" data-act="drReset">↺ Start over</button></div>' : ''}
  <div class="seg" style="margin-top:12px"><button type="button" class="${DRV === 'swipe' ? 'on' : ''}" data-act="drView" data-arg="swipe">Swipe</button><button type="button" class="${DRV === 'tonight' ? 'on' : ''}" data-act="drView" data-arg="tonight">${Four.icon('dice')} Tonight</button><button type="button" class="${DRV === 'matches' ? 'on' : ''}" data-act="drView" data-arg="matches">Matches (${matches.length})</button></div>`;
  if (DRV === 'tonight') return head + tonightView();
  if (DRV === 'matches') return `${head}<div class="glass card list" style="padding:2px 12px">${matches.map(m => `<button type="button" class="li" style="width:100%;text-align:left" data-act="ideaOpen" data-arg="${esc(m.id)}">${ico('heart')}<span class="grow"><b>${esc(m.title)}</b><span class="dim tiny" style="display:block">${esc([catName(DATE_CATS, m.category), m.location || (m.place && !m.place.none ? m.place.addr : '')].filter(Boolean).join(' · '))}</span></span>${ico('chev')}</button>`).join('') || `<div class="li dim small">No matches yet. ${PARTNER ? `When you and ${esc(PARTNER.name)} both say yes to something, it shows up here.` : ''}</div>`}</div>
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
  if (r.match) { SHEET_LIVE = null; openSheet(`<div style="text-align:center;padding:20px 0"><p style="font-size:56px;margin:0">${ico('heart')}</p><h2>It’s a match!</h2><p>You both said yes to <b>${esc(i.title)}</b>.</p></div><button type="button" class="btn" data-act="dateNew" data-arg="idea:${esc(id)}">Plan it</button><button type="button" class="btn ghost" style="margin-top:10px" data-act="openDraft">Keep swiping</button>`); return; }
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
  if (d.rest.length) S.push(`${big(d.rest.length, `new restaurant${d.rest.length === 1 ? '' : 's'} tried`)}<div class="chips" style="justify-content:center;margin-top:18px">${d.rest.slice(0, 9).map(i => `<span class="chip">${ico('utensils')} ${esc(i.title)}</span>`).join('')}</div>`);
  if (d.dates.length) S.push(`${big(d.dates.length, `date night${d.dates.length === 1 ? '' : 's'}`)}${d.favCat ? `<p style="margin-top:14px">Your favorite kind: <b>${esc(d.favCat.toLowerCase())}</b></p>` : ''}`);
  if (d.trips.length) S.push(`${big(d.trips.length, `trip${d.trips.length === 1 ? '' : 's'} together`)}<p style="margin-top:14px">${d.away} day${d.away === 1 ? '' : 's'} away</p><div class="chips" style="justify-content:center;margin-top:12px">${d.trips.map(t => `<span class="chip">✈️ ${esc(t.name)}</span>`).join('')}</div>`);
  if (d.photos.length || d.mems.length) S.push(`${big(d.mems.length, `memor${d.mems.length === 1 ? 'y' : 'ies'} saved`)}<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin-top:18px">${d.photos.slice(-9).map(p => `<img src="${photoSrc(p.id, true)}" alt="" style="width:100%;aspect-ratio:1;object-fit:cover;border-radius:10px">`).join('')}</div>`);
  if (d.top) S.push(`<p style="font-size:18px;margin:0">Your most-made meal</p><div class="head" style="font-size:40px;margin:10px 0">${esc(d.top.name)}</div><p>${d.topN} time${d.topN === 1 ? '' : 's'} · ${d.meals} meals planned in all</p>`);
  if (d.chores) S.push(`${big(d.chores, 'chores and pet care handled')}<p style="margin-top:14px;opacity:.85">Together. No scoreboard.</p>`);
  if (d.ms.length || d.bucket.length) S.push(`<h2 style="font-size:28px">Milestones</h2><div style="text-align:left;margin-top:12px">${[...d.ms.map(m => [m.date, m.title]), ...d.bucket.map(b => [b.doneAt, `🏔️ ${b.title}`])].sort((a, b) => a[0].localeCompare(b[0])).slice(0, 8).map(([dt, t]) => `<p style="margin:8px 0"><span class="small" style="opacity:.75">${esc(fmtDate(dt, { month: 'short', day: 'numeric' }))}</span> · ${esc(t)}</p>`).join('')}</div>`);
  const a = annivInfo(); S.push(`<p style="font-size:44px;margin:0">${ico('heart')}</p><h2 style="font-size:30px">${a ? `Together ${esc(a.together)}` : 'Here’s to us'}</h2><p style="font-size:18px">Here’s to ${d.y + 1}.</p><button type="button" class="btn" style="margin-top:20px;width:auto;padding:12px 22px" data-act="yrClose">Done</button>`);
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
  return `<section class="glass card"><h3>${ico('note')} ${inc.length === 1 ? 'A note for you' : `${inc.length} notes for you`}</h3>${inc.map(h => h.locked ? `<div class="row" style="padding:7px 0">🔒<span class="grow">From ${esc(nameOf(h.owner))}<span class="dim tiny" style="display:block">Unlocks ${esc(h.label || unlockText(h.unlockAt))}</span></span></div>` : `<button type="button" class="row" style="width:100%;padding:7px 0;text-align:left" data-act="handoffOpen" data-arg="${esc(h.id)}">${ico('note')}<span class="grow"><b>From ${esc(nameOf(h.owner))}</b><span class="dim tiny" style="display:block">Tap to read</span></span>${ico('chev')}</button>`).join('')}</section>`;
}
ACT.handoffOpen = async el => { await loadData(['handoff', 'audio']).catch(() => {}); const h = D.handoff.find(x => x.id === el.dataset.arg); if (!h) return toast('That note isn’t here.'); if (h.locked) return toast(`It unlocks ${h.label || unlockText(h.unlockAt)}.`); SHEET_LIVE = null;
  if(h.letter)return LetterDesk.open(h,voicePlayer(h.voice));
  openSheet(`<div class="envelope" style="text-align:center;padding:10px 0"><p style="font-size:54px;margin:0">${ico('note')}</p><p class="dim small">From ${esc(nameOf(h.owner))}${h.label ? ` · ${esc(h.label)}` : ''}</p></div>${h.picture?`<img alt="Photo enclosed with the note" style="width:100%;border-radius:18px;max-height:50vh;object-fit:contain" src="${esc(h.picture)}">`:''}${voicePlayer(h.voice)}${h.body ? `<div class="glass card" style="white-space:pre-wrap;font-size:18px;line-height:1.5">${esc(h.body)}</div>` : ''}${h.owner === ME.id ? '' : `<button type="button" class="btn ghost" data-act="handoffNew">Write one back</button>`}`); };
function handoffForm() {
  if (!PARTNER) return '<h2>Note for later</h2><p class="dim">Your partner needs to join first.</p>';
  const now = Date.now(), ends = D.shift.filter(s => s.owner === PARTNER.id && WORKS.includes(s.status) && s.end).map(s => { return {at:Edition.instant(DWRest.base(s.date)+tmin(s.end)+(s.overnight?1440:0)),s}; }).filter(x => x.at > now && x.at < now + 14 * 864e5).sort((a, b) => a.at - b.at).slice(0, 6);
  const sent = D.handoff.filter(h => h.owner === ME.id).sort((a, b) => b.unlockAt - a.unlockAt).slice(0, 8);
  return `<h2>${ico('note')} A note for ${esc(PARTNER.name)}</h2><form data-act="handoffSave">${LetterDesk.compose()}
  <div class="field"><label for="hoB">Your note</label>${ta('hoB', '', 5)}</div>
  <label class="field">Enclose a photo<input id="hoPhoto" type="file" accept="image/*" data-act="notePicture"></label>
  <div id="hoPreview" class="small" role="status"></div>
  ${recorderHtml()}
  <p class="dim small">Scheduled times stay fixed once sealed. Conditional notes wait for the next matching action. Wake-up uses the saved sleep schedule.</p>
  <div class="field"><label>Unlocks</label><div class="list glass card" style="padding:2px 12px"><label class="li"><input type="radio" name="hoW" value="open" data-label="on the next app open">When they next open DayWeaver online</label>
    <label class="li"><input type="radio" name="hoW" value="rough" data-label="after a tough check-in">After their next rough or extra-love check-in</label>
    ${Edition.wakeChoices()}${ends.map((x, i) => `<label class="li" style="gap:10px"><input type="radio" name="hoW" value="${x.at}" data-label="when you get off ${esc(new Date(x.at).toLocaleString(undefined, { weekday: 'short', hour: 'numeric', minute: '2-digit' }))}" ${i === 0 ? 'checked' : ''}><span class="grow">When ${esc(PARTNER.name)} gets off<span class="dim tiny" style="display:block">${esc(unlockText(x.at))}</span></span></label>`).join('') || `<div class="li dim small">No upcoming shifts for ${esc(PARTNER.name)} — pick a time below.</div>`}
    <label class="li" style="gap:10px"><input type="radio" name="hoW" value="custom" ${ends.length ? '' : 'checked'}><span class="grow">At a time I pick</span></label></div>
    <input id="hoT" type="datetime-local" style="margin-top:8px" aria-label="Unlock time"></div>
  <label class="row" style="margin-bottom:12px"><input id="hoS" type="checkbox"><span class="small">Total surprise — don’t even tell ${esc(PARTNER.name)} a note is waiting</span></label>
  <button class="btn">Seal it</button></form>
  ${sent.length ? `<h3 style="font-size:16px;margin:16px 2px 6px">Sent</h3><div class="glass card list" style="padding:2px 12px">${sent.map(h => `<div class="li"><span class="grow small">${h.letter?'💌 Letter ':''}${h.picture?'📷 ':''}${h.voice ? '🎙️ ' : ''}${esc(h.body.slice(0, 50))}${h.body.length > 50 ? '…' : ''}<span class="dim tiny" style="display:block">${h.trigger?esc(h.label):h.unlockAt > Date.now() ? `🔒 Unlocks ${esc(h.label || unlockText(h.unlockAt))}` : '✓ Unlocked'}</span></span><button type="button" class="tag" data-act="handoffDelete" data-arg="${esc(h.id)}">Delete</button></div>`).join('')}</div>` : ''}
  <p class="dim tiny" style="margin-top:10px">The server keeps it sealed until then — ${esc(PARTNER.name)} can’t open it early.</p>`;
}
ACT.handoffNew = () => { SHEET_LIVE = null; recReset(); openSheet(handoffForm()); };
ACT.handoffSave = async (el, e) => {
  e.preventDefault(); const pick = document.querySelector('[name="hoW"]:checked'); let at, label = '';
  const trigger=['open','rough'].includes(pick?.value)?pick.value:'';
  if(trigger){if(REC.blob)return toast('Voice notes need a scheduled time');label=pick.dataset.label;at=Date.now()+60000}
  else if (!pick || pick.value === 'custom') { const v = $('#hoT').value; if (!v) return toast('Pick when it unlocks'); at = +new Date(v); label = new Date(at).toLocaleString(undefined, { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }); } else { at = Number(pick.value); label = pick.dataset.label; }
  if (!Number.isFinite(at)||at<=Date.now())return toast('Choose a future time');
  const picture=$('#hoPhoto').picture||'';
  if($('#hoPhoto').files.length&&!picture)return toast('Wait for the photo preview or remove the image.');
  const letter=LetterDesk.read();
  if (!letter?.lines.length && !picture && !$('#hoB').value.trim() && !REC.blob) return toast('Write a note or record one');
  let voice = ''; try { voice = await uploadVoice(at); } catch (x) { return toast(x.message); }
  const sealed=await save('handoff', { trigger,letter, picture, body: $('#hoB').value, unlockAt: at, label, tease: !$('#hoS').checked, voice });if(sealed) { toast(sealed.pending?'Waiting for connection. Delivery starts after sync.':'Sealed 💌'); openSheet(handoffForm()); }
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
  if (!mine && !theirs) return D.shift.some(x => x.owner === ME.id && x.date >= todayIso()) ? '' : `<section class="glass card row" style="gap:12px"><span style="font-size:26px">${ico('sparkles')}</span><span class="grow small">Add your days off (or import a schedule screenshot) to see a countdown to your next one.</span><button type="button" class="tag" data-act="importShots" aria-label="Add shifts from a screenshot">${Four.icon('camera')}</button></section>`;
  const big = mine ? (mine.n === 0 ? '<span class="head" style="font-size:30px">You’re off today 🎉</span>' : `<span class="head" style="font-size:44px;line-height:1">${mine.n}</span><span class="small" style="display:block">day${mine.n === 1 ? '' : 's'} until your ${mine.kind === 'vacation' ? 'vacation' : mine.kind === 'pto' ? 'PTO' : 'day off'} · ${esc(fmtDate(mine.d, { weekday: 'long' }))}</span>`) : '<span class="small dim">No day off confirmed in the next 4 weeks.</span>';
  const plan = both || mine;
  return `<section class="glass card" aria-labelledby="hOff"><h3 id="hOff">${ico('sparkles')} Next day off</h3><div style="margin:8px 0 4px">${big}</div>
  ${theirs ? `<p class="small" style="margin:6px 0 0">${esc(PARTNER.name)} is off ${esc(offWhen(theirs))}</p>` : ''}
  ${both ? `<p class="small" style="margin:4px 0 0;color:var(--accent);font-weight:700">${ico('heart')} You’re both off ${esc(offWhen(both))}</p>` : ''}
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
  return `<div id="recBox" class="glass card row" style="gap:10px;margin:0 0 12px">${REC.blob ? `<audio controls src="${REC.url}" style="flex:1;min-width:0;height:40px"></audio><button type="button" class="tag" data-act="recClear" aria-label="Delete this recording">✕</button>` : REC.mr ? `<span style="width:12px;height:12px;border-radius:50%;background:var(--bad)" aria-hidden="true"></span><span class="grow" id="recTime" role="timer">0:00</span><button type="button" class="btn" style="width:auto;padding:10px 16px" data-act="recStop">Stop</button>` : `<button type="button" class="btn ghost" data-act="recStart">${ico('mic')} Record a voice note</button><span class="dim tiny">Up to 2 minutes</span>`}</div>`;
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

ACT.pulseBack = () => sendPulse(true);
// a pulse arriving while DayWeaver is open
async function checkPulse() { try { const b = await loadInbox(); const p = b.items.find(i => i.cat === 'pulse' && !i.read && Date.now() - i.at < 60000); if(p?.act==='pulseRead'){
    if(Organize.get('lastPulse')===String(p.id))return;
    Organize.put('lastPulse',String(p.id));buzz();snack(p.title,()=>openFromInbox(p));const button=$('#snack button');if(button)button.textContent='Open';return;
  }
  if (p?.act==='receiveHug') return Living.received(p); if (p) { heartsBurst(); buzz(); snack(p.title, p.act === 'pulseBack' ? () => { api('inbox-act', { id: p.id }).catch(() => {}); sendPulse(true); } : null); const u = $('#snack button'); if (u) u.textContent = 'Send one back'; } } catch {} }

// ---------- Mood weather ----------
const MOODS = { sunny: 'Great day', partly: 'Okay', rainy: 'Rough day', stormy: 'Need extra love' };
const moodOf = uid => D.mood.filter(m => m.owner === uid && m.date === todayIso()).sort((a, b) => b.updated - a.updated)[0];
function moodPicker() {
  const m = moodOf(ME.id);
  return `<div class="row" style="gap:8px;margin-top:8px;flex-wrap:wrap"><span class="small dim" style="width:100%">${m ? 'Your day:' : 'How’s your day?'}</span>${Object.entries(MOODS).map(([k, n]) => `<button type="button" class="chip ${m && m.weather === k ? 'on' : ''}" data-act="moodSet" data-arg="${k}" aria-label="${n}" aria-pressed="${!!(m && m.weather === k)}">${Atlas.feeling(k)} <span class="small">${n}</span></button>`).join('')}</div>`;
}
async function saveMood(weather, note) {
  const m = moodOf(ME.id), item = { date: todayIso(), weather, note: note ?? (m ? m.note : '') }; if (m) Object.assign(item, { id: m.id, version: m.version });
  const r = await save('mood', item); if (r) { if(!r.pending&&['rainy','stormy'].includes(weather))await loadData(['handoff']).catch(()=>{});refresh(); toast(['rainy', 'stormy'].includes(weather) && PARTNER ? `${PARTNER.name} will know to go easy 💜` : 'Got it'); } return r;
}
ACT.moodSet = el => {
  const w = el.dataset.arg;
  if (!['rainy', 'stormy'].includes(w)) return saveMood(w, '');
  SHEET_LIVE = null;
  openSheet(`<h2>${Atlas.feeling(w)} ${MOODS[w]}</h2><p class="dim small" style="margin:-6px 0 12px">${PARTNER ? `${esc(PARTNER.name)} gets a gentle heads-up.` : ''} Add a few words if you want — or don’t.</p><form data-act="moodNote" data-arg="${w}"><input id="mdN" maxlength="80" placeholder="e.g. Long shift, need quiet" aria-label="A few words (optional)"><button class="btn" style="margin-top:10px">Share</button></form>`);
};
ACT.moodNote = async (el, e) => { e.preventDefault(); if (await saveMood(el.dataset.arg, $('#mdN').value)) closeSheet(); };
function careIdeas(p) {
  const t = todayIso(), out = [], late = shiftsOn(t, p.id).filter(s => WORKS.includes(s.status) && s.end && tmin(s.end) > new Date().getHours() * 60 + new Date().getMinutes());
  out.push(`<button type="button" class="btn ghost" data-act="pulse">${Four.icon('heart')} Send a Pulse</button>`);
  if (late.length) out.push(`<button type="button" class="btn ghost" data-act="handoffNew">${ico('note')} A note for when ${esc(p.name)} gets off at ${esc(tfmt(tmin(late[0].end)))}</button>`);
  const chores = openTasks(x => x.due && x.due <= t && ((x.assign === 'person' || x.assign === 'rotate') && x.who === p.id));
  for (const c of chores.slice(0, 3)) out.push(`<button type="button" class="btn ghost" data-act="moodTake" data-arg="${esc(c.id)}">${ico('clean')} I’ll do “${esc(c.title)}” today</button>`);
  const fav = restaurants().filter(i => (i.ratings || {})[p.id] === 'yes'), dinner = mealsOn(t).some(m => m.slot === 'dinner');
  if (fav.length) { const f = fav[Math.floor(Date.now() / 864e5) % fav.length]; out.push(`<button type="button" class="btn ghost" data-act="ideaOpen" data-arg="${esc(f.id)}">${Four.icon('sit')} Bring home ${esc(f.title)} (${esc(p.name)} loved it)</button>`); }
  else if (!dinner) out.push(`<button type="button" class="btn ghost" data-act="mealSlot" data-arg="${t}|dinner">${Four.icon('sit')} Take care of dinner tonight</button>`);
  return out.join('');
}
function moodCareCard() {
  if (!PARTNER) return ''; const m = moodOf(PARTNER.id); if (!m || !['rainy', 'stormy'].includes(m.weather)) return '';
  return `<section class="glass card" aria-labelledby="hCare" style="border-color:color-mix(in srgb,var(--accent) 45%,var(--line))"><h3 id="hCare">${Atlas.feeling(m.weather)} ${esc(PARTNER.name)}${m.weather === 'stormy' ? ' could use some gentleness today' : '’s having a rough day'}</h3>${m.note ? `<p class="small" style="margin:6px 0 0">“${esc(m.note)}”</p>` : ''}<div style="display:grid;gap:8px;margin-top:10px">${careIdeas(PARTNER)}</div></section>`;
}
ACT.moodCare = async () => { await loadData(['mood', 'task']).catch(() => {}); SHEET_LIVE = null; const c = moodCareCard(); openSheet(c ? c.replace('<section class="glass card"', '<section') : `<h2>All good</h2><p class="dim">${PARTNER ? esc(PARTNER.name) + '’s' : 'Their'} day looks better now.</p>`); };
ACT.moodTake = async el => { const t = D.task.find(x => x.id === el.dataset.arg); if (!t) return; if (await save('task', strip(t, { assign: 'me', who: ME.id }))) { toast(`You’ve got “${t.title}” 💪`); if ($('#sheet') && $('#sheet').classList.contains('open')) ACT.moodCare(); refresh(); } };

// ---------- What should we eat? (at home, or restaurant voting) ----------
const EAT_KINDS = { fast: ['🍔', 'Fast food'], sit: ['🍽️', 'Sit-down'], sweet: ['☕', 'Coffee & dessert'], bar: ['🍺', 'Bars & breweries'] };
const EATS = { eat: { kinds: ['fast', 'sit'], radius: 5, where: 'home', open: true }, duel: { kinds: ['fast', 'sit'], radius: 5, where: 'home', open: true }, do: { kinds: ['parks', 'museums', 'escape'], radius: 10, where: 'home', open: false } };
let EM = 'eat', EAT = EATS.eat;
const setMode = m => { EM = m === 'duel' || m === 'do' ? m : 'eat'; EAT = EATS[EM]; };
const modeOf = r => r && ['duel', 'roll', 'do'].includes(r.mode) ? r.mode : 'eat';
const eatRound = (m = EM) => D.eatround.find(r => modeOf(r) === m);
const EAT_TITLE = { eat: 'Where should we eat?', duel: '🍳 Eat at home', do: '🎟️ What should we do?' };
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
  return `<h2>${EAT_TITLE[EM]}</h2><p class="dim small" style="margin:-6px 0 12px">${duel ? `Cook at home or go out? Your recipes — ranked by what’s in the pantry — go up against real places nearby. The first card you both say yes to wins${PARTNER ? ` — ${esc(PARTNER.name)} can swipe now or later` : ''}.` : `Vote privately. Best Match gives you up to three finalists for a second vote. Quick Match stops at the first agreement.`}</p>
  ${duel?'':diningSetup()+Refine.chip('fourLists','My restaurants')+((ME.prefs.dining||[]).length?Refine.chip('diningHistory','My restaurant visits'):'')}
  ${duel && !D.recipe.length && !D.leftover.some(x => x.status === 'open') ? `<div class="glass card" style="border-color:var(--warn)"><p class="small" style="margin:0">Add a few recipes first — they’re the “cook at home” side.</p><button type="button" class="btn ghost" style="margin-top:8px" data-act="recipeNew">Add a recipe</button></div>` : ''}
  <div class="field"><label>${duel ? 'Going out means' : 'Kinds of places'}${duel ? '' : `<span id="eatAllKinds" aria-live="polite">${EAT.kinds.length ? '' : ' · All included'}</span>`}</label><div class="chips" style="flex-wrap:wrap;overflow:visible">${Object.entries(EAT_KINDS).map(([k, [em, n]]) => `<button type="button" class="chip ${EAT.kinds.includes(k) ? 'on' : ''}" data-act="eatKind" data-arg="${k}" aria-pressed="${EAT.kinds.includes(k)}">${Four.icon(k)} ${n}</button>`).join('')}</div></div>
  <div class="field"><label for="eatR">Within <b id="eatRv">${EAT.radius}</b> mile${EAT.radius === 1 ? '' : 's'}</label><input id="eatR" type="range" min="1" max="25" step="1" value="${EAT.radius}" data-act="eatRadius" style="width:100%;padding:0;accent-color:var(--accent)" aria-valuetext="${EAT.radius} miles"><div class="spread tiny dim"><span>1 mi</span><span>25 mi</span></div></div>
  <div class="field"><label>Around</label><div class="list glass card" style="padding:2px 12px">
    <label class="li" style="gap:10px"><input type="radio" name="eatW" value="home" ${EAT.where === 'home' ? 'checked' : ''} data-act="eatWhere"><span class="grow">Home${near ? ` · ${esc(near.label)}` : ''}<span class="dim tiny" style="display:block">${near ? 'Your home area' : 'Not set yet'}</span></span>${near ? '<button type="button" class="tag" data-act="eatHomeEdit">Change</button>' : ''}</label>
    <label class="li" style="gap:10px"><input type="radio" name="eatW" value="here" ${EAT.where === 'here' ? 'checked' : ''} data-act="eatWhere"><span class="grow">Where I am now<span class="dim tiny" style="display:block">Asks for your location this once, rounded to about half a mile, not saved</span></span></label>
    <label class="li" style="gap:10px"><input type="radio" name="eatW" value="else" ${EAT.where === 'else' ? 'checked' : ''} data-act="eatWhere"><span class="grow">Somewhere else<span class="dim tiny" style="display:block">Another town or ZIP — great for trips</span></span></label></div>
    <div id="eatHomeBox" ${EAT.where === 'home' && !near ? '' : 'hidden'}><form data-act="eatHomeSave" class="row" style="gap:8px;margin-top:8px"><input id="eatHq" maxlength="80" placeholder="Your town or ZIP" class="grow" aria-label="Home town or ZIP"><button class="btn" style="width:auto;padding:12px 16px">Save</button></form><p class="dim tiny" style="margin:4px 2px 0">Saved for both of you as a rough area (about half a mile), not your address.</p></div>
    <input id="eatElse" maxlength="80" placeholder="Town or ZIP (e.g. Norfolk, VA)" aria-label="Town or ZIP" style="margin-top:8px" ${EAT.where === 'else' ? '' : 'hidden'}></div>
  <label class="row" style="margin-bottom:12px"><input id="eatO" type="checkbox" ${EAT.open ? 'checked' : ''}><span class="small">Only places open now<span class="dim tiny" style="display:block">Places without listed hours still show, marked “hours unknown”</span></span></label>
  ${duel ? '' : roomField()}
  <button type="button" class="btn" data-act="eatGo" id="eatGo105">Start swiping</button>
  ${duel?'':'<div id="eatFallback" hidden><p class="small" role="status">Geoapify couldn’t load the full list. Retry above or use the backup.</p><button type="button" class="btn ghost" data-act="eatBackup">Use OpenStreetMap</button></div>'}
  <p class="dim tiny" style="margin-top:10px">Geoapify may receive the rounded search area and place categories. Your phone can also ask OpenStreetMap directly, which shares your IP address. Votes stay in DayWeaver.${duel ? ' Recipes and pantry stay in DayWeaver.' : ''}</p>`;
}
ACT.eatOpen = async el => { setMode(el && el.dataset && el.dataset.arg); SHEET_LIVE = null;
  const previous=eatRound(), account=ME,mode=EM;
  if(previous?.ballot){
    showEat();const here=SHEET_LIVE;
    if(navigator.onLine)loadData(['eatround']).then(()=>{if(ME===account&&here===SHEET_LIVE&&EM===mode&&!Four.keepVote())here()}).catch(()=>{});
    return;
  }
  if(mode==='eat'){
    openSheet(eatStartSheet());
    const button=$('#eatGo105');
    if(navigator.onLine)loadData(['eatround']).then(ok=>{
      if(ok&&button?.isConnected&&!button.disabled&&account===ME&&EM===mode&&eatRound()?.ballot)showEat();
    }).catch(()=>{});
    return;
  }
  await loadData(EM === 'duel' ? ['eatround', 'leftover', 'recipe'] : ['eatround']).catch(() => {}); if(account!==ME||mode!==EM)return;const r = eatRound(); if (r && (r.match || r.ballot || r.started > Date.now() - 12 * 3600000)) return showEat(); if (EM === 'duel') return ACT.eatHome(); openSheet(eatStartSheet()); };
// "What should we eat?": one question, two answers. At home swipes your recipes and leftovers together; eating out
// goes to restaurant voting. (This replaced Dinner duel; old links to it open this question.)
function eatAskSheet(){
  const live=mode=>{const r=eatRound(mode);return r&&!r.match&&r.started>Date.now()-12*3600000?r:null};
  const home=live('duel'),out=live('eat');
  const big=(act,arg,emoji,title,sub,extra='')=>`<button type="button" class="glass card row" style="width:100%;text-align:left;gap:14px;padding:18px" data-act="${act}"${arg?` data-arg="${arg}"`:''}><span style="font-size:34px" aria-hidden="true">${Four.icon(act==='eatHome'?'home':'sit')}</span><span class="grow"><b style="font-size:17px">${title}</b><span class="dim small" style="display:block">${sub}</span>${extra}</span>${ico('chev')}</button>`;
  const left=D.leftover.filter(x=>x.status==='open').length;
  return `<h2>What should we eat?</h2>
  <div style="display:grid;gap:12px;margin-top:6px">
  ${big('eatHome','','🍳','At home',home?'Pick up where you left off':D.recipe.length?`Swipe through your ${D.recipe.length} recipe${D.recipe.length===1?'':'s'}${left?` and ${left} leftover${left===1?'':'s'}`:''} together. First one you both like wins.`:'Add a few recipes and swipe through them together.')}
  ${big('eatOpen','','🍽️','Eating out',out?'Pick up the restaurant vote':'Vote on restaurants nearby. Best Match or Quick Match.')}
  <button type="button" class="chip" data-act="fourLists">${Four.icon('book')} My restaurants</button>
  </div>`;
}
// ---------- What should we do? Stay in (your at-home date ideas) or go out (places nearby), same private voting ----------
const DO_SPOTS = { parks: ['🌳', 'Parks & trails', 'outdoor'], beaches: ['🏖️', 'Beaches', 'outdoor'], museums: ['🖼️', 'Museums & zoos', 'daytrip'], markets: ['🛍️', 'Markets & antiques', 'market'], bowling: ['🎳', 'Bowling', 'entertainment'], arcades: ['🕹️', 'Arcades', 'entertainment'], minigolf: ['⛳', 'Mini golf', 'entertainment'], movies: ['🎬', 'Movies', 'entertainment'], themeparks: ['🎢', 'Theme & water parks', 'daytrip'], escape: ['🔐', 'Escape rooms', 'entertainment'], climbing: ['🧗', 'Climbing & trampolines', 'entertainment'], theater: ['🎭', 'Theaters & shows', 'entertainment'], views: ['🌅', 'Viewpoints & lighthouses', 'outdoor'] };
let DO_WHERE = 'out';
// "Read the room": the server shapes the vote from today's energy check-ins, rain in the next few hours and sunset
let ROOM_ON = true;
const roomField = () => `<label class="row" style="margin-bottom:12px"><input id="roomOn" type="checkbox" ${ROOM_ON ? 'checked' : ''} data-act="roomOn"><span class="small">Read the room<span class="dim tiny" style="display:block">Uses today’s energy check-ins, the forecast and sunset to shape this vote</span></span></label>`;
ACT.roomOn = el => { ROOM_ON = !!el.checked; };
const roomNotes = r => r?.room?.notes?.length ? `<div class="glass card small" role="note" style="padding:10px 14px;margin-bottom:10px"><b>Reading the room</b>${r.room.notes.map(n => `<span class="dim" style="display:block">${esc(n)}</span>`).join('')}</div>` : '';
const lowToday = () => people().some(p => [1, 2].includes(D.energy.filter(e => e.owner === p.id && e.date === todayIso()).sort((a, b) => b.updated - a.updated)[0]?.level));
// Old favorites: ideas one of you hearted or would go back to (none said no), and past date night winners
const favIdeas = () => { const won = new Set((ME.prefs?.doHistory || []).map(h => h?.match?.[0]).filter(k => typeof k === 'string' && k.startsWith('idea:')).map(k => k.slice(5))); return D.dateidea.filter(i => { const r = Object.values(i.ratings || {}); return !r.includes('no') && ((i.favs || []).length || r.includes('yes') || won.has(i.id)); }); };
const goBack = () => (ME.prefs?.dining || []).filter(v => v.again === 'yes');
const homeIdeas = () => D.dateidea.filter(i => i.category === 'home');
function doAskSheet() {
  const r = eatRound('do'), live = r && !r.match && r.started > Date.now() - 12 * 3600000 ? r : null;
  const big = (act, emoji, title, sub) => `<button type="button" class="glass card row" style="width:100%;text-align:left;gap:14px;padding:18px" data-act="${act}"><span style="font-size:34px" aria-hidden="true">${Four.icon(act==='doIn'?'home':act==='doFav'?'heart':'views')}</span><span class="grow"><b style="font-size:17px">${title}</b><span class="dim small" style="display:block">${sub}</span></span>${ico('chev')}</button>`;
  const n = homeIdeas().length;
  return `<h2>What should we do?</h2>${live ? `<button type="button" class="glass card row" style="width:100%;text-align:left;gap:12px;border-color:var(--accent)" data-act="doOpen">${Four.icon('theater')}<span class="grow"><b>Pick up the current vote</b><span class="dim small" style="display:block">${live.where === 'in' ? 'Staying in' : live.where === 'fav' ? 'Old favorites' : 'Going out'} · ${live.deck.length} options</span></span>${ico('chev')}</button>` : ''}
  <div style="display:grid;gap:12px;margin-top:6px">
  ${big('doIn', '🏠', 'Stay in', n ? `Vote on your ${n} date idea${n === 1 ? '' : 's'} for staying in.` : 'Save a few ideas for staying in, then vote on them together.')}
  ${big('doOut', '🌆', 'Go out', 'Vote on real places nearby: parks, escape rooms, museums, shows and more.')}
  ${big('doFav', '💛', 'Old favorites', favIdeas().length || goBack().length ? 'Pick one of the things you already know you love.' : 'Heart a few date ideas or rate a visit, and they’ll show up here.')}
  </div>${lowToday() ? '<p class="dim small" style="margin-top:12px">Low energy today, so staying in or an old favorite might suit tonight.</p>' : ''}`;
}
function doStartSheet() {
  const out = DO_WHERE === 'out', near = homeNear();
  const choice = (id, label, items) => `<div class="field"><label for="${id}">${label}</label><select id="${id}">${items.map(([v, t]) => `<option value="${v}">${t}</option>`).join('')}</select></div>`;
  const fav = DO_WHERE === 'fav';
  return `<h2>${Four.icon(out?'views':fav?'heart':'home')} ${out?'Go out':fav?'Old favorites':'Stay in'}</h2><p class="dim small" style="margin:-6px 0 12px">Vote privately. Best Match gives you up to three finalists for a second vote. Quick Match stops at the first thing you both like.${out ? '' : fav ? ' Date ideas either of you hearted or would go back to (if nobody said no), plus past date night winners.' : ' Your ideas are ordered by what Weaver has learned you enjoy.'}</p>
  <section class="glass card" style="padding:14px">${choice('doMode', 'How to decide', [['best', 'Best Match · vote on finalists'], ['quick', 'Quick Match · first agreement']])}${capField()}</section>
  ${fav && goBack().length ? `<label class="row" style="margin-bottom:12px"><input id="doVisits" type="checkbox" checked><span class="small">Add restaurants I said I’d go back to (${goBack().length})<span class="dim tiny" style="display:block">They join the vote by name. Your ratings and notes stay private.</span></span></label>` : ''}
  ${roomField()}
  ${out ? `<div class="field"><label>Kinds of places</label><div class="chips">${Object.entries(DO_SPOTS).map(([k, [em, n]]) => `<button type="button" class="chip ${EAT.kinds.includes(k) ? 'on' : ''}" data-act="doKind" data-arg="${k}" aria-pressed="${EAT.kinds.includes(k)}">${Four.icon(k)} ${esc(n)}</button>`).join('')}</div></div>
  <div class="field"><label for="doR">Within <b id="doRv">${EAT.radius}</b> miles</label><input id="doR" type="range" min="1" max="25" step="1" value="${EAT.radius}" data-act="doRadius" style="width:100%;padding:0;accent-color:var(--accent)"></div>
  <div class="field"><label for="doW">Around</label><select id="doW"><option value="home" ${EAT.where === 'home' ? 'selected' : ''}>Home${near ? ' · ' + esc(near.label) : ' (not set yet)'}</option><option value="here" ${EAT.where === 'here' ? 'selected' : ''}>Where I am now (rounded, not saved)</option></select></div>` : ''}
  <button type="button" class="btn" data-act="doGo">${out ? '🔎 Find places and start' : 'Start the vote'}</button>
  ${out ? '<p class="dim tiny" style="margin-top:10px">Geoapify receives only the rounded search area and the kinds of places. Places © OpenStreetMap contributors · Powered by <a href="https://www.geoapify.com/" target="_blank" rel="noopener">Geoapify</a></p>' : ''}`;
}
function doReason(p) {
  const t = DWTastes.learn(), r = DWTastes.score(p, 'spot', t);
  if (r.excluded || r.avoid) return 'Matches a preference you avoid';
  const room = p.room === 'sunset' ? 'Catch the sunset' : p.room === 'close' ? 'Close by, for an easy night' : '';
  let fav = '';
  if (p.fav?.visit) fav = goBack().some(v => v.name.toLowerCase() === p.name.toLowerCase()) ? 'You said you’d go back' : 'A restaurant you’ve been to';
  else if (p.fav) {
    const i = D.dateidea.find(x => x.id === p.ideaId), yes = Object.values(i?.ratings || {}).filter(v => v === 'yes').length;
    fav = p.fav.won ? (p.fav.won > 1 ? `Won ${p.fav.won} date night votes` : 'Won a past date night vote') : yes > 1 ? 'You’d both go back' : yes ? 'One of you would go back' : (i?.favs || []).length > 1 ? 'You both love it' : 'One of your favorites';
  }
  // Weaver's own reason already explains ratings (“Because Sam said they’d go back”), so the favorite line only fills in
  return [room, p.fav?.won || !r.why ? fav : '', r.why ? 'Because ' + r.why : ''].filter(Boolean).join(' · ');
}
function doView(r) {
  const a = r.ballot, winner = r.deck.find(p => p.id === r.match), out = r.where === 'out' || !r.where;
  const credit = out ? '<p class="dim tiny">Places © OpenStreetMap contributors · Powered by <a href="https://www.geoapify.com/" target="_blank" rel="noopener">Geoapify</a></p>' : '';
  if (winner) return `<h2>${out ? 'Tonight we’re going to…' : r.where === 'fav' ? 'Tonight’s favorite…' : 'Tonight we’re staying in with…'}</h2><p class="dim small">${esc(a.reason)}</p><div class="glass card">${DWBallot.info(winner, doReason(winner))}</div>
  <div class="btns"><button type="button" class="btn" data-act="doPlan" data-arg="${esc(r.id)}">Plan it</button><button type="button" class="btn ghost" data-act="doAsk">New vote</button></div>${credit}`;
  
  return roomNotes(r) + Four.progress(r)+ DWBallot.render(a, r.deck, Four.mine(r), doReason, '') +
  `<details class="eat-more"><summary>More options</summary><div class="chips" style="flex-wrap:wrap;margin-top:10px">${Refine.chip('eatRefresh', 'Refresh')}${Refine.chip('eatRestart', 'Start over')}${Refine.chip('eatEnd', 'End round')}</div></details>${credit}`;
}
ACT.doAsk = () => { setMode('do'); Four.immediate(['eatround','dateidea'],doAskSheet); };
ACT.doOpen = async () => { setMode('do'); SHEET_LIVE = null; await loadData(['eatround']).catch(() => {}); const r = eatRound('do'); if (r && (r.match || r.started > Date.now() - 12 * 3600000)) return showEat(); ACT.doAsk(); };
ACT.doIn = () => {
  setMode('do'); DO_WHERE = 'in'; SHEET_LIVE = null;
  if (!homeIdeas().length) return openSheet(`<h2>${Four.icon('home')} Stay in</h2><div class="glass card"><p class="small" style="margin:0 0 12px">You don’t have any date ideas for staying in yet. Add a few, like a movie marathon, a cooking night or a game night, and you can vote on them together.</p><div class="btns"><button type="button" class="btn" data-act="ideaNew" data-arg="home">Add an idea</button><button type="button" class="btn ghost" data-act="doAsk">‹ Back</button></div></div>`);
  openSheet(doStartSheet());
};
ACT.doOut = () => { setMode('do'); DO_WHERE = 'out'; SHEET_LIVE = null; openSheet(doStartSheet()); };
ACT.doFav = () => {
  setMode('do'); DO_WHERE = 'fav'; SHEET_LIVE = null;
  if (favIdeas().length + goBack().length < 2) return openSheet(`<h2>${ico('heart')} Old favorites</h2><div class="glass card"><p class="small" style="margin:0 0 12px">You need at least two favorites first. Heart a date idea, mark one you’d go back to, or rate a restaurant visit, and it shows up here. Date night winners count too.</p><div class="btns"><button type="button" class="btn" data-act="openDates">Date ideas</button><button type="button" class="btn ghost" data-act="doAsk">‹ Back</button></div></div>`);
  openSheet(doStartSheet());
};
ACT.doKind = el => { const k = el.dataset.arg; EAT.kinds = EAT.kinds.includes(k) ? EAT.kinds.filter(x => x !== k) : [...EAT.kinds, k]; el.classList.toggle('on', EAT.kinds.includes(k)); el.setAttribute('aria-pressed', String(EAT.kinds.includes(k))); };
ACT.doRadius = el => { EAT.radius = Number(el.value); $('#doRv').textContent = EAT.radius; };
ACT.doGo = async el => {
  if (el.disabled) return;
  await capFlush();
  try { const m = await api('me'); if (m?.me?.id === ME.id) ME.prefs = m.me.prefs; } catch {}  // picks up votes saved from your last finished vote
  const out = DO_WHERE === 'out', body = { mode: 'do', go: DO_WHERE, ballot: { mode: $('#doMode').value }, lean: DWTastes.lean(DO_WHERE), room: ROOM_ON };
  if (DO_WHERE === 'fav') body.visits = !!$('#doVisits')?.checked;
  if (out) {
    if (!EAT.kinds.length) return toast('Pick at least one kind of place');
    EAT.where = $('#doW').value; Object.assign(body, { kinds: EAT.kinds, radius: EAT.radius });
    if (EAT.where === 'here') { try { Object.assign(body, await here()); } catch (x) { return toast(x.message); } }
    else if (!homeNear()) return toast('Set your home area first (Settings → Household)');
  }
  const owner = ME; el.disabled = true; el.textContent = out ? 'Finding places…' : 'Starting…';
  try { await api('eat-start', body); if (owner !== ME) return; await loadData(['eatround']); showEat(); }
  catch (x) { if (owner === ME) { toast(x.message); el.disabled = false; el.textContent = out ? '🔎 Find places and start' : 'Start the vote'; } }
};
// "Plan it": an idea for staying in opens as itself; a place is saved to your date ideas first, then opens to plan.
ACT.doPlan = async el => {
  const r = eatRound('do'), w = r && r.id === el.dataset.arg && r.deck.find(p => p.id === r.match); if (!w) return;
  if (w.ideaId) return ACT.ideaOpen({ dataset: { arg: w.ideaId } });
  let idea = D.dateidea.find(i => i.title.toLowerCase() === w.name.toLowerCase());
  if (!idea) {
    const cat = w.cat || DO_SPOTS[w.spot]?.[2] || 'outdoor';
    const saved = await save('dateidea', { title: w.name, category: cat, cost: w.cost || '', setting: ['parks', 'beaches', 'views', 'themeparks'].includes(w.spot) ? 'outdoor' : 'indoor', spot: true, description: w.about || '', website: /^https:/.test(w.web || '') ? w.web : '', place: { addr: w.addr, web: w.web, lat: w.lat, lon: w.lon } });
    if (!saved) return;
    await loadData(['dateidea']).catch(() => {});
    idea = D.dateidea.find(i => i.title.toLowerCase() === w.name.toLowerCase());
  }
  if (idea) ACT.ideaOpen({ dataset: { arg: idea.id } });
};
ACT.eatAsk = () => Four.immediate(['eatround','recipe','leftover'],eatAskSheet);
ACT.duelOpen = () => ACT.eatAsk();
ACT.eatHome = async () => {
  SHEET_LIVE = null; setMode('duel');
  const r = eatRound('duel');
  if (r && (r.match || r.started > Date.now() - 12 * 3600000)) return showEat();
  if (!D.recipe.length && !D.leftover.some(x => x.status === 'open')) return openSheet(`<h2>${Four.icon('sit')} Eat at home</h2><div class="glass card"><p class="small" style="margin:0 0 12px">You don’t have any recipes yet. Add a few, by pasting a link, snapping a photo or typing one in, and you can swipe through them together.</p><div class="btns"><button type="button" class="btn" data-act="recipeNew">Add a recipe</button><button type="button" class="btn ghost" data-act="openRecipes">Recipes</button><button type="button" class="btn ghost" data-act="eatAsk">‹ Back</button></div></div>`);
  const owner = ME;
  try { const res = await api('eat-start', { mode: 'duel', home: true }); if (owner !== ME) return; await loadData(['eatround']); showEat(); }
  catch (x) { if (owner === ME) toast(x.message); }
};
ACT.eatNew = () => { SHEET_LIVE = null; if (EM === 'duel') return ACT.eatAsk(); if (EM === 'do') return ACT.doAsk(); openSheet(eatStartSheet()); };
// end the round for both of you (a new one also ends the old one); "Start over" ends it and opens the settings
async function endRound() { const r = eatRound(); if (!r) return true; if (!confirm(`End this round${PARTNER ? ` for you and ${PARTNER.name}` : ''}? Nobody’s swipes are kept.`)) return false; try { await api('eat-end', { id: r.id }); D.eatround = D.eatround.filter(x => x.id !== r.id); refresh(); return true; } catch (x) { toast(x.message); return false; } }
ACT.eatEnd = async () => { if (await endRound()) { SHEET_LIVE = null; closeSheet(); toast('Round ended'); } };
ACT.eatRestart = async () => { if (EM === 'duel') { if (await endRound()) ACT.eatHome(); return; } if (EM === 'do') { if (await endRound()) ACT.doAsk(); return; } if (await endRound()) { SHEET_LIVE = null; openSheet(eatStartSheet()); } };
ACT.eatKind = el => { const k = el.dataset.arg; EAT.kinds = EAT.kinds.includes(k) ? EAT.kinds.filter(x => x !== k) : [...EAT.kinds, k]; el.classList.toggle('on'); el.setAttribute('aria-pressed', EAT.kinds.includes(k));
  const hint = $('#eatAllKinds');
  if (hint) hint.textContent = EAT.kinds.length ? '' : ' · All included';
};
ACT.eatRadius = el => { EAT.radius = Number(el.value); $('#eatRv').textContent = EAT.radius; el.setAttribute('aria-valuetext', `${EAT.radius} miles`); el.closest('.field').querySelector('label').lastChild.textContent = ` mile${EAT.radius === 1 ? '' : 's'}`; };
ACT.eatWhere = el => { EAT.where = el.value; $('#eatElse').hidden = EAT.where !== 'else'; $('#eatHomeBox').hidden = !(EAT.where === 'home' && !homeNear()); if (EAT.where === 'else') $('#eatElse').focus(); };
ACT.eatHomeEdit = e => { $('#eatHomeBox').hidden = false; $('#eatHq').focus(); };
ACT.eatHomeSave = async (el, e) => { e.preventDefault(); try { const r = await api('eat-home', { q: $('#eatHq').value }); HH = { ...HH, near: JSON.stringify(r.near) }; syncSky(); toast(`Home area: ${r.near.label}`); openSheet(eatStartSheet()); } catch (x) { toast(x.message); } };
const here = () => new Promise((res, rej) => { if (!navigator.geolocation) return rej(new Error('This phone can’t share its location.')); navigator.geolocation.getCurrentPosition(p => res({ lat: Math.round(p.coords.latitude * 100) / 100, lon: Math.round(p.coords.longitude * 100) / 100 }), () => rej(new Error('Location wasn’t allowed. Use your home area or type a town instead.')), { enableHighAccuracy: false, maximumAge: 600000, timeout: 6000 }); });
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
// tab-separated rows -> [type, id, lat, lon, name, amenity, shop, craft, cuisine, hours], all results inside the distance
function osmRows(text, center, radius) {
  const rows = [];
  for (const line of text.split('\n')) { const c = line.split('\t'); if (c.length < 10 || !/^(node|way|relation)$/.test(c[0]) || !c[2] || !c[3] || !c[4]) continue; const lat = Number(c[2]), lon = Number(c[3]); const d = milesApart(center, { lat, lon }); if (d > radius * 1.05) continue; rows.push([d, [c[0], c[1], lat, lon, ...c.slice(4, 28).map((x, i) => (x || '').slice(0, i === 18 ? 160 : i >= 13 && i <= 15 ? 200 : 80))]]); }
  return rows.sort((a, b) => a[0] - b[0]).map(r => r[1]);
}
ACT.eatBackup = () => beginDining($('#eatGo105'),true);
ACT.eatGo = el => beginDining(el,false);
async function beginDining(el,backup) {
  if(!el || el.disabled)return;
  await capFlush();  // a limit changed a moment ago is saved before the round starts
  const fallback=$('#eatFallback');
  if(fallback)fallback.hidden=true;
  EAT.open = $('#eatO').checked; if (EM === 'duel' && !EAT.kinds.length) return toast('Pick at least one kind of place');
  if (EM === 'duel' && !D.recipe.length && !D.leftover.some(x => x.status === 'open')) return toast('Add a few recipes first');
  const body = { mode: EM, kinds: EAT.kinds.length ? EAT.kinds : Object.keys(EAT_KINDS), radius: EAT.radius, openNow: EAT.open }, where = {};
  if(EM==='eat'){
    body.allPlaces=true;body.ballot=diningOptions();body.room=ROOM_ON;
    if(el.dataset.expand){
      const active=eatRound();if(!active||active.id!==el.dataset.expand)return toast('Reopen this round.');
      body.expand=active.id;body.ballot=active.filters;body.kinds=active.kinds;body.openNow=active.openNow;
    }
    if(body.ballot.filter==='late')body.openNow=false;
    if(body.ballot.mode==='quick'&&body.ballot.rule==='ranked')return toast('Choose Best Match for a ranked final.');
  }
  const label = t => { el.textContent = t; };
  const owner=ME;
  const displayRound=async res=>{
    if(owner!==ME)return;
    if(res.round){
      D.eatround=D.eatround.filter(x=>modeOf(x)!=='eat'||x.id===res.id);
      acceptDining(res.round);
    }else await loadData(['eatround']);
    if(el.isConnected&&$('#sheet.on'))showEat();
  };
  const launch=async data=>{
    if(owner===ME)await displayRound(await api('eat-start',data));
  };
  try {
    if (EAT.where === 'here') Object.assign(where, await here());
    else if (EAT.where === 'else') { const w = $('#eatElse').value.trim(); if (!w) return toast('Type a town or ZIP'); where.where = w; }
    else if (!homeNear()) { $('#eatHomeBox').hidden = false; return toast('Set your home area first'); }
    el.disabled = true; label(body.ballot&&!backup?'Checking Geoapify…':'Finding nearby places…');
    if(owner!==ME)return;
    const area = await api('eat-area', { ...where, ...body, geoFirst:!!body.ballot, progressive:true, backup });
    if(owner!==ME)return;
    if (area.unavailable) {
      el.disabled=false;
      label('Retry Geoapify');
      if(fallback)fallback.hidden=false;
      return;
    }
    if(area.id)return await displayRound(area);
    if (area.cached) { label('Shuffling the deck…'); return await launch({ ...body, center: area.center, cached: true }); }
    label(area.osmDown?'Using the backup place finder…':'Checking OpenStreetMap…');
    let osm = null, why = '';
    if (area.osmDown) why = 'skipped: down in the last 15 minutes';
    else try { osm = await osmFromPhone(area.query, area.servers,{stagger:1800,deadline:6500}); }
    catch (e) {
      why = e.why || e.message;
    }
    if (osm) {
      label('Shuffling the deck…');
      const places=osmRows(osm.text,area.center,EAT.radius);
      if(body.ballot && JSON.stringify(places).length>1950000)throw Error('This area is too large to load. Try a smaller radius.');
      if(!body.ballot)while(places.length&&JSON.stringify(places).length>112000)places.splice(-10);
      await launch({ ...body, center: area.center, places, from: osm.host, ms: osm.ms });
    }
    else { label('Using the backup place finder…'); await launch({ ...body, center: area.center, finder: true, why: area.osmDown ? '' : why.slice(0, 600) }); }
  } catch (x) { toast(x.message); el.disabled = false; el.textContent = el.dataset.expand?'Add places and keep votes':'Start swiping'; }
};
// the top of a card: the place's own photo when OpenStreetMap links one, else an illustrated band in its kind's colors
const HERO = { fast: ['#F2994A', '#EB5757'], sit: ['#6C5CE7', '#A29BFE'], sweet: ['#B07A57', '#E6C29A'], bar: ['#D4A017', '#8E5B1A'], mine: ['#9B51E0', '#F06292'], cook: ['#27AE60', '#6FCF97'], leftover: ['#E67E22', '#F2C94C'] };
// a photo of the place if OpenStreetMap links one, else the chain's logo on white, else an emoji for the food
const cardHero = p => { const [a, b] = HERO[p.kind] || HERO.sit; return `<div aria-hidden="true" style="position:absolute;left:0;right:0;top:0;height:150px;background:linear-gradient(135deg,${a},${b});display:grid;place-items:center;font-size:64px">${cardEmoji(p)}${p.img ? `<img src="${esc(p.img)}" alt="" loading="lazy" referrerpolicy="no-referrer" data-hero="1" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover">` : p.logo ? `<span data-hero="1" style="position:absolute;inset:0;background:#fff;display:grid;place-items:center"><img src="${esc(p.logo)}" alt="" loading="lazy" referrerpolicy="no-referrer" data-hero="1" style="max-width:62%;max-height:96px;object-fit:contain"></span>` : ''}</div>`; };
const cardMore = p => {
  const bits = [];
  if (p.addr) bits.push(`<p class="small" style="margin:6px 0 0">${ico('map')} ${esc(p.addr)}</p>`);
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
  const gs = r.ballot?.anonymous?[]:r.guests || [];
  return `<div class="glass card" style="padding:12px 14px;margin:0 0 12px"><div class="row" style="gap:10px"><span style="font-size:22px" aria-hidden="true">${ico('users')}</span><span class="grow"><b class="small">${gs.length ? `With ${esc(gs.map(g => `${g.name} (${g.n})`).join(', '))}` : 'Eating with friends?'}</b><span class="dim tiny" style="display:block">${r.guestLink ? `Link works until ${esc(new Date(r.guestExp).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }))} · they only see these places` : 'Send a link — they swipe without an account and only see this round'}</span></span></div>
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
  if (m.kind === 'leftover') return `<div style="text-align:center;padding:16px 0 6px"><p style="font-size:54px;margin:0">${ico('flame')}</p>${top}<p class="head" style="font-size:30px;margin:4px 0">Leftover ${esc(m.name)}</p><p class="dim">Already made — just heat it up</p></div>
    <div style="display:grid;gap:10px;margin-top:8px"><button type="button" class="btn" data-act="leftEat" data-arg="${esc(m.leftoverId)}">We’re eating it tonight</button><button type="button" class="btn ghost" data-act="eatNew">New round</button></div>`;
  if (m.kind === 'cook') {
    const planned = mealsOn(todayIso()).some(x => x.slot === 'dinner' && x.recipeId === m.recipeId);
    return `<div style="text-align:center;padding:16px 0 6px"><p style="font-size:54px;margin:0">${ico('utensils')}</p>${top}<p class="head" style="font-size:30px;margin:4px 0">Cooking ${esc(m.name)}</p><p class="dim">${esc(cardMeta(m))}</p><p class="small">${cardLine(m)}</p></div>
    <div style="display:grid;gap:10px;margin-top:8px">${planned ? '<p class="small" style="text-align:center;margin:0">✓ It’s tonight’s dinner</p>' : `<button type="button" class="btn" data-act="duelPlan" data-arg="${esc(m.recipeId)}">Make it tonight’s dinner</button>`}${m.missing && m.missing.length ? `<button type="button" class="btn ghost" data-act="duelGroceries">${ico('cart')} Add ${m.missing.length} missing to groceries</button>` : ''}<button type="button" class="btn ghost" data-act="recipeOpen" data-arg="${esc(m.recipeId)}">Open recipe</button><button type="button" class="btn ghost" data-act="leftNew" data-arg="${esc(m.name)}|${esc(m.recipeId)}">${ico('takeout')} Made extra? Save leftovers</button><button type="button" class="btn ghost" data-act="eatNew">New round</button></div>`;
  }
  return `<div style="text-align:center;padding:16px 0 6px"><p style="font-size:54px;margin:0">${best ? '🏆' : '🎉'}</p>${top}<p class="head" style="font-size:30px;margin:4px 0">${esc(m.name)}</p><p class="dim">${esc([m.cuisine, m.dist != null ? `${m.dist} mi` : ''].filter(Boolean).join(' · '))}</p>${m.addr ? `<p class="small" style="margin:4px 0">${ico('map')} ${esc(m.addr)}</p>` : ''}${m.web ? `<p class="small" style="margin:4px 0"><a href="${esc(m.web)}" target="_blank" rel="noopener noreferrer">🌐 Website</a></p>` : ''}</div>
    <a class="btn" href="${esc(placeUrl(m))}" target="_blank" rel="noopener noreferrer" style="text-decoration:none">📍 Directions</a>
    <div class="btns">${saved || m.kind === 'mine' ? '' : `<button type="button" class="btn ghost" data-act="eatSave" data-arg="${esc(m.name)}">${ico('heart')} Save to our restaurants</button>`}<button type="button" class="btn ghost" data-act="eatNew">New round</button></div>`;
}
function eatSheet() {
  const r = eatRound(); if (!r) return eatStartSheet(); if(r.ballot)return diningView(r);
  const mine = (r.swipes || {})[ME.id] || {}, done = Object.keys(mine).length, theirs = PARTNER ? ((r.others || {})[PARTNER.id] || 0) : 0, p = r.deck.find(d => !mine[d.id]);
  if (r.match) return matchSheet(r, r.deck.find(d => d.id === r.match));
  if (r.best) { const b = r.deck.find(d => d.id === r.best.id); if (b) return matchSheet(r, b, r.best); }
  const gs = r.guests || [], others = eatOthers(r);
  const head = `<div class="spread"><h2 style="margin:0">${EAT_TITLE[modeOf(r)]}</h2><span class="dim small">${done}/${r.deck.length}</span></div><p class="dim tiny" style="margin:4px 2px 8px">${r.home ? 'Your recipes and leftovers' : `${esc(r.center.label)} · within ${r.radius} mi`}${PARTNER ? ` · ${esc(PARTNER.name)} has swiped ${theirs}` : ''}</p>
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
ACT.diningHistory=()=>{
 SHEET_LIVE=null;
 const entries=ME.prefs.dining||[];
 openSheet(`<h2>My restaurant visits</h2>${entries.length?entries.map(v=>`<section class="glass card" style="overflow-wrap:anywhere"><b>${esc(v.name)}</b><p class="small">${esc(new Date(v.at).toLocaleDateString())} · Food ${v.food}/5 · Value ${v.value}/5</p><p class="small">Return? ${esc(v.again)}${v.order?' · '+esc(v.order):''}</p>${v.photo&&havePhoto(v.photo)?thumb(v.photo,88):''}<p class="small">${esc([v.favorite&&'Favorite · '+v.favorite,v.service&&'Service '+v.service+'/5',v.spent].filter(Boolean).join(' · '))}</p>${Refine.chip('diningForget','Forget visit',v.round)}</section>`).join(''):'<p>Rate a winning restaurant after you visit.</p>'}${Refine.chip('eatOpen','Back to restaurant voting')}`);
};
ACT.diningForget=async el=>{
 if(!confirm('Remove this visit and its rating from your profile?'))return;
 const owner=ME;
 try{const r=await api('profile',{forgetDining:el.dataset.arg});if(owner===ME){ME.prefs=r.prefs;saveSnap();ACT.diningHistory()}}catch(e){toast(e.message)}
};
// The round-size limit is shared: either of you can change it, both see it, and the server applies the saved value.
function capNote(c){
 const who=!c.by?'':c.by===ME.id?'you':(PARTNER&&c.by===PARTNER.id?PARTNER.name:'');
 return who?'Shared with '+(PARTNER?esc(PARTNER.name):'your partner')+' · last set by '+esc(who):'Shared with '+(PARTNER?esc(PARTNER.name):'your partner')+' · change it any time';
}
function capField(){
 const c=HH?.roundCap||{n:30};
 return `<div class="field"><label for="eatCap">Up to <b id="eatCapV">${c.n}</b> places a round</label><input id="eatCap" type="range" min="10" max="500" step="10" value="${c.n}" data-act="eatCap" style="width:100%;padding:0;accent-color:var(--accent)" aria-valuetext="${c.n} places"><p class="dim tiny" id="eatCapNote" style="margin:4px 2px 0">${capNote(c)}. Used for activity votes. Saved places and favorites go in first, then the nearest, mixing kinds.</p></div>`;
}
let capTimer=0,capSave=null;
async function capFlush(){if(capTimer){clearTimeout(capTimer);capTimer=0;await capSave?.()}}
ACT.eatCap=el=>{
 const n=Number(el.value);$('#eatCapV').textContent=n;el.setAttribute('aria-valuetext',n+' places');
 clearTimeout(capTimer);capSave=async()=>{
   capTimer=0;const owner=ME;
   try{const r=await api('household',{roundCap:n});if(owner!==ME)return;HH=r.household;saveSnap();const note=$('#eatCapNote');if(note)note.innerHTML=capNote(HH.roundCap)+'. Used for restaurant and date night votes. Saved places and favorites go in first, then the nearest, mixing kinds.'}
   catch(x){toast(x.message)}
 };capTimer=setTimeout(capSave,700);
};
function diningSetup(){
 const choice=(id,label,items)=>`<div class="field"><label for="${id}">${label}</label><select id="${id}">${items.map(([v,t])=>`<option value="${v}">${t}</option>`).join('')}</select></div>`;
 const toggle=(id,label)=>`<label class="row small" style="min-height:42px"><input id="${id}" type="checkbox">${label}</label>`;
 return `<section class="glass card" style="padding:14px">
 ${choice('eatMode','How to decide',[['best','Best Match · vote on finalists'],['quick','Quick Match · first agreement']])}
 <p class="small dim">Includes all matching locations in your radius.</p>
 <details><summary>Travel & preferences</summary>
 ${choice('eatDrive','Max estimated drive',[['0','Any drive'],...[10,15,20,30,45].map(n=>[n,n+' minutes'])])}
 ${toggle('eatChains','Hide tagged chains')}${toggle('eatRecent','Skip my visits from the past 30 days')}
 <p class="dim tiny">Drive times use 3 min per straight-line mile. Check Directions for a route. Prices and opening hours may be incomplete.</p></details>
 <details style="margin-top:14px"><summary>Group rules & timer</summary>
 ${choice('eatRule','Voting rule',[['all','Everyone · a pass rules it out'],['majority','Majority · more than half say yes'],['ranked','Ranked · order the finalists']])}
 ${choice('eatTimer','Voting deadline',[['0','No deadline'],...[5,15,30,60].map(n=>[n,n+' minutes'])])}
 ${toggle('eatAnon','Anonymous progress · hide names and individual counts')}
 <p class="dim tiny">Best Match requires at least one yes or love and no passes unless majority is selected. Ranked requires Best Match. When time runs out, the host can count submitted votes or add time.</p></details></section>`;
}
function diningOptions(){
 return {mode:$('#eatMode').value,rule:$('#eatRule').value,minutes:+$('#eatTimer').value,drive:+$('#eatDrive').value,hideChains:$('#eatChains').checked,recent:$('#eatRecent').checked,anonymous:$('#eatAnon').checked};
}
function diningReason(p){
 const visits=ME.prefs.dining?.filter(x=>x.name.toLowerCase()===p.name.toLowerCase()&&(x.lat==null||x.lat===p.lat&&x.lon===p.lon));
 const rating=visits?.[0];
 const recent=rating&&Date.now()-rating.at<30*86400000;
 if(rating)return (visits.length>=3?'Regular · ':'')+(recent?'Recently visited':'Last visited '+new Date(rating.at).toLocaleDateString())+' · '+(rating.favorite?'Favorite · '+rating.favorite+' · ':'')+'Your visit · '+rating.food+'/5 food · '+rating.value+'/5 value · '+(rating.again==='yes'?'would return':rating.again==='no'?'would skip':'maybe again')+(rating.order?' · '+rating.order:'');
 const saved=restaurants().find(x=>x.title.toLowerCase()===p.name.toLowerCase());
 if(saved)return saved.favs?.includes(ME.id)?'One of your favorites':saved.visited?'Visited '+(saved.visitedOn||'before'):'On your saved list';
 const fresh='New to your passport · ';
 const result=DWTastes.score({...p,title:p.name,category:'restaurant'},'idea',DWTastes.learn());
 if(result.excluded||result.avoid)return 'Matches a preference you avoid';
 if(result.why)return fresh+result.why;
 const cuisine=(p.cuisine||'').split(',')[0].toLowerCase();
 if(cuisine&&DWTastes.learn().likes.some(x=>x.key==='cuisine:'+cuisine))return fresh+'You often choose '+cuisine;
 return 'New to your passport';
}
function diningView(r){
 if(modeOf(r)==='do')return doView(r);
 const a=r.ballot,winner=r.deck.find(p=>p.id===r.match);
 if(winner)return `<h2>Tonight’s pick</h2><p class="dim small">${esc(a.reason)}</p><div class="glass card">${Four.withPhotos([winner])[0].album?`<img alt="" style="width:100%;border-radius:14px" src="${esc(Four.withPhotos([winner])[0].album)}">`:''}${DWBallot.info(winner,diningReason(winner))}${Four.collect(r)}</div><p class="dim tiny">Places © OpenStreetMap contributors · Powered by <a href="https://www.geoapify.com/" target="_blank" rel="noopener">Geoapify</a></p>
 <button class="btn" data-act="eatReview" data-arg="${esc(r.id)}">Rate your visit</button>
 <div class="chips" style="flex-wrap:wrap">${restaurants().some(x=>x.title===winner.name)?'':Refine.chip('eatSave','Save restaurant',winner.name)}${Refine.chip('passport5','Restaurant passport')}${Refine.chip('diningHistory','My restaurant visits')}${Refine.chip('eatNew','New round')}</div>`;
 return roomNotes(r)+Four.progress(r)+DWBallot.render(a,Four.withPhotos(r.deck),Four.mine(r),diningReason,a.anonymous?'':(r.guests||[]).map(g=>g.name+' '+g.n+'/'+a.total).join(' · '))+Four.collect(r)+
 // Less-used controls stay out of the way under one "More options" so the card and vote buttons have room.
 `<details class="eat-more"><summary>More options</summary><div class="chips" style="flex-wrap:wrap;margin-top:10px">${a.host&&!a.finals.length&&!r.match?'<button type="button" class="chip" data-ballot="expand" data-choice="">Expand search</button>':''}${Refine.chip('eatRefresh','Refresh')}${Refine.chip('diningHistory','My visits')}${Refine.chip('eatRestart','Start over')}${Refine.chip('eatEnd','End round')}</div>`+
 (a.finals.length?'':`<p class="dim tiny" style="margin:12px 2px 4px">Invite friends</p>${guestBox(r)}`)+'</details>'+
 '<p class="dim tiny">Places © OpenStreetMap contributors · Powered by <a href="https://www.geoapify.com/" target="_blank" rel="noopener">Geoapify</a></p>';
}
ACT.eatRefresh=async()=>{try{await loadData(['eatround']);showEat()}catch(x){toast(x.message)}};
function acceptDining(item){
 const old=D.eatround.find(x=>x.id===item.id);
 if(!old||old.version<=item.version){upsert('eatround',item);saveSnap()}
}
function bindDining(r){
 const owner=ME,here=SHEET_LIVE;
 const root=$('[data-ballot-root]');
 if(root){
   Object.assign(root.dataset,{round:r.id,version:r.version,revision:r.ballot.revision,pending:Four.pending(r).length});
   if(r.ballot.loading)setTimeout(()=>{if(root.isConnected&&owner===ME&&SHEET_LIVE===here)ACT.eatRefresh()},Math.max(1500,(r.loadingUntil||Date.now())-Date.now()+150));
 }
 if(r.ballot.deadline>Date.now()){
   const marker=$('[data-ballot-root]');
   setTimeout(()=>{if(marker?.isConnected&&SHEET_LIVE===here&&owner===ME)here()},r.ballot.deadline-Date.now()+100);
 }
 DWBallot.bind($('#sheetBody'),r.ballot,r.mode==='eat'?Four.withPhotos(r.deck):r.deck,Four.mine(r),async payload=>{
   if(owner!==ME)throw Object.assign(Error('Reopen the round.'),{status:409});
   if(['vote','undo'].includes(payload.action)&&r.ballot.mode==='best'&&!r.ballot.finals.length&&!r.ballot.deadline&&(!ME.prefs.studio?.idle)){
     await Four.queue(r,payload);
     if(owner===ME&&SHEET_LIVE===here)here();
     return;
   }
   if(Four.pending(r).length)throw Object.assign(Error('Wait for your votes to sync.'),{status:409});
   let res;
   try{res=await api('eat-swipe',{id:r.id,...payload})}
   catch(e){if(e.status===409){toast(e.message);await loadData(['eatround']);if(SHEET_LIVE===here)here();return}throw e}
   if(owner!==ME)return;
   if(res.round)acceptDining(res.round);else try{await loadData(['eatround'])}catch{toast('Vote saved. Refresh for current results.');return}
   if(SHEET_LIVE===here&&ME===owner){if(res.match){Four.milestone('You found a match!');buzz()}here()}
 },()=>{
   if(r.ballot.loading||Four.pending(r).length)return toast('Wait for the list and votes to sync.');
   if(r.radius>=25)return toast('This round is at its search limit.');
   EAT.radius=Math.min(25,r.radius+5);EAT.kinds=r.kinds.slice();EAT.open=r.openNow;
   SHEET_LIVE=null;openSheet(eatStartSheet());
   $('#eatGo105').dataset.expand=r.id;
   $('#eatGo105').textContent='Add places and keep votes';
   $('#eatGo105').insertAdjacentHTML('beforebegin',`<p class="small">Choose the same area (${esc(r.center.label)}) and more than ${r.radius} miles. Your existing votes stay in place.</p>`);
   $('#eatMode').closest('section').hidden=true;
 });
}
ACT.eatReview=el=>{
 const r=eatRound('eat'),p=r?.deck.find(x=>x.id===r.match);if(!p||r.id!==el.dataset.arg)return;
 SHEET_LIVE=null;
 const rate=(k,t)=>`<div class="field"><label for="${k}">${t}</label><select required id="${k}"><option value="">Choose a rating</option>${[5,4,3,2,1].map(n=>`<option value="${n}">${n} / 5</option>`).join('')}</select></div>`;
 openSheet(`<h2>${esc(p.name)}</h2><form data-act="eatReviewSave" data-arg="${esc(r.id)}">${rate('rvFood','Food')}${rate('rvValue','Value for money')}
 <label class="field">Service<select id="rvService"><option value="">Optional</option>${[5,4,3,2,1].map(n=>`<option value="${n}">${n} / 5</option>`).join('')}</select></label>
 <label class="field">Favorite dish<input id="rvFavorite" maxlength="80"></label>
 <label class="field">Approximate spend<input id="rvSpent" placeholder="$35 for two" maxlength="25"></label>
 <label class="field">Shared album photo<select id="rvPicture"><option value="">No photo</option>${D.photo.map((ph,i)=>`<option value="${esc(ph.id)}">${esc(ph.caption||ph.name||'Photo '+(i+1))}</option>`).join('')}</select></label>
 <div class="field"><label for="rvAgain">Go back?</label><select id="rvAgain"><option value="yes">Yes</option><option value="maybe">Maybe</option><option value="no">No</option></select></div>
 <div class="field"><label for="rvOrder">What did you order? (optional)</label><input id="rvOrder" maxlength="100"></div>
 <p class="small dim">Private to you. Your last 40 visit ratings personalize suggestions. Order notes stay out of AI requests.</p><button class="btn">Save my visit</button></form>`)
};
ACT.eatReviewSave=async(el,e)=>{
 e.preventDefault();const owner=ME;
 try{const r=await api('profile',{diningReview:{id:el.dataset.arg,service:+$('#rvService').value,spent:$('#rvSpent').value,favorite:$('#rvFavorite').value,photo:$('#rvPicture').value,food:+$('#rvFood').value,value:+$('#rvValue').value,again:$('#rvAgain').value,order:$('#rvOrder').value}});
 if(owner===ME){ME.prefs=r.prefs;saveSnap();toast('Visit saved');showEat()}}catch(x){toast(x.message)}
};


function showEat() { live(() => { openSheet(eatSheet());const r=eatRound();if(r?.ballot&&!r.match)bindDining(r);else bindEatCard(); }); }
async function eatSwipe(place, v) {
  const r = eatRound(); if(!r||r.sending)return;r.sending=true;
  try { const res = await api('eat-swipe', { id: r.id, place, value: v }); r.swipes = { ...(r.swipes || {}), [ME.id]: { ...((r.swipes || {})[ME.id] || {}), [place]: v } };if (res.match) { r.match = res.match.id; heartsBurst(); buzz(); } else if (!r.deck.some(d => !r.swipes[ME.id][d.id])) await loadData(['eatround']).catch(() => {}); } catch (x) { toast(x.message); }
  r.sending=false;setTimeout(() => { if (SHEET_LIVE) SHEET_LIVE(); }, 160);
}
ACT.eatSwipe = el => { const [id, v] = el.dataset.arg.split('|'); eatSwipe(id, v); };
ACT.eatSave = async el => { try { const r = await api('bulk-ideas', { items: [{ title: el.dataset.arg, category: 'restaurant' }] }); await loadData(['dateidea']); toast(r.added ? 'Saved to your restaurants 💜' : 'Already on your list'); if (SHEET_LIVE) SHEET_LIVE(); } catch (x) { toast(x.message); } };
ACT.duelPlan = async el => { const rc = D.recipe.find(x => x.id === el.dataset.arg); if (!rc) return toast('That recipe is gone'); const ok = await save('meal', { date: todayIso(), slot: 'dinner', name: rc.name, kind: 'homemade', recipeId: rc.id }); if (ok) { await loadData(['meal']).catch(() => {}); toast('It’s tonight’s dinner 🍳'); if (SHEET_LIVE) SHEET_LIVE(); } };
ACT.duelGroceries = async () => { const r = eatRound('duel'), m = r && r.deck.find(d => d.id === r.match); if (!m) return; const have = new Set(D.gitem.filter(g => !g.done).map(g => g.name.toLowerCase())), items = m.missing.filter(n => !have.has(n.toLowerCase())).map(name => ({ name, category: guessCat(name) })); if (!items.length) return toast('They’re already on the list'); try { const res = await api('bulk-groceries', { items }); await loadData(['gitem']); toast(`${res.added} added to groceries`); } catch (x) { toast(x.message); } };
function eatHomeCard() {
  const tr = tonightRound(), tonightCard = tr && !tr.match && tr.deck.some(c => !((tr.swipes || {})[ME.id] || {})[c.id] && !(tr.picks || {})[c.slot]) ? `<button type="button" class="glass card row" style="width:100%;text-align:left;gap:12px" data-act="openTonight"><span style="font-size:28px">${ico('dice')}</span><span class="grow"><b>${tr.by === ME.id ? 'Tonight’s cards are dealt' : `${esc(nameOf(tr.by))} dealt tonight`}</b><span class="dim tiny" style="display:block">Swipe to pick something to do, eat and something sweet</span></span>${ico('chev')}</button>` : '';
  // A date night vote ("What should we do?") in progress or decided in the last 12 hours
  const dr = eatRound('do'); let doCard = '';
  if (dr && dr.started > Date.now() - 12 * 3600000) {
    const win = dr.match && dr.deck.find(x => x.id === dr.match), mine = Object.keys((dr.swipes || {})[ME.id] || {}).length, finals = dr.ballot?.finals?.length;
    const card = (emoji, title, sub) => `<button type="button" class="glass card row" style="width:100%;text-align:left;gap:12px" data-act="doOpen"><span style="font-size:28px" aria-hidden="true">${emoji}</span><span class="grow"><b>${title}</b><span class="dim tiny" style="display:block">${sub}</span></span>${ico('chev')}</button>`;
    if (win) doCard = card('🎉', 'Tonight: ' + esc(win.name), 'You both picked it · tap to plan it');
    else if (finals && !dr.ballot.voted) doCard = card('🎟️', 'Final vote: what should we do?', 'Cast your private vote');
    else if (mine < dr.deck.length) doCard = card('🎟️', dr.by === ME.id ? 'Your date night vote' : esc(nameOf(dr.by)) + ' wants to pick what to do', (dr.deck.length - mine) + ' left to vote on');
  }
  return tonightCard + doCard + ['eat', 'duel'].map(mode => {
    const r = eatRound(mode); if (!r || r.started < Date.now() - 12 * 3600000) return '';
    const arg = mode === 'duel' ? 'duel' : '', win = r.match ? r.deck.find(d => d.id === r.match) : r.best ? r.deck.find(d => d.id === r.best.id) : null;
    if (win) return `<button type="button" class="glass card row" style="width:100%;text-align:left;gap:12px" data-act="eatOpen" data-arg="${arg}"><span style="font-size:28px">${win.kind === 'leftover' ? '🥡' : win.kind === 'cook' ? '🍳' : r.match ? '🎉' : '🏆'}</span><span class="grow"><b>${win.kind === 'leftover' ? `Leftover ${esc(win.name)} tonight` : win.kind === 'cook' ? `Cooking ${esc(win.name)} tonight` : `${r.match ? ((r.guests || []).length ? 'You all picked' : 'You both picked') : 'Most picked:'} ${esc(win.name)}`}</b><span class="dim tiny" style="display:block">${esc(cardMeta(win))}</span></span>${ico('chev')}</button>`;
    const mine = Object.keys((r.swipes || {})[ME.id] || {}).length; if(r.ballot&&mine>=r.deck.length)return `<button class="chip" data-act="eatOpen">${r.ballot.finals.length?'Open final vote':'Check restaurant votes'}</button>`;
    if (mine >= r.deck.length) return '';
    return `<button type="button" class="glass card row" style="width:100%;text-align:left;gap:12px" data-act="eatOpen" data-arg="${arg}"><span style="font-size:28px">${mode === 'duel' ? '🍳' : '🍔'}</span><span class="grow"><b>${r.by === ME.id ? (mode === 'duel' ? 'Your at-home pick' : 'Your food round') : `${esc(nameOf(r.by))} ${mode === 'duel' ? 'wants to pick what to make' : 'wants to pick a place to eat'}`}</b><span class="dim tiny" style="display:block">${r.deck.length - mine} cards left to swipe</span></span>${ico('chev')}</button>`;
  }).join('');
}


// ---------- Recipe snap: a link or a screenshot -> recipe form, filled in ----------
function snapSheet(msg = '') {
  return `<h2>${ico('camera')} Recipe snap</h2><p class="dim small" style="margin:-4px 0 12px">Paste a recipe link (any recipe site, TikTok or Instagram), or use a screenshot or photo of a recipe. DayWeaver fills in the recipe for you to check before saving.</p>
  <form data-act="recipeLink" class="glass card"><label for="snU" class="small" style="font-weight:700">Recipe link</label><input id="snU" type="url" inputmode="url" placeholder="https://" style="margin:8px 0 10px" required><button class="btn">Read the link</button></form>
  <label class="btn ghost" style="display:flex;align-items:center;justify-content:center;gap:8px;cursor:pointer">${ico('images')}Use a screenshot or photo<input type="file" accept="image/*" data-act="recipeShot" class="sr"></label>
  <div id="snMsg" class="small" style="margin-top:12px;min-height:20px" role="status">${esc(msg)}</div>
  <p class="dim tiny" style="margin-top:8px">Links are opened by DayWeaver’s server; most recipe sites publish the recipe in a standard format that’s read directly. Otherwise, and for pictures, Cloudflare’s AI reads it once and nothing is kept.</p>`;
}
ACT.recipeSnap = () => { SHEET_LIVE = null; openSheet(snapSheet()); };
function reviewImport(d,via){
  const same=D.recipe.find(r=>r.name.toLowerCase()===d.name.toLowerCase());
  const missing=['ingredients','steps'].filter(k=>!d[k]?.length);
  const info=[same?'A recipe with this name already exists. Saving creates another copy.':'',missing.length?'Check missing '+missing.join(' and ')+'.':'',!d.servings?'Confirm servings.':''].filter(Boolean).join(' ');
  openSheet((info?`<p class="glass card small" role="status">${esc(info)}</p>`:'')+recipeForm(draftToForm(d,via)));
}
const draftToForm = (d, via) => ({ name: d.name, description: d.description || '', servings: d.servings, prep: d.prep, cook: d.cook, cuisine: d.cuisine || '', tags: [], slots: [], ingredients: (d.ingredients || []).map(parseIng), steps: d.steps || [], sourceUrl: d.sourceUrl || '', notes: '', _via: via });
const snapBusy = (on, t) => { const m = $('#snMsg'); if (m) m.textContent = t || ''; document.querySelectorAll('#sheet .btn').forEach(b => { b.disabled = on; b.style.opacity = on ? .6 : ''; }); };
ACT.recipeLink = async (el, e) => {
  e.preventDefault(); const url = $('#snU').value.trim(); if (!url) return;
  snapBusy(true, 'Reading the recipe…');
  try { const r = await api('recipe-read', { url }); SHEET_LIVE = null; reviewImport(r.recipe,r.via); }
  catch (x) { snapBusy(false, x.message); }
};
ACT.recipeShot = async el => {
  const f = el.files && el.files[0]; if (!f) return; snapBusy(true, 'Reading the picture… this takes a few seconds');
  try {
    const fd = new FormData(); fd.append('image', await shrinkShot(f), 'recipe.jpg');
    const r = await fetch('/api/dw/recipe-read', { method: 'POST', credentials: 'same-origin', body: fd }), j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || 'That picture couldn’t be read.');
    SHEET_LIVE = null; reviewImport(j.recipe,'ai');
  } catch (x) { snapBusy(false, x.message); }
  el.value = '';
};

// ---------- Leftovers clock ----------
const openLeft = () => D.leftover.filter(x => x.status === 'open').sort((a, b) => a.expires.localeCompare(b.expires));
const leftLabel = () => { const l = openLeft(); if (!l.length) return 'Nothing in the fridge'; const d = daysTo(l[0].expires); return `${l.length} in the fridge${d <= 1 ? ' · eat one soon' : ''}`; };
const leftWhen = x => { const d = daysTo(x.expires); return d < 0 ? `⚠️ Past its time (${Math.abs(d)} day${d === -1 ? '' : 's'} ago)` : d === 0 ? '⏰ Eat it today' : d === 1 ? '⏰ Eat by tomorrow' : `Good for ${d} more days`; };
function leftSheet() {
  const open = openLeft(), done = D.leftover.filter(x => x.status !== 'open').sort((a, b) => b.made.localeCompare(a.made)).slice(0, 5);
  return `<div class="spread"><h2 style="margin:0">${ico('takeout')} Leftovers</h2><button type="button" class="btn" style="width:auto;padding:10px 16px" data-act="leftNew">+ Add</button></div>
  <p class="dim small" style="margin:6px 2px 12px">What’s already made. They show up first when you pick “At home” in What should we eat?, and you’ll get a nudge at 5 PM the day before they should be eaten.</p>
  ${open.length ? `<div class="glass card list" style="padding:4px 14px">${open.map(x => { const d = daysTo(x.expires); return `<div class="li" style="gap:10px;align-items:flex-start;padding:10px 0"><span style="font-size:24px" aria-hidden="true">${d <= 1 ? '🔥' : '🥡'}</span><span class="grow"><b>${esc(x.name)}</b><span class="tiny" style="display:block;color:${d <= 1 ? 'var(--warn)' : 'var(--dim)'};font-weight:${d <= 1 ? 700 : 400}">${leftWhen(x)}</span><span class="dim tiny" style="display:block">${x.servings} serving${x.servings === 1 ? '' : 's'} · made ${esc(fmtDate(x.made, { weekday: 'short', month: 'short', day: 'numeric' }))}</span>
    <span class="row" style="gap:6px;margin-top:8px;flex-wrap:wrap"><button type="button" class="tag" data-act="leftServe" data-arg="${esc(x.id)}" aria-label="Ate one serving of ${esc(x.name)}">Ate one</button><button type="button" class="tag" data-act="leftDone" data-arg="${esc(x.id)}|eaten" aria-label="Finished ${esc(x.name)}">All gone ✓</button><button type="button" class="tag" data-act="leftDone" data-arg="${esc(x.id)}|tossed" aria-label="Threw out ${esc(x.name)}">Tossed</button></span></span></div>`; }).join('')}</div>` : `<div class="glass card" style="text-align:center;padding:22px 14px"><p style="font-size:36px;margin:0">${ico('takeout')}</p><p class="small dim" style="margin:6px 0 0">No leftovers right now. Made extra? Add it so it doesn’t get forgotten.</p></div>`}
  ${done.length ? `<p class="small dim" style="margin:14px 4px 6px">Recently finished</p><div class="glass card list" style="padding:2px 14px">${done.map(x => `<div class="li small"><span class="grow">${esc(x.name)}</span><span class="dim tiny">${x.status === 'tossed' ? 'Tossed' : 'Eaten'}</span></div>`).join('')}</div>` : ''}`;
}
ACT.openLeftovers = async () => { SHEET_LIVE = null; await loadData(['leftover']).catch(() => {}); live(() => openSheet(leftSheet())); };
function leftForm(name = '', recipeId = '') {
  return `<h2>${ico('takeout')} Save leftovers</h2><form data-act="leftSave" data-arg="${esc(recipeId)}">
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
ACT.leftEat = async el => { const x = D.leftover.find(y => y.id === el.dataset.arg); if (!x) return toast('That’s gone'); const ok = await save('meal', { date: todayIso(), slot: 'dinner', name: x.name, kind: 'leftovers', recipeId: x.recipeId || '' }); if (ok) { await loadData(['meal']).catch(() => {}); SHEET_LIVE = null; openSheet(`<div style="text-align:center;padding:16px 0"><p style="font-size:48px;margin:0">${ico('utensils')}</p><h2>Leftover ${esc(x.name)} for dinner</h2><p class="dim small">Want to update how much is left?</p></div><div style="display:grid;gap:10px"><button type="button" class="btn" data-act="leftDone" data-arg="${esc(x.id)}|eaten">We’ll finish it</button><button type="button" class="btn ghost" data-act="leftServe" data-arg="${esc(x.id)}">Just one serving</button><button type="button" class="btn ghost" data-act="openLeftovers">Leftovers</button></div>`); } };
function leftHomeCard() {
  const soon = openLeft().filter(x => daysTo(x.expires) <= 1); if (!soon.length) return '';
  return `<button type="button" class="glass card row" style="width:100%;text-align:left;gap:12px" data-act="openLeftovers"><span style="font-size:28px">${ico('flame')}</span><span class="grow"><b>${soon.length === 1 ? `Eat the ${esc(soon[0].name)} ${daysTo(soon[0].expires) <= 0 ? 'today' : 'by tomorrow'}` : `${soon.length} leftovers to eat soon`}</b><span class="dim tiny" style="display:block">${esc(soon.map(x => x.name).join(', '))}</span></span>${ico('chev')}</button>`;
}

// ---------- Fridge scan: photo -> pantry (shelf, or one item at a time) ----------
let SCAN = { mode: 'shelf', items: [], added: 0 };
const normName = s => String(s || '').toLowerCase().replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim().split(' ').map(w => w.length > 3 ? w.replace(/(es|s)$/, '') : w).join(' ');
const scanMatch = name => { const n = normName(name); return D.inv.find(i => i.area === 'pantry' && normName(i.name) === n); };
function scanStart(msg = '') {
  return `<h2>${ico('camera')} Fridge scan</h2><p class="dim small" style="margin:-4px 0 12px">Take a photo and DayWeaver adds what it sees to the pantry — you check everything before it’s saved.</p>
  <div style="display:grid;gap:10px">
  <label class="glass card row" style="gap:12px;cursor:pointer;margin:0"><span style="font-size:30px" aria-hidden="true">${ico('bowl')}</span><span class="grow"><b>A whole shelf</b><span class="dim tiny" style="display:block">Fridge, freezer or pantry — finds everything it can see</span></span>${ico('chev')}<input type="file" accept="image/*" capture="environment" data-act="scanFile" data-arg="shelf" class="sr"></label>
  <label class="glass card row" style="gap:12px;cursor:pointer;margin:0"><span style="font-size:30px" aria-hidden="true">${ico('search')}</span><span class="grow"><b>One item at a time</b><span class="dim tiny" style="display:block">Reads the label, size and expiration date — great after a grocery run</span></span>${ico('chev')}<input type="file" accept="image/*" capture="environment" data-act="scanFile" data-arg="one" class="sr"></label></div>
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


