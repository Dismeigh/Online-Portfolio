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

