'use strict';
// ---------- Phase 3: household ----------
const todayIso = () => dayParts().iso;
const daysTo = iso => Math.round((Date.parse(iso + 'T12:00:00Z') - Date.parse(todayIso() + 'T12:00:00Z')) / 864e5);
const whenLabel = iso => { if (!iso) return 'No date'; const n = daysTo(iso); return n < 0 ? `Overdue ${-n}d` : n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : n < 7 ? new Date(iso + 'T12:00:00Z').toLocaleDateString(undefined, { timeZone: 'UTC', weekday: 'long' }) : new Date(iso + 'T12:00:00Z').toLocaleDateString(undefined, { timeZone: 'UTC', month: 'short', day: 'numeric' }); };
const ta = (id, val, rows = 5) => `<textarea id="${id}" rows="${rows}" style="width:100%;background:var(--surface2);border:1px solid var(--line);border-radius:14px;padding:12px;color:var(--text);font:inherit">${esc(val || '')}</textarea>`;
const grid2 = inner => `<div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px">${inner}</div>`;
function snack(msg, undo) {
  let el = $('#snack'); if (!el) { el = document.createElement('div'); el.id = 'snack'; el.className = 'toast'; el.setAttribute('role', 'status'); document.body.appendChild(el); }
  el.innerHTML = `${esc(msg)}${undo ? ` <button type="button" data-act="snackUndo" style="margin-left:10px;font-weight:800;color:var(--accent);text-decoration:underline">Undo</button>` : ''}`; SNACK_UNDO = undo || null;
  el.classList.add('on'); clearTimeout(snack.t); snack.t = setTimeout(() => { el.classList.remove('on'); SNACK_UNDO = null; }, 5000);
}
let SNACK_UNDO = null; ACT.snackUndo = async () => { const f = SNACK_UNDO; SNACK_UNDO = null; $('#snack').classList.remove('on'); if (f) await f(); };

