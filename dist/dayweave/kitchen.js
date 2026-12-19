'use strict';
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

