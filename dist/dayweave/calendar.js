'use strict';
// ---------- Calendar ----------
let CALM_M = null, CALV = 'month', CALF = { me: true, partner: true, events: true, meals: true };

let calOwner;
function initCalendar() {
  if(calOwner!==ME.id){
    calOwner=ME.id;const view=Organize.get('calendar');
    CALV=['month','week','agenda','timeline','free'].includes(view)?view:'month';
    CALM_M=null;CALF={me:true,partner:true,events:true,meals:true};
  }
}
function viewCalendar() {
  initCalendar();
  const today = dayParts().iso; CALM_M = CALM_M || today.slice(0, 7);
  const seg = `<div class="seg calendar-seg" role="tablist">${[['month', 'Month'], ['week', 'Week'], ['agenda', 'Agenda'], ['timeline', 'Timeline'],['free','Free']].map(([k, n]) => `<button type="button" role="tab" aria-selected="${CALV === k}" class="${CALV === k ? 'on' : ''}" data-act="calView" data-arg="${k}">${n}</button>`).join('')}</div>`;

  const actions=`<div class="dw-cal-tools">${Refine.chip("importShots","Scan shifts")}${['timeline','free'].includes(CALV)?'':`<button class="chip" data-act="calFilters">Filters${Object.values(CALF).includes(false)?' •':''}</button>`}<button class="chip" data-act="calMore">More ···</button></div>`;
  const filt=clashCard();
  if(CALV==='free')return topBar('Calendar')+seg+actions+filt+`<section class="glass card"><h3>Shared availability</h3><p class="dim small">Free time · 7 AM to 11 PM. Together shows shared openings of at least an hour. ? means unconfirmed.</p><div class="list">${Array.from({length:14},(_,i)=>{
    const d=isoAdd(today,i),[text,desc]=ourTimeText(ourTime(d));
    const conflicts=CLASH.list.filter(c=>c.date===d||c.day===d);
    return `<button data-act="dayOpen" data-arg="${d}"><span class="grow"><b>${esc(whenLabel(d))}</b><small>${esc(text)} · ${esc(desc)}</small>${conflicts.length?`<small style="color:var(--warn)">${conflicts.length} possible conflicts</small>`:''}${HomeHub.availability(d)}</span>${ico('chev')}</button>`;
  }).join('')}</div></section>`;
  if(CALV==='timeline')return topBar('Calendar')+seg+actions+filt+Daily.view();
  let body = '';
  if (CALV === 'month') {
    const [y, m] = CALM_M.split('-').map(Number), first = new Date(Date.UTC(y, m - 1, 1)), lead = first.getUTCDay(), n = new Date(Date.UTC(y, m, 0)).getUTCDate();
    const cells = []; for (let i = 0; i < lead; i++) cells.push('<span aria-hidden="true"></span>');
    for (let d = 1; d <= n; d++) { const iso = `${CALM_M}-${String(d).padStart(2, '0')}`; cells.push(`<button type="button" class="${iso === today ? 'today' : ''}" data-act="dayOpen" data-arg="${iso}" aria-label="${esc(longDate(iso))}${iso === today ? ', today' : ''}"><span>${d}</span>${calendarMarks(iso)}</button>`); }
    const label = first.toLocaleDateString(undefined, { timeZone: 'UTC', month: 'long', year: 'numeric' });
    body = `<section class="glass card"><div class="spread month87">${monthScene(CALM_M,n,today)}<button type="button" class="iconbtn" data-act="calMove" data-arg="-1" aria-label="Previous month"><svg viewBox="0 0 24 24"><path d="m15 18-6-6 6-6"/></svg></button><h2 style="font-size:19px">${esc(label)}</h2><button type="button" class="iconbtn" data-act="calMove" data-arg="1" aria-label="Next month">${ico('chev', '')}</button></div>
      <div class="cal" style="margin-top:12px">${['S', 'M', 'T', 'W', 'T', 'F', 'S'].map(d => `<span class="dow" aria-hidden="true">${d}</span>`).join('')}${cells.join('')}</div><details class="dw-fold"><summary>Calendar key</summary>${calendarKey()}</details>
      ${CALM_M !== today.slice(0, 7) ? `<button type="button" class="btn ghost" style="margin-top:12px" data-act="calToday">Today</button>` : ''}</section>`;
  } else {
    const start = CALV === 'week' ? isoAdd(today, -((new Date(today + 'T12:00:00Z').getUTCDay() + 6) % 7) + WEEK * 7) : today, n = CALV === 'week' ? 7 : 21;
    const rows = [];
    for (let i = 0; i < n; i++) {
      const iso = isoAdd(start, i), items = [];
      for (const p of people()) if ((p.me ? CALF.me : CALF.partner)) for (const s of shiftsOn(iso, p.id)) items.push(`<button type="button" class="row" style="width:100%;padding:5px 0;text-align:left" data-act="shiftOpen" data-arg="${esc(s.id)}"><span class="dot" style="background:${esc(p.color)}"></span><span class="grow">${esc(p.name)} · ${esc(s.workplace || STATUS[s.status] || 'Work')}</span><span class="small">${esc(shiftText(s))}</span></button>`);
      if (CALF.events) for (const e of eventsOn(iso)) items.push(eventRow(e));
      if (CALF.events) for (const pl of plansOn(iso)) items.push(planRow(pl));
      if (CALF.meals) for (const m of mealsOn(iso)) items.push(`<button type="button" class="row" style="width:100%;padding:5px 0;text-align:left" data-act="mealOpen" data-arg="${esc(m.id)}">${ico('utensils')}<span class="grow">${esc(m.name)}</span><span class="dim small">${esc(m.slot)}</span></button>`);
      const sleepLines=restRows(iso,true); if(sleepLines)items.push(sleepLines);
      if (CALV === 'agenda' && !items.length) continue;
      rows.push(`<section class="glass card" style="padding:14px"><button type="button" class="spread" style="width:100%" data-act="dayOpen" data-arg="${iso}"><b class="${iso === today ? '' : ''}">${esc(longDate(iso))}${iso === today ? ' · Today' : ''}</b>${ico('chev')}</button>${items.join('') || '<p class="dim small" style="margin:6px 0 0">Nothing yet</p>'}</section>`);
    }
    body = (CALV === 'week' ? `<div class="spread" style="margin-bottom:10px"><button type="button" class="iconbtn" data-act="weekMove" data-arg="-1" aria-label="Previous week"><svg viewBox="0 0 24 24"><path d="m15 18-6-6 6-6"/></svg></button><b>${WEEK === 0 ? 'This week' : WEEK === 1 ? 'Next week' : WEEK === -1 ? 'Last week' : esc(longDate(start))}</b><button type="button" class="iconbtn" data-act="weekMove" data-arg="1" aria-label="Next week">${ico('chev', '')}</button></div>` : '') + (rows.join('') || '<p class="dim">Nothing in the next three weeks yet.</p>');
  }
  return `${topBar('Calendar')}${seg}${actions}${filt}${body}`;
}
let WEEK = 0;
ACT.calView = el => { CALV = el.dataset.arg; Organize.put('calendar',CALV); show('calendar'); };
ACT.calFilter = el => { CALF[el.dataset.arg] = !CALF[el.dataset.arg]; show('calendar');ACT.calFilters(); };
ACT.weekMove = async el => { WEEK += Number(el.dataset.arg); await ensureRange(isoAdd(dayParts().iso, WEEK * 7)); show('calendar'); };
ACT.calMove = async el => { const [y, m] = CALM_M.split('-').map(Number); const d = new Date(Date.UTC(y, m - 1 + Number(el.dataset.arg), 1)); CALM_M = d.toISOString().slice(0, 7); await ensureRange(CALM_M + '-15'); show('calendar'); };
ACT.calToday = () => { CALM_M = null; show('calendar'); };

