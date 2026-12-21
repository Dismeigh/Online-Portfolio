import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {weaver} from '../lib/dayweave-weaver.js';
function setup(){
 const db=new DatabaseSync(':memory:');
 db.exec("CREATE TABLE dw_users(id TEXT PRIMARY KEY); INSERT INTO dw_users VALUES('a'),('b')");
 const calls=[];
 const env={ARCADE:{prepare(sql){let args=[];return {bind(...a){args=a;return this},run(){return db.prepare(sql).run(...args)},first(){return db.prepare(sql).get(...args)},all(){return {results:db.prepare(sql).all(...args)}}}}},
 WEAVER_AI:{run:async(model,data)=>{calls.push(data);return {choices:[{message:{content:'Try pasta.'}}]}}}};
 const run=(id,b)=>weaver(env,id,{account:id,...b});
 const grant=(id,flags={})=>run(id,{action:'settings',flags:{enabled:true,...flags}});
 const ask=(changes={})=>run('a',{action:'ask',confirm:true,mode:'Smart',question:'Dinner?',context:{},...changes});
 return {db,env,grant,ask,calls};
}
test('Weaver requires opt-in, matching actor, single request approval and both partners for shared details',async()=>{
 const {grant,ask,calls,db}=setup();
 assert.equal((await ask()).status,403);
 await grant('a',{pantry:true,previous:true});
 assert.equal((await ask({account:'b'})).status,409);
 assert.equal((await ask({confirm:false})).status,403);
 const context={pantry:'Beans'};
 assert.equal((await ask({context})).status,403);
 await grant('b',{pantry:true});
 assert.equal((await ask({context,notes:'SECRET'})).answer,'Try pasta.');
 await grant('b',{enabled:false});
 assert.equal((await ask({context})).status,403);
 assert.equal((await ask({context:{notes:'SECRET'}})).status,403);
 assert.equal((await ask({context:{previous:'Try pasta.'},priorScopes:['pantry']})).status,403);
 assert.equal(calls.length,1);
 assert.deepEqual(JSON.parse(calls[0].messages[1].content),{mode:'Smart',question:'Dinner?',context});
 assert.doesNotMatch(JSON.stringify(db.prepare('SELECT * FROM dw_weaver').all()),/Beans|Dinner|SECRET|pasta/);
});
test('Weaver bounds input, limits parallel attempts and does not retry provider failures',async()=>{
 const {grant,ask,calls,env}=setup();
 await grant('a');
 assert.equal((await ask({question:'x'.repeat(481)})).status,400);
 assert.equal((await ask({context:[]})).status,400);
 env.WEAVER_AI.run=async()=>{calls.push(1);throw Error('provider secret')};
 const results=await Promise.all(Array.from({length:18},()=>ask()));
 assert.equal(calls.length,15);
 assert.equal(results.filter(r=>r.status===429).length,3);
 assert.equal(results.filter(r=>r.status===503).length,15);
 assert.doesNotMatch(JSON.stringify(results),/provider secret/);
});

test('First visit reads defaults without a settings table, then reads only the active account permissions',async()=>{
 const {db,env,grant,calls}=setup();
 const status=account=>weaver(env,account,{action:'status',account});
 assert.equal((await status('a')).flags.enabled,false);
 assert.equal(db.prepare("SELECT 1 FROM sqlite_master WHERE name='dw_weaver'").get(),undefined);
 await grant('a',{checkin:true,pantry:true});
 assert.deepEqual((await status('a')).allowed,['checkin']);
 assert.equal((await status('b')).flags.enabled,false);
 assert.equal(calls.length,0);
});
