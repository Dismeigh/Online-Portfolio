const HealthPanel=(()=>{
 const {chip,strip}=Refine;
 const errors=[],actions=[],times=[];
 let failures=0,owner,last=0;
 const record=(a,x)=>{a.push(x);if(a.length>6)a.shift()};
 const time=n=>n?new Date(n).toLocaleString('en-US',{timeZone:TZ(),month:'short',day:'numeric',hour:'numeric',minute:'2-digit',second:'2-digit'}):'Unavailable';
 const card=s=>`<section class="glass card" style="padding:14px;overflow-wrap:anywhere">${s}</section>`;
 const text=s=>`<p class="small dim" style="white-space:pre-wrap">${esc(s)}</p>`;
 const run=fn=>async el=>{const id=ME?.id;try{const html=await fn(el);if(html&&id&&ME?.id===id){SHEET_LIVE=null;openSheet(html)}}catch(x){toast(x.message)}};
 const call=b=>api('diagnostics',b);
 function metric(ms,failed){if(owner!==ME?.id){owner=ME?.id;for(const a of [errors,actions,times])a.length=0;failures=0;last=0}
   record(times,Math.round(ms));if(failed)failures++}
 const stats=()=>({action:'stats',build:Refine.version,latency:Math.round(times.reduce((a,b)=>a+b,0)/Math.max(1,times.length)),failed:failures,queued:OUT.length+ISSUES.length,errors});
 async function sync(force=false){
   if(!ME||owner&&owner!==ME.id||document.hidden||!navigator.onLine||(!force&&Date.now()-last<300000))return;
   last=Date.now();await call(stats()).catch(()=>{});
 }
 async function admin(el){
   await sync(true);
   const data=el?.dataset?.arg?await call({action:'resolve',id:el.dataset.arg}):await api('diagnostics');
   const {stats:s,devices,tables,reports,last:tick}=data;
   return '<h2>Developer console</h2>'+strip(chip('sysAdmin','Refresh'),chip('sysTrace','Delivery audit'),chip('sysReport','Report a problem'))+
    card('<b>Background scheduler</b>'+text('Last check · '+time(tick)+(tick?' · '+Math.max(0,Math.floor((Date.now()-tick)/60000))+' min ago':''))+
    '<b>Delivery attempts · 24h</b>'+text(s.total+' records · '+s.accepted+' accepted · '+s.received+' acknowledged · '+s.opened+' opened · '+(s.failed||0)+' failed'))+
    '<h3>Active sessions</h3>'+devices.map(d=>card('<b>'+esc(d.label||'Browser')+'</b>'+text('Seen '+time(d.seen))+
      text(d.at?'Build '+d.build+' · '+d.latency+' ms average · '+d.failed+' failed requests · '+d.queued+' unsynced\n'+(JSON.parse(d.errors||'[]').join(', ')||'No recent application errors'):'Waiting for device metrics'))).join('')+
    text('Latency averages the last six requests. Failure counts reset at reload.')+
    card('<b>Active data</b>'+text(tables.reduce((n,x)=>n+x.n,0)+' records · '+Math.ceil(tables.reduce((n,x)=>n+x.bytes,0)/1024)+' KB of saved content, excluding photos and database overhead.')+tables.slice(0,6).map(t=>text(t.kind+' · '+t.n+' records · '+Math.ceil(t.bytes/1024)+' KB')).join(''))+
    '<h3>Problem reports</h3>'+(reports.map(r=>card(text(time(r.at))+text(r.body)+chip('sysAdmin','Resolve',r.id))).join('')||text('No open reports.'));
 }
 async function traces(){
   const {rows}=await call({action:'traces'});
   const groups=new Map(),now=Date.now();
   const endpoint=(await deviceSub())?.endpoint;
   let current='';
   if(endpoint){
     const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(endpoint));
     current=Array.from(new Uint8Array(hash,0,3),x=>x.toString(16).padStart(2,'0')).join('');
   }
   for(const r of rows){
     if(!r.submitted)continue;
     const id=r.device||'Unidentified devices';
     if(!groups.has(id))groups.set(id,[]);
     groups.get(id).push(r);
   }
   const seconds=n=>Math.max(0,Math.round(n/1000))+'s';
   const summaries=[...groups].map(([id,list])=>{
     const ok=list.filter(r=>r.received),late=ok.filter(r=>r.received-r.submitted>60000).length;
     const missing=list.filter(r=>r.accepted&&!r.received&&now-r.accepted>300000).length;
     const mean=ok.length?seconds(ok.reduce((n,r)=>n+r.received-r.submitted,0)/ok.length):'—';
     const failed=list.filter(r=>r.outcome.startsWith('Failed')).length;
     const repair=failed>=2||late>=2||missing>=2;
     return card('<b>'+esc(id)+(current&&id.endsWith(current)?' · This phone':'')+'</b>'+
       (repair?text('Repeated delivery problems. Check registration and scheduler health on this device.')+strip(chip('dwHealth','Troubleshoot')):'')+text(ok.length+' of '+list.length+' acknowledged · '+mean+' average · '+ok.filter(r=>r.state==='closed').length+' with app closed')+
       text((late>=2?'Repeated delays · ':'')+late+' over 60s · '+missing+' unconfirmed after 5 min · '+list.filter(r=>r.outcome.startsWith('Failed')).length+' failed'));
   }).join('');
   return '<h2>Delivery audit</h2>'+strip(chip('sysTrace','Refresh'),chip('dwHealth','Test this phone'),chip('sysReport','Report a problem'))+
     text('Last 7 days, up to 250 attempts. Timing runs from sending to the browser reporting it showed the alert. This cannot confirm when you saw it. Closed means no DayWeaver window was found.')+
     summaries+'<h3>Recent attempts</h3>'+
     (rows.slice(0,35).map(r=>card('<b>'+esc(r.nid===-2?'Phone test':r.nid===-1?'Background test':r.title||'Notification')+'</b>'+text(r.outcome+' · '+time(r.checked))+
       text([r.device,r.state,r.received&&r.submitted?'Acknowledged in '+seconds(r.received-r.submitted):'',r.due&&r.checked-r.due>60000?'Server checked '+seconds(r.checked-r.due)+' late':''].filter(Boolean).join(' · '))+
       '<details><summary>Delivery times</summary>'+['due','checked','submitted','accepted','received','opened'].map((k,i)=>text(['Scheduled','Server check','Submitted','Provider accepted','Device acknowledgment','Opened'][i]+' · '+time(r[k]))).join('')+'</details>')).join('')||text('New delivery attempts will appear here.'));
 }
 function report(){
   const s=stats(),body=['What happened?','','DayWeaver '+Refine.label,VIEW+' · '+innerWidth+' × '+innerHeight+' · '+document.documentElement.dataset.theme,
    navigator.onLine?'Online':'Offline','Pending '+s.queued+' · failed requests '+s.failed,'Actions · '+actions.join(', '),'Errors · '+errors.join(', ')].join('\n');
   return '<h2>Report a problem</h2>'+text('Review or remove any details below. Only your household admin can read the submitted report. Avoid adding private information.')+
   `<form data-act="sysSubmit"><textarea id="problemText" aria-label="Problem report" rows="12" style="width:100%;font-size:16px" maxlength="2200" required>${esc(body)}</textarea><button class="btn">Send to household admin</button></form>`;
 }
 function install(){
   addEventListener('error',e=>record(errors,e.error?.name||'Error'));
   addEventListener('unhandledrejection',()=>record(errors,'Promise rejection'));
   document.addEventListener('click',e=>{const key=e.target.closest?.('[data-act]')?.dataset.act;if(key&&ME&&/^[a-zA-Z0-9]+$/.test(key)&&!key.startsWith('sys'))record(actions,key)},true);
   setInterval(()=>sync(),60000);
   ACT.sysAdmin=run(admin);ACT.sysTrace=run(traces);ACT.sysReport=run(report);
   ACT.sysSubmit=async(el,e)=>{e.preventDefault();const b=el.querySelector('button');b.disabled=true;try{await call({action:'report',text:$('#problemText').value});closeSheet();toast('Report sent')}catch(err){toast(err.message)}finally{b.disabled=false}};
 }
 return {install,sync,metric,links:()=>strip(...(ME.scheduleAdmin?[chip('sysAdmin','Developer console')]:[]),chip('sysTrace','Delivery audit'),chip('dwHealth','Notification reliability'),chip('sysReport','Report a problem'))};
})();