// ---------- one day ----------
function daySheet(iso) {
  const o = ourTime(iso), [oh, os] = ourTimeText(o);
  return `<h2>${esc(longDate(iso))}</h2><button class="chip" data-act="createDay" data-arg="${iso}">Create here</button><button class="chip" style="margin-bottom:12px" data-act="tlDate" data-arg="${iso}">View timeline</button>
  <div class="glass card"><h3>${ico('briefcase')}Work</h3>${people().map(p => { const sh = shiftsOn(iso, p.id); return `<div style="padding:6px 0"><div class="row"><span class="dot" style="background:${esc(p.color)}"></span><b class="grow">${esc(p.name)}</b>${sh.length ? '' : '<span class="tag">Not confirmed</span>'}</div>${sh.map(s => `<button type="button" class="row" style="width:100%;padding:6px 0 6px 24px;text-align:left" data-act="shiftOpen" data-arg="${esc(s.id)}"><span class="grow">${esc(shiftText(s))}${s.workplace ? ` · ${esc(s.workplace)}` : ''}${s.notes ? `<span class="dim tiny" style="display:block">${esc(s.notes)}</span>` : ''}</span>${p.me||ME.scheduleAdmin ? ico('chev') : ''}</button>`).join('')}</div>`; }).join('')}
    <div class="btns"><button type="button" class="btn ghost" data-act="shiftNew" data-arg="${iso}">${ME.scheduleAdmin?'+ Add shift':'+ My shift'}</button><button type="button" class="btn ghost" data-act="shiftOff" data-arg="${iso}">I’m off</button></div></div>
  ${ourPanel(iso,true)}
  <div class="glass card"><div class="spread"><h3>☾ Sleep</h3><button class="chip" data-act="sleepEdit" data-arg="${iso}">My plan</button></div>
  ${restRows(iso)}${restOverlap(iso)}<button class="tag" data-act="sleepNap" data-arg="${iso}">+ Nap</button></div>
  ${tripsOn(iso).map(t => `<button type="button" class="glass card row" style="width:100%;text-align:left" data-act="tripOpen" data-arg="${esc(t.id)}">${ico('plane')}<span class="grow"><b>${esc(t.name)}</b><span class="dim tiny" style="display:block">Day ${tripDays(t).indexOf(iso) + 1} of ${tripDays(t).length}${t.destination ? ' · ' + esc(t.destination) : ''}</span></span>${ico('chev')}</button>`).join('')}
  ${loosePlansCard(iso)}
  <div class="glass card"><div class="spread"><h3>${ico('calendar')}Events</h3><button type="button" class="tag" data-act="eventNew" data-arg="${iso}">+ Event</button></div>${eventsOn(iso).map(eventRow).join('') || Edition.empty(0,'Nothing planned.')}</div>
  <div class="glass card"><h3>${ico('utensils')}Meals</h3>${['breakfast', 'lunch', 'dinner'].map(s => { const m = mealsOn(iso).filter(x => x.slot === s); return `<button type="button" class="row" style="width:100%;padding:7px 0;text-align:left" data-act="mealSlot" data-arg="${iso}|${s}"><span class="grow" style="text-transform:capitalize">${s}</span><span class="${m.length ? '' : 'dim'}">${m.length ? m.map(x => esc(x.name)).join(', ') : '+ Add'}</span></button>`; }).join('')}</div>`;
}
ACT.dayOpen = el => { const iso = el.dataset.arg; live(() => openSheet(daySheet(iso))); };

