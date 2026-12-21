// Daily calendar. Minutes are local to the household calendar date.
const Daily=(()=>{
  let chosen='', rendered='', minute=-1;
  const today=()=>todayIso(), clock=()=>restNow()%1440;
  function fields(item,key){
    const length=`<div class="field"><label for="${key}Duration">Minutes</label><input type="number" inputmode="numeric" min="1" max="720" id="${key}Duration" value="${esc(item?.duration||30)}"></div>`;
    const start=`<div class="field"><label for="mlTm">Time (optional)</label><input type="time" id="mlTm" value="${esc(item?.time||'')}"></div>`;
    return (key==='ml'?grid2(start+length):length)+'<p class="dim tiny" style="margin:-4px 0 14px">Leave the time blank to keep this flexible. Timed plans reserve the minutes shown.</p>';
  }
  function blocks(day){
    const all=people().map(p=>p.id), prev=isoAdd(day,-1), rows=[];
    function add(date,start,end,row){
      if(date!==day&&date!==prev)return;
      const a=start-(date===prev?1440:0), b=end-(date===prev?1440:0);
      if(b<=0||a>=1440||b<=a)return;
      rows.push({busy:true,...row,a:Math.max(0,a),b:Math.min(1440,b),carry:a<0,until:b});
    }
    for(const s of D.shift){
      if(!['scheduled','completed'].includes(s.status))continue;
      add(s.date,tmin(s.start),tmin(s.end)+(s.overnight?1440:0),{
        title:nameOf(s.owner)+' · Work',icon:'briefcase',color:colorOf(s.owner),who:[s.owner],
        act:'shiftOpen',arg:s.id,move:(s.owner===ME.id||ME.scheduleAdmin)&&s.status==='scheduled'});
    }
    for(const e of D.event){
      const a=e.allDay?0:tmin(e.start),b=e.allDay?1440:tmin(e.end);
      const shared=!e.busy&&['shared','date'].includes(e.category);
      add(e.date,a,b<a?b+1440:b===a?a+15:b,{
        title:e.busy?nameOf(e.owner)+' · Busy (private)':e.title,icon:shared?'heart':'calendar',
        color:shared?'var(--dw-primary)':colorOf(e.owner),who:shared?all:[e.owner],allDay:e.allDay,
        busy:e.blocks!==false,act:e.busy?'':'eventOpen',arg:e.id,move:e.owner===ME.id&&!e.busy});
    }
    for(const m of D.meal){
      if(!m.time)continue;
      const a=tmin(m.time);
      add(m.date,a,a+(m.duration||30),{title:m.slot[0].toUpperCase()+m.slot.slice(1)+' · '+m.name,
        who:m.who?.length?m.who:all,icon:'utensils',color:'#ffcf8b',act:'mealOpen',arg:m.id,move:true});
    }
    for(const t of D.task){
      if(!t.time||t.done)continue;
      const a=tmin(t.time);
      add(t.due,a,a+(t.duration||30),{title:(t.who&&t.assign!=='both'&&t.assign!=='either'?nameOf(t.who)+' · ':'')+t.title,icon:'check',color:'var(--dw-secondary)',
        who:t.assign==='both'||t.assign==='either'||!t.who?all:[t.who],either:t.assign==='either',act:'taskOpen',arg:t.id,move:true});
    }
    for(const f of D.favor){
      if(f.state!=='accepted'||!f.time)continue;
      const a=tmin(f.time);
      add(f.date,a,a+f.duration,{title:nameOf(f.to)+' · '+f.title,who:[f.to],icon:'check',color:colorOf(f.to),act:'favors',arg:f.id});
    }
    return rows;
  }
  function entries(day){
    const rows=blocks(day), prev=isoAdd(day,-1);
    for(const p of people()){
      for(const w of restOn(day,p.id)){
        const carry=w.a<DWRest.base(day);
        rows.push({a:w.from,b:w.to,until:w.b-DWRest.base(day),busy:true,carry,icon:'moon',color:sleepPlan(p.id)?.color||'#c6afff',
          wake:carry&&!w.nap&&!w.live&&w.to<1440?{length:w.b-w.a,goal:sleepPlan(p.id)?.goal}:null,
          who:[p.id],title:p.name+' · '+(w.nap?'Nap':w.live?'Sleeping':w.auto?'Suggested sleep':'Planned sleep'),
          act:p.me?'sleepEdit':'',arg:w.iso|| (carry?prev:day),move:p.me&&!w.nap&&!w.live});
      }
    }
    // Half-open intervals. Adjacent plans and separate people's shifts can coexist.
    for(const r of rows){
      if(!r.busy)continue;
      const hits=rows.filter(s=>s!==r&&s.busy&&r.a<s.b&&s.a<r.b&&s.who.some(id=>r.who.includes(id)));
      for(const s of hits){
        const flexible=r.either?r:s.either?s:null;
        if(flexible&&flexible.who.some(uid=>!rows.some(x=>x!==flexible&&x.busy&&x.who.includes(uid)&&x.a<flexible.b&&x.b>flexible.a)))continue;
        const overlap=Math.min(r.b,s.b)-Math.max(r.a,s.a);
        if(!r.clash||overlap>r.clash.minutes)r.clash={minutes:overlap,title:s.title};
      }
    }
    const shared=ourTime(day);
    const windows=shared.kind==='allday'?[[420,1380]]:shared.windows||[];
    for(const [a,b] of windows){
      const start=day===today()?Math.max(clock(),a):a, can=day>=today()&&b-start>=15;
      rows.push({a,b,until:b,free:true,title:'Free together',icon:'heart',color:'#85f0cc',act:can?'restActivity':'',arg:day+'|'+start+'|'+b});
    }
    // Keep the real overnight interval for clash detection. Show its wake time on the morning it ends.
    for(const r of rows)if(r.wake&&!r.clash){
      r.title=nameOf(r.who[0])+' · Wake up';
      r.display=r.b;
      r.summary=restDuration(r.wake.length)+' planned'+(r.wake.goal&&r.wake.length>=r.wake.goal?' · Goal met':'');
    }
    return rows.sort((x,y)=>(x.display??x.a)-(y.display??y.a)||x.b-y.b);
  }
  function row(r){
    const warn=r.clash, tag=r.act?'button':'div', action=r.act?`type="button" data-act="${r.act}" data-arg="${esc(r.arg)}"`:'';
    const time=r.allDay?'All day':tfmt(r.display??r.a), label=r.free&&r.act?'Plan +':warn&&r.move?'Move':'';
    const detail=r.summary?r.summary:r.allDay?'All day':(r.carry?'Overnight · ':'')+'Until '+tfmt(r.until)+(r.until>1440?' tomorrow':'');
    return `<div class="dt-row ${warn?'dt-warn':r.free?'dt-free':''}" style="--dot:${esc(r.color)}">
      <span class="dt-time">${time.replace(' ','<small>')}</small></span><i></i>
      <${tag} ${action} class="glass dt-item">
        <span class="dt-icon">${r.icon==='moon'?'☾':ico(r.icon)}</span>
        <span class="dt-copy"><strong>${esc(r.title)}</strong><small>${esc(detail)}${r.free?' · '+restDuration(r.b-r.a):''}${r.busy===false?' · Nonblocking':''}</small>
        ${warn?`<small class="dt-alert">Overlaps ${esc(warn.title)} by ${restDuration(warn.minutes)}</small>`:''}</span>
        ${label?`<span class="dt-action">${label}</span>`:''}
      </${tag}></div>`;
  }
  function flexible(day){
    const list=[];
    const item=(act,id,title,sub)=>list.push(`<button class="row dt-loose" data-act="${act}" data-arg="${esc(id)}"><span class="grow">${esc(title)}</span><span class="dim tiny">${esc(sub)}</span>${ico('chev')}</button>`);
    for(const s of shiftsOn(day))if(!['scheduled','completed'].includes(s.status))item('shiftOpen',s.id,nameOf(s.owner),STATUS[s.status]);
    for(const m of mealsOn(day))if(!m.time)item('mealOpen',m.id,m.name,m.slot);
    for(const t of D.task)if(t.due===day&&!t.time&&!t.done)item('taskOpen',t.id,t.title,'Chore');
    for(const f of D.favor)if(f.date===day&&!f.time&&f.state==='accepted')item('favors',f.id,f.title,nameOf(f.to));
    for(const p of plansOn(day))list.push(planRow(p));
    return list.length?`<section class="glass card"><h3>Without a set time</h3>${list.join('')}</section>`:'';
  }
  function view(){
    const t=today(),day=chosen||t, rows=entries(day);
    rendered=day;minute=clock();
    const marker=`<div class="dt-now"><b>${tfmt(minute)}</b><em></em><strong>NOW</strong></div>`;
    const list=rows.map(row);
    if(day===t)list.splice(rows.filter(r=>(r.display??r.a)<=minute).length,0,marker);
    const unknown=PARTNER&&people().some(p=>!confirmed(day,p.id));
    return `<section id="daily" aria-label="Daily timeline">
      <div class="spread dt-head"><button class="chip" aria-label="Previous day" data-act="tlDate" data-arg="${isoAdd(day,-1)}">‹</button>
      <button data-act="tlPick" aria-label="Choose date, ${esc(longDate(day))}"><b>${esc(longDate(day))}${day.slice(0,4)!==t.slice(0,4)?', '+day.slice(0,4):''}</b></button>
      <button class="chip" aria-label="Next day" data-act="tlDate" data-arg="${isoAdd(day,1)}">›</button></div>
      ${day!==t?'<button class="chip dt-today" data-act="tlDate">Today</button>':''}
      ${Atlas.timeline(rows,day)}<details class="dw-fold"><summary>Schedule ribbons</summary>${Schedule25.ribbons(day)}</details><div class="dt-line">${list.join('')}</div>
      ${!rows.length?'<p class="dim small">Nothing timed yet. Add a shift, meal or event below.</p>':''}
      ${flexible(day)}
      ${unknown?'<p class="dim small">Confirm both work schedules or mark days off to see shared openings.</p>':''}
      <div class="btns"><button class="btn ghost" data-act="dayOpen" data-arg="${day}">Day details</button><button class="btn" data-act="eventNew" data-arg="${day}">+ Event</button></div>
      <div class="btns"><button class="chip" data-act="shiftNew" data-arg="${day}">+ Shift</button><button class="chip" data-act="tlMeal">+ Meal</button><button class="chip" data-act="taskNew" data-arg='${JSON.stringify({due:day})}'>+ Chore</button></div>
    </section>`;
  }
  function install(){
    ACT.tlPick=()=>openSheet(`<h2>Choose a day</h2><form data-act="tlJump"><div class="field"><label for="tlDay">Date</label><input required type="date" id="tlDay" min="1900-01-01" max="2100-12-31" value="${rendered}"></div><button class="btn">Show timeline</button></form>`);
    ACT.tlJump=(el,e)=>{e.preventDefault();ACT.tlDate({dataset:{arg:$('#tlDay').value}})};
    ACT.tlMeal=()=>openSheet(mealForm(null,rendered,'dinner'));
    ACT.tlDate=async el=>{
      const day=el.dataset.arg||today(),owner=ME;
      if(day<'1900-01-01'||day>'2100-12-31')return toast('Choose a year from 1900 to 2100.');
      try{
        await ensureRange(isoAdd(day,-1));await ensureRange(isoAdd(day,1));
        if(owner!==ME)return;
        if(!RANGE||isoAdd(day,-1)<RANGE.from||isoAdd(day,1)>RANGE.to)return toast('Connect to load that date.');
        chosen=day===today()?'':day;CALV='timeline';closeSheet();show('calendar');scrollTo(0,0);
      }catch(e){toast(e.message)}
    };
    const tick=()=>{
      const node=$('#daily');
      if(!node||document.hidden||!ME||document.body.classList.contains('gated'))return;
      if(rendered===(chosen||today())&&(rendered!==today()||minute===clock()))return;
      const focus=document.activeElement, active=node.contains(focus)?[focus.dataset.act,focus.dataset.arg]:null;
      node.outerHTML=view();
      if(active)Array.from(document.querySelectorAll('#daily button')).find(b=>b.dataset.act===active[0]&&b.dataset.arg===active[1])?.focus({preventScroll:true});
    };
    setInterval(tick,10000);document.addEventListener('visibilitychange',tick);
  }
  return {install,view,blocks,entries,fields};
})();
