import {test} from 'node:test';
import assert from 'node:assert/strict';
import {site} from './helpers.mjs';
import {hhToday} from '../lib/dayweave-data.js';
import {runTick} from '../lib/dayweave-notify.js';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

async function setup(t){
 const s=await site(),admin=await s.admin();
 t.after(()=>s.close());
 const users=[];
 for(const name of ['Alex','Sam']){
   const v=s.visitor(61+users.length);
   const token=(await admin.post('/api/admin/dayweave',{action:'invite'})).json.path.split('=')[1];
   const r=await v.post('/api/dw/join',{token,name,email:name+'@example.com',password:'a long test password'});
   const Cookie=r.headers.getSetCookie().find(x=>x.startsWith('dw_session=')).split(';')[0];
   users.push({post:(path,b)=>v.post('/api/dw/'+path,b,{Cookie}),get:path=>v.get('/api/dw/'+path,{Cookie})});
 }
 return {s,a:users[0],b:users[1],today:await hhToday(s.rawDb)};
}
import {edition,choose} from '../lib/dayweave-little.js';
import {catalog} from '../lib/dayweave-library.js';
import {weaver} from '../lib/dayweave-weaver.js';
test('two full rotations, with sources and short poems',()=>{
 const history=[];
 assert.equal(catalog.length,500);assert.equal(new Set(catalog.map(e=>e.id)).size,catalog.length);
 assert.equal(new Set(catalog.map(e=>e.body)).size,catalog.length);
 for(const e of catalog){
  assert.ok(e.author&&e.work);assert.ok(e.source>0||e.author==="DayWeaver");
  if(e.poem)assert.ok(e.body.split('\n').length>=2&&e.body.split('\n').length<=8);
 }
 for(let i=0;i<2;i++){
  for(const _ of catalog){
    const e=choose(history,[{tones:['r']}]);
    assert.notEqual(e.id,history[0]);
    history.unshift(e.id);
  }
  assert.equal(new Set(history.slice(0,catalog.length)).size,catalog.length);
 }
});
test('one household edition, private favorites, shared reactions and one note',async t=>{
 const {a,b,today}=await setup(t);
 const read=async u=>(await u.get('data?kinds=little')).json.little[0];
 const [x,y]=await Promise.all([read(a),read(b)]);
 assert.deepEqual(x.entry,y.entry);
 assert.equal(x.id,today);
 const post=(action,value)=>a.post('little',{day:today,action,value});
 await post('save',true);
 assert.equal((await read(a)).star,true);
 assert.equal((await read(b)).star,false);
 await post('react','Love');
 assert.equal((await read(b)).other,'Love');
 await post('send','For you');
 await post('send','Oops');
 assert.equal((await read(b)).received,'For you');
 assert.equal((await read(a)).received,null);
});
test('morning reminder respects individual opt-in and fires once',async t=>{
 const {s,a,today}=await setup(t);
 await a.post('profile',{little:{time:'08:00'}});
 const time=Date.parse(today+'T13:01:00Z');
 for(let i=0;i<2;i++)await runTick(s.env,time+i*60000,true);
 assert.equal((await s.rawDb.prepare("SELECT count(*) n FROM dw_sent WHERE k LIKE 'little:%'").first()).n,1);
});
test('Weaver uses placeholders and produces one shared short poem after mutual consent',async t=>{
 const {s,a,b}=await setup(t);
 let calls=0;
 s.env.WEAVER_AI={run:async(_,p)=>{
   calls++;assert.doesNotMatch(JSON.stringify(p),/Alex|Sam/);
   return {response:'[A] wakes\n[B] smiles\nA sunbeam falls\nAcross two cups'};
 }};
 for(const u of (await s.rawDb.prepare('SELECT id FROM dw_users').all()).results)await weaver(s.env,u.id,{account:u.id,action:'settings',flags:{enabled:true}});
 await a.post('profile',{little:{poem:true}});
 for(let i=1;i<=9;i++)await edition(s.env,'2026-01-0'+i);
 assert.equal(calls,0);
 await b.post('profile',{little:{poem:true}});
 const [e,second]=await Promise.all([edition(s.env,'2026-01-10'),edition(s.env,'2026-01-10')]);
 assert.deepEqual(e,second);
 assert.equal(e.id,'ai');
 assert.match(e.body,/Alex/);
 assert.match(e.body,/Sam/);
 assert.deepEqual(e,await edition(s.env,'2026-01-10'));
 assert.equal(calls,1);
});
