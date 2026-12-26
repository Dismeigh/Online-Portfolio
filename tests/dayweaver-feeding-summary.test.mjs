import {test} from 'node:test';
import assert from 'node:assert/strict';
import {site} from './helpers.mjs';
import {recordFeed} from '../lib/dayweave-pets.js';
import {runTick} from '../lib/dayweave-notify.js';

test('shared breakfast, shrinking overdue list, concurrent completion and separate dinner',async t=>{
  const s=await site(),admin=await s.admin();
  t.after(()=>s.close());
  const people=[];
  for(const name of ['Alex','Sam']){
    const v=s.visitor(61+people.length);
    const token=(await admin.post('/api/admin/dayweave',{action:'invite'})).json.path.split('=')[1];
    const join=await v.post('/api/dw/join',{token,name,email:name+'@example.com',password:'a long test password'});
    const Cookie=join.headers.getSetCookie().find(x=>x.startsWith('dw_session=')).split(';')[0];
    people.push({by:(await v.get('/api/dw/me',{Cookie})).json.me.id,post:(path,b)=>v.post(path,b,{Cookie})});
  }
  const pets=[];
  for(const name of ['Jupiter','Pluto','Saturn','Toby']){
    const res=await people[0].post('/api/dw/save',{kind:'pet',item:{name,feedTimes:['09:00','21:00']}});
    pets.push(res.json.item.id);
  }
  const at=Date.parse('2026-12-26T11:12:00Z');
  const feed=(i,minutes,force=false)=>recordFeed(s.env,pets[i],people[i<2?0:1],force,at+minutes*60000);
  const rows=async k=>(await s.rawDb.prepare('SELECT * FROM dw_inbox WHERE k LIKE ?').bind(k+':%').all()).results;
  await feed(0,0);await feed(1,2);
  assert.equal((await rows('petcomplete')).length,0);
  await runTick(s.env,at+200*60000,true);
  const missing=await rows('petfeed');
  assert.equal(missing.length,2);
  assert.match(missing[0].title,/2 of 4 fed/);
  assert.match(missing[0].title,/Saturn/);assert.match(missing[0].title,/Toby/);
  assert.doesNotMatch(missing[0].title,/Pluto|Jupiter/);
  await Promise.all([feed(2,201),feed(3,202)]);
  await feed(3,203,true);
  assert.equal((await rows('petfeed')).length,0);
  const done=await rows('petcomplete');
  assert.equal(new Set(done.map(r=>r.user_id)).size,2);
  assert.equal(done.length,2);
  for(const r of done){
    assert.equal(r.act,'feedingSummary');
    assert.deepEqual(JSON.parse(r.arg).rows,[['Jupiter','Alex','6:12 AM'],['Pluto','Alex','6:14 AM'],['Saturn','Sam','9:33 AM'],['Toby','Sam','9:34 AM']]);
  }
  for(let i=0;i<4;i++)await feed(i,900+i);
  assert.equal((await rows('petcomplete')).length,4);
});