// ---------- shifts ----------
const scheduleMember=()=>$('#scheduleFor')?.value||ME.id;
function schedulePicker(id=ME.id,action=''){
  if(!ME.scheduleAdmin||!PARTNER)return '';
  return `<div class="field"><label for="scheduleFor">Work schedule for</label><select id="scheduleFor" ${action?'data-act="'+action+'"':''}>${[ME,PARTNER].map(p=>`<option value="${esc(p.id)}" ${id===p.id?'selected':''}>${esc(p.name)}${p===ME?' (me)':''}</option>`).join('')}</select></div>`;
}
function presets(uid=ME.id) { const seen = new Map(); for (const s of D.shift.filter(s => s.owner === uid && WORKS.includes(s.status)).sort((a, b) => b.updated - a.updated)) { const k = `${s.start}|${s.end}|${s.workplace}`; if (!seen.has(k)) seen.set(k, s); if (seen.size >= 4) break; } return [...seen.values()]; }
function shiftForm(s, iso) {
  const st = s ? s.status : 'scheduled', isWork = WORKS.includes(st), pr = presets();
  return `<h2>${s ? 'Edit shift' : 'Add a shift'}</h2><form data-act="shiftSave" data-arg="${s ? esc(s.id) : ''}">
  ${s?`<p class="small">Schedule for <b>${esc(nameOf(s.owner||ME.id))}</b></p>`:schedulePicker()}<div class="field"><label for="shD">Date</label><input id="shD" type="date" value="${esc(s ? s.date : iso)}" required></div>
  <div class="field"><label for="shS">Status</label><select id="shS" data-act="shiftStatus">${Object.entries(STATUS).map(([k, v]) => `<option value="${k}" ${k === st ? 'selected' : ''}>${v}</option>`).join('')}</select></div>
  <div id="shTimes" ${isWork ? '' : 'hidden'}>${pr.length && !s ? `<div class="chips" style="margin-bottom:10px">${pr.map(p => `<button type="button" class="chip" data-act="shiftPreset" data-arg="${esc(p.start)}|${esc(p.end)}|${esc(p.workplace)}">${esc(p.workplace || 'Shift')} ${esc(tfmt(tmin(p.start)))}–${esc(tfmt(tmin(p.end)))}</button>`).join('')}</div>` : ''}
    <div class="two" style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px"><div class="field"><label for="shA">Starts</label><input id="shA" type="time" value="${esc(s ? s.start : '08:00')}"></div><div class="field"><label for="shB">Ends</label><input id="shB" type="time" value="${esc(s ? s.end : '16:00')}"></div></div>
    <p class="dim tiny" style="margin:-6px 2px 12px">If it ends earlier than it starts, it counts as an overnight shift.</p>
    <div class="field"><label for="shW">Workplace or role (optional)</label><input id="shW" maxlength="40" value="${esc(s ? s.workplace : '')}" placeholder="e.g. Patrol"></div></div>
  <div class="field"><label for="shN">Notes (optional)</label><input id="shN" maxlength="200" value="${esc(s ? s.notes : '')}"></div>
  <button class="btn">${s ? 'Save' : 'Add shift'}</button></form>
  ${s ? `<div class="btns"><button type="button" class="btn bad" data-act="shiftDelete" data-arg="${esc(s.id)}">Delete</button></div>` : ''}
  <p class="dim tiny" style="margin:12px 2px 0">Shifts never repeat — each date is its own. Use Bulk add to fill a whole week at once.</p>`;
}
ACT.shiftNew = el => openSheet(shiftForm(null, el.dataset.arg));
ACT.shiftOpen = el => { const s = D.shift.find(x => x.id === el.dataset.arg); if (!s) return; if (s.owner !== ME.id && !ME.scheduleAdmin) { toast(`Only ${nameOf(s.owner)} can change their shifts`); return; } openSheet(shiftForm(s)); };
ACT.shiftStatus = el => { $('#shTimes').hidden = !WORKS.includes(el.value); };
ACT.shiftPreset = el => { const [a, b, w] = el.dataset.arg.split('|'); $('#shA').value = a; $('#shB').value = b; $('#shW').value = w; };
ACT.shiftSave = async (el, e) => {
  e.preventDefault(); const id = el.dataset.arg, old = id && D.shift.find(x => x.id === id), status = $('#shS').value;
  const item = { scheduleFor:old?.owner||scheduleMember(), date: $('#shD').value, status, notes: $('#shN').value, ...(WORKS.includes(status) ? { start: $('#shA').value, end: $('#shB').value, workplace: $('#shW').value } : {}) };
  if (old) Object.assign(item, { id, version: old.version });
  if (await save('shift', item)) { closeSheet(); refresh(); toast(old ? 'Shift saved' : 'Shift added'); }
};
ACT.shiftOff = async el => { if (await save('shift', { date: el.dataset.arg, status: 'off' })) { toast('Marked as a day off'); refresh(); } };
ACT.shiftDelete = async el => { if (await remove('shift', el.dataset.arg)) { closeSheet(); refresh(); toast('Shift deleted'); } };

