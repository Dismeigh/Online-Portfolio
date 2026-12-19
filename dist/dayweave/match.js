// Shared household wall-clock calculations for the planner and scheduled checks.
globalThis.DWMatch=(()=>{
 const plus=(d,n)=>DWRest.date(DWRest.base(d)+1440*n);
 const labels={sat:'A Saturday off together',run:'Three days off together',movie:'A shared movie night',evening:'An evening opens up'};
 const offset={morning:[360,720],afternoon:[720,1020],evening:[1020,1260],tonight:[1140,1410]};
 function confirmed(shifts,id,d){
   const list=shifts.filter(s=>s.owner===id&&s.date===d);
   return list.some(s=>['off','pto','vacation','scheduled','completed'].includes(s.status))&&!list.some(s=>s.pending||s.status==='sick');
 }
 function gaps(rows,lo,hi,min=1){
   const out=[];let start=lo;
   for(const [a,b] of rows){
     if(start>=hi)break;
     if(Math.min(hi,a)-start>=min)out.push([start,Math.min(hi,a)]);
     start=Math.max(start,b);
   }
   if(hi-start>=min)out.push([start,hi]);
   return out;
 }
 function calendar(D,people,now={},skip=''){
   const ids=people.map(p=>p.id),includes=id=>ids.includes(id);

   const cache=new Map(),min=DWRest.min;
   function day(d){
     if(cache.has(d))return cache.get(d);
     const rows=[],base=DWRest.base(d),next=plus(d,1);
     let known=people.length>0,off=known,early=false;
     const add=(date,a,b,reason)=>{
       const delta=DWRest.base(date)-base;
       if(a+delta<1440&&b+delta>0&&b>a)rows.push([Math.max(0,a+delta),Math.min(1440,b+delta),reason]);
     };
     for(const u of people){
       const own=D.shift.filter(s=>s.owner===u.id),today=own.filter(s=>s.date===d);
       const explicit=today.some(s=>['off','pto','vacation'].includes(s.status));
       if(!explicit)off=false;
       if(!confirmed(own,u.id,d))known=false;
       const plan=u.sleep,prep=(plan?.prep||0)+(plan?.commute||0);
       for(const s of own){
         if(!s.start||!['scheduled','completed'].includes(s.status))continue;
         const a=min(s.start),b=min(s.end)+(s.overnight?1440:0);
         if(s.date===d||s.date===plus(d,-1)&&b>1440)off=false;
         add(s.date,a,b,'work');
         add(s.date,a-prep,a,'prep or travel');
         add(s.date,b,b+(plan?.commute||0)+(u.buffers?.rest||0),'prep or travel');
         if(plan)add(s.date,a-prep-plan.goal,a-prep,'sleep goal');
       }
       if(plan){
         for(const w of DWRest.windows(plan,D.shift,u.id,d))add(d,w.from,w.to,'sleep');
         for(const date of [d,next]){
           const w=DWRest.night(plan,D.shift,u.id,date);
           if(w)add(d,w.b-base-plan.goal,w.b-base,'sleep goal');
         }
       }
       if(!own.some(s=>s.date===next&&!s.pending&&['off','vacation','pto','scheduled','completed'].includes(s.status))&&!DWRest.night(plan,D.shift,u.id,d))early=true;
     }
     for(const x of D.event||[])if(x.id!==skip&&x.blocks!==false&&(!x.owner||includes(x.owner)||(!x.busy&&x.visibility!=='private'&&['date','shared'].includes(x.category)))){
       const a=x.allDay?0:min(x.start),b=x.allDay?1440:min(x.end);
       add(x.date,a,b<a?b+1440:b===a?a+15:b,'a calendar block');
     }
     for(const x of D.meal||[])if(x.time&&(!x.who?.length||x.who.some(includes)))add(x.date,min(x.time)-Math.max(0,...people.filter(p=>!x.who?.length||x.who.includes(p.id)).map(p=>p.buffers?.meal||0)),min(x.time)+(x.duration||30),'a meal');
     for(const x of D.task||[])if(!x.done&&x.time&&x.due&&(!x.who||includes(x.who)||['both','either'].includes(x.assign)))add(x.due,min(x.time),min(x.time)+(x.duration||30),'a task');
     for(const x of D.favor||[])if(x.state==='accepted'&&x.time&&includes(x.to))add(x.date,min(x.time),min(x.time)+(x.duration||30),'a task');
     for(const x of D.surprise||[])if(x.id!==skip&&x.time)add(x.date,min(x.time),min(x.time)+180,'reserved time');
     for(const x of D.plan||[])if(x.id!==skip&&x.status==='open'&&offset[x.part])add(x.date,...offset[x.part],'a saved plan');
     if(d===now.iso&&now.min)add(d,0,now.min,'elapsed');
     const value={known,off:off&&known,early,rows:rows.sort((a,b)=>a[0]-b[0])};
     cache.set(d,value);return value;
   }
   function fit(d,length,lo=1020,hi=1380){
     return gaps(day(d).rows,lo,hi,length)[0]?.[0]??null;
   }
   function matches(rule){
     const out=[],until=rule.until||plus(now.iso,41);
     for(let d=now.iso;d<=until&&d<=plus(now.iso,41);d=plus(d,1)){
       const x=day(d);
       if(!x.known||people.length!==2)continue;
       if(rule.type==='sat'){if(x.off&&new Date(d+'T12:00Z').getUTCDay()===6)out.push({d})}
       else if(rule.type==='run'){
         if(x.off&&day(plus(d,1)).off&&day(plus(d,2)).off&&(d===now.iso||!day(plus(d,-1)).off))out.push({d});
       }else{
         const start=fit(d,rule.length,rule.after,1380);
         if(start!==null)out.push({d,start});
       }
     }
     return out;
   }
   return {day,fit,matches};
 }
 return {calendar,labels,plus,confirmed,gaps};
})();