// ---------- chores ----------
const assignText = t => t.assign === 'both' ? 'Both of you' : t.assign === 'either' ? 'Either of you' : t.assign === 'rotate' ? `${nameOf(t.who) || '—'}’s turn` : (nameOf(t.who) || 'Either of you');
const ruleText = r => !r || r.freq === 'none' ? '' : r.freq === 'daily' ? (r.every > 1 ? `Every ${r.every} days` : 'Daily') : r.freq === 'monthly' ? (r.every > 1 ? `Every ${r.every} months` : 'Monthly') : `${r.every > 1 ? `Every ${r.every} weeks` : 'Weekly'}${r.days && r.days.length ? ' · ' + r.days.map(d => ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][d]).join(', ') : ''}`;
const openTasks = (filter = () => true) => D.task.filter(t => !t.done && !t._hold && filter(t)).sort((a, b) => (a.due || '9999').localeCompare(b.due || '9999') || (b.priority === 'high') - (a.priority === 'high'));
function taskRow(t) {
  const late = t.due && daysTo(t.due) < 0, sub = (t.subtasks || []).length ? ` · ${t.subtasks.filter(s => s.done).length}/${t.subtasks.length}` : '';
  return `<div class="row" style="padding:7px 0;min-height:52px"><button type="button" data-act="taskDone" data-arg="${esc(t.id)}" aria-label="Mark done: ${esc(t.title)}" style="width:30px;height:30px;border-radius:50%;border:2px solid ${late ? 'var(--bad)' : 'var(--dim)'};flex:none"></button>
  <button type="button" class="grow" style="text-align:left" data-act="taskOpen" data-arg="${esc(t.id)}"><span style="display:block;font-weight:600">${t.priority === 'high' ? '❗ ' : ''}${esc(t.title)}</span><span class="dim tiny">${esc([whenLabel(t.due), assignText(t), ruleText(t.rule)].filter(Boolean).join(' · '))}${esc(sub)}</span></button></div>`;
}
let CHV = 'due';
function choresSheet() {
  const t = todayIso(), wk = isoAdd(t, 7);
  const list = Organize.sort('tasks',CHV === 'due' ? openTasks(x => !x.due || x.due <= wk) : CHV === 'all' ? openTasks() : []);
  const hist = CHV === 'done' ? D.task.flatMap(x => (x.history || []).map(h => ({ ...h, title: x.title, id: x.id }))).concat(D.task.filter(x => x.done).map(x => ({ by: (x.history || []).at(-1)?.by, at: x.doneAt, title: x.title, id: x.id }))).sort((a, b) => b.at - a.at).slice(0, 40) : [];
  return `<div class="spread"><h2 style="margin:0">Chores</h2><button type="button" class="btn" style="width:auto;padding:10px 16px" data-act="taskNew">+ Add</button></div>
  <div class="seg" style="margin-top:12px">${[['due', 'This week'], ['all', 'All'], ['done', 'History']].map(([k, n]) => `<button type="button" class="${CHV === k ? 'on' : ''}" data-act="chView" data-arg="${k}">${n}</button>`).join('')}</div>
  ${CHV==='done'?'':Organize.sortBar('tasks',[['due','Due date'],['priority','Priority'],...Organize.sorts],[...Organize.owners,['high','High priority']])}
  ${CHV === 'done' ? `<div class="glass card list" style="padding:4px 14px">${hist.map(h => `<div class="li"><span class="grow"><span style="display:block">${esc(h.title)}</span><span class="dim tiny">${esc(nameOf(h.by) || 'Someone')} · ${esc(new Date(h.at).toLocaleString())}</span></span></div>`).join('') || '<div class="li dim small">Nothing finished yet.</div>'}</div>`
    : `<div class="glass card" style="padding:6px 14px">${list.map(taskRow).join('') || Edition.empty(2,CHV==='due'?'Nothing due this week.':'No chores yet.')}</div>`}
  <p class="dim tiny" style="margin:6px 2px 0">No scores or rankings — just what needs doing and whose turn it is.</p>`;
}
ACT.openChores = () => { CHV = 'due'; live(() => openSheet(choresSheet())); };
ACT.chView = el => { CHV = el.dataset.arg; live(() => openSheet(choresSheet())); };
function taskForm(t, pre = {}) {
  const x = t || { title: '', category: pre.category || 'home', assign: 'either', who: '', due: pre.due || todayIso(), time: '', rule: { freq: 'none', every: 1, days: [] }, subtasks: [], notes: '', priority: 'normal', petId: pre.petId || '', vehicleId: pre.vehicleId || '' };
  const asg = x.assign === 'person' ? (x.who === ME.id ? 'me' : 'partner') : x.assign;
  return `<h2>${t ? 'Edit task' : 'New task'}</h2><form data-act="taskSave" data-arg="${t ? esc(t.id) : ''}">
  <div class="field"><label for="tkT">What needs doing</label><input id="tkT" maxlength="80" value="${esc(x.title)}" required></div>
  ${grid2(`<div class="field"><label for="tkC">Category</label><select id="tkC">${[['home', 'Home'], ['kitchen', 'Kitchen'], ['laundry', 'Laundry'], ['outdoor', 'Outdoor'], ['errand', 'Errand'], ['pet', 'Pet care'], ['vehicle', 'Vehicle'], ['other', 'Other']].map(([k, n]) => `<option value="${k}" ${x.category === k ? 'selected' : ''}>${n}</option>`).join('')}</select></div>
  <div class="field"><label for="tkA">Who</label><select id="tkA"><option value="either" ${asg === 'either' ? 'selected' : ''}>Either of us</option><option value="me" ${asg === 'me' ? 'selected' : ''}>Me</option>${PARTNER ? `<option value="partner" ${asg === 'partner' ? 'selected' : ''}>${esc(PARTNER.name)}</option><option value="both" ${asg === 'both' ? 'selected' : ''}>Both of us</option><option value="rotate" ${asg === 'rotate' ? 'selected' : ''}>Take turns</option>` : ''}</select></div>`)}
  ${D.pet.length ? `<div class="field"><label for="tkP">Pet (optional)</label><select id="tkP"><option value="">—</option>${D.pet.map(p => `<option value="${esc(p.id)}" ${x.petId === p.id ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select></div>` : ''}
  ${grid2(`<div class="field"><label for="tkD">Due</label><input id="tkD" type="date" value="${esc(x.due)}"></div><div class="field"><label for="tkTm">Time (optional)</label><input id="tkTm" type="time" value="${esc(x.time)}"></div>`)}
  ${Daily.fields(x,"tk")}
  ${grid2(`<div class="field"><label for="tkR">Repeats</label><select id="tkR" data-act="tkRule"><option value="none">Doesn’t repeat</option>${[['daily', 'Daily'], ['weekly', 'Weekly'], ['monthly', 'Monthly']].map(([k, n]) => `<option value="${k}" ${x.rule.freq === k ? 'selected' : ''}>${n}</option>`).join('')}</select></div><div class="field"><label for="tkE">Every</label><input id="tkE" inputmode="numeric" value="${esc(x.rule.every || 1)}"></div>`)}
  <div id="tkDays" class="chips" style="margin:-4px 0 12px" ${x.rule.freq === 'weekly' ? '' : 'hidden'}>${['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d, i) => `<label class="chip"><input type="checkbox" data-wd="${i}" ${x.rule.days.includes(i) ? 'checked' : ''} style="width:auto">${d}</label>`).join('')}</div>
  <div class="field"><label for="tkS">Checklist (one per line, optional)</label>${ta('tkS', x.subtasks.map(s => s.t).join('\n'), 3)}</div>
  <div class="field"><label for="tkN">Notes (optional)</label><input id="tkN" maxlength="400" value="${esc(x.notes)}"></div>
  <label class="row" style="margin-bottom:12px"><input id="tkH" type="checkbox" style="width:22px;height:22px" ${x.priority === 'high' ? 'checked' : ''}><span>Important</span></label>
  <button class="btn">${t ? 'Save' : 'Add task'}</button></form>
  ${t ? `${(t.subtasks || []).length ? `<h3 style="font-size:16px;margin:16px 0 6px">Checklist</h3>${t.subtasks.map(s => `<label class="row" style="padding:6px 0"><input type="checkbox" data-act="subTick" data-arg="${esc(t.id)}|${esc(s.id)}" ${s.done ? 'checked' : ''} style="width:22px;height:22px"><span>${esc(s.t)}</span></label>`).join('')}` : ''}
  <div class="btns">${(t.history || []).length ? `<button type="button" class="btn ghost" data-act="taskUndo" data-arg="${esc(t.id)}">Undo last “done”</button>` : ''}<button type="button" class="btn bad" data-act="taskDelete" data-arg="${esc(t.id)}">Delete</button></div>` : ''}`;
}
ACT.tkRule = el => { $('#tkDays').hidden = el.value !== 'weekly'; };
ACT.taskNew = el => { SHEET_LIVE = null; openSheet(taskForm(null, el && el.dataset.arg ? JSON.parse(el.dataset.arg) : {})); };
ACT.taskOpen = el => { const t = D.task.find(x => x.id === el.dataset.arg); if (t) { SHEET_LIVE = null; openSheet(taskForm(t)); } };
ACT.taskSave = async (el, e) => {
  e.preventDefault(); const id = el.dataset.arg, old = id && D.task.find(x => x.id === id), asg = $('#tkA').value;
  const subs = $('#tkS').value.split('\n').map(s => s.trim()).filter(Boolean).map(s => { const o = old && old.subtasks.find(x => x.t === s); return o || { t: s, done: false }; });
  const item = { title: $('#tkT').value, category: $('#tkC').value, assign: asg === 'me' || asg === 'partner' ? asg : asg, who: asg === 'me' ? ME.id : asg === 'partner' && PARTNER ? PARTNER.id : (old && asg === 'rotate' ? old.who : ''), due: $('#tkD').value, time: $('#tkTm').value, duration:+$('#tkDuration').value||30,
    rule: { freq: $('#tkR').value, every: Number($('#tkE').value) || 1, days: [...document.querySelectorAll('[data-wd]')].filter(x => x.checked).map(x => Number(x.dataset.wd)) }, subtasks: subs, notes: $('#tkN').value, priority: $('#tkH').checked ? 'high' : 'normal', petId: $('#tkP') ? $('#tkP').value : '' };
  if (old) Object.assign(item, { id, version: old.version });
  if (await save('task', item)) { closeSheet(); refresh(); toast('Saved'); }
};
ACT.taskDone = async el => {
  const id = el.dataset.arg, t = D.task.find(x => x.id === id);
  try { const r = await api('task-done', { id }); if (r.queued) { t._hold = true; refresh(); return snack(`“${t.title}” done — will sync when you’re online`); } await loadData(['task']); refresh(); if(!openTasks(t=>t.due&&t.due<=todayIso()).length)Four.milestone('All due tasks complete','check');else Four.celebrate('check'); DWLook.finish(); snack(r.due && t.rule.freq !== 'none' ? `Done — next ${whenLabel(r.due).toLowerCase()}${t.assign === 'rotate' ? `, ${nameOf(r.who)}’s turn` : ''}` : `“${t.title}” done`, async () => { await api('task-undo', { id }); await loadData(['task']); refresh(); }); } catch (x) { toast(x.message); }
};
ACT.taskUndo = async el => { try { await api('task-undo', { id: el.dataset.arg }); await loadData(['task']); closeSheet(); refresh(); toast('Undone'); } catch (x) { toast(x.message); } };
ACT.subTick = async el => { const [id, sub] = el.dataset.arg.split('|'); try { await api('subtask', { id, sub, done: el.checked }); await loadData(['task']); } catch (x) { toast(x.message); } };
ACT.taskDelete = async el => { if (await remove('task', el.dataset.arg)) { closeSheet(); refresh(); toast('Deleted'); } };

// ---------- routines ----------
const appliesToday = r => !r.rule || r.rule.freq === 'none' || r.rule.freq === 'daily' || (r.rule.freq === 'weekly' && (!r.rule.days.length || r.rule.days.includes(new Date(todayIso() + 'T12:00:00Z').getUTCDay()))) || r.rule.freq === 'monthly';
const doneToday = r => ((r.progress || {})[todayIso()] || []);
function routinesSheet() {
  return `<div class="spread"><h2 style="margin:0">Routines</h2><button type="button" class="btn" style="width:auto;padding:10px 16px" data-act="routineNew">+ Add</button></div>
  <div style="margin-top:12px">${D.routine.map(r => { const d = doneToday(r).length, n = r.steps.length, on = appliesToday(r); return `<button type="button" class="glass card" style="width:100%;text-align:left" data-act="routineOpen" data-arg="${esc(r.id)}"><div class="spread"><b>${esc(r.name)}</b><span class="dim small">${on ? `${d}/${n}` : 'Not today'}</span></div><div style="height:6px;background:var(--surface2);border-radius:6px;margin-top:8px;overflow:hidden"><i style="display:block;height:100%;width:${n ? d / n * 100 : 0}%;background:var(--accent)"></i></div><span class="dim tiny">${esc([ruleText(r.rule), r.time ? tfmt(tmin(r.time)) : '', r.who ? nameOf(r.who) : 'Both'].filter(Boolean).join(' · '))}</span></button>`; }).join('') || '<div class="glass card"><p class="dim" style="margin:0">Make a morning, evening, cleaning or trip-prep checklist you can run through together.</p></div>'}</div>`;
}
ACT.openRoutines = () => live(() => openSheet(routinesSheet()));
function routineView(r) {
  const done = new Set(doneToday(r));
  return `<div class="spread"><h2 style="margin:0">${esc(r.name)}</h2><button type="button" class="tag" data-act="routineEdit" data-arg="${esc(r.id)}">Edit</button></div>${r.description ? `<p class="dim">${esc(r.description)}</p>` : ''}
  <p class="dim small">${esc(appliesToday(r) ? `Today · ${done.size} of ${r.steps.length} done` : 'Not scheduled today — you can still check things off.')}</p>
  <div class="glass card" style="padding:6px 14px">${r.steps.map(s => `<label class="row" style="padding:10px 0;min-height:48px"><input type="checkbox" data-act="routineTick" data-arg="${esc(r.id)}|${esc(s.id)}" ${done.has(s.id) ? 'checked' : ''} style="width:26px;height:26px"><span style="${done.has(s.id) ? 'text-decoration:line-through;opacity:.6' : ''}">${esc(s.t)}</span></label>`).join('')}</div>`;
}
ACT.routineOpen = el => { const id = el.dataset.arg; live(() => { const r = D.routine.find(x => x.id === id); if (r) openSheet(routineView(r)); }); };
ACT.routineTick = async el => { const [id, step] = el.dataset.arg.split('|'); try { await api('routine-step', { id, step, done: el.checked, date: todayIso() }); await loadData(['routine']); if (SHEET_LIVE) SHEET_LIVE(); } catch (x) { toast(x.message); } };
function routineForm(r) {
  const x = r || { name: '', description: '', steps: [], who: '', rule: { freq: 'daily', every: 1, days: [] }, time: '' };
  return `<h2>${r ? 'Edit routine' : 'New routine'}</h2><form data-act="routineSave" data-arg="${r ? esc(r.id) : ''}">
  <div class="field"><label for="rtN">Name</label><input id="rtN" maxlength="60" value="${esc(x.name)}" placeholder="e.g. Evening reset" required></div>
  <div class="field"><label for="rtD">Description (optional)</label><input id="rtD" maxlength="300" value="${esc(x.description)}"></div>
  <div class="field"><label for="rtS">Steps, in order (one per line)</label>${ta('rtS', x.steps.map(s => s.t).join('\n'), 6)}</div>
  ${grid2(`<div class="field"><label for="rtR">When</label><select id="rtR">${[['daily', 'Every day'], ['weekly', 'Weekly'], ['monthly', 'Monthly'], ['none', 'Whenever']].map(([k, n]) => `<option value="${k}" ${x.rule.freq === k ? 'selected' : ''}>${n}</option>`).join('')}</select></div><div class="field"><label for="rtT">Reminder time</label><input id="rtT" type="time" value="${esc(x.time)}"></div>`)}
  <div class="field"><label for="rtW">Whose</label><select id="rtW"><option value="">Both of us</option>${people().map(p => `<option value="${esc(p.id)}" ${x.who === p.id ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select></div>
  <button class="btn">${r ? 'Save' : 'Add routine'}</button></form>${r ? `<div class="btns"><button type="button" class="btn bad" data-act="routineDelete" data-arg="${esc(r.id)}">Delete</button></div>` : ''}<p class="dim tiny" style="margin-top:10px">Reminders arrive with notifications in a later update.</p>`;
}
ACT.routineNew = () => { SHEET_LIVE = null; openSheet(routineForm(null)); };
ACT.routineEdit = el => { SHEET_LIVE = null; openSheet(routineForm(D.routine.find(x => x.id === el.dataset.arg))); };
ACT.routineSave = async (el, e) => { e.preventDefault(); const id = el.dataset.arg, old = id && D.routine.find(x => x.id === id); const item = { name: $('#rtN').value, description: $('#rtD').value, steps: $('#rtS').value.split('\n').map(s => s.trim()).filter(Boolean).map(t => (old && old.steps.find(s => s.t === t)) || { t }), rule: { freq: $('#rtR').value }, time: $('#rtT').value, who: $('#rtW').value }; if (old) Object.assign(item, { id, version: old.version }); if (await save('routine', item)) { ACT.openRoutines(); toast('Saved'); } };
ACT.routineDelete = async el => { if (await remove('routine', el.dataset.arg)) { ACT.openRoutines(); toast('Deleted'); } };

// ---------- pantry & household inventory ----------
const LOC = { pantry: ['Pantry', 'Refrigerator', 'Freezer'], home: ['Bathroom', 'Cleaning supplies', 'Pet supplies', 'Household storage'] };
const isLow = i => i.min != null && i.min > 0 && i.qty <= i.min;
const expSoon = i => i.expires && daysTo(i.expires) <= 3;
let INV = { area: 'pantry', q: '' };
function invSheet() {
  const q = INV.q.toLowerCase(), items = D.inv.filter(i => i.area === INV.area && (!q || i.name.toLowerCase().includes(q)));
  const locs = [...new Set([...LOC[INV.area], ...items.map(i => i.location)])];
  const low = D.inv.filter(i => i.area === INV.area && isLow(i));
  return `<div class="spread"><h2 style="margin:0">${INV.area === 'pantry' ? 'Pantry' : 'Household'}</h2><button type="button" class="btn" style="width:auto;padding:10px 16px" data-act="invNew">+ Add</button></div>
  <div class="seg" style="margin-top:12px"><button type="button" class="${INV.area === 'pantry' ? 'on' : ''}" data-act="invArea" data-arg="pantry">Kitchen</button><button type="button" class="${INV.area === 'home' ? 'on' : ''}" data-act="invArea" data-arg="home">Household</button></div>
  <input id="ivQ" placeholder="Search" value="${esc(INV.q)}" data-act="invSearch" aria-label="Search inventory" style="margin-bottom:12px">
  ${low.length ? `<button type="button" class="btn ghost" style="margin-bottom:12px" data-act="invLowToList">Add ${low.length} running-low item${low.length === 1 ? '' : 's'} to groceries</button>` : ''}
  ${locs.map(l => { const li = items.filter(i => i.location === l).sort((a, b) => a.name.localeCompare(b.name)); if (!li.length) return ''; return `<div class="glass card" style="padding:10px 14px"><p class="small" style="margin:2px 0 4px;color:var(--accent);font-weight:700">${esc(l)}</p>${li.map(i => `<div class="row" style="padding:6px 0;min-height:48px"><button type="button" class="grow" style="text-align:left" data-act="invOpen" data-arg="${esc(i.id)}"><span style="font-weight:600">${esc(i.name)}</span>${isLow(i) ? ' <span class="tag" style="color:var(--warn)">Low</span>' : ''}${i.expires ? ` <span class="tag" style="${expSoon(i) ? 'color:var(--bad)' : ''}">${daysTo(i.expires) < 0 ? 'Expired' : 'Use by ' + esc(whenLabel(i.expires))}</span>` : ''}</button>
    <button type="button" class="iconbtn" style="width:36px;height:36px" data-act="invStep" data-arg="${esc(i.id)}|-1" aria-label="One less ${esc(i.name)}">−</button><span class="small" style="min-width:58px;text-align:center">${esc(+i.qty)}${i.unit ? ' ' + esc(i.unit) : ''}</span><button type="button" class="iconbtn" style="width:36px;height:36px" data-act="invStep" data-arg="${esc(i.id)}|1" aria-label="One more ${esc(i.name)}">+</button></div>`).join('')}</div>`; }).join('') || `<div class="glass card"><p class="dim" style="margin:0">${D.inv.some(i => i.area === INV.area) ? 'No matches.' : 'Nothing here yet. Add what you keep on hand, with a “running low” number if you like.'}</p></div>`}`;
}
ACT.openInv = el => { INV = { area: el && el.dataset.arg === 'home' ? 'home' : 'pantry', q: '' }; live(() => openSheet(invSheet())); };
ACT.invArea = el => { INV.area = el.dataset.arg; live(() => openSheet(invSheet())); };
ACT.invSearch = el => { INV.q = el.value; const p = el.selectionStart; openSheet(invSheet()); const i = $('#ivQ'); i.focus(); i.setSelectionRange(p, p); };
ACT.invStep = async el => { const [id, d] = el.dataset.arg.split('|'); const i = D.inv.find(x => x.id === id); i.qty = Math.max(0, (i.qty || 0) + Number(d)); if (SHEET_LIVE) SHEET_LIVE(); try { await api('inv-adjust', { changes: [{ id, delta: Number(d) }] }); await loadData(['inv']); if (SHEET_LIVE) SHEET_LIVE(); } catch (x) { toast(x.message); } };
ACT.invLowToList = async () => { const have = new Set(D.gitem.filter(g => !g.done).map(g => g.name.toLowerCase())); const items = D.inv.filter(i => i.area === INV.area && isLow(i) && !have.has(i.name.toLowerCase())).map(i => ({ name: i.name, unit: i.unit, category: i.location === 'Pet supplies' ? 'pet' : i.location === 'Bathroom' ? 'personal' : i.area === 'home' ? 'household' : guessCat(i.name) })); if (!items.length) return toast('They’re already on the list'); try { const r = await api('bulk-groceries', { items }); await loadData(['gitem']); toast(`${r.added} added to groceries`); } catch (x) { toast(x.message); } };
function invForm(i) {
  const x = i || { name: '', qty: 1, unit: '', area: INV.area, location: LOC[INV.area][0], expires: '', min: null, category: '', notes: '' };
  const locs = [...new Set([...LOC.pantry, ...LOC.home, ...D.inv.map(v => v.location), x.location])];
  return `<h2>${i ? 'Edit item' : 'Add to inventory'}</h2><form data-act="invSave" data-arg="${i ? esc(i.id) : ''}">
  <div class="field"><label for="ivN">Item</label><input id="ivN" maxlength="50" value="${esc(x.name)}" required></div>
  ${grid2(`<div class="field"><label for="ivQn">How many</label><input id="ivQn" inputmode="decimal" value="${esc(x.qty)}"></div><div class="field"><label for="ivU">Unit</label><input id="ivU" maxlength="14" value="${esc(x.unit)}" placeholder="e.g. lb, cans"></div>`)}
  <div class="field"><label for="ivL">Where it’s kept</label><select id="ivL">${locs.map(l => `<option ${l === x.location ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></div>
  ${grid2(`<div class="field"><label for="ivE">Use by (optional)</label><input id="ivE" type="date" value="${esc(x.expires)}"></div><div class="field"><label for="ivM">Running low at</label><input id="ivM" inputmode="decimal" value="${esc(x.min ?? '')}" placeholder="e.g. 2"></div>`)}
  <div class="field"><label for="ivNo">Notes (optional)</label><input id="ivNo" maxlength="200" value="${esc(x.notes)}"></div>
  <button class="btn">${i ? 'Save' : 'Add'}</button></form>
  ${i ? `${(i.history || []).length ? `<h3 style="font-size:16px;margin:16px 0 6px">Recent changes</h3><div class="glass card list" style="padding:2px 14px">${i.history.slice().reverse().slice(0, 8).map(h => `<div class="li small"><span class="grow">${h.from == null ? 'Added' : `${esc(+h.from)} → ${esc(+h.to)}`}${h.why ? ` · ${esc(h.why)}` : ''}</span><span class="dim tiny">${esc(nameOf(h.by))} · ${esc(new Date(h.at).toLocaleDateString())}</span></div>`).join('')}</div>` : ''}<div class="btns"><button type="button" class="btn bad" data-act="invDelete" data-arg="${esc(i.id)}">Remove</button></div>` : ''}`;
}
ACT.invNew = () => { SHEET_LIVE = null; openSheet(invForm(null)); };
ACT.invOpen = el => { SHEET_LIVE = null; openSheet(invForm(D.inv.find(x => x.id === el.dataset.arg))); };
ACT.invSave = async (el, e) => { e.preventDefault(); const id = el.dataset.arg, old = id && D.inv.find(x => x.id === id), loc = $('#ivL').value; const item = { name: $('#ivN').value, qty: $('#ivQn').value || 0, unit: $('#ivU').value, location: loc, area: LOC.home.includes(loc) ? 'home' : LOC.pantry.includes(loc) ? 'pantry' : (old ? old.area : INV.area), expires: $('#ivE').value, min: $('#ivM').value, notes: $('#ivNo').value }; if (old) Object.assign(item, { id, version: old.version }); if (await save('inv', item)) { INV.area = item.area; ACT.openInv({ dataset: { arg: item.area } }); } };
ACT.invDelete = async el => { if (await remove('inv', el.dataset.arg)) ACT.openInv({ dataset: { arg: INV.area } }); };
const LOC_FOR = { dairy: 'Refrigerator', meat: 'Refrigerator', produce: 'Refrigerator', frozen: 'Freezer', household: 'Household storage', pet: 'Pet supplies', personal: 'Bathroom' };
const findInv = name => { const n = name.toLowerCase(); return D.inv.find(i => i.name.toLowerCase() === n) || D.inv.find(i => n.includes(i.name.toLowerCase()) || i.name.toLowerCase().includes(n)); };

// ---------- shopping mode ----------
function shopSheet() {
  const items = D.gitem, left = items.filter(i => !i.done), pct = items.length ? Math.round((items.length - left.length) / items.length * 100) : 0;
  const groups = CATS.map(([k, n]) => [n, items.filter(i => i.category === k && (!HIDE_DONE || !i.done)).sort((a, b) => a.done - b.done || a.name.localeCompare(b.name))]).filter(g => g[1].length);
  return `<div class="spread"><h2 style="margin:0">${ico('cart')} Shopping</h2><span class="head" style="font-size:20px">${pct}%</span></div><p class="dim small" style="margin:4px 0 8px">${left.length} of ${items.length} left</p>
  <div style="height:10px;background:var(--surface2);border-radius:9px;margin-bottom:12px;overflow:hidden"><i style="display:block;height:100%;width:${pct}%;background:var(--accent)"></i></div>
  <form data-act="gAdd" class="row" style="gap:8px;margin-bottom:12px"><input id="gN" placeholder="Forgot something?" maxlength="60" class="grow" autocomplete="off" aria-label="Add an item"><button class="btn" style="width:auto;padding:12px 16px">Add</button></form>
  ${groups.map(([n, list]) => `<p class="small" style="margin:14px 2px 6px;color:var(--accent);font-weight:700">${esc(n)}</p>${list.map(i => `<button type="button" class="glass row" style="width:100%;padding:14px;border-radius:16px;margin-bottom:8px;min-height:64px;text-align:left" data-act="gTick" data-arg="${esc(i.id)}" aria-pressed="${i.done}"><span style="width:34px;height:34px;border-radius:50%;border:2px solid ${i.done ? 'var(--accent)' : 'var(--dim)'};background:${i.done ? 'var(--accent)' : 'transparent'};color:var(--accent-ink);display:grid;place-items:center;flex:none;font-weight:800">${i.done ? '✓' : ''}</span><span class="grow" style="font-size:18px;${i.done ? 'text-decoration:line-through;opacity:.5' : ''}">${esc(i.name)}${i.qty != null ? ` <span class="dim small">${esc(+i.qty)}${i.unit ? ' ' + esc(i.unit) : ''}</span>` : ''}</span></button>`).join('')}`).join('') || '<p class="dim">Nothing on the list.</p>'}
  <div class="btns"><button type="button" class="btn ghost" data-act="gHide">${HIDE_DONE ? 'Show checked' : 'Hide checked'}</button><button type="button" class="btn" data-act="shopDone">Done shopping</button></div>`;
}
ACT.openShop = () => { HIDE_DONE = false; live(() => openSheet(shopSheet())); };
ACT.shopDone = () => {
  const got = D.gitem.filter(i => i.done); if (!got.length) return toast('Check off what you bought first');
  SHEET_LIVE = null;
  openSheet(`<h2>Put it away</h2><p class="dim small" style="margin:-6px 0 12px">Update the pantry with what you bought? Uncheck anything you don’t keep track of.</p>
  <div class="glass card" style="padding:6px 14px">${got.map(i => { const m = findInv(i.name); return `<label class="row" style="padding:8px 0"><input type="checkbox" data-put="${esc(i.id)}" data-inv="${m ? esc(m.id) : ''}" ${['household', 'personal', 'other'].includes(i.category) && !m ? '' : 'checked'} style="width:24px;height:24px"><span class="grow">${esc(i.name)}<span class="dim tiny" style="display:block">${m ? `+${esc(i.qty || 1)} to ${esc(m.name)} (${esc(m.location)})` : `New in ${esc(LOC_FOR[i.category] || 'Pantry')}`}</span></span></label>`; }).join('')}</div>
  <button type="button" class="btn" data-act="putAway">Update pantry & clear the list</button><button type="button" class="btn ghost" style="margin-top:10px" data-act="putSkip">Just clear the checked items</button>`);
};
async function finishTrip() { const got = D.gitem.filter(i => i.done); await save('trip', { date: todayIso(), items: got.map(i => i.name) }); for (const i of got) await api('remove', { id: i.id }).catch(() => {}); await loadData(['gitem', 'inv']); }
ACT.putAway = async () => {
  const changes = [], fresh = [];
  document.querySelectorAll('[data-put]').forEach(c => { if (!c.checked) return; const g = D.gitem.find(x => x.id === c.dataset.put); if (!g) return; if (c.dataset.inv) changes.push({ id: c.dataset.inv, delta: g.qty || 1, why: 'bought' }); else fresh.push(g); });
  try {
    if (changes.length) await api('inv-adjust', { changes });
    for (const g of fresh) { const loc = LOC_FOR[g.category] || 'Pantry'; await api('save', { kind: 'inv', item: { name: g.name, qty: g.qty || 1, unit: g.unit, location: loc, area: LOC.home.includes(loc) ? 'home' : 'pantry' } }); }
    await finishTrip(); closeSheet(); refresh(); toast('Pantry updated 🧺');
  } catch (x) { toast(x.message); }
};
ACT.putSkip = async () => { await finishTrip(); closeSheet(); refresh(); toast('List cleared'); };

// ---------- cooked it: take ingredients out of the pantry (reviewed first, never automatic) ----------
ACT.mealCooked = el => {
  const m = D.meal.find(x => x.id === el.dataset.arg), r = m && D.recipe.find(x => x.id === m.recipeId); if (!r) return;
  const rows = (r.ingredients || []).map((g, k) => { const i = findInv(g.name); const sameUnit = i && (i.unit || '') === (g.unit || ''); return { k, g, i, amt: sameUnit && g.qty != null ? g.qty : 1, on: !!i && sameUnit }; });
  SHEET_LIVE = null;
  openSheet(`<h2>We made ${esc(r.name)}</h2><p class="dim small" style="margin:-6px 0 12px">Take these out of the pantry? Only checked lines change. Different units aren’t converted, so check those yourself.</p>
  <div class="glass card" style="padding:6px 14px">${rows.map(x => `<div class="row" style="padding:8px 0"><input type="checkbox" data-ded="${x.i ? esc(x.i.id) : ''}" ${x.on ? 'checked' : ''} ${x.i ? '' : 'disabled'} style="width:24px;height:24px" aria-label="${esc(x.g.name)}"><span class="grow">${esc(ingText(x.g))}<span class="dim tiny" style="display:block">${x.i ? `${esc(x.i.name)}: ${esc(+x.i.qty)} ${esc(x.i.unit || '')} on hand` : 'Not in the pantry'}</span></span>${x.i ? `<input data-amt="${esc(x.i.id)}" inputmode="decimal" value="${esc(+x.amt)}" aria-label="Amount used" style="width:70px">` : ''}</div>`).join('') || '<p class="dim">This recipe has no ingredients listed.</p>'}</div>
  <button type="button" class="btn" data-act="mealCookedSave" data-arg="${esc(m.id)}">Update pantry</button><button type="button" class="btn ghost" style="margin-top:10px" data-act="mealCookedSkip" data-arg="${esc(m.id)}">Just mark it as made</button>`);
};
async function markMade(id) { const m = D.meal.find(x => x.id === id); if (m && !m.done) { const { kind, owner, updated, updatedBy, ...rest } = m; await save('meal', { ...rest, kind: m.kind, done: true }); } }
ACT.mealCookedSave = async el => { const changes = []; document.querySelectorAll('[data-ded]').forEach(c => { if (c.checked && c.dataset.ded) { const a = Number(document.querySelector(`[data-amt="${c.dataset.ded}"]`).value) || 0; if (a > 0) changes.push({ id: c.dataset.ded, delta: -a, why: 'cooked' }); } }); try { if (changes.length) await api('inv-adjust', { changes }); await loadData(['inv']); await markMade(el.dataset.arg); closeSheet(); refresh(); toast('Pantry updated'); } catch (x) { toast(x.message); } };
ACT.mealCookedSkip = async el => { await markMade(el.dataset.arg); closeSheet(); refresh(); };

// ---------- notes ----------
let NV = { f: 'all', q: '' };
const NOTE_COLORS = { default: 'var(--surface)', blue: '#2C4566', lavender: '#43386A', sage: '#33493F', rose: '#5A3540', sand: '#54493A' };
const noteBg = c => document.documentElement.dataset.mode === 'light' ? { default: 'var(--surface)', blue: '#DCE6F3', lavender: '#E7E0F4', sage: '#DFE9DC', rose: '#F3DEE1', sand: '#F1E8D8' }[c] : NOTE_COLORS[c];
function notesSheet() {
  const q = NV.q.toLowerCase();
  const list = Organize.sort('notes',D.note.filter(n => (NV.f === 'archived' ? n.archived : !n.archived) && (NV.f === 'all' || NV.f === 'archived' || n.visibility === NV.f) && (!q || (n.title + ' ' + n.body + ' ' + n.checklist.map(c => c.t).join(' ')).toLowerCase().includes(q)))
    .sort((a, b) => ((b.pins || []).includes(ME.id) - (a.pins || []).includes(ME.id)) || b.updated - a.updated));
  return `<div class="spread"><h2 style="margin:0">Notes</h2><button type="button" class="btn" style="width:auto;padding:10px 16px" data-act="noteNew">+ New</button></div>
  <div class="chips" style="margin:12px 0">${[['all', 'All'], ['shared', 'Shared'], ['private', 'Just me'], ['surprise', 'Surprises'], ['archived', 'Archived']].map(([k, n]) => `<button type="button" class="chip ${NV.f === k ? 'on' : ''}" data-act="noteFilter" data-arg="${k}">${n}</button>`).join('')}</div>
  ${Organize.sortBar('notes',[['pin','Pinned first'],...Organize.sorts],[['all','All'],['favorite','Pinned']])}
  <input id="ntQ"  placeholder="Search notes" value="${esc(NV.q)}" data-act="noteSearch" aria-label="Search notes" style="margin-bottom:12px">
  <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px">${list.map(n => `<button type="button" style="text-align:left;background:${noteBg(n.color)};border:1px solid var(--line);border-radius:16px;padding:12px;min-height:96px" data-act="noteOpen" data-arg="${esc(n.id)}"><div class="spread"><b class="small">${esc(n.title || 'Untitled')}</b><span class="tiny">${(n.pins || []).includes(ME.id) ? '📌' : ''}${n.visibility === 'private' ? '🔒' : n.visibility === 'surprise' ? (n.revealed ? '🎁' : '🤫') : ''}</span></div><p class="dim tiny" style="margin:6px 0 0;display:-webkit-box;-webkit-line-clamp:4;-webkit-box-orient:vertical;overflow:hidden">${esc(n.body || n.checklist.map(c => (c.done ? '☑ ' : '☐ ') + c.t).join('\n'))}</p></button>`).join('')}</div>
  ${list.length ? '' : '<p class="dim">No notes here.</p>'}`;
}
ACT.openNotes = () => { NV = { f: 'all', q: '' }; live(() => openSheet(notesSheet())); };
ACT.noteFilter = el => { NV.f = el.dataset.arg; live(() => openSheet(notesSheet())); };
ACT.noteSearch = el => { NV.q = el.value; const p = el.selectionStart; openSheet(notesSheet()); const i = $('#ntQ'); i.focus(); i.setSelectionRange(p, p); };
function noteView(n) {
  const mine = n.owner === ME.id, pinned = (n.pins || []).includes(ME.id);
  return `<div class="spread"><h2 style="margin:0">${esc(n.title || 'Untitled')}</h2><button type="button" class="iconbtn" data-act="notePin" data-arg="${esc(n.id)}" aria-pressed="${pinned}" aria-label="${pinned ? 'Unpin' : 'Pin'}">${Four.icon('pin')}</button></div>
  <p class="dim tiny">${n.visibility === 'shared' ? 'Shared' : n.visibility === 'private' ? '🔒 Only you can see this' : n.revealed ? '🎁 Surprise — revealed' : `🤫 Surprise — hidden from ${esc(PARTNER ? PARTNER.name : 'your partner')}${n.autoReveal ? ` until ${esc(longDate(n.revealOn))}` : ' until you reveal it'}`}${mine ? '' : ` · by ${esc(nameOf(n.owner))}`}</p>
  ${n.body ? `<div class="glass card" style="white-space:pre-wrap">${esc(n.body)}</div>` : ''}
  ${n.checklist.length ? `<div class="glass card" style="padding:6px 14px">${n.checklist.map(c => `<label class="row" style="padding:8px 0"><input type="checkbox" data-act="noteCheck" data-arg="${esc(n.id)}|${esc(c.id)}" ${c.done ? 'checked' : ''} style="width:22px;height:22px"><span style="${c.done ? 'text-decoration:line-through;opacity:.6' : ''}">${esc(c.t)}</span></label>`).join('')}</div>` : ''}
  <div class="btns">${mine || n.visibility === 'shared' ? `<button type="button" class="btn ghost" data-act="noteEdit" data-arg="${esc(n.id)}">Edit</button>` : ''}${mine && n.visibility === 'surprise' && !n.revealed ? `<button type="button" class="btn" data-act="noteReveal" data-arg="${esc(n.id)}">Reveal now</button>` : ''}</div>
  <div class="btns">${mine || n.visibility === 'shared' ? `<button type="button" class="btn ghost" data-act="noteArchive" data-arg="${esc(n.id)}">${n.archived ? 'Unarchive' : 'Archive'}</button><button type="button" class="btn bad" data-act="noteDelete" data-arg="${esc(n.id)}">Delete</button>` : ''}</div>`;
}
function noteForm(n) {
  const x = n || { title: '', body: '', checklist: [], color: 'default', visibility: 'shared', revealOn: '', autoReveal: false, category: '' };
  return `<h2>${n ? 'Edit note' : 'New note'}</h2><form data-act="noteSave" data-arg="${n ? esc(n.id) : ''}">
  <div class="field"><label for="nfT">Title</label><input id="nfT" maxlength="80" value="${esc(x.title)}"></div>
  <div class="field"><label for="nfB">Note</label>${ta('nfB', x.body, 6)}</div>
  <div class="field"><label for="nfC">Checklist (one per line, optional)</label>${ta('nfC', x.checklist.map(c => c.t).join('\n'), 3)}</div>
  <div class="field"><label>Color</label><div class="swatches">${Object.keys(NOTE_COLORS).map(c => `<label class="swatch ${x.color === c ? 'on' : ''}" style="background:${noteBg(c)};display:grid;place-items:center"><input type="radio" name="nfCol" value="${c}" ${x.color === c ? 'checked' : ''} class="sr" aria-label="${c}"></label>`).join('')}</div></div>
  ${n && n.owner === ME.id && n.visibility !== 'shared' ? `<div class="field"><label for="nfV">Who can see it</label><select id="nfV" data-act="nfVis"><option value="shared">Both of us</option><option value="private" ${x.visibility === 'private' ? 'selected' : ''}>Just me</option><option value="surprise" ${x.visibility === 'surprise' ? 'selected' : ''}>Surprise (hidden until I reveal it)</option></select></div>
  <div id="nfS" ${x.visibility === 'surprise' ? '' : 'hidden'}>${grid2(`<div class="field"><label for="nfR">Reveal on (optional)</label><input id="nfR" type="date" value="${esc(x.revealOn)}"></div><label class="row" style="margin-top:28px"><input id="nfA" type="checkbox" ${x.autoReveal ? 'checked' : ''} style="width:22px;height:22px"><span class="small">Reveal automatically that day</span></label>`)}</div>
  <p class="dim tiny" style="margin:-4px 2px 12px">This older note is hidden from your partner by the server. Surprise Mode can encrypt it on your phone instead.</p>` : `<p class="dim tiny" style="margin:-4px 2px 12px">Shared with both of you. For something private or a surprise, <button type="button" data-act="openSurprise" style="text-decoration:underline;color:var(--accent)">use Surprise Mode</button> — it’s encrypted on your phone.</p>`}
  <button class="btn">Save</button></form>`;
}
ACT.nfVis = el => { $('#nfS').hidden = el.value !== 'surprise'; };
ACT.noteNew = () => { SHEET_LIVE = null; openSheet(noteForm(null)); };
ACT.noteOpen = el => { const id = el.dataset.arg; live(() => { const n = D.note.find(x => x.id === id); if (n) openSheet(noteView(n)); else closeSheet(); }); };
ACT.noteEdit = el => { SHEET_LIVE = null; openSheet(noteForm(D.note.find(x => x.id === el.dataset.arg))); };
const noteItem = (n, over = {}) => ({ id: n.id, version: n.version, title: n.title, body: n.body, checklist: n.checklist, category: n.category, color: n.color, visibility: n.visibility, revealOn: n.revealOn, autoReveal: n.autoReveal, revealed: n.revealed, archived: n.archived, ...over });
ACT.noteSave = async (el, e) => {
  e.preventDefault(); const id = el.dataset.arg, old = id && D.note.find(x => x.id === id);
  const lines = $('#nfC').value.split('\n').map(s => s.trim()).filter(Boolean).map(t => (old && old.checklist.find(c => c.t === t)) || { t, done: false });
  const col = (document.querySelector('[name=nfCol]:checked') || {}).value || 'default';
  const item = { title: $('#nfT').value, body: $('#nfB').value, checklist: lines, color: col, visibility: $('#nfV') ? $('#nfV').value : (old ? old.visibility : 'shared'), revealOn: $('#nfR') ? $('#nfR').value : '', autoReveal: $('#nfA') ? $('#nfA').checked : false, revealed: old ? old.revealed : false, archived: old ? old.archived : false, category: old ? old.category : '' };
  if (old) Object.assign(item, { id, version: old.version });
  const r = await save('note', item); if (r) { ACT.noteOpen({ dataset: { arg: r.id } }); toast('Saved'); }
};
ACT.noteCheck = async el => { const [id, cid] = el.dataset.arg.split('|'); const n = D.note.find(x => x.id === id); await save('note', noteItem(n, { checklist: n.checklist.map(c => c.id === cid ? { ...c, done: el.checked } : c) })); if (SHEET_LIVE) SHEET_LIVE(); };
ACT.notePin = async el => { const n = D.note.find(x => x.id === el.dataset.arg); try { await api('note-pin', { id: n.id, on: !(n.pins || []).includes(ME.id) }); await loadData(['note']); if (SHEET_LIVE) SHEET_LIVE(); } catch (x) { toast(x.message); } };
ACT.noteReveal = async el => { try { await api('note-reveal', { id: el.dataset.arg }); await loadData(['note']); if (SHEET_LIVE) SHEET_LIVE(); toast('Revealed 🎁'); } catch (x) { toast(x.message); } };
ACT.noteArchive = async el => { const n = D.note.find(x => x.id === el.dataset.arg); if (await save('note', noteItem(n, { archived: !n.archived }))) ACT.openNotes(); };
ACT.noteDelete = async el => { if (await remove('note', el.dataset.arg)) { ACT.openNotes(); toast('Deleted'); } };

// ---------- garage ----------
function vehDue(v) {
  const out = [], miles = v.mileage || 0;
  for (const r of v.rules || []) {
    let left = null, days = null;
    if (r.miles && r.lastMiles != null) left = r.lastMiles + r.miles - miles;
    if (r.months && r.lastDate) { const d = new Date(r.lastDate + 'T12:00:00Z'); d.setUTCMonth(d.getUTCMonth() + r.months); days = daysTo(d.toISOString().slice(0, 10)); }
    const st = (left != null && left <= 0) || (days != null && days < 0) ? 'overdue' : (left != null && left <= 500) || (days != null && days <= 30) ? 'soon' : 'ok';
    out.push({ name: r.name, left, days, st, rule: r, never: r.lastMiles == null && !r.lastDate });
  }
  for (const [k, n] of [['inspection', 'Inspection'], ['registration', 'Registration'], ['insurance', 'Insurance renewal']]) if (v[k]) { const days = daysTo(v[k]); out.push({ name: n, days, st: days < 0 ? 'overdue' : days <= 30 ? 'soon' : 'ok', renewal: true }); }
  return out;
}
const dueText = x => [x.left != null ? (x.left <= 0 ? `${Math.abs(Math.round(x.left))} mi overdue` : `in ${Math.round(x.left).toLocaleString()} mi`) : '', x.days != null ? (x.days < 0 ? `${-x.days} days overdue` : x.days === 0 ? 'today' : `in ${x.days} days`) : ''].filter(Boolean).join(' or ') || (x.never ? 'No service logged yet' : '');
const vName = v => v.nickname || [v.year, v.make, v.model].filter(Boolean).join(' ');
function garageSheet() {
  return `<div class="spread"><h2 style="margin:0">Garage</h2><button type="button" class="btn" style="width:auto;padding:10px 16px" data-act="vehNew">+ Add</button></div>
  <div style="margin-top:12px">${D.vehicle.map(v => { const d = vehDue(v).filter(x => x.st !== 'ok'); return `<button type="button" class="glass card" style="width:100%;text-align:left" data-act="vehOpen" data-arg="${esc(v.id)}"><div class="spread"><b style="font-size:18px">${ico('car')} ${esc(vName(v))}</b>${d.length ? `<span class="tag" style="color:${d.some(x => x.st === 'overdue') ? 'var(--bad)' : 'var(--warn)'}">${d.length} due</span>` : ''}</div><span class="dim small">${esc([[v.year, v.make, v.model, v.trim].filter(Boolean).join(' '), v.mileage ? `${v.mileage.toLocaleString()} mi` : '', v.owner ? nameOf(v.owner) : ''].filter(Boolean).join(' · '))}</span></button>`; }).join('') || '<div class="glass card"><p class="dim" style="margin:0">Add your cars for oil changes, maintenance, inspection and registration reminders.</p></div>'}</div>`;
}
ACT.openGarage = () => live(() => openSheet(garageSheet()));
function vehView(v) {
  const due = vehDue(v);
  return `<div class="spread"><h2 style="margin:0">${esc(vName(v))}</h2><button type="button" class="tag" data-act="vehEdit" data-arg="${esc(v.id)}">Edit</button></div><p class="dim small">${esc([[v.year, v.make, v.model, v.trim].filter(Boolean).join(' '), v.owner ? nameOf(v.owner) + '’s' : ''].filter(Boolean).join(' · '))}</p>
  <form data-act="vehMiles" data-arg="${esc(v.id)}" class="glass card row" style="gap:10px"><span class="grow"><span class="dim tiny" style="display:block">Mileage${v.mileageAt ? ` · updated ${esc(whenLabel(v.mileageAt).toLowerCase())}` : ''}</span><input id="vmM" inputmode="numeric" value="${esc(v.mileage ?? '')}" aria-label="Current mileage" style="margin-top:4px"></span><button class="btn" style="width:auto;padding:12px 16px;align-self:flex-end">Update</button></form>
  <div class="glass card" style="padding:8px 14px"><h3>${ico('timer')}Coming up</h3>${due.sort((a, b) => ({ overdue: 0, soon: 1, ok: 2 })[a.st] - ({ overdue: 0, soon: 1, ok: 2 })[b.st]).map(x => `<div class="row" style="padding:7px 0"><span class="dot" style="background:${x.st === 'overdue' ? 'var(--bad)' : x.st === 'soon' ? 'var(--warn)' : 'var(--ok)'}"></span><span class="grow">${esc(x.name)}<span class="dim tiny" style="display:block">${esc(dueText(x))}</span></span><span class="tag">${x.st === 'overdue' ? 'Overdue' : x.st === 'soon' ? 'Soon' : 'OK'}</span></div>`).join('') || '<p class="dim small">Add maintenance like “Oil change every 5,000 mi or 6 months” in Edit.</p>'}</div>
  <div class="glass card" style="padding:8px 14px"><h3>${ico('note')}Log service, repair or mod</h3><form data-act="vehLog" data-arg="${esc(v.id)}">${grid2(`<div class="field"><label for="vlD">Date</label><input id="vlD" type="date" value="${esc(todayIso())}"></div><div class="field"><label for="vlM">Mileage</label><input id="vlM" inputmode="numeric" value="${esc(v.mileage ?? '')}"></div>`)}
    ${grid2(`<div class="field"><label for="vlT">Type</label><select id="vlT"><option value="service">Service</option><option value="repair">Repair</option><option value="mod">Modification</option><option value="inspection">Inspection</option></select></div><div class="field"><label for="vlR">Counts as</label><select id="vlR"><option value="">—</option>${(v.rules || []).map(r => `<option value="${esc(r.id)}">${esc(r.name)}</option>`).join('')}</select></div>`)}
    <div class="field"><label for="vlW">What was done</label><input id="vlW" maxlength="80" placeholder="e.g. Oil and filter" required></div><div class="field"><label for="vlN">Notes (optional)</label><input id="vlN" maxlength="400"></div><button class="btn ghost">Add to history</button></form></div>
  <div class="glass card list" style="padding:2px 14px"><p class="small" style="margin:8px 0 2px;font-weight:700">History</p>${(v.records || []).slice().sort((a, b) => b.date.localeCompare(a.date)).map(r => `<div class="li"><span class="grow"><span style="display:block">${esc(r.title)} <span class="tag">${esc({ service: 'Service', repair: 'Repair', mod: 'Mod', inspection: 'Inspection' }[r.type])}</span></span><span class="dim tiny">${esc(new Date(r.date + 'T12:00:00Z').toLocaleDateString(undefined, { timeZone: 'UTC' }))}${r.miles ? ` · ${r.miles.toLocaleString()} mi` : ''}${r.notes ? ` · ${esc(r.notes)}` : ''}</span></span></div>`).join('') || '<div class="li dim small">Nothing logged yet.</div>'}</div>`;
}
ACT.vehOpen = el => { const id = el.dataset.arg; live(() => { const v = D.vehicle.find(x => x.id === id); if (v) openSheet(vehView(v)); }); };
const vehItem = (v, over = {}) => ({ id: v.id, version: v.version, year: v.year, make: v.make, model: v.model, trim: v.trim, nickname: v.nickname, owner: v.owner, mileage: v.mileage, mileageAt: v.mileageAt, notes: v.notes, inspection: v.inspection, registration: v.registration, insurance: v.insurance, rules: v.rules, records: v.records, ...over });
function vehForm(v) {
  const x = v || { year: null, make: '', model: '', trim: '', nickname: '', owner: ME.id, notes: '', inspection: '', registration: '', insurance: '', rules: [{ name: 'Oil change', miles: 5000, months: 6 }, { name: 'Tire rotation', miles: 7500, months: 0 }] };
  return `<h2>${v ? 'Edit vehicle' : 'Add a vehicle'}</h2><form data-act="vehSave" data-arg="${v ? esc(v.id) : ''}"><div class="field"><label for="vfN">Nickname</label><input id="vfN" maxlength="40" value="${esc(x.nickname)}"></div>
  <div style="display:grid;grid-template-columns:80px minmax(0,1fr) minmax(0,1fr);gap:8px"><div class="field"><label for="vfY">Year</label><input id="vfY" inputmode="numeric" value="${esc(x.year ?? '')}"></div><div class="field"><label for="vfMk">Make</label><input id="vfMk" maxlength="30" value="${esc(x.make)}"></div><div class="field"><label for="vfMo">Model</label><input id="vfMo" maxlength="30" value="${esc(x.model)}"></div></div>
  ${grid2(`<div class="field"><label for="vfT">Trim</label><input id="vfT" maxlength="30" value="${esc(x.trim)}"></div><div class="field"><label for="vfO">Whose</label><select id="vfO"><option value="">Shared</option>${people().map(p => `<option value="${esc(p.id)}" ${x.owner === p.id ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select></div>`)}
  <div class="field"><label for="vfR">Maintenance — one per line: name | miles | months</label>${ta('vfR', (x.rules || []).map(r => `${r.name} | ${r.miles || ''} | ${r.months || ''}`).join('\n'), 4)}<p class="dim tiny" style="margin:4px 2px 0">Example: Oil change | 5000 | 6. Log a service with “Counts as” to restart its countdown.</p></div>
  <div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px"><div class="field"><label for="vfI">Inspection due</label><input id="vfI" type="date" value="${esc(x.inspection)}"></div><div class="field"><label for="vfG">Registration due</label><input id="vfG" type="date" value="${esc(x.registration)}"></div><div class="field"><label for="vfS">Insurance renews</label><input id="vfS" type="date" value="${esc(x.insurance)}"></div></div>
  <div class="field"><label for="vfNo">Notes</label>${ta('vfNo', x.notes, 3)}</div><button class="btn">Save</button></form>${v ? `<div class="btns"><button type="button" class="btn bad" data-act="vehDelete" data-arg="${esc(v.id)}">Remove</button></div>` : ''}<p class="dim tiny" style="margin-top:10px">No costs here — DayWeaver keeps money out on purpose.</p>`;
}
ACT.vehNew = () => { SHEET_LIVE = null; openSheet(vehForm(null)); };
ACT.vehEdit = el => { SHEET_LIVE = null; openSheet(vehForm(D.vehicle.find(x => x.id === el.dataset.arg))); };
ACT.vehSave = async (el, e) => {
  e.preventDefault(); const id = el.dataset.arg, old = id && D.vehicle.find(x => x.id === id);
  const rules = $('#vfR').value.split('\n').map(l => l.split('|').map(s => s.trim())).filter(p => p[0]).map(([name, mi, mo]) => { const o = old && old.rules.find(r => r.name === name); return { ...(o || {}), name, miles: Number(mi) || 0, months: Number(mo) || 0 }; });
  const base = { nickname: $('#vfN').value, year: $('#vfY').value || null, make: $('#vfMk').value, model: $('#vfMo').value, trim: $('#vfT').value, owner: $('#vfO').value, rules, inspection: $('#vfI').value, registration: $('#vfG').value, insurance: $('#vfS').value, notes: $('#vfNo').value };
  const r = await save('vehicle', old ? vehItem(old, base) : { ...base, records: [] }); if (r) ACT.vehOpen({ dataset: { arg: r.id } });
};
ACT.vehMiles = async (el, e) => { e.preventDefault(); const v = D.vehicle.find(x => x.id === el.dataset.arg), m = Number($('#vmM').value); if (!(m >= 0)) return toast('Enter the mileage'); if (await save('vehicle', vehItem(v, { mileage: m, mileageAt: todayIso() }))) { if (SHEET_LIVE) SHEET_LIVE(); toast('Mileage updated — reminders recalculated'); } };
ACT.vehLog = async (el, e) => {
  e.preventDefault(); const v = D.vehicle.find(x => x.id === el.dataset.arg), miles = Number($('#vlM').value) || null, date = $('#vlD').value, rid = $('#vlR').value;
  const rec = { date, miles, type: $('#vlT').value, title: $('#vlW').value, notes: $('#vlN').value };
  const rules = (v.rules || []).map(r => r.id === rid ? { ...r, lastMiles: miles ?? r.lastMiles, lastDate: date } : r);
  if (await save('vehicle', vehItem(v, { records: [...(v.records || []), rec], rules, mileage: Math.max(v.mileage || 0, miles || 0), mileageAt: miles && miles >= (v.mileage || 0) ? date : v.mileageAt }))) { if (SHEET_LIVE) SHEET_LIVE(); toast('Logged'); }
};
ACT.vehDelete = async el => { if (await remove('vehicle', el.dataset.arg)) ACT.openGarage(); };
ACT.logService = () => { if (!D.vehicle.length) return ACT.vehNew(); if (D.vehicle.length === 1) return ACT.vehOpen({ dataset: { arg: D.vehicle[0].id } }); ACT.openGarage(); };

// ---------- Home: what needs doing ----------
function homeHousehold(sel) {
  const t = todayIso(), dueTasks = openTasks(x => x.due && x.due <= sel && (x.due >= t || sel === t)), pets = dueTasks.filter(x => x.petId), chores = dueTasks.filter(x => !x.petId);
  const exp = D.inv.filter(i => i.expires && daysTo(i.expires) <= 3), low = D.inv.filter(isLow);
  const veh = D.vehicle.flatMap(v => vehDue(v).filter(x => x.st !== 'ok').map(x => ({ ...x, v })));
  const routines = D.routine.filter(appliesToday).filter(r => doneToday(r).length < r.steps.length);
  const out = {};
  out.chores = `<section class="glass card"><div class="spread"><h3>${ico('check')}Responsibilities</h3><button type="button" class="tag" data-act="openChores">All</button></div>${chores.map(taskRow).join('') || `<p class="dim small" style="margin:6px 0 0">${D.task.length ? 'Nothing due. 🎉' : 'Add chores and they’ll show up here on the day.'}</p>`}
    ${sel === t && routines.length ? routines.map(r => `<button type="button" class="row" style="width:100%;padding:7px 0;text-align:left" data-act="routineOpen" data-arg="${esc(r.id)}">${ico('sparkles')}<span class="grow">${esc(r.name)}</span><span class="dim small">${doneToday(r).length}/${r.steps.length}</span></button>`).join('') : ''}</section>`;
  if (D.pet.length) out.pets = `<section class="glass card"><div class="spread"><h3>${ico('paw')}Pet care</h3><button type="button" class="tag" data-act="openPets">Pets</button></div>${sel===t?feedingProgress():''}${Atlas.pets(sel)}${pets.map(taskRow).join('')}</section>`;
  if (sel === t && (veh.length || exp.length || low.length)) out.alerts = `<section class="glass card"><h3>${ico('timer')}Heads up</h3>
    ${veh.map(x => `<button type="button" class="row" style="width:100%;padding:6px 0;text-align:left" data-act="vehOpen" data-arg="${esc(x.v.id)}">${ico('car')}<span class="grow">${esc(vName(x.v))}: ${esc(x.name)}<span class="dim tiny" style="display:block">${esc(dueText(x))}</span></span></button>`).join('')}
    ${exp.length ? `<button type="button" class="row" style="width:100%;padding:6px 0;text-align:left" data-act="openInv">${ico('box')}<span class="grow">${exp.length} item${exp.length === 1 ? '' : 's'} expiring soon<span class="dim tiny" style="display:block">${esc(exp.slice(0, 3).map(i => i.name).join(', '))}</span></span></button>` : ''}
    ${low.length ? `<button type="button" class="row" style="width:100%;padding:6px 0;text-align:left" data-act="openInv">${ico('cart')}<span class="grow">${low.length} running low<span class="dim tiny" style="display:block">${esc(low.slice(0, 3).map(i => i.name).join(', '))}</span></span></button>` : ''}</section>`;
  return out;
}

