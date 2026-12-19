import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {diagnostics,startTrace,finishTrace,traceDDL} from '../lib/dayweave-diagnostics.js';
import '../dist/dayweave/rest.js';
import '../dist/dayweave/match.js';
test('Delivery stages are private and household metrics require admin access',async()=>{
 const db=new DatabaseSync(':memory:');
 const env={ARCADE:{prepare(sql){let a=[];return {bind(...params){a=params;return this},first(){return db.prepare(sql).get(...a)},all(){return {results:db.prepare(sql).all(...a)}},async run(){return {meta:db.prepare(sql).run(...a)}}}},batch(stmts){return Promise.all(stmts.map(s=>s.run()))}}};
 db.exec(traceDDL.join(';')+`;CREATE TABLE dw_inbox(id INTEGER,user_id TEXT,title TEXT);INSERT INTO dw_inbox VALUES (4,'a','Private test');
 CREATE TABLE dw_items(data TEXT,kind TEXT,deleted INTEGER);
 CREATE TABLE site_settings(key TEXT,value TEXT);
 CREATE TABLE dw_sessions(h TEXT,user_id TEXT,label TEXT,seen INTEGER,expires INTEGER);`);
 const user={id:'a',session:'secret'},admin={id:'b',scheduleAdmin:true,session:'other'};
 const call=(me,body)=>diagnostics({me,env},body);
 assert.equal((await call(user)).status,403);
 const key=await startTrace(env.ARCADE,'a',{url:'/dayweave/#n=4',due:44,at:Date.now()},'Submitted');
 await finishTrace(env.ARCADE,key,201);
 await call(admin,{action:'received',token:key});
 const traces=async me=>(await(await call(me,{action:'traces'})).json()).rows;
 assert.equal((await traces(user))[0].received,null);
 assert.equal((await traces(admin)).length,0);
 for(const action of ['received','opened'])await call(user,{action,token:key});
 const stage=(await traces(user))[0];assert(stage.accepted&&stage.received&&stage.opened&&stage.due===44);
 await call(user,{action:'report',text:'Screen failed'});
 await call(user,{action:'stats',build:76,errors:['TypeError','not a code']});
 const report=await(await call(admin)).json();
 assert.equal(report.reports[0].body,'Screen failed');
 assert.equal(report.stats.received,1);assert(!JSON.stringify(report).includes('Private test'));
 assert.equal((await call(user,{action:'resolve',id:report.reports[0].id})).status,403);
 const trial=await startTrace(env.ARCADE,'a',{tag:'dw-background-test',due:Date.now()},'Submitted','https://web.push.apple.com/private');
 await finishTrace(env.ARCADE,trial,201);
 await call(admin,{action:'received',token:trial,state:'visible'});
 await call(user,{action:'received',token:trial,state:'closed'});
 await call(user,{action:'received',token:trial,state:'visible'});
 const row=(await traces(user)).find(r=>r.nid===-1);
 assert.equal(row.state,'closed');
 assert.match(row.device,/^Apple [0-9a-f]{6}$/);
 assert.equal((await traces(admin)).length,0);
 db.close();
});
test('One schedule respects private events, travel, sleep, overnight shifts and unconfirmed hours',()=>{
 const date='2026-12-20',a={id:'a',sleep:{...DWRest.defaults,goal:390}},b={id:'b'};
 const D={shift:[{owner:'a',status:'off',date},{owner:'b',date,status:'off'},
 {owner:'a',date:'2026-12-21',start:'03:00',end:'11:00',status:'scheduled'},
 {owner:'b',date:'2026-12-19',start:'22:00',end:'06:00',overnight:true,status:'scheduled'}],
 event:[{owner:'b',date,visibility:'private',start:'17:00',end:'18:00'}]};
 const c=DWMatch.calendar(D,[a,b]);
 assert(!c.day(date).off);
 assert.equal(c.fit(date,120),1080);
 assert.equal(c.fit(date,121),null);
 assert.equal(DWMatch.calendar(D,[a]).fit(date,120),1020);
 assert(!c.day('2026-12-21').known);
 assert(!c.day(date).rows.some(r=>r[2]==='elapsed'));
});


import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
test('Duplicate review respects ownership, edits, list, date, and bulk entry',()=>{
 const js=readFileSync(new URL('../dist/dayweave/letters.js',import.meta.url),'utf8');
 const warn=runInNewContext(js.slice(js.indexOf('function warnDuplicates'))+'\nwarnDuplicates',{confirm:()=>false});
 const me={id:'a'},shift={id:'1',date:'2026-12-19',start:'09:00',end:'17:00',owner:'a'};
 const data={shift:[shift],gitem:[{name:'Pepper'},{name:'salt',done:true}],event:[{title:'Dentist',date:shift.date,allDay:true}],plan:[{title:'Dinner!',date:shift.date}]};
 const save=(kind,item)=>warn('save',{kind,item},data,me);
 save('shift',shift);
 save('shift',{...shift,id:'2',scheduleFor:'b'});
 assert.throws(()=>save('shift',{...shift,id:'3'}),/canceled/);
 assert.throws(()=>save('plan',{title:' DINNER ',date:shift.date}),/canceled/);
 save('plan',{title:'Dinner',date:'2026-12-20'});
 assert.throws(()=>save('event',data.event[0]),/canceled/);
 save('gitem',{name:'pepper',list:'party'});
 save('gitem',{name:'Salt'});
 assert.throws(()=>warn('bulk-groceries',{items:[{name:'Eggs'},{name:'eggs'}]},data,me),/canceled/);
});
