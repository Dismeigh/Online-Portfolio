// The household date, not the device clock, identifies an edition.
import {json} from './dayweave.js';
import {hhToday,bumpKind} from './dayweave-data.js';
import {notify} from './dayweave-notify.js';
import {weaver} from './dayweave-weaver.js';
import {catalog} from './dayweave-library.js';

const tones=['r','h','s','p','d'];
const moods=['romantic','heartfelt','reassuring','playful','passionate'];
export function settings(x){
 return {tones:tones.filter(t=>Array.isArray(x?.tones)&&x.tones.includes(t)),hidden:x?.hidden===true,
   poem:x?.poem===true,time:typeof x?.time==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(x.time)?x.time:''};
}
const opts=u=>settings((typeof u.prefs==='string'?JSON.parse(u.prefs):u.prefs)?.little);
async function tables(db){
 await db.batch([
  db.prepare('CREATE TABLE IF NOT EXISTS dw_little(day TEXT PRIMARY KEY, code TEXT NOT NULL, entry TEXT NOT NULL, version INTEGER NOT NULL DEFAULT 1)'),
  db.prepare("CREATE TABLE IF NOT EXISTS dw_little_marks(day TEXT NOT NULL,uid TEXT NOT NULL,star INTEGER DEFAULT 0,reaction TEXT DEFAULT '',note TEXT DEFAULT NULL,PRIMARY KEY(day,uid))")
 ]);
}
const people=async db=>(await db.prepare('SELECT id,name,prefs FROM dw_users ORDER BY id').all()).results;
const random=()=>crypto.getRandomValues(new Uint32Array(1))[0]/4294967296;
export function choose(history,preferences,rng=random){
 const used=new Set(history.slice(0,history.length%catalog.length));
 const remaining=catalog.filter(c=>!used.has(c.id)&&(c.id!==history[0]||used.size));
 const weights=remaining.map(c=>1+preferences.reduce((n,p)=>n+(p.tones.includes(c.tone)?4:0),0));
 let ticket=rng()*weights.reduce((a,b)=>a+b,0);
 return remaining.find((c,i)=>(ticket-=weights[i])<0)||remaining[0];
}
async function original(env,users,day,history){
 // Both people opt in. No names, messages or household data go to the model.
 if(!env.WEAVER_AI||users.length!==2||!users.every(u=>opts(u).poem))return;
 const flags=await Promise.all(users.map(u=>weaver(env,u.id,{account:u.id,action:'status'})));
 if(flags.some(f=>!f.flags?.enabled||!f.remaining))return;
 const u=users[Math.floor(history.length/5)%2];
 const mood=opts(u).tones[0]||'h';
 const prompt='Write exactly one original '+moods[tones.indexOf(mood)]+' love poem of 4 short lines about a couple sharing '+['a rainy walk','a quiet kitchen','a weekend breakfast','a warm blanket','the first cup of coffee','a blue hour drive','a secret joke','a reunion after work'][Math.floor(random()*8)]+'. Include the literal tokens [A] and [B] once each as names. No title, alternatives, loss, separation, heartbreak or commentary.';
 const r=await weaver(env,u.id,{account:u.id,action:'ask',mode:'Creative',context:{},confirm:true,question:prompt,verse:true});
 const lines=r.answer?.trim().split(/\n+/).map(s=>s.trim());
 if(!lines||lines.length!==4||lines.some(s=>!s||s.length>68)||!['[A]','[B]'].every(k=>r.answer.split(k).length===2)||/[*#<>]|death|grief|heartbreak|betray|forever gone|goodbye|separat|divorce|infidel|suicide/i.test(r.answer))return;
 const body=lines.join('\n').replace(/\[([AB])\]/g,(_,k)=>users[k==='A'?0:1].name.split(' ')[0]);
 if(history.some(x=>x.code==='ai'&&JSON.parse(x.entry).body===body))return;
 return {id:'ai',body,poem:true,work:'Written for you both · '+day,author:'Weaver · AI',tone:mood};
}
export async function edition(env,day){
 const db=env.ARCADE;
 await tables(db);
 const get=()=>db.prepare('SELECT entry FROM dw_little WHERE day=?').bind(day).first();
 const prior=await get();
 if(prior)return JSON.parse(prior.entry);
 const users=await people(db);
 const history=(await db.prepare("SELECT code,CASE WHEN code='ai' THEN entry ELSE NULL END AS entry FROM dw_little ORDER BY day DESC").all()).results;
 let entry;
 if(history.length%5===4&&env.WEAVER_AI&&users.length===2&&users.every(u=>opts(u).poem)){
   const lock=await db.prepare("INSERT OR IGNORE INTO site_settings(key,value) VALUES(?,?)").bind('dw:verse:'+day,day).run();
   if(lock.meta?.changes)entry=await original(env,users,day,history).catch(()=>null);
   else {
     // A second phone opening at the same time must not race the model with a library pick.
     for(const ms of [200,400,800,1600,3000,4000,5000,5000]){
       await new Promise(resolve=>setTimeout(resolve,ms));
       const ready=await get();
       if(ready)return JSON.parse(ready.entry);
     }
   }
 }
 entry ||= choose(history.map(x=>x.code).filter(c=>c!=='ai'),users.map(opts));
 await db.prepare('INSERT OR IGNORE INTO dw_little(day,code,entry) VALUES(?,?,?)').bind(day,entry.id,JSON.stringify(entry)).run();
 return JSON.parse((await get()).entry);
}
export async function readLittle(env,me){
 const db=env.ARCADE,day=await hhToday(db);
 await edition(env,day);
 const rows=await db.prepare(`SELECT d.day,d.version,d.entry,m.star,m.reaction,m.note,p.reaction AS other,p.note AS received
   FROM dw_little d LEFT JOIN dw_little_marks m ON m.day=d.day AND m.uid=?
   LEFT JOIN dw_little_marks p ON p.day=d.day AND p.uid<>? AND p.uid IN (SELECT id FROM dw_users)
   WHERE d.day=? OR m.star=1 OR p.note IS NOT NULL OR m.note IS NOT NULL OR d.day IN (SELECT day FROM dw_little ORDER BY day DESC LIMIT 35)
   ORDER BY d.day DESC`).bind(me.id,me.id,day).all();
 return rows.results.map(r=>({id:r.day,version:r.version,entry:JSON.parse(r.entry),star:!!r.star,reaction:r.reaction||'',other:r.other||'',sent:r.note!=null,received:r.received}));
}
export async function markLittle(env,me,b){
 const db=env.ARCADE,day=String(b.day||'');
 await tables(db);
 const row=await db.prepare('SELECT entry FROM dw_little WHERE day=?').bind(day).first();
 if(!row)return json({error:'Reopen A Little Love.'},404);
 const partner=(await people(db)).find(u=>u.id!==me.id);
 const field={save:'star',react:'reaction',send:'note'}[b.action];
 if(!['star','reaction','note'].includes(field))return json({error:'Choose an action.'},400);
 if(field!=='star'&&!partner)return json({error:'Connect your partner first.'},400);
 if(field==='reaction'&&!['','Love','Made me smile','Thinking of you'].includes(b.value))return json({error:'Choose a reaction.'},400);
 const val=field==='star'?(b.value===true?1:0):String(b.value||'').trim().slice(0,300);
 const change=await db.prepare(`INSERT INTO dw_little_marks(day,uid,${field}) VALUES(?,?,?) ON CONFLICT(day,uid) DO UPDATE SET ${field}=excluded.${field} ${field==='note'?'WHERE note IS NULL':''}`).bind(day,me.id,val).run();
 if(!change.meta?.changes)return json({error:'Already sent.'},409);
 await db.prepare('UPDATE dw_little SET version=version+1 WHERE day=?').bind(day).run();
 if(field!=='star'){
   await bumpKind(db,'little');
   if(field==='note'||val)await notify(env,partner.id,{cat:'together',act:'littleRead',arg:day,k:'verse:'+field+':'+day+':'+me.id,
    title:field==='note'?me.name+' sent you a little love':me.name+' reacted · '+val,
    body:field==='note'&&val?'Open to read your personal note.':JSON.parse(row.entry).body.slice(0,200)}).catch(()=>{});
 }
 return json({ok:true});
}
export async function morningLove(env,user,local,send){
 const time=opts(user).time;
 if(!time)return;
 const delta=local.min-Number(time.slice(0,2))*60-Number(time.slice(3));
 if(delta<0||delta>=90)return;
 const key='little:'+local.iso;
 if(await env.ARCADE.prepare('SELECT 1 FROM dw_sent WHERE user_id=? AND k=?').bind(user.id,key).first())return;
 const entry=await edition(env,local.iso);
 await send(user,'little',{cat:'together',act:'littleRead',arg:local.iso,k:key,title:'A Little Love · '+entry.author,body:entry.body});
}