// bulk entry: one row per day of a week, each saved as its own dated shift
let BW = 0;
function bulkSheet(uid=ME.id) {
  const today = dayParts().iso, mon = isoAdd(today, -((new Date(today + 'T12:00:00Z').getUTCDay() + 6) % 7) + BW * 7), pr = presets(uid);
  return `<h2>Bulk add shifts</h2>${schedulePicker(uid,'bulkOwner')}<button type="button" class="btn ghost" style="margin-bottom:12px" data-act="importShots">${Four.icon('camera')} Or add them from screenshots</button><div class="spread" style="margin-bottom:10px"><button type="button" class="iconbtn" data-act="bulkWeek" data-arg="-1" aria-label="Previous week"><svg viewBox="0 0 24 24"><path d="m15 18-6-6 6-6"/></svg></button><b>Week of ${esc(new Date(mon + 'T12:00:00Z').toLocaleDateString(undefined, { timeZone: 'UTC', month: 'short', day: 'numeric' }))}</b><button type="button" class="iconbtn" data-act="bulkWeek" data-arg="1" aria-label="Next week">${ico('chev', '')}</button></div>
  ${pr.length ? `<p class="dim tiny" style="margin:0 2px 6px">Fill every day set to “Work” with:</p><div class="chips" style="margin-bottom:10px">${pr.map(p => `<button type="button" class="chip" data-act="bulkPreset" data-arg="${esc(p.start)}|${esc(p.end)}|${esc(p.workplace)}">${esc(p.workplace || 'Shift')} ${esc(tfmt(tmin(p.start)))}–${esc(tfmt(tmin(p.end)))}</button>`).join('')}</div>` : ''}
  <form data-act="bulkSave">${[0, 1, 2, 3, 4, 5, 6].map(i => { const iso = isoAdd(mon, i), has = shiftsOn(iso, uid); return `<div class="glass" style="padding:10px 12px;border-radius:14px;margin-bottom:8px" data-day="${iso}"><div class="spread"><b class="small">${esc(new Date(iso + 'T12:00:00Z').toLocaleDateString(undefined, { timeZone: 'UTC', weekday: 'short', month: 'short', day: 'numeric' }))}</b>${has.length ? `<span class="tag">Has ${has.length}</span>` : ''}</div>
    <select aria-label="Status" data-k="st" style="margin-top:6px"><option value="">— Not set</option><option value="scheduled">Work</option><option value="off">Day off</option><option value="pto">PTO</option><option value="sick">Sick</option><option value="vacation">Vacation</option></select><div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px;margin-top:6px"><input type="time" aria-label="Starts" data-k="a" value="08:00"><input type="time" aria-label="Ends" data-k="b" value="16:00"></div><input data-k="w" aria-label="Workplace" placeholder="Workplace (optional)" maxlength="40" style="margin-top:6px"></div>`; }).join('')}
  <button class="btn">Save these days</button></form><p class="dim tiny" style="margin:10px 2px 0">Each day is saved as its own shift. Nothing repeats, and days you leave on “—” aren’t touched.</p>`;
}
ACT.bulkOpen = () => { BW = 0; openSheet(bulkSheet()); };
ACT.bulkOwner=el=>openSheet(bulkSheet(el.value));
ACT.bulkWeek = el => { BW += Number(el.dataset.arg); openSheet(bulkSheet(scheduleMember())); };
ACT.bulkPreset = el => { const [a, b, w] = el.dataset.arg.split('|'); document.querySelectorAll('[data-day]').forEach(r => { if (r.querySelector('[data-k=st]').value === 'scheduled') { r.querySelector('[data-k=a]').value = a; r.querySelector('[data-k=b]').value = b; r.querySelector('[data-k=w]').value = w; } }); };
ACT.bulkSave = async (el, e) => {
  e.preventDefault(); const shifts = [];
  document.querySelectorAll('[data-day]').forEach(r => { const st = r.querySelector('[data-k=st]').value; if (!st) return; shifts.push(st === 'scheduled' ? { date: r.dataset.day, status: st, start: r.querySelector('[data-k=a]').value, end: r.querySelector('[data-k=b]').value, workplace: r.querySelector('[data-k=w]').value } : { date: r.dataset.day, status: st }); });
  if (!shifts.length) return toast('Set at least one day to Work or Off');
  try { const r = await api('bulk-shifts', { shifts, scheduleFor:scheduleMember() }); if(r.queued){DWPlus.overlay();saveSnap();closeSheet();refresh();return toast('Shifts waiting to sync')} await loadData(['shift']); closeSheet(); refresh(); toast(`${r.added} day${r.added === 1 ? '' : 's'} added${r.skipped ? ` · ${r.skipped} already there` : ''}`); } catch (x) { toast(x.message); }
};

// ---------- events ----------
function eventForm(ev, iso) {
  return `<h2>${ev ? 'Edit event' : 'New event'}</h2><form data-act="eventSave" data-arg="${ev ? esc(ev.id) : ''}">
  <div class="field"><label for="evT">Title</label><input id="evT" maxlength="80" value="${esc(ev ? ev.title : '')}" required></div>
  <div class="field"><label for="evD">Date</label><input id="evD" type="date" value="${esc(ev ? ev.date : iso)}" required></div>
  <label class="row" style="margin-bottom:12px"><input id="evAll" type="checkbox" style="width:22px;height:22px" ${ev && ev.allDay ? 'checked' : ''}><span>All day</span></label>
  <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px"><div class="field"><label for="evA">Starts</label><input id="evA" type="time" value="${esc(ev && ev.start || '18:00')}"></div><div class="field"><label for="evB">Ends</label><input id="evB" type="time" value="${esc(ev && ev.end || '19:00')}"></div></div>
  <div class="field"><label for="evC">Type</label><select id="evC">${[['personal', 'Personal'], ['shared', 'Together'], ['date', 'Date night'], ['appointment', 'Appointment'], ['birthday', 'Birthday'], ['anniversary', 'Anniversary'], ['custom', 'Other']].map(([k, n]) => `<option value="${k}" ${ev && ev.category === k ? 'selected' : ''}>${n}</option>`).join('')}</select></div>
  <div class="field"><label for="evL">Location (optional)</label><input id="evL" maxlength="80" value="${esc(ev ? ev.location : '')}"></div>
  <div class="field"><label for="evN">Notes (optional)</label><input id="evN" maxlength="300" value="${esc(ev ? ev.notes : '')}"></div>
  <div class="field"><label for="evV">Who can see it</label><select id="evV"><option value="shared">Both of us</option><option value="private" ${ev && ev.visibility === 'private' ? 'selected' : ''}>Just me (shows as “busy”)</option></select></div>
  <label class="row" style="margin-bottom:14px"><input id="evBlk" type="checkbox" style="width:22px;height:22px" ${!ev || ev.blocks !== false ? 'checked' : ''}><span>Counts as busy for Our time</span></label>
  <button class="btn">${ev ? 'Save' : 'Add event'}</button></form>${ev ? `<div class="btns"><button type="button" class="btn bad" data-act="eventDelete" data-arg="${esc(ev.id)}">Delete</button></div>` : ''}`;
}
ACT.eventNew = el => openSheet(eventForm(null, el.dataset.arg));
ACT.eventOpen = el => { const ev = D.event.find(x => x.id === el.dataset.arg); if (!ev || ev.busy) return; if (ev.owner !== ME.id) { openSheet(`<h2>${esc(ev.title)}</h2><p>${esc(longDate(ev.date))} · ${ev.allDay ? 'All day' : `${esc(tfmt(tmin(ev.start)))} – ${esc(tfmt(tmin(ev.end)))}`}</p>${ev.location ? `<p class="dim">${esc(ev.location)}</p>` : ''}${ev.notes ? `<p>${esc(ev.notes)}</p>` : ''}<p class="dim small">Added by ${esc(nameOf(ev.owner))}. Only they can change it${ev.category === 'date' ? ' or rain-check it' : ''}.</p>`); return; } openSheet(eventForm(ev) + (ev.category === 'date' ? `<button type="button" class="btn ghost" style="margin-top:10px" data-act="rainCheck" data-arg="${esc(ev.id)}">☔ Can’t make it — save as a rain check</button>` : '')); };
ACT.eventSave = async (el, e) => {
  e.preventDefault(); const id = el.dataset.arg, old = id && D.event.find(x => x.id === id);
  const item = { title: $('#evT').value, date: $('#evD').value, allDay: $('#evAll').checked, start: $('#evA').value, end: $('#evB').value, category: $('#evC').value, location: $('#evL').value, notes: $('#evN').value, visibility: $('#evV').value, blocks: $('#evBlk').checked, ideaId: old ? old.ideaId || '' : '' };
  if (old) Object.assign(item, { id, version: old.version });
  if (await save('event', item)) { closeSheet(); refresh(); toast('Saved'); }
};
ACT.eventDelete = async el => { if (await remove('event', el.dataset.arg)) { closeSheet(); refresh(); toast('Deleted'); } };


// Progress is based on the household day. Past months show the completed
// illustration and future months open on their first day.
function monthScene(month,total,today){
 const theme=document.documentElement.dataset.theme,m=+month.slice(-2);
 const p=month<today.slice(0,7)?1:month>today.slice(0,7)?0:(+today.slice(-2)-1)/(total-1);
 const winter=(m===12||m<=2)&&ThemeGallery.snowy(theme),fall=m>=9&&m<=11,spring=m>=3&&m<=5;
 const shade=winter?'#e6f5ff':fall?'#ffa35b':spring?'#ffcadf':'#b7eda3';
 const rand=i=>Math.abs(Math.sin(i*31.41+m)*991)%1;
 let art='';
 const tree=(x,y,len,a,depth,id)=>{
   const u=x+Math.sin(a)*len,v=y-Math.cos(a)*len;
   art+='<path d="M'+x+' '+y+' L'+u+' '+v+'" stroke="#161631" stroke-width="'+(depth*.72+.65)+'"/>';
   if(depth){
     tree(u,v,len*.74,a-.54,depth-1,id*2);tree(u,v,len*.79,a+.6,depth-1,id*2+1);
   }else{
     const leaf=fall&&rand(id)<p?'#f47842':shade;
     art+='<circle cx="'+u+'" cy="'+v+'" r="'+(winter?1+p*3:2+p*4+rand(id)*2)+'" fill="'+leaf+'" opacity=".84"/>';
   }
 };
 tree(307,99,30,-.24,4,1);
 for(let i=0;i<8+Math.floor(p*35);i++){
   const x=Math.round(rand(i+120)*360),y=rand(i)*76+3;
   art+='<ellipse cx="'+x+'" cy="'+y+'" rx="'+(winter?1:1.9)+'" ry="1" transform="rotate('+i*31+' '+x+' '+y+')" fill="'+shade+'" opacity=".72"/>';
 }
 const rise=93-p*(winter?11:5);
 const bg=DWLook.art(theme)?'<img alt="" src="/dayweave/scenes/'+esc(theme)+'.webp">':'';
 return bg+'<svg aria-hidden="true" viewBox="0 0 360 96" preserveAspectRatio="none"><circle cx="'+(50+p*50)+'" cy="'+(33-16*Math.sin(p*Math.PI))+'" r="9" fill="#fff4cc"/>'+art+'<path d="M0 '+rise+' Q80 '+(rise-15)+' 190 '+(rise+1)+' T360 '+(rise-5)+' V96H0Z" fill="'+(winter?shade:'#142339')+'" opacity=".85"/></svg>';
}
