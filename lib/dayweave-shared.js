import {json} from './dayweave.js';
import {activityTables,logAct} from './dayweave-activity.js';
import {notify} from './dayweave-notify.js';

const rooms="CREATE TABLE IF NOT EXISTS dw_decisions (id TEXT PRIMARY KEY, creator TEXT NOT NULL, partner TEXT NOT NULL, title TEXT NOT NULL, choices TEXT NOT NULL, first_vote TEXT, second_vote TEXT, created INTEGER NOT NULL)";
const visits="CREATE TABLE IF NOT EXISTS dw_visits (uid TEXT PRIMARY KEY, since_id INTEGER NOT NULL, latest INTEGER NOT NULL, opened INTEGER NOT NULL)";
export const importsDDL="CREATE TABLE IF NOT EXISTS dw_imports (id TEXT PRIMARY KEY, owner TEXT NOT NULL, actor TEXT NOT NULL, week TEXT NOT NULL, ids TEXT NOT NULL, created INTEGER NOT NULL, undone INTEGER NOT NULL DEFAULT 0)";
const bad=(error,status=400)=>json({error},status);
const change=(db,kind,now)=>db.prepare('INSERT INTO dw_changes(kind,at) VALUES(?,?)').bind(kind,now);
const day=86400000;
export function importPoint(db,owner,actor,week,ids,at){
  return db.prepare('INSERT INTO dw_imports(id,owner,actor,week,ids,created) VALUES(?,?,?,?,?,?)').bind(crypto.randomUUID(),owner,actor,week,JSON.stringify(ids),at);
}
export async function decisions({env,me},b){
 const db=env.ARCADE,now=Date.now();
 await db.prepare(rooms).run();
 if(b){
   const partner=(await db.prepare('SELECT id FROM dw_users WHERE id!=? LIMIT 1').bind(me.id).first())?.id;
   if(!partner)return bad('Connect a partner first.');
   const id=String(b.id||'');
   let op,title;
   if(b.action==='start'){
     const q=String(b.title||'').trim(),opts=Array.isArray(b.options)?b.options.map(o=>String(o).trim()).filter(Boolean):[];
     if(!q||q.length>90||opts.length<2||opts.length>10||opts.some(o=>o.length>72)||new Set(opts.map(o=>o.toLowerCase())).size!==opts.length)return bad('Enter a question and 2–10 distinct choices.');
     op=db.prepare('INSERT INTO dw_decisions(id,creator,partner,title,choices,created) SELECT ?,?,?,?,?,? WHERE (SELECT count(*) FROM dw_decisions)<20').bind(crypto.randomUUID(),me.id,partner,q,JSON.stringify(opts),now);
     title='A new decision is ready';
   }else{
     const r=await db.prepare('SELECT * FROM dw_decisions WHERE id=? AND (creator=? OR partner=?)').bind(id,me.id,me.id).first();
     if(!r)return bad('This round is closed.',404);
     if(b.action==='close'&&r.creator===me.id)op=db.prepare('DELETE FROM dw_decisions WHERE id=? AND creator=?').bind(id,me.id);
     else if(b.action==='vote'){
       const first=r.creator===me.id,n=JSON.parse(r.choices).length;
       if(!Array.isArray(b.picks)||b.picks.length>n||b.picks.some(i=>!Number.isInteger(i)||i<0||i>=n))return bad('Check your choices.');
       const column=first?'first_vote':'second_vote';
       op=db.prepare('UPDATE dw_decisions SET '+column+'=? WHERE id=? AND '+column+' IS NULL').bind(JSON.stringify([...new Set(b.picks)]),id);
       title='Your partner voted';
     }else return bad('Only the creator can close this round.',403);
   }
   const [result]=await db.batch([op,change(db,'decision',now)]);
   if(!result.meta.changes)return bad('Round already answered or closed. Close older rounds if the room is full.',409);
   if(title)await notify(env,partner,{cat:'together',title,act:'dwRoom',body:'Open the decision room.'}).catch(()=>{});
 }
 const rows=(await db.prepare('SELECT * FROM dw_decisions WHERE creator=? OR partner=? ORDER BY created DESC').bind(me.id,me.id).all()).results;
 return json({rounds:rows.map(r=>{
   const mine=r.creator===me.id;
   const a=JSON.parse(mine?r.first_vote:r.second_vote),other=JSON.parse(mine?r.second_vote:r.first_vote);
   return {id:r.id,title:r.title,options:JSON.parse(r.choices),mine,voted:a!==null,ready:other!==null,matches:a&&other?a.filter(i=>other.includes(i)):null};
 })});
}
export async function visit({env,me},b){
 const db=env.ARCADE,now=Date.now();
 await db.prepare(visits).run();await activityTables(db);
 const max=(await db.prepare('SELECT MAX(id) AS top FROM dw_activity').first()).top||0;
 if(b?.action==='open'){
   // Multiple tabs and quick phone switches count as a single visit.
   await db.prepare('INSERT INTO dw_visits(uid,since_id,latest,opened) VALUES(?,?,?,?) ON CONFLICT(uid) DO UPDATE SET since_id=CASE WHEN opened<? THEN latest ELSE since_id END,latest=MAX(latest,excluded.latest),opened=excluded.opened').bind(me.id,max,max,now,now-300000).run();
 }else if(b?.action==='read'&&Number.isSafeInteger(b.through)){
   await db.prepare('UPDATE dw_visits SET since_id=MAX(since_id,?),latest=MAX(latest,?) WHERE uid=?').bind(Math.min(max,b.through),Math.min(max,b.through),me.id).run();
 }
 const v=await db.prepare('SELECT * FROM dw_visits WHERE uid=?').bind(me.id).first();
 if(!v)return json({items:[],through:max});
 const items=(await db.prepare("SELECT a.id,a.at,a.kind,a.action,a.summary FROM dw_activity a LEFT JOIN dw_items i ON i.id=a.item_id WHERE a.id>? AND a.id<=? AND a.user_id<>? AND a.private_to='' AND a.at>? AND (a.kind NOT IN ('event','note') OR (i.deleted=0 AND COALESCE(json_extract(i.data,'$.visibility'),'shared')='shared')) ORDER BY a.id DESC LIMIT 100").bind(v.since_id,max,me.id,now-90*day).all()).results;
 return json({items,through:max});
}
export async function restoreWeek({env,me},b){
 const db=env.ARCADE,now=Date.now();
 await db.prepare(importsDDL).run();
 await db.prepare('DELETE FROM dw_imports WHERE created<?').bind(now-90*day).run();
 const allowed=me.scheduleAdmin===true?1:0;
 if(!b){
   const list=await db.prepare('SELECT id,week,owner,actor,created,json_array_length(ids) AS n FROM dw_imports WHERE undone=0 AND (owner=? OR ?=1) ORDER BY created DESC LIMIT 100').bind(me.id,allowed).all();
   return json({points:list.results});
 }
 const point=await db.prepare('SELECT * FROM dw_imports WHERE id=? AND undone=0 AND (owner=? OR ?=1)').bind(String(b.id||''),me.id,allowed).first();
 if(!point)return bad('Restore point unavailable.',404);
 const clause="kind='shift' AND owner=? AND deleted=0 AND version=1 AND id IN (SELECT value FROM json_each(?))";
 const ids=JSON.parse(point.ids);
 const intact=(await db.prepare('SELECT id,data FROM dw_items WHERE '+clause+' ORDER BY date').bind(point.owner,point.ids).all()).results;
 if(b.action==='preview')return json({owner:point.owner,week:point.week,skipped:ids.length-intact.length,rows:intact.map(r=>JSON.parse(r.data))});
 if(b.action!=='restore'||!intact.length)return bad('No unchanged shifts to restore.');
 const [result]=await db.batch([
   db.prepare('UPDATE dw_items SET deleted=?,updated=?,updated_by=?,version=version+1 WHERE '+clause+' AND EXISTS(SELECT 1 FROM dw_imports WHERE id=? AND undone=0)').bind(now,now,me.id,point.owner,point.ids,point.id),
   db.prepare('UPDATE dw_imports SET undone=? WHERE id=? AND undone=0').bind(now,point.id),
   change(db,'shift',now)]);
 const count=result.meta.changes;
 if(count)await logAct(db,me.id,'shift','','restore',null,{summary:'Schedule for week of '+point.week+' · removed '+count+' imported entries'});
 return json({removed:count,skipped:ids.length-count});
}

