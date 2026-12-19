// Time projection and day threads are read-only views of the same household calendar.
const Schedule25=(()=>{
 function forPeople(who=people(),live=false,goal,forId){
   return DWMatch.calendar(D,who.map(p=>{
     let sleep=sleepPlan(p.id);
     if(goal&&p.id===forId)sleep={...DWRest.defaults,...sleep,goal:Math.max(goal,sleep?.goal||0)};
     return {id:p.id,sleep,buffers:(p.me?ME.prefs:PARTNER)?.buffers};
   }),live?{iso:todayIso(),min:dayParts().hour*60+new Date().getMinutes()}:{});
 }
 function ribbons(day){
   const ps=people();if(ps.length!==2)return '';
   const rows=ps.map(p=>forPeople([p]).day(day)),all=forPeople().day(day);
   const colors=ps.map((p,i)=>/^#[0-9a-f]{6}$/i.test(p.color)?p.color:i?'#ff9dc1':'#75dbff');
   const shared=D.event.filter(x=>x.date===day&&!x.busy&&x.visibility!=='private'&&['shared','date'].includes(x.category)&&x.blocks!==false);
   const joint=t=>shared.some(x=>x.allDay||t>=tmin(x.start)&&(t<tmin(x.end)||x.end<x.start))||D.meal.some(m=>m.date===day&&m.time&&(!m.who?.length||m.who.length===2)&&t>=tmin(m.time)&&t<tmin(m.time)+(m.duration||30));
   const curves=[[],[]];let phase=0;
   for(let i=0;i<=288;i++){
     const t=i*5, together=joint(t),busy=rows.map(r=>r.rows.filter(([a,b])=>a<=t&&b>t).map(x=>x[2]));
     phase=together?phase+Math.PI/6:0;
     for(let j=0;j<2;j++){
       let y=39+(j?1:-1)*(together?8*Math.sin(phase):busy.some(x=>x.length)?24:all.known?6:15);
       const prev=curves[j].at(-1);if(prev)y=prev.y+(y-prev.y)*(together?.65:.33);
       curves[j].push({x:i+6,y,sleep:busy[j].some(s=>s.startsWith('sleep'))});
     }
   }
   const line=curves.map((curve,j)=>{
     let s='';
     for(let i=1;i<curve.length;){
       let end=i;while(end<curve.length-1&&curve[end+1].sleep===curve[i].sleep)end++;
       const path=curve.slice(i-1,end+1).map(p=>p.x+','+p.y.toFixed(2)).join(' ');
       s+=`<polyline points="${path}" stroke="var(--bg)" stroke-width="5"/><polyline points="${path}" stroke="${colors[j]}" opacity="${curve[i].sleep?.36:1}" stroke-width="2.7"/>`;i=end+1;
     }return s;
   }).join('');
   const now=day===todayIso()?6+(dayParts().hour*60+new Date().getMinutes())/5:null;
   return `<section class="glass card strand" aria-label="Schedules by hour"><div class="spread">${ps.map((p,j)=>`<strong><i style="background:${colors[j]}"></i>${esc(p.name)}</strong>`).join('')}</div>
    <svg viewBox="0 0 300 93" width="100%" role="img" aria-label="Work separates the lines. Shared events and meals weave them together. Sleep is dimmed.">
    ${[0,6,12,18,24].map((h,i)=>`<path d="M${6+h*12} 5v69" stroke="currentColor" opacity=".16" stroke-dasharray="2 4"/><text x="${6+h*12}" y="89" font-size="10" text-anchor="${i===0?'start':i===4?'end':'middle'}" fill="currentColor">${['12a','6a','Noon','6p','12a'][i]}</text>`).join('')}
    <g fill="none" stroke-linecap="round" stroke-linejoin="round">${line}</g>
    ${now?`<path stroke="currentColor" d="M${now} 5v68"/><circle cx="${now}" cy="5" r="3" fill="currentColor"/>`:''}</svg>
    <div class="tiny dim">${all.known?'Close together when free · woven during shared plans · dim during sleep':'Add both schedules to confirm free time'}</div></section>`;
 }
 const current=()=>dayParts().hour*60+new Date().getMinutes();
 function clock(){return `<label class="dw-clock"><span>${tfmt(current())}</span><input type="range" aria-label="Preview today by time" min="0" max="1439" value="${current()}"><output>Slide to preview</output></label>`}
 let timer;
 function preview(input,reset=false){
   const sky=$('#root .dw-sky');if(!sky||!input.isConnected)return;
   const wrap=input.parentNode,d=todayIso(),m=reset?current():Number(input.value);
   wrap.firstElementChild.textContent=tfmt(m);input.setAttribute('aria-valuetext',tfmt(m));
   clearTimeout(timer);
   if(reset){
     input.value=m;wrap.lastElementChild.textContent='Slide to preview';sky.classList.remove('fast-time');sky.style.removeProperty('--preview-light');sky.querySelector('.fast-info')?.remove();return;
   }
   const phase=m<330||m>=1200?'Night':m<480?'Dawn':m<1020?'Day':'Dusk';
   const ps=people().map(p=>{
     const x=forPeople([p]).day(d),at=x.rows.find(([a,b])=>a<=m&&b>m);
     const entry=Daily.blocks(d).find(r=>r.busy&&r.who.includes(p.id)&&r.a<=m&&r.b>m);
     return p.name+' · '+(entry?(entry.act==='shiftOpen'?'working':entry.title):at?at[2]:x.known?'free':'unconfirmed');
   });
   const solar=(m-330)/870,alt=Math.max(0,Math.sin(solar*Math.PI));
   sky.style.setProperty('--sun-x',Math.round(16+solar*80)+'%');
   sky.style.setProperty('--sun-y',Math.round(85-alt*78)+'%');
   sky.style.setProperty('--sun-color',phase==='Night'?'#99b6ff33':phase==='Day'?'#ffefad59':'#ff9458b0');
   sky.style.setProperty('--project-filter','brightness('+(.62+alt*.63)+') saturate('+(phase==='Night'?.86:1.14)+')');
   const upcoming=Daily.blocks(d).filter(a=>a.a>m).sort((a,b)=>a.a-b.a)[0];
   sky.classList.add('fast-time');
   sky.style.setProperty('--preview-light',({Night:'#061338a8',Dawn:'#ffa58d61',Day:'#ffedaf20',Dusk:'#cf595e69'})[phase]);
   let info=sky.querySelector('.fast-info');if(!info){info=document.createElement('div');info.className='fast-info';sky.append(info)}
   info.innerHTML=`<b>${tfmt(m)} · ${phase}</b>${ps.map(s=>'<span>'+esc(s)+'</span>').join('')}<small>${upcoming?'Next · '+tfmt(upcoming.a)+' · '+esc(upcoming.title):'No later timed plans'}</small>`;
   wrap.lastElementChild.textContent='Preview · '+phase;
   timer=setTimeout(()=>preview(input,true),4500);
 }
 function install(){
   const target=e=>e.target.matches?.('.dw-clock input');
   document.addEventListener('input',e=>{if(target(e))preview(e.target)});
   for(const type of ['pointerup','pointercancel','focusout'])document.addEventListener(type,e=>{if(target(e))setTimeout(()=>preview(e.target,true),260)});
   setInterval(()=>{const input=$('.dw-clock input');if(input&&!$('.fast-info')&&document.activeElement!==input&&!document.hidden)preview(input,true)},30000);
 }
 return {forPeople,ribbons,clock,install};
})();

