'use strict';
// DayWeaver Fitness: the numbers behind targets from a goal weight, the weekly self-adjustment and portion learning.
// Pure functions of the owner's own records (no DOM, no network), so tests/dayweaver-fitness.test.mjs runs them as is.
// Weights are in the plan's unit (lb or kg); energy in kcal. 3,500 kcal ≈ 1 lb of body weight.
const FitMath=(()=>{
 const LB=2.20462, KCAL_LB=3500;
 const toLb=(w,u)=>u==='kg'?w*LB:w, fromLb=(lb,u)=>u==='kg'?lb/LB:lb;
 const add=(iso,n)=>new Date(Date.parse(iso+'T12:00:00Z')+n*864e5).toISOString().slice(0,10);
 const daysBetween=(a,b)=>Math.round((Date.parse(b+'T12:00:00Z')-Date.parse(a+'T12:00:00Z'))/864e5);
 const r10=n=>Math.round(n/10)*10;
 const eaten=d=>(d.foods||[]).reduce((a,x)=>a+x.kcal*(x.qty||1),0);
 // resting burn (Mifflin-St Jeor); needs height (cm) and age
 function bmr(p,lb){if(!p?.height||!p?.age||!lb)return null;return 10*(lb/LB)+6.25*p.height-5*p.age+(p.sex==='f'?-161:5)}
 // weight trend from weigh-ins over the last `span` days: least-squares slope (lb/day) and today's smoothed weight (lb)
 function trend(days,today,u,span=21){
   const pts=days.filter(d=>d.weight&&d.date<=today&&d.date>add(today,-span)).map(d=>[daysBetween(today,d.date),toLb(d.weight,u)]);
   if(!pts.length)return null;
   const n=pts.length,mx=pts.reduce((a,p)=>a+p[0],0)/n,my=pts.reduce((a,p)=>a+p[1],0)/n;
   const sxx=pts.reduce((a,p)=>a+(p[0]-mx)**2,0),slope=n>=4&&sxx>0?pts.reduce((a,p)=>a+(p[0]-mx)*(p[1]-my),0)/sxx:0;
   return {slope,now:my-slope*mx,n,span:n>1?-Math.min(...pts.map(p=>p[0])):0};
 }
 const latest=(days,today)=>[...days].filter(d=>d.weight&&d.date<=today).sort((a,b)=>b.date.localeCompare(a.date))[0]?.weight||null;
 function activity(days,today){const a=days.filter(d=>d.active>0&&d.date<=today&&d.date>add(today,-7));return a.length>=3?a.reduce((s,d)=>s+d.active,0)/a.length:null}
 // How much you burn in a day. Best: what you actually ate against how your weight actually moved (2+ weeks of data).
 // Then: resting burn × a typical working-day factor. Logged workouts are added on the day they happen, so a measured
 // burn has the average of those taken out (burns: { date: workout calories }); it's what a day without a workout takes.
 function maintenance(p,days,today,burns={}){
   const u=p.unit||'lb',t=trend(days,today,u,21),lb=t?.now||toLb(latest(days,today)||0,u),b=bmr(p,lb),act=activity(days,today);
   const est=b?(act!==null?b*1.15+act:b*1.4):lb?lb*14.5:null;
   const logged=days.filter(d=>d.date<=today&&d.date>add(today,-21)&&eaten(d)>=800);
   if(t&&t.n>=6&&t.span>=13&&logged.length>=10){
     const intake=logged.reduce((a,d)=>a+eaten(d),0)/logged.length,trained=Object.entries(burns).filter(([d])=>d<=today&&d>add(today,-21)).reduce((a,[,k])=>a+k,0)/21,obs=intake-t.slope*KCAL_LB-trained;
     const prior=p.maint||est||obs,kcal=Math.max(1200,Math.min(6000,prior*0.4+obs*0.6));
     return {kcal:Math.round(kcal),src:'measured',intake:Math.round(intake),slope:t.slope,trained:Math.round(trained)};
   }
   if(est)return {kcal:Math.round(p.maint&&!b?p.maint:est),src:act!==null?'activity':b?'estimate':'rough'};
   return {kcal:p.maint||null,src:'none'};
 }
 // pace in lb/week toward the goal
 function pace(p,dir,lb,goalLb,today){
   if(dir==='maintain')return 0;
   if(p.pace==='date'&&p.by){const wk=Math.max(1,daysBetween(today,p.by)/7),need=Math.abs(goalLb-lb)/wk,cap=dir==='gain'?Math.min(1,lb*0.005):Math.min(1.5,lb*0.01);return Math.min(need,cap)}
   if(dir==='gain')return p.pace==='steady'?Math.min(0.65,lb*0.004):Math.min(0.4,lb*0.0025);
   return p.pace==='steady'?Math.min(0.9,lb*0.0075):Math.min(0.6,lb*0.005);
 }
 // Calories and macros from the goal. Never below a safe floor; protein high either way.
 function targets(p,days,today,burns={}){
   const u=p.unit||'lb',t=trend(days,today,u),cur=t?.now||toLb(latest(days,today)||0,u);
   if(!cur||!p.goalW)return null;
   const goal=toLb(p.goalW,u),diff=goal-cur,dir=Math.abs(diff)<1.5?'maintain':diff>0?'gain':'lose';
   const m=maintenance(p,days,today,burns);if(!m.kcal)return null;
   const wk=pace(p,dir,cur,goal,today),b=bmr(p,cur);
   const floor=Math.max(p.sex==='f'?1200:1500,b?b*1.1:0);
   let kcal=m.kcal+(dir==='gain'?1:dir==='lose'?-1:0)*wk*KCAL_LB/7;const floored=kcal<floor;kcal=r10(Math.max(floor,kcal));
   const protein=Math.round(dir==='lose'?Math.max(0.7*cur,0.9*goal):0.8*Math.max(cur,dir==='gain'?Math.min(goal,cur*1.1):cur));
   const fat=Math.round(Math.max(0.3*cur,kcal*0.25/9)),carbs=Math.max(50,Math.round((kcal-protein*4-fat*9)/4));
   const warn=[];
   if(p.height){const bmiGoal=(goal/LB)/((p.height/100)**2);if(bmiGoal<18.5)warn.push(`${Math.round(p.goalW)} ${u} is under the healthy range for your height. Check this goal with a doctor before aiming for it.`)}
   if(floored&&dir==='lose')warn.push('Calories are held at a safe minimum, so this will take longer than the pace you picked.');
   if(p.pace==='date'&&p.by&&dir!=='maintain'){const need=Math.abs(diff)/Math.max(1,daysBetween(today,p.by)/7);if(need>wk+0.01)warn.push(`Reaching it by then would take ${need.toFixed(1)} lb a week, which is too fast to do well. Planned at ${wk.toFixed(2)} lb a week instead.`)}
   return {kcal,p:protein,c:carbs,f:fat,dir,wk:fromLb(wk,u),weeks:wk?Math.ceil(Math.abs(diff)/wk):0,cur:fromLb(cur,u),goal:p.goalW,maint:m.kcal,src:m.src,warn};
 }
 // Once a week, when it's switched on: new targets, and a plain reason if they moved
 function weekly(p,days,today,burns={}){
   if(!p||p.auto===false||!p.goalW)return null;
   if(p.adjusted&&daysBetween(p.adjusted,today)<7)return null;
   const t=targets(p,days,today,burns);if(!t)return null;
   const m=maintenance(p,days,today,burns),u=p.unit||'lb',dk=t.kcal-p.kcal;
   const adj=t.kcal-m.kcal,step=adj?` ${adj>0?'Adding':'Taking off'} ${Math.abs(adj)} for your ${t.dir==='gain'?'lean gain':t.dir==='lose'?'steady loss':'pace'} makes ${t.kcal.toLocaleString('en-US')}`:` Holding at ${t.kcal.toLocaleString('en-US')} keeps you steady`;
   let why='';
   if(Math.abs(dk)>=50){
     if(m.src==='measured'){const moved=m.slope*7*(u==='kg'?1/LB:1);why=`Your weight ${Math.abs(moved)<0.05?'held steady':`went ${moved>0?'up':'down'} ${Math.abs(moved).toFixed(1)} ${u} a week`} on about ${m.intake.toLocaleString('en-US')} calories a day, so you burn about ${m.kcal.toLocaleString('en-US')} on a day without a workout${m.trained?` (workouts add about ${m.trained} a day on average, counted on the days you train)`:''}.`}
     else why=`For your current weight${m.src==='activity'?' and this week’s activity from Apple Health':''} you burn about ${m.kcal.toLocaleString('en-US')}.`;
     why+=`${step} (${dk>0?'up':'down'} ${Math.abs(dk)} from before).`;
   }
   return {...t,why,changed:Math.abs(dk)>=50||Math.abs(t.p-p.p)>=5,maintNew:m.src==='measured'?m.kcal:p.maint||null};
 }
 // ---------- portions: what corrections to photo estimates teach ----------
 const key=s=>String(s||'').toLowerCase().replace(/[^a-z ]/g,' ').replace(/\s+/g,' ').trim().split(' ').map(w=>w.length>3?w.replace(/(?:(s|x|ch|sh)es|([^s])s)$/,'$1$2'):w).join(' ').slice(0,60);
 function portion(p,name){const k=key(name),x=(p?.portions||[]).find(y=>y.name===k);if(x&&x.n>=1)return x.k;const all=(p?.portions||[]).filter(y=>y.n>=1);if(all.length>=5){const g=all.reduce((a,y)=>a+Math.log(y.k)*y.n,0)/all.reduce((a,y)=>a+y.n,0);return Math.exp(g*0.5)}return 1}
 // the photo said `est` calories, you saved `final`: nudge that food's factor toward it (recent corrections count more)
 function learn(p,name,est,final){
   const k=key(name);if(!k||!(est>20)||!(final>0))return p.portions||[];
   const ratio=Math.max(0.2,Math.min(5,final/est)),list=[...(p.portions||[])],i=list.findIndex(y=>y.name===k);
   if(i<0)list.push({name:k,k:Math.round(ratio*100)/100,n:1});
   else{const x=list[i],w=Math.min(x.n,4);list[i]={name:k,k:Math.round(Math.exp((Math.log(x.k)*w+Math.log(ratio))/(w+1))*100)/100,n:x.n+1}}
   return list.sort((a,b)=>b.n-a.n).slice(0,80);
 }
 return {bmr,trend,maintenance,targets,weekly,portion,learn,key,toLb,fromLb};
})();
if(typeof module!=='undefined')module.exports=FitMath;