const suggestions="CREATE TABLE IF NOT EXISTS dw_suggestions (id TEXT PRIMARY KEY, author TEXT NOT NULL, title TEXT NOT NULL, detail TEXT NOT NULL, stage TEXT NOT NULL DEFAULT 'Proposed', votes TEXT NOT NULL DEFAULT '[]', version INTEGER NOT NULL DEFAULT 1, created INTEGER NOT NULL)";
export async function suggestionBox({env,me},body){
 const db=env.ARCADE,now=Date.now();
 await db.prepare(suggestions).run();
 if(body){
   let op;
   if(body.action==='new'){
     const title=String(body.title||'').trim(),detail=String(body.detail||'').trim();
     if(!title||title.length>90||detail.length>800)return bad('Enter a short title and up to 800 characters.');
     op=db.prepare('INSERT INTO dw_suggestions(id,author,title,detail,created) VALUES(?,?,?,?,?)').bind(crypto.randomUUID(),me.id,title,detail,now);
   }else{
     const r=await db.prepare('SELECT * FROM dw_suggestions WHERE id=?').bind(String(body.id||'')).first();
     if(!r||r.version!==body.version)return bad('This idea changed. Refresh the box.',409);
     if(body.action==='vote'){
       const votes=new Set(JSON.parse(r.votes));
       if(votes.has(me.id))votes.delete(me.id);else votes.add(me.id);
       op=db.prepare('UPDATE dw_suggestions SET votes=?,version=version+1 WHERE id=? AND version=?').bind(JSON.stringify([...votes]),r.id,r.version);
     }else if(body.action==='stage'&&['Proposed','Planned','In development','Released'].includes(body.stage)){
       op=db.prepare('UPDATE dw_suggestions SET stage=?,version=version+1 WHERE id=? AND version=?').bind(body.stage,r.id,r.version);
     }else if(body.action==='remove'&&r.author===me.id){
       op=db.prepare('DELETE FROM dw_suggestions WHERE id=? AND author=? AND version=?').bind(r.id,me.id,r.version);
     }else return bad('Only the author can remove this idea.',403);
   }
   const [result]=await db.batch([op,change(db,'suggestion',now)]);
   if(!result.meta.changes)return bad('Refresh to see the newest changes.',409);
 }
 const rows=(await db.prepare('SELECT * FROM dw_suggestions ORDER BY json_array_length(votes) DESC,created DESC').all()).results;
 return json({ideas:rows.map(({votes,...r})=>({...r,count:JSON.parse(votes).length,voted:JSON.parse(votes).includes(me.id)}))});
}

