// Same household wall-clock math on the page and in the notification worker.
// A night belongs to the date it starts. Ranges are half-open, in civil minutes.
globalThis.DWRest = (() => {
  const day = 1440;
  const base = iso => Date.parse(iso+'T00:00:00Z')/60000;
  const date = m => new Date(m*60000).toISOString().slice(0,10);
  const hh = m => String(Math.floor(m%day/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0');
  const min = s => Number(s.slice(0,2))*60+Number(s.slice(3,5));
  const validDate = d => /^\d{4}-\d{2}-\d{2}$/.test(d) && Number.isFinite(base(d)) && date(base(d))===d;
  const time = t => typeof t==='string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(t);
  const defaults = {mode:'manual',goal:480,prep:15,commute:15,color:'#BCA5FF',quiet:false,days:{},naps:[]};
  function clean(raw) {
    const int=(v,a,b)=>Number.isInteger(v)&&v>=a&&v<=b;
    if(!raw||!['manual','hybrid','auto'].includes(raw.mode)||!int(raw.goal,60,960)||raw.goal%15!==0||!int(raw.prep,0,300)||!int(raw.commute,0,300)
      ||typeof raw.color!=='string'||!/^#[a-f0-9]{6}$/i.test(raw.color)||!Array.isArray(raw.naps)||raw.naps.length>180||
      !raw.days||typeof raw.days!=='object'||Object.keys(raw.days).length>365)return null;
    const out={mode:raw.mode,goal:raw.goal,prep:raw.prep,commute:raw.commute,color:raw.color,quiet:raw.quiet===true,days:{},naps:[]};
    for(const [d,x] of Object.entries(raw.days)){
      if(!validDate(d)||!x)return null;
      if(x.skip===true){out.days[d]={skip:true};continue;}
      if(!time(x.bed)||!time(x.wake)||x.bed===x.wake)return null;
      out.days[d]={bed:x.bed,wake:x.wake};
    }
    for(const x of raw.naps){
      if(!x||!validDate(x.date)||!time(x.start)||!int(x.length,1,720))return null;
      out.naps.push({date:x.date,start:x.start,length:x.length});
    }
    if(raw.live){
      if(!int(raw.live.a,0,1e8)||!int(raw.live.b,raw.live.a+1,raw.live.a+day))return null;
      out.live={a:raw.live.a,b:raw.live.b};
    }
    return out;
  }
  function night(p,shifts,uid,iso) {
    if(!p)return null;
    const start=base(iso), override=p.days[iso];
    if(override?.skip)return null;
    const upcoming=shifts.filter(s=>s.owner===uid && ['scheduled','completed'].includes(s.status)&&s.start&&s.date>=iso)
      .map(s=>base(s.date)+min(s.start)).sort((a,b)=>a-b);
    if(override){
      const a=start+min(override.bed), b=start+min(override.wake)+(override.wake<=override.bed?day:0);
      const shift=upcoming.find(t=>t>a && t<=b+720);
      return {a,b,iso,shift};
    }
    if(p.mode!=='auto')return null;
    for(const shift of upcoming){
      const b=shift-p.prep-p.commute,a=b-p.goal;
      if(a>=start+day)break;
      if(a>=start)return {a,b,iso,shift,auto:true};
    }
    return null;
  }
  function windows(p,shifts,uid,iso) {
    if(!p)return [];
    const lo=base(iso),hi=lo+day;
    const rows=[night(p,shifts,uid,date(lo-day)),night(p,shifts,uid,iso)];
    for(const n of p.naps){
      const a=base(n.date)+min(n.start);
      if(a<hi&&a+n.length>lo)rows.push({a,b:a+n.length,nap:true,iso:n.date});
    }
    if(p.live)rows.push({...p.live,live:true,iso:date(p.live.a)});
    return rows.filter(x=>x&&x.a<hi&&x.b>lo).map(x=>({...x,from:Math.max(0,x.a-lo),to:Math.min(day,x.b-lo)})).sort((x,y)=>x.a-y.a);
  }
  return Object.freeze({base,date,hh,min,clean,night,windows,defaults});
})();
