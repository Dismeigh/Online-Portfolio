// Shared household wall-clock calculations for the planner and scheduled checks.
globalThis.DWMatch=(()=>{
 const plus=(d,n)=>DWRest.date(DWRest.base(d)+1440*n);
 const labels={sat:'A Saturday off together',run:'Three days off together',movie:'A shared movie night',evening:'An evening opens up'};
 const offset={morning:[360,720],afternoon:[720,1020],evening:[1020,1260],tonight:[1140,1410]};
 function calendar(D,people,now){
   const cache=new Map(),min=DWRest.min;
   function day(d){
     if(cache.has(d))return cache.get(d);
     const rows=[],base=DWRest.base(d),next=plus(d,1);
     let known=people.length===2,off=known,early=false;
     const add=(date,a,b)=>{
       const delta=DWRest.base(date)-base;
       if(a+delta<1440&&b+delta>0&&b>a)rows.push([Math.max(0,a+delta),Math.min(1440,b+delta)]);
     };
     for(const u of people){
       const own=D.shift.filter(s=>s.owner===u.id),today=own.filter(s=>s.date===d);
       const explicit=today.some(s=>['off','pto','vacation'].includes(s.status));
       if(!explicit)off=false;
       if((!explicit&&!today.some(s=>['scheduled','completed'].includes(s.status)))||today.some(s=>s.pending||s.status==='sick'))known=false;
       const plan=u.sleep,prep=(plan?.prep||0)+(plan?.commute||0);
       for(const s of own){
         if(!s.start||!['scheduled','completed'].includes(s.status))continue;
         const a=min(s.start),b=min(s.end)+(s.overnight?1440:0);
         if(s.date===d||s.date===plus(d,-1)&&b>1440)off=false;
         add(s.date,a-prep,b+(plan?.commute||0)+(u.buffers?.rest||0));
         if(plan)add(s.date,a-prep-plan.goal,a-prep);
       }
       if(plan){
         for(const w of DWRest.windows(plan,D.shift,u.id,d))add(d,w.from,w.to);
         for(const date of [d,next]){
           const w=DWRest.night(plan,D.shift,u.id,date);
           if(w)add(d,w.b-base-plan.goal,w.b-base);
         }
       }
       if(!own.some(s=>s.date===next&&!s.pending&&['off','vacation','pto','scheduled','completed'].includes(s.status))&&!DWRest.night(plan,D.shift,u.id,d))early=true;
     }
     for(const x of D.event)if(x.blocks!==false){
       const a=x.allDay?0:min(x.start),b=x.allDay?1440:min(x.end);
       add(x.date,a,b<a?b+1440:b===a?a+15:b);
     }
     for(const x of D.meal)if(x.time)add(x.date,min(x.time)-Math.max(0,...people.filter(p=>!x.who?.length||x.who.includes(p.id)).map(p=>p.buffers?.meal||0)),min(x.time)+(x.duration||30));
     for(const x of D.task)if(!x.done&&x.time&&x.due)add(x.due,min(x.time),min(x.time)+(x.duration||30));
     for(const x of D.favor)if(x.state==='accepted'&&x.time)add(x.date,min(x.time),min(x.time)+(x.duration||30));
     for(const x of D.surprise)if(x.time)add(x.date,min(x.time),min(x.time)+180);
     for(const x of D.plan)if(x.status==='open'&&offset[x.part])add(x.date,...offset[x.part]);
     if(d===now.iso&&now.min)add(d,0,now.min);
     const value={known,off:off&&known,early,rows:rows.sort((a,b)=>a[0]-b[0])};
     cache.set(d,value);return value;
   }
   function fit(d,length,lo=1020,hi=1380){
     let start=lo;
     for(const [a,b] of day(d).rows){
       if(a>=start+length)break;
       start=Math.max(start,b);
     }
     return start+length<=hi?start:null;
   }
   function matches(rule){
     const out=[],until=rule.until||plus(now.iso,41);
     for(let d=now.iso;d<=until&&d<=plus(now.iso,41);d=plus(d,1)){
       const x=day(d);
       if(!x.known)continue;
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
 return {calendar,labels,plus};
})();

