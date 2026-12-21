import { FIT_KINDS, isFitOwner } from './dayweave-fit.js';
// Delivery receipts are metadata only. Never accept a user ID or timestamps from a client.
const result=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store'}});
const ddl=[
 'CREATE TABLE IF NOT EXISTS dw_trace(token TEXT PRIMARY KEY,uid TEXT,nid INTEGER,due INTEGER,checked INTEGER,submitted INTEGER,accepted INTEGER,received INTEGER,opened INTEGER,outcome TEXT)',
 'CREATE INDEX IF NOT EXISTS dw_trace_uid ON dw_trace(uid,checked)',
 'CREATE TABLE IF NOT EXISTS dw_delivery (token TEXT PRIMARY KEY,device TEXT,state TEXT,at INTEGER)',
 'CREATE TABLE IF NOT EXISTS dw_reports(id TEXT PRIMARY KEY,uid TEXT,at INTEGER,body TEXT)',
 'CREATE TABLE IF NOT EXISTS dw_clients(session_id TEXT PRIMARY KEY,uid TEXT,at INTEGER,build INTEGER,latency INTEGER,failed INTEGER,queued INTEGER,errors TEXT)'
];
const ready=async db=>db.batch(ddl.map(s=>db.prepare(s)));
export async function startTrace(db,uid,msg,outcome,endpoint){
 const nid=msg.tag==='dw-device-test'?-2:msg.tag==='dw-background-test'? -1 : Number(msg.url?.match(/#n=(\d+)/)?.[1]);
 if(!nid)return;
 const token=crypto.randomUUID(),now=Date.now();
 await db.prepare('INSERT INTO dw_trace(token,uid,nid,due,checked,submitted,outcome) VALUES(?,?,?,?,?,?,?)').bind(token,uid,nid,msg.due||null,msg.at||now,outcome==='Submitted'?now:null,outcome).run();
 if(endpoint)try{
   const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(endpoint));
   const device=(endpoint.includes('.apple.com/')?'Apple ':'Device ')+Array.from(new Uint8Array(hash,0,3),x=>x.toString(16).padStart(2,'0')).join('');
   await db.prepare('INSERT INTO dw_delivery(token,device,at) VALUES(?,?,?)').bind(token,device,now).run();
 }catch{} // Metadata must never interrupt a push.
 return token;
}
export const traceDDL=ddl.slice(0,3);
export async function finishTrace(db,token,status){
 if(!token)return;
 const ok=status>=200&&status<300;
 await db.prepare('UPDATE dw_trace SET accepted=?,outcome=? WHERE token=?').bind(ok?Date.now():null,ok?'Accepted':'Failed · '+(status||'network'),token).run();
}
export async function diagnostics({env,me},body={}){
 const db=env.ARCADE,uid=me.id,now=Date.now(),action=body.action||'admin';
 if(action==='received'||action==='opened'){
   if(action==='received'&&typeof body.token==='string'&&['visible','background','closed'].includes(body.state)){
     await db.prepare('UPDATE dw_delivery SET state=? WHERE state IS NULL AND token IN (SELECT token FROM dw_trace WHERE token=? AND uid=? AND received IS NULL)').bind(body.state,body.token,uid).run();
   }
   const field=action==='received'?'received':'opened';
   if(typeof body.token==='string')await db.prepare('UPDATE dw_trace SET '+field+'=COALESCE('+field+',?) WHERE token=? AND uid=?').bind(now,body.token,uid).run();
   else if(field==='opened'&&Number.isSafeInteger(body.nid))await db.prepare('UPDATE dw_trace SET opened=COALESCE(opened,?) WHERE uid=? AND nid=? AND received IS NULL AND submitted IS NULL').bind(now,uid,body.nid).run();
   return result({ok:true});
 }
 if(action==='admin'&&!me.scheduleAdmin)return result({error:'Admin access required.'},403);
 await ready(db);
 if(action==='traces'){
   const rows=(await db.prepare('SELECT t.nid,t.checked,t.due,t.submitted,t.accepted,t.received,t.opened,t.outcome,d.device,d.state,i.title FROM dw_trace t LEFT JOIN dw_delivery d ON d.token=t.token LEFT JOIN dw_inbox i ON i.id=t.nid AND i.user_id=t.uid WHERE t.uid=? AND t.checked>=? ORDER BY t.checked DESC LIMIT 250').bind(uid,now-7*864e5).all()).results;
   return result({rows});
 }
 if(action==='stats'){
   const count=v=>Math.min(999999,Math.max(0,Math.round(+v||0)));
   if(!me.session)return result({error:'Session needed'},401);
   const errors=Array.isArray(body.errors)?body.errors.filter(x=>['TypeError','SyntaxError','RangeError','ReferenceError','Error','Promise rejection'].includes(x)).slice(-4):[];
   await db.prepare('INSERT OR REPLACE INTO dw_clients VALUES(?,?,?,?,?,?,?,?)').bind(me.session,uid,now,count(body.build),count(body.latency),count(body.failed),count(body.queued),JSON.stringify(errors)).run();
   return result({ok:true});
 }
 if(action==='report'){
   const txt=String(body.text||'').trim();
   if(!txt||txt.length>2200)return result({error:'Enter a report up to 2,200 characters.'},400);
   await db.prepare('INSERT INTO dw_reports VALUES(?,?,?,?)').bind(crypto.randomUUID(),uid,now,txt).run();
   return result({ok:true});
 }
 if(!me.scheduleAdmin)return result({error:'Admin access required.'},403);
 await db.prepare('DELETE FROM dw_clients WHERE at<?').bind(now-30*864e5).run();
 if(action==='resolve')await db.prepare('DELETE FROM dw_reports WHERE id=?').bind(String(body.id)).run();
 const all=async(sql,...args)=>(await db.prepare(sql).bind(...args).all()).results;
 const devices=await all('SELECT s.label,s.seen,c.at,c.build,c.latency,c.failed,c.queued,c.errors FROM dw_sessions s LEFT JOIN dw_clients c ON c.session_id=s.h AND c.uid=s.user_id WHERE s.expires>? ORDER BY s.seen DESC LIMIT 20',now);
 const reports=await all('SELECT id,at,body FROM dw_reports ORDER BY at DESC LIMIT ?',40);
 const stats=await db.prepare("SELECT count(*) AS total,count(accepted) AS accepted,count(received) AS received,count(opened) AS opened,sum(CASE WHEN outcome LIKE 'Failed%' THEN 1 ELSE 0 END) AS failed FROM dw_trace WHERE checked>?").bind(now-86400000).first();
 const fitMine=await isFitOwner(db,uid);  // Fitness record counts are shown only to the member who has it
 const tables=(await all('SELECT kind,count(*) AS n,sum(length(CAST(data AS BLOB))) AS bytes FROM dw_items WHERE deleted=? GROUP BY kind ORDER BY bytes DESC',0)).filter(t=>fitMine||!FIT_KINDS.includes(t.kind));
 const last=Number((await db.prepare("SELECT value FROM site_settings WHERE key='dw:background'").first())?.value)||0;
 return result({last,stats,devices,tables,reports});
}

