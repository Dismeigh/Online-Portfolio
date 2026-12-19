import '../dist/dayweave/rest.js';
import '../dist/dayweave/match.js';
const watches='CREATE TABLE IF NOT EXISTS dw_watches (id TEXT PRIMARY KEY, uid TEXT NOT NULL, rule TEXT NOT NULL, seen TEXT NOT NULL, active INTEGER NOT NULL, UNIQUE(uid,rule))';
const offers='CREATE TABLE IF NOT EXISTS dw_offers (id TEXT PRIMARY KEY, sender TEXT NOT NULL, recipient TEXT NOT NULL, plan TEXT NOT NULL, state TEXT NOT NULL, rev INTEGER NOT NULL, updated INTEGER NOT NULL)';
const reply=(v,status=200)=>Response.json(v,{status,headers:{'Cache-Control':'no-store'}});
const bad=(error,status=400)=>reply({error},status);
const id=()=>crypto.randomUUID().replaceAll('-','').slice(0,24);
const valid=(v,a,b)=>Number.isInteger(v)&&v>=a&&v<=b;
function members(users,plan){
 return users.map(x=>{
   const prefs=typeof x.prefs==='string'?JSON.parse(x.prefs||'{}'):x.prefs||{};
   let sleep=prefs.sleep;
   if(plan?.goal&&plan.forId===x.id)sleep={...DWRest.defaults,...sleep,goal:Math.max(sleep?.goal||0,plan.goal)};
   return {id:x.id,sleep,buffers:prefs.buffers};
 });
}
export async function checkWatches(db,D,U,L,send){
 if(U.length!==2)return;
 await db.prepare(watches).run();
 const list=(await db.prepare('SELECT * FROM dw_watches WHERE active=1').all()).results;
 if(!list.length)return;
 const cal=DWMatch.calendar(D,members(U),L);
 for(const w of list){
   const u=U.find(x=>x.id===w.uid);if(!u)continue;
   const rule=JSON.parse(w.rule);
   if(rule.until&&rule.until<L.iso){await db.prepare('DELETE FROM dw_watches WHERE id=?').bind(w.id).run();continue}
   const matches=cal.matches(rule),seen=JSON.parse(w.seen);
   const fresh=matches.filter(x=>!seen.includes(x.d));
   if(!fresh.length)continue;
   const first=fresh[0],dates=[...new Set([...seen.filter(d=>d>=L.iso),...matches.map(x=>x.d)])];
   const day=new Date(first.d+'T12:00Z').toLocaleDateString('en-US',{weekday:'short',month:'short',day:'numeric',timeZone:'UTC'});
   const body=day+(first.start==null?'':' · '+DWRest.hh(first.start)+' – '+DWRest.hh(first.start+rule.length))+(fresh.length>1?' · +'+(fresh.length-1)+' more':'');
   await send(u,'tellWhen',{cat:'together',title:DWMatch.labels[rule.type],body,act:'dwWatches',k:'watch:'+w.id+':'+first.d});
   await db.prepare('UPDATE dw_watches SET seen=? WHERE id=? AND seen=? AND active=1').bind(JSON.stringify(dates),w.id,w.seen).run();
 }
}
export async function planning({env,me},b={},hooks){
 const db=env.ARCADE,uid=me.id,now=Date.now();
 await db.batch([db.prepare(watches),db.prepare(offers)]);
 const U=(await db.prepare('SELECT id,prefs FROM dw_users').all()).results;
 const other=U.find(x=>x.id!==uid)?.id;
 const L=await hooks.local(db),today=L.iso;
 const changed=()=>bad('That plan has changed. Refresh before replying.',409);
 const list=async()=>reply({
   watches:(await db.prepare('SELECT * FROM dw_watches WHERE uid=?').bind(uid).all()).results.map(w=>({id:w.id,...JSON.parse(w.rule),active:!!w.active})),
   offers:(await db.prepare("SELECT * FROM dw_offers WHERE (sender=? AND recipient=?) OR (sender=? AND recipient=?) ORDER BY CASE WHEN state IN ('open','later') THEN 0 ELSE 1 END,updated DESC LIMIT 40").bind(uid,other||'',other||'',uid).all()).results.map(o=>({...o,plan:JSON.parse(o.plan)}))
 });
 if(!b.action)return list();
 if(['pause','resume','remove'].includes(b.action)){
   await db.prepare(b.action==='remove'?'DELETE FROM dw_watches WHERE id=? AND uid=?':'UPDATE dw_watches SET active='+(b.action==='resume'?1:0)+' WHERE id=? AND uid=?').bind(String(b.id),uid).run();
   return list();
 }
 if(!other)return bad('Connect both accounts first.');
 if(b.action==='watch'){
   if(!Object.hasOwn(DWMatch.labels,b.type)||typeof b.type!=='string')return bad('Choose an alert.');
   const rule={type:b.type};
   if(['movie','evening'].includes(b.type)){
     if(!valid(b.length,15,360)||!valid(b.after,0,1365)||b.after+b.length>1380)return bad('Choose a window ending by 11 PM.');
     Object.assign(rule,{after:b.after,length:b.length});
     if(b.week)rule.until=DWMatch.plus(today,(7-L.dow)%7);
   }
   if((await db.prepare('SELECT COUNT(*) n FROM dw_watches WHERE uid=?').bind(uid).first()).n>=12)return bad('Remove an alert before adding more.');
   const result=await db.prepare('INSERT OR IGNORE INTO dw_watches VALUES (?,?,?,?,1)').bind(id(),uid,JSON.stringify(rule),'[]').run();
   if(!result.meta.changes)return bad('You already saved this alert.');
   return list();
 }
 const fresh=b.action==='offer',row=fresh?null:await db.prepare('SELECT * FROM dw_offers WHERE id=?').bind(String(b.id)).first();
 if(!fresh&&(!row||![row.sender,row.recipient].includes(uid)||![row.sender,row.recipient].includes(other)||row.rev!==b.rev||!['open','later'].includes(row.state)))return changed();
 if(!fresh&&row.recipient!==uid&&b.action!=='withdraw')return bad('Waiting for your partner.',403);
 const key=row?.id||id(),rev=(row?.rev||0)+1;
 let plan=row&&JSON.parse(row.plan),state='open',result;
 if(fresh||b.action==='counter'){
   const title=String(b.title||'').replace(/\s+/g,' ').trim(),date=String(b.date||'');
   if(!title||title.length>70||!/^\d{4}-\d\d-\d\d$/.test(date)||date<today||date>DWMatch.plus(today,60)||!Number.isFinite(Date.parse(date))||DWMatch.plus(date,0)!==date||
     !valid(b.start,0,1424)||!valid(b.length,15,720)||b.start+b.length>=1440)return bad('Check the title, date and times. Choose a day within 60 days.');
   plan={title,date,start:b.start,length:b.length};
   if(b.split&&!valid(b.split,15,b.length-15))return bad('Check both durations.');
   if(valid(b.split,15,b.length-15))plan.split=b.split;
   if(fresh&&valid(b.goal,60,960))Object.assign(plan,{goal:b.goal,forId:uid});
   else if(row){const old=JSON.parse(row.plan);if(old.goal)Object.assign(plan,{goal:old.goal,forId:old.forId})}
 }else if(b.action==='later')state='later';
 else if(b.action==='withdraw')state='closed';
 else if(b.action==='accept')state='accepted';
 else return bad('Unknown action.');
 if(state==='open'||state==='accepted'){
   if(plan.date<today||plan.date===today&&plan.start<L.min)return bad('This time has passed. Choose another time.');
   const D=await hooks.data(db);
   const cal=DWMatch.calendar(D,members(U,plan),L);
   if(cal.fit(plan.date,plan.length,plan.start,plan.start+plan.length)==null)return bad('That time conflicts with a commitment or sleep window. Choose another time.',409);
 }
 if(fresh){
   if((await db.prepare("SELECT COUNT(*) n FROM dw_offers WHERE state IN ('open','later')").first()).n>=25)return bad('Close an older proposal first.');
   result=await db.prepare('INSERT INTO dw_offers VALUES (?,?,?,?,?,?,?)').bind(key,uid,other,JSON.stringify(plan),state,rev,now).run();
 }else{
   const update=db.prepare("UPDATE dw_offers SET sender=?,recipient=?,plan=?,state=?,rev=?,updated=? WHERE id=? AND rev=? AND state IN ('open','later')").bind(state==='open'?uid:row.sender,state==='open'?other:row.recipient,JSON.stringify(plan),state,rev,now,key,row.rev);
   if(state==='accepted'){
     // Insert only against the exact open revision. D1 batches commit all statements together.
     const batch=[],date=plan.date;
     const parts=plan.split?[[plan.start,plan.split,'Dinner'],[plan.start+plan.split,plan.length-plan.split,plan.title]]:[[plan.start,plan.length,plan.title]];
     for(const [start,length,title] of parts){
       const event={date,title,start:DWRest.hh(start),end:DWRest.hh(start+length),allDay:false,category:'date',visibility:'shared',blocks:true,location:'',notes:'Agreed together',ideaId:''};
       batch.push(db.prepare("INSERT INTO dw_items(id,kind,owner,date,data,created,updated,updated_by) SELECT ?,'event',?,?,?,?,?,? FROM dw_offers WHERE id=? AND rev=? AND state IN ('open','later')").bind(id(),row.sender,date,JSON.stringify(event),now,now,uid,key,row.rev));
     }
     batch.push(db.prepare("INSERT INTO dw_changes(kind,at) SELECT 'event',? FROM dw_offers WHERE id=? AND rev=? AND state IN ('open','later')").bind(now,key,row.rev),update);
     result=(await db.batch(batch)).at(-1);
   }else result=await update.run();
 }
 if(!result.meta.changes)return changed();
 if(state!=='later')await hooks.notify(env,other,{cat:'together',title:state==='accepted'?'Plan confirmed':state==='closed'?'Proposal closed':fresh?'New plan to review':'A different plan to review',body:plan.date+' · '+DWRest.hh(plan.start),act:'dwOffers',k:'proposal:'+key+':'+rev}).catch(()=>{});
 return list();
}

