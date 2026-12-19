// Shared calendar and timeline ribbons.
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
 return {forPeople,ribbons};
})();
